import 'dotenv/config';
import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import multer from 'multer';
import sharp, { type Metadata, type OutputInfo } from 'sharp';
import { createServer as createViteServer } from 'vite';
import {
  createAssetRecord,
  createGenerationJobRecord,
  createTemplate,
  deleteAssetRecord,
  deleteGenerationJobRecord,
  deleteTemplate,
  ensureSeeded,
  getAdminStats,
  getAppSettings,
  getAssetById,
  getGenerationJobById,
  getTemplateById,
  listAllUsers,
  listAssets,
  listGenerationJobsForOwner,
  listTemplates,
  markGenerationJobCompleted,
  markGenerationJobFailed,
  updateAppSettings,
  updateAssetRecord,
  updateTemplate,
  updateUserRoleAndStatus,
  upsertTelegramUser,
} from './src/db/repository.ts';
import {
  createRateLimiter,
  requireAdmin,
  requireAuth,
  resolveOptionalAuth,
  type AppRequest,
} from './src/middleware/auth.ts';
import {
  adminAssetUpdateSchema,
  adminTemplateUpsertSchema,
  appSettingsUpdateSchema,
  assetCategorySchema,
  createGenerationSchema,
  photoCategorySchema,
  updateUserRoleSchema,
} from './src/shared/validation.ts';
import { detectImageMimeFromBytes, sanitizeSvg } from './src/lib/security/svg-sanitizer.ts';
import {
  cleanupExpiredObjects,
  deleteObject,
  generateStorageKey,
  objectExists,
  readObject,
  saveObject,
} from './src/lib/storage/local-storage.ts';
import { composePhoto } from './src/lib/image/composer.ts';
import { verifyTelegramInitData } from './src/lib/auth/telegram.ts';
import {
  createTelegramWebhookMiddleware,
  getTelegramBot,
  sendGeneratedImageToTelegramUser,
} from './src/lib/telegram/bot.ts';
import type { AssetCategory, CompositionLayer, PhotoCategory } from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const MAX_PHOTO_BYTES = 18 * 1024 * 1024; // 18MB
const MAX_ASSET_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_PHOTO_DIMENSION = 10000;

// Track ownership of uploaded original photos in memory + DB generation records so private uploads stay isolated
const uploadOwnershipMap = new Map<
  string,
  { userId: number | null; sessionKey: string | null; mimeType: string; createdAt: number }
>();

// Idempotency map for recent generation submissions
const idempotencyMap = new Map<string, { jobId: number; expiresAt: number }>();

const uploadPhotoMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
});

const uploadAssetMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ASSET_BYTES, files: 1 },
});

const uploadRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });
const generateRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 20 });

function canAccessUploadedPhoto(req: AppRequest, storageKey: string): boolean {
  if (storageKey.startsWith('sample:')) return true;
  const meta = uploadOwnershipMap.get(storageKey);
  if (!meta) return false;
  if (req.authUser && meta.userId && req.authUser.id === meta.userId) return true;
  if (req.sessionKey && meta.sessionKey && req.sessionKey === meta.sessionKey) return true;
  return false;
}

function canAccessGenerationJob(
  req: AppRequest,
  job: { userId: number | null; sessionKey: string | null }
): boolean {
  if (req.authUser && job.userId && req.authUser.id === job.userId) return true;
  if (req.sessionKey && job.sessionKey && req.sessionKey === job.sessionKey) return true;
  return false;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Telegram webhook route (before global body parsers interfere or with JSON)
  app.use('/api/telegram/webhook', express.json({ limit: '2mb' }), (req, res) => {
    const handler = createTelegramWebhookMiddleware();
    if (!handler) {
      res.status(503).json({ error: 'Telegram bot token is not configured.' });
      return;
    }
    void handler(req, res);
  });

  app.use(express.json({ limit: '4mb' }));
  app.use(resolveOptionalAuth);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'selam-frame' });
  });

  // Bootstrap endpoint: loads settings, active templates, active assets, and authenticated user
  app.get('/api/bootstrap', async (req: AppRequest, res) => {
    try {
      await ensureSeeded();
      const [settings, activeTemplates, activeAssets] = await Promise.all([
        getAppSettings(),
        listTemplates(),
        listAssets({ userId: req.authUser?.id ?? null }),
      ]);

      res.json({
        settings,
        templates: activeTemplates,
        assets: activeAssets,
        user: req.authUser ?? null,
        telegramBotConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      });
    } catch (error) {
      console.error('Bootstrap error:', error);
      res.status(500).json({ error: 'Failed to load studio configuration.' });
    }
  });

  // Authentication endpoints
  app.post('/api/auth/telegram', async (req: AppRequest, res) => {
    try {
      const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
      const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
      const verified = verifyTelegramInitData(initData, botToken);
      if (!verified.ok) {
        res.status(401).json({ error: verified.error });
        return;
      }
      const user = await upsertTelegramUser(verified.user);
      res.json({
        user,
        permissions: {
          canAccessAdmin: user.role === 'ADMIN',
          canSendToTelegram: Boolean(user.telegramUserId),
        },
      });
    } catch (error) {
      console.error('Telegram auth error:', error);
      res.status(500).json({ error: 'Failed to verify Telegram authentication.' });
    }
  });

  app.get('/api/auth/me', (req: AppRequest, res) => {
    if (!req.authUser) {
      res.json({
        user: null,
        permissions: { canAccessAdmin: false, canSendToTelegram: false },
      });
      return;
    }
    res.json({
      user: req.authUser,
      permissions: {
        canAccessAdmin: req.authUser.role === 'ADMIN',
        canSendToTelegram: Boolean(req.authUser.telegramUserId),
      },
    });
  });

  // Photo Upload Endpoint (validates actual bytes, EXIF metadata, preserves original untouched)
  app.post(
    '/api/uploads/photo',
    uploadRateLimit,
    uploadPhotoMulter.single('photo'),
    async (req: AppRequest, res) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Please select a photograph to upload.' });
          return;
        }
        if (!req.authUser && !req.sessionKey) {
          res.status(400).json({ error: 'Missing session identifier for secure upload.' });
          return;
        }

        const settings = await getAppSettings();
        const maxBytes = settings.maxUploadMb * 1024 * 1024;
        if (req.file.size > maxBytes) {
          res.status(413).json({
            error: `Photograph exceeds the ${settings.maxUploadMb}MB upload limit.`,
          });
          return;
        }

        const detectedMime = detectImageMimeFromBytes(req.file.buffer);
        if (
          detectedMime !== 'image/jpeg' &&
          detectedMime !== 'image/png' &&
          detectedMime !== 'image/webp'
        ) {
          res.status(415).json({
            error: 'Unsupported photograph format. Please upload a JPEG, PNG, or WebP photograph.',
          });
          return;
        }

        let rawMeta: Metadata;
        let orientedMeta: OutputInfo;
        try {
          rawMeta = await sharp(req.file.buffer).metadata();
          const oriented = await sharp(req.file.buffer)
            .rotate()
            .toBuffer({ resolveWithObject: true });
          orientedMeta = oriented.info;
        } catch {
          res.status(400).json({
            error: 'The uploaded file appears corrupted or uses an unsupported image encoding.',
          });
          return;
        }

        const width = orientedMeta.width;
        const height = orientedMeta.height;
        if (!width || !height || width < 100 || height < 100) {
          res.status(400).json({
            error: 'Photograph dimensions are too small. Please upload an image at least 100×100px.',
          });
          return;
        }
        if (width > MAX_PHOTO_DIMENSION || height > MAX_PHOTO_DIMENSION) {
          res.status(400).json({
            error: `Photograph dimensions exceed maximum supported ${MAX_PHOTO_DIMENSION}px limit.`,
          });
          return;
        }

        const ext =
          detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';
        const storageKey = generateStorageKey('uploads', ext);
        await saveObject(storageKey, req.file.buffer);

        uploadOwnershipMap.set(storageKey, {
          userId: req.authUser?.id ?? null,
          sessionKey: req.sessionKey ?? null,
          mimeType: detectedMime,
          createdAt: Date.now(),
        });

        const exifCorrected = Boolean(rawMeta.orientation && rawMeta.orientation !== 1);
        const querySuffix = req.sessionKey ? `?sk=${encodeURIComponent(req.sessionKey)}` : '';

        res.status(201).json({
          storageKey,
          previewUrl: `/api/uploads/photo/${encodeURIComponent(storageKey)}${querySuffix}`,
          width,
          height,
          format: ext,
          fileSize: req.file.size,
          exifCorrected,
        });
      } catch (error) {
        console.error('Photo upload error:', error);
        res.status(500).json({ error: 'Unable to process uploaded photograph.' });
      }
    }
  );

  // Securely stream owned uploaded photo (oriented for browser preview)
  app.get('/api/uploads/photo/:key', async (req: AppRequest, res) => {
    try {
      const storageKey = decodeURIComponent(req.params.key);
      if (!canAccessUploadedPhoto(req, storageKey)) {
        res.status(403).json({ error: 'You do not have access to this photograph.' });
        return;
      }
      const buf = await readObject(storageKey);
      // Stream a fast preview-sized oriented JPEG/PNG for editor viewport memory efficiency
      // while keeping the full original untouched on disk for final generation!
      const preview = await sharp(buf)
        .rotate()
        .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();

      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(preview);
    } catch (error) {
      console.error('Serve uploaded photo error:', error);
      res.status(404).json({ error: 'Uploaded photograph not found.' });
    }
  });

  // Templates endpoints
  app.get('/api/templates', async (req, res) => {
    try {
      const catParam = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
      const category =
        catParam && photoCategorySchema.safeParse(catParam).success
          ? (catParam as PhotoCategory)
          : undefined;
      const list = await listTemplates({ category });
      res.json({ templates: list });
    } catch (error) {
      console.error('List templates error:', error);
      res.status(500).json({ error: 'Failed to retrieve templates.' });
    }
  });

  app.get('/api/templates/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }
      const tpl = await getTemplateById(id);
      if (!tpl || !tpl.isActive) {
        res.status(404).json({ error: 'Template not found or disabled.' });
        return;
      }
      res.json({ template: tpl });
    } catch (error) {
      console.error('Get template error:', error);
      res.status(500).json({ error: 'Failed to retrieve template.' });
    }
  });

  // Assets endpoints
  app.get('/api/assets', async (req: AppRequest, res) => {
    try {
      const catParam =
        typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
      const category =
        catParam && catParam !== 'ALL' && assetCategorySchema.safeParse(catParam).success
          ? (catParam as AssetCategory)
          : undefined;
      const list = await listAssets({
        category,
        userId: req.authUser?.id ?? null,
      });
      res.json({ assets: list });
    } catch (error) {
      console.error('List assets error:', error);
      res.status(500).json({ error: 'Failed to retrieve assets.' });
    }
  });

  app.get('/api/assets/file/:id', async (req: AppRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid asset ID.' });
        return;
      }
      const asset = await getAssetById(id);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }
      if (
        !asset.isPublic &&
        asset.ownerUserId !== req.authUser?.id &&
        req.authUser?.role !== 'ADMIN'
      ) {
        res.status(403).json({ error: 'Private asset access denied.' });
        return;
      }

      const buf = await readObject(asset.storageKey);
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', asset.isPublic ? 'public, max-age=3600' : 'private, max-age=600');
      if (asset.mimeType === 'image/svg+xml') {
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      }
      res.send(buf);
    } catch (error) {
      console.error('Serve asset file error:', error);
      res.status(404).json({ error: 'Asset file could not be loaded.' });
    }
  });

  // User-uploaded custom graphic/logo asset (PNG, SVG, WebP with transparency preserved)
  app.post(
    '/api/assets/upload',
    uploadRateLimit,
    uploadAssetMulter.single('asset'),
    async (req: AppRequest, res) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Please choose a PNG, SVG, or WebP logo file.' });
          return;
        }
        const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const name = rawName.slice(0, 100) || req.file.originalname.replace(/\.[^.]+$/, '').slice(0, 80) || 'Custom Graphic';
        const rawCat = typeof req.body?.category === 'string' ? req.body.category.toUpperCase() : 'CHURCH_LOGOS';
        const parsedCat = assetCategorySchema.safeParse(rawCat);
        const category: AssetCategory = parsedCat.success ? parsedCat.data : 'CHURCH_LOGOS';
        const saveToLibrary = req.body?.saveToLibrary === 'true' && Boolean(req.authUser);

        const detectedMime = detectImageMimeFromBytes(req.file.buffer);
        if (
          detectedMime !== 'image/png' &&
          detectedMime !== 'image/webp' &&
          detectedMime !== 'image/svg+xml'
        ) {
          res.status(415).json({
            error: 'Unsupported asset format. Logos and graphics must be PNG, SVG, or WebP.',
          });
          return;
        }

        let finalBuffer = req.file.buffer;
        let width = 512;
        let height = 512;

        if (detectedMime === 'image/svg+xml') {
          const sanitized = sanitizeSvg(req.file.buffer.toString('utf8'));
          if (!sanitized.ok) {
            res.status(400).json({ error: sanitized.error });
            return;
          }
          finalBuffer = Buffer.from(sanitized.svg, 'utf8');
        } else {
          try {
            const meta = await sharp(req.file.buffer).metadata();
            width = meta.width ?? 512;
            height = meta.height ?? 512;
            if (width > 4096 || height > 4096) {
              res.status(400).json({ error: 'Asset dimensions cannot exceed 4096×4096 pixels.' });
              return;
            }
          } catch {
            res.status(400).json({ error: 'Invalid or corrupted graphic asset file.' });
            return;
          }
        }

        const ext =
          detectedMime === 'image/svg+xml'
            ? 'svg'
            : detectedMime === 'image/webp'
            ? 'webp'
            : 'png';
        const storageKey = generateStorageKey('assets', ext);
        await saveObject(storageKey, finalBuffer);

        const record = await createAssetRecord({
          name,
          description: 'Uploaded graphic asset',
          category,
          storageKey,
          mimeType: detectedMime,
          width,
          height,
          fileSize: finalBuffer.length,
          isFeatured: false,
          isPublic: false,
          ownerUserId: saveToLibrary ? req.authUser!.id : req.authUser?.id ?? null,
        });

        res.status(201).json({ asset: record });
      } catch (error) {
        console.error('User asset upload error:', error);
        res.status(500).json({ error: 'Unable to upload graphic asset.' });
      }
    }
  );

  // Composition Generation Endpoint (deterministic Sharp + Resvg full-resolution renderer)
  app.post('/api/generate', generateRateLimit, async (req: AppRequest, res) => {
    try {
      const settings = await getAppSettings();
      if (settings.maintenanceMode && req.authUser?.role !== 'ADMIN') {
        res.status(503).json({
          error: 'Photo generation is temporarily paused for maintenance. Please try again soon.',
        });
        return;
      }

      const parsed = createGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid composition configuration.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;

      // Prevent duplicate rapid submissions via idempotencyKey
      if (data.idempotencyKey) {
        const key = `${req.authUser?.uid || req.sessionKey || 'anon'}:${data.idempotencyKey}`;
        const existing = idempotencyMap.get(key);
        if (existing && existing.expiresAt > Date.now()) {
          const prevJob = await getGenerationJobById(existing.jobId);
          if (prevJob && prevJob.status === 'COMPLETED') {
            res.json({
              job: {
                id: prevJob.id,
                status: prevJob.status,
                category: prevJob.category,
                originalWidth: prevJob.originalWidth,
                originalHeight: prevJob.originalHeight,
                outputFormat: prevJob.outputFormat,
                downloadUrl: `/api/generations/${prevJob.id}/file?download=1${req.sessionKey ? `&sk=${encodeURIComponent(req.sessionKey)}` : ''}`,
                previewUrl: `/api/generations/${prevJob.id}/file${req.sessionKey ? `?sk=${encodeURIComponent(req.sessionKey)}` : ''}`,
                createdAt: prevJob.createdAt.toISOString(),
                completedAt: prevJob.completedAt?.toISOString() ?? null,
              },
            });
            return;
          }
        }
      }

      if (!canAccessUploadedPhoto(req, data.originalImageKey)) {
        res.status(403).json({ error: 'Cannot generate from a photograph owned by another session.' });
        return;
      }

      const exists = await objectExists(data.originalImageKey);
      if (!exists) {
        res.status(404).json({ error: 'Original photograph could not be found. Please re-upload.' });
        return;
      }

      if (data.templateId) {
        const tpl = await getTemplateById(data.templateId);
        if (!tpl) {
          res.status(404).json({ error: 'Selected template does not exist.' });
          return;
        }
        if (!tpl.isActive) {
          res.status(400).json({ error: 'Selected template is currently disabled.' });
          return;
        }
      }

      const originalPhotoBuffer = await readObject(data.originalImageKey);
      const orientedPreview = await sharp(originalPhotoBuffer)
        .rotate()
        .toBuffer({ resolveWithObject: true });

      const job = await createGenerationJobRecord({
        userId: req.authUser?.id ?? null,
        sessionKey: req.sessionKey ?? null,
        templateId: data.templateId ?? null,
        category: data.category,
        originalImageKey: data.originalImageKey,
        originalWidth: orientedPreview.info.width,
        originalHeight: orientedPreview.info.height,
        outputFormat: data.outputFormat,
        layers: data.layers,
      });

      try {
        const composed = await composePhoto({
          originalPhotoBuffer,
          layers: data.layers,
          outputFormat: data.outputFormat,
          resolveAssetBuffer: async (layer: CompositionLayer) => {
            if (!layer.assetId) return null;
            const asset = await getAssetById(layer.assetId);
            if (!asset || !asset.isActive) return null;
            if (
              !asset.isPublic &&
              asset.ownerUserId &&
              asset.ownerUserId !== req.authUser?.id &&
              req.authUser?.role !== 'ADMIN'
            ) {
              return null;
            }
            const buf = await readObject(asset.storageKey);
            return { buffer: buf, mimeType: asset.mimeType };
          },
        });

        const outKey = generateStorageKey('generated', composed.format === 'jpeg' ? 'jpg' : 'png');
        await saveObject(outKey, composed.buffer);

        const completed = await markGenerationJobCompleted(
          job.id,
          outKey,
          composed.width,
          composed.height
        );

        if (data.idempotencyKey) {
          const key = `${req.authUser?.uid || req.sessionKey || 'anon'}:${data.idempotencyKey}`;
          idempotencyMap.set(key, { jobId: job.id, expiresAt: Date.now() + 30_000 });
        }

        const skParam = req.sessionKey ? `sk=${encodeURIComponent(req.sessionKey)}` : '';
        res.status(201).json({
          job: {
            ...completed,
            exifCorrected: composed.exifCorrected,
            fileSize: composed.buffer.length,
            previewUrl: `/api/generations/${job.id}/file${skParam ? `?${skParam}` : ''}`,
            downloadUrl: `/api/generations/${job.id}/file?download=1${skParam ? `&${skParam}` : ''}`,
          },
        });
      } catch (renderError) {
        const message =
          renderError instanceof Error ? renderError.message : 'Image compositing failed.';
        await markGenerationJobFailed(job.id, message);
        console.error('Sharp composition error:', renderError);
        res.status(500).json({
          error: 'Image rendering failed. Your original photograph is safe; please try again.',
        });
      }
    } catch (error) {
      console.error('Generation endpoint error:', error);
      res.status(500).json({ error: 'Unable to complete image generation.' });
    }
  });

  // History endpoints
  app.get('/api/generations', async (req: AppRequest, res) => {
    try {
      const jobs = await listGenerationJobsForOwner({
        userId: req.authUser?.id ?? null,
        sessionKey: req.sessionKey ?? null,
      });
      const skParam = req.sessionKey ? `sk=${encodeURIComponent(req.sessionKey)}` : '';
      const hydrated = jobs.map((j) => ({
        ...j,
        previewUrl:
          j.status === 'COMPLETED'
            ? `/api/generations/${j.id}/file${skParam ? `?${skParam}` : ''}`
            : null,
        downloadUrl:
          j.status === 'COMPLETED'
            ? `/api/generations/${j.id}/file?download=1${skParam ? `&${skParam}` : ''}`
            : null,
      }));
      res.json({ jobs: hydrated });
    } catch (error) {
      console.error('List generations error:', error);
      res.status(500).json({ error: 'Failed to load generation history.' });
    }
  });

  app.get('/api/generations/:id/file', async (req: AppRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid generation ID.' });
        return;
      }
      const job = await getGenerationJobById(id);
      if (!job || job.status !== 'COMPLETED' || !job.generatedImageKey) {
        res.status(404).json({ error: 'Generated photograph not found.' });
        return;
      }
      if (!canAccessGenerationJob(req, job)) {
        res.status(403).json({ error: 'Access denied to this generated photograph.' });
        return;
      }

      const buf = await readObject(job.generatedImageKey);
      const isJpeg = job.outputFormat === 'jpeg';
      res.setHeader('Content-Type', isJpeg ? 'image/jpeg' : 'image/png');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (req.query.download === '1') {
        const ext = isJpeg ? 'jpg' : 'png';
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="selam-frame-${job.id}.${ext}"`
        );
      }
      res.send(buf);
    } catch (error) {
      console.error('Serve generated file error:', error);
      res.status(404).json({ error: 'Generated image file could not be found.' });
    }
  });

  app.delete('/api/generations/:id', async (req: AppRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid generation ID.' });
        return;
      }
      const job = await getGenerationJobById(id);
      if (!job) {
        res.status(404).json({ error: 'Generation record not found.' });
        return;
      }
      if (!canAccessGenerationJob(req, job)) {
        res.status(403).json({ error: 'You cannot delete another user’s generation.' });
        return;
      }

      if (job.generatedImageKey) {
        await deleteObject(job.generatedImageKey);
      }
      await deleteGenerationJobRecord(id);
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete generation error:', error);
      res.status(500).json({ error: 'Failed to delete generation record.' });
    }
  });

  // Explicit "Send to Telegram" endpoint — delivers only to authenticated user's private chat
  app.post('/api/generations/:id/send-telegram', requireAuth, async (req: AppRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid generation ID.' });
        return;
      }
      const job = await getGenerationJobById(id);
      if (!job || job.status !== 'COMPLETED' || !job.generatedImageKey) {
        res.status(404).json({ error: 'Generated image is not available.' });
        return;
      }
      if (!canAccessGenerationJob(req, job)) {
        res.status(403).json({ error: 'You can only send your own generated photographs.' });
        return;
      }
      if (!req.authUser?.telegramUserId) {
        res.status(400).json({
          error:
            'Open Selam Frame from the Telegram Bot Mini App to send directly to your Telegram chat. Meanwhile, you can use Download.',
        });
        return;
      }

      const buf = await readObject(job.generatedImageKey);
      const ext = job.outputFormat === 'jpeg' ? 'jpg' : 'png';
      const delivery = await sendGeneratedImageToTelegramUser({
        telegramUserId: req.authUser.telegramUserId,
        buffer: buf,
        filename: `selam-frame-${job.id}.${ext}`,
        caption:
          job.category === 'GROUP'
            ? 'እኛም እንገኛለን — Selam Frame'
            : 'እኔም እገኛለዉ — Selam Frame',
      });

      if (!delivery.ok) {
        res.status(502).json({
          sent: false,
          error: delivery.error,
          imagePreserved: true,
        });
        return;
      }

      res.json({ sent: true, method: delivery.method });
    } catch (error) {
      console.error('Send to Telegram error:', error);
      res.status(500).json({
        sent: false,
        error: 'Telegram delivery failed, but your generated photograph is preserved for download.',
        imagePreserved: true,
      });
    }
  });

  // ================= PROTECTED ADMIN API ROUTES =================
  app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
    try {
      const stats = await getAdminStats();
      res.json(stats);
    } catch (error) {
      console.error('Admin stats error:', error);
      res.status(500).json({ error: 'Failed to load dashboard statistics.' });
    }
  });

  app.get('/api/admin/templates', requireAdmin, async (_req, res) => {
    try {
      const all = await listTemplates({ includeInactive: true });
      res.json({ templates: all });
    } catch (error) {
      console.error('Admin list templates error:', error);
      res.status(500).json({ error: 'Failed to load templates.' });
    }
  });

  app.post('/api/admin/templates', requireAdmin, async (req, res) => {
    try {
      const parsed = adminTemplateUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid template configuration.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const created = await createTemplate(parsed.data);
      res.status(201).json({ template: created });
    } catch (error) {
      console.error('Admin create template error:', error);
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to create template.',
      });
    }
  });

  app.put('/api/admin/templates/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }
      const parsed = adminTemplateUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid template payload.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const updated = await updateTemplate(id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      res.json({ template: updated });
    } catch (error) {
      console.error('Admin update template error:', error);
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to update template.',
      });
    }
  });

  app.delete('/api/admin/templates/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }
      const ok = await deleteTemplate(id);
      if (!ok) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Admin delete template error:', error);
      res.status(500).json({ error: 'Failed to delete template.' });
    }
  });

  app.get('/api/admin/assets', requireAdmin, async (_req, res) => {
    try {
      const all = await listAssets({ includeInactive: true });
      res.json({ assets: all });
    } catch (error) {
      console.error('Admin list assets error:', error);
      res.status(500).json({ error: 'Failed to load assets.' });
    }
  });

  app.post(
    '/api/admin/assets',
    requireAdmin,
    uploadAssetMulter.single('asset'),
    async (req: AppRequest, res) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Asset file is required.' });
          return;
        }
        const name = (typeof req.body?.name === 'string' ? req.body.name.trim() : '') || 'Graphic Asset';
        const description =
          typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
        const rawCat = typeof req.body?.category === 'string' ? req.body.category.toUpperCase() : 'CHURCH_LOGOS';
        const parsedCat = assetCategorySchema.safeParse(rawCat);
        if (!parsedCat.success) {
          res.status(400).json({ error: 'Invalid asset category.' });
          return;
        }
        const isFeatured = req.body?.isFeatured === 'true';

        const detectedMime = detectImageMimeFromBytes(req.file.buffer);
        if (
          detectedMime !== 'image/png' &&
          detectedMime !== 'image/webp' &&
          detectedMime !== 'image/svg+xml'
        ) {
          res.status(415).json({ error: 'Only PNG, SVG, and WebP assets are supported.' });
          return;
        }

        let finalBuffer = req.file.buffer;
        let width = 512;
        let height = 512;

        if (detectedMime === 'image/svg+xml') {
          const sanitized = sanitizeSvg(req.file.buffer.toString('utf8'));
          if (!sanitized.ok) {
            res.status(400).json({ error: sanitized.error });
            return;
          }
          finalBuffer = Buffer.from(sanitized.svg, 'utf8');
        } else {
          const meta = await sharp(req.file.buffer).metadata();
          width = meta.width ?? 512;
          height = meta.height ?? 512;
        }

        const ext =
          detectedMime === 'image/svg+xml'
            ? 'svg'
            : detectedMime === 'image/webp'
            ? 'webp'
            : 'png';
        const storageKey = generateStorageKey('assets', ext);
        await saveObject(storageKey, finalBuffer);

        const created = await createAssetRecord({
          name: name.slice(0, 120),
          description,
          category: parsedCat.data,
          storageKey,
          mimeType: detectedMime,
          width,
          height,
          fileSize: finalBuffer.length,
          isFeatured,
          isPublic: true,
          ownerUserId: req.authUser?.id ?? null,
          sortOrder: 50,
        });

        res.status(201).json({ asset: created });
      } catch (error) {
        console.error('Admin upload asset error:', error);
        res.status(500).json({ error: 'Failed to upload asset.' });
      }
    }
  );

  app.patch('/api/admin/assets/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid asset ID.' });
        return;
      }
      const parsed = adminAssetUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid asset update data.' });
        return;
      }
      const updated = await updateAssetRecord(id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }
      res.json({ asset: updated });
    } catch (error) {
      console.error('Admin update asset error:', error);
      res.status(500).json({ error: 'Failed to update asset.' });
    }
  });

  app.delete('/api/admin/assets/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid asset ID.' });
        return;
      }
      const deleted = await deleteAssetRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }
      if (!deleted.storageKey.startsWith('assets/seed-')) {
        await deleteObject(deleted.storageKey);
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Admin delete asset error:', error);
      res.status(500).json({ error: 'Failed to delete asset.' });
    }
  });

  app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
    try {
      const settings = await getAppSettings();
      res.json({ settings });
    } catch (error) {
      console.error('Admin get settings error:', error);
      res.status(500).json({ error: 'Failed to load settings.' });
    }
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      const parsed = appSettingsUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid application settings.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const updated = await updateAppSettings(parsed.data);
      res.json({ settings: updated });
    } catch (error) {
      console.error('Admin update settings error:', error);
      res.status(500).json({ error: 'Failed to save application settings.' });
    }
  });

  app.get('/api/admin/users', requireAdmin, async (_req, res) => {
    try {
      const allUsers = await listAllUsers();
      res.json({ users: allUsers });
    } catch (error) {
      console.error('Admin list users error:', error);
      res.status(500).json({ error: 'Failed to load users.' });
    }
  });

  app.patch('/api/admin/users/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const parsed = updateUserRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role or status.' });
        return;
      }
      const updated = await updateUserRoleAndStatus(id, parsed.data.role, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      console.error('Admin update user error:', error);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.post('/api/admin/maintenance/cleanup', requireAdmin, async (_req, res) => {
    try {
      const settings = await getAppSettings();
      const [removedUploads, removedGenerated] = await Promise.all([
        cleanupExpiredObjects('uploads', settings.retentionHours),
        cleanupExpiredObjects('generated', settings.retentionHours),
      ]);
      res.json({
        removedUploads,
        removedGenerated,
        retentionHours: settings.retentionHours,
      });
    } catch (error) {
      console.error('Cleanup error:', error);
      res.status(500).json({ error: 'Retention cleanup failed.' });
    }
  });

  app.get('/api/admin/telegram/webhook', requireAdmin, async (_req, res) => {
    try {
      const bot = getTelegramBot();
      if (!bot) {
        res.json({
          botConfigured: false,
          botUsername: null,
          url: null,
          pendingUpdateCount: 0,
          lastErrorMessage: null,
        });
        return;
      }
      const [info, me] = await Promise.all([
        bot.telegram.getWebhookInfo(),
        bot.telegram.getMe(),
      ]);
      res.json({
        botConfigured: true,
        botUsername: me.username || null,
        url: info.url || null,
        pendingUpdateCount: info.pending_update_count ?? 0,
        lastErrorMessage: info.last_error_message || null,
      });
    } catch (error) {
      console.error('Get Telegram webhook info error:', error);
      res.status(500).json({ error: 'Failed to inspect Telegram webhook status.' });
    }
  });

  app.post('/api/admin/telegram/webhook', requireAdmin, async (req, res) => {
    try {
      const bot = getTelegramBot();
      if (!bot) {
        res.status(400).json({
          error: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
        });
        return;
      }

      const requestedBase =
        typeof req.body?.baseUrl === 'string' && req.body.baseUrl.trim()
          ? req.body.baseUrl.trim()
          : '';
      const envAppUrl =
        process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
          ? process.env.APP_URL.trim()
          : '';
      const host = req.get('host');
      const inferredBase = host ? `${req.protocol}://${host}` : '';
      const base = (requestedBase || envAppUrl || inferredBase).replace(/\/+$/, '');

      if (!base.startsWith('https://')) {
        res.status(400).json({
          error:
            'Telegram requires a public HTTPS URL for webhooks. Provide an https:// URL or access the Admin Dashboard over HTTPS.',
        });
        return;
      }

      const webhookUrl = base.endsWith('/api/telegram/webhook')
        ? base
        : `${base}/api/telegram/webhook`;

      await bot.telegram.setWebhook(webhookUrl, {
        secret_token: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
      });
      const info = await bot.telegram.getWebhookInfo();

      res.json({
        ok: true,
        webhookUrl: info.url || webhookUrl,
        pendingUpdateCount: info.pending_update_count ?? 0,
        lastErrorMessage: info.last_error_message || null,
      });
    } catch (error) {
      console.error('Set Telegram webhook error:', error);
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Failed to configure Telegram webhook.',
      });
    }
  });

  app.delete('/api/admin/telegram/webhook', requireAdmin, async (_req, res) => {
    try {
      const bot = getTelegramBot();
      if (!bot) {
        res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' });
        return;
      }
      await bot.telegram.deleteWebhook();
      res.json({ ok: true, url: null });
    } catch (error) {
      console.error('Delete Telegram webhook error:', error);
      res.status(500).json({ error: 'Failed to remove Telegram webhook.' });
    }
  });

  // Multer & fallback API error handler
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Uploaded file exceeds the maximum allowed size.' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    if (err) {
      console.error('Unhandled API error:', err);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
      return;
    }
    next();
  });

  const httpServer = createHttpServer(app);

  // Serve Vite dev middleware or built static dist/
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws-connect',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /transport\.connect\(createHMRHandler\(handleMessage\)\);?/,
                    '/* HMR WebSocket connection disabled via DISABLE_HMR=true */'
                  );
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Selam Frame server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
