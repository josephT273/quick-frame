import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import type { Request, Response } from 'express';
import sharp from 'sharp';
import { Markup, Telegraf, Input } from 'telegraf';
import { message } from 'telegraf/filters';
import {
  getAppSettings,
  getTemplateById,
  getUserByTelegramId,
  listTemplates,
  upsertTelegramUser,
  getAdminStats,
} from '../../db/repository.js';
import {
  createPublishingSession,
  getPublishingSession,
  updatePublishingSession,
  addSessionPhoto,
  listSessionPhotos,
  updateSessionPhoto,
  listPublishingDestinations,
  createPublishingDestination,
  deletePublishingDestination,
  listRecentPublishingSessions,
} from '../../db/publishing.js';
import type { CompositionLayer } from '../../shared/types.js';
import { composePhoto } from '../image/composer.js';
import { detectImageMimeFromBytes } from '../security/svg-sanitizer.js';
import {
  generateStorageKey,
  readObject,
  saveObject,
} from '../storage/local-storage.js';

let cachedBot: Telegraf | null = null;

const MAX_BOT_UPLOAD_BYTES = 25 * 1024 * 1024;
const ALBUM_SIZE = 10;
const PROCESS_CONCURRENCY = 3;

type ChatState =
  | { mode: 'idle' }
  | { mode: 'collecting'; sessionId: number; seenFiles: Set<string> }
  | { mode: 'awaitTemplateUpload' }
  | { mode: 'awaitDestinationAdd' };

const chatStates = new Map<number, ChatState>();

function getState(chatId: number): ChatState {
  return chatStates.get(chatId) ?? { mode: 'idle' };
}

function setState(chatId: number, state: ChatState): void {
  chatStates.set(chatId, state);
}

function clearState(chatId: number): void {
  chatStates.set(chatId, { mode: 'idle' });
}

async function isAdminTelegram(telegramId: string): Promise<boolean> {
  const dbUser = await getUserByTelegramId(telegramId);
  return Boolean(dbUser && dbUser.role === 'ADMIN');
}

async function getActiveTemplateKey(): Promise<string | null> {
  const settings = await getAppSettings();
  const id = (settings as { activePublishingTemplateId?: number | null })
    .activePublishingTemplateId;
  if (id) {
    const tpl = await getTemplateById(id);
    if (tpl?.previewImageKey) return tpl.previewImageKey;
  }
  // Fall back to first active template with a preview image.
  const templates = await listTemplates({ includeInactive: false });
  for (const t of templates) {
    if (t.previewImageKey) return t.previewImageKey;
  }
  return null;
}

async function downloadTelegramFile(
  botToken: string,
  filePath: string,
): Promise<Buffer> {
  const url = `https://api.telegram.org/file/bot${botToken}/${filePath}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download Telegram file (${response.status}).`);
  }
  const arrayBuf = await response.arrayBuffer();
  return Buffer.from(arrayBuf);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (true) {
        const i = index++;
        if (i >= items.length) break;
        results[i] = await fn(items[i], i);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export function getTelegramBot(): Telegraf | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !token.trim()) return null;
  if (cachedBot) return cachedBot;

  const botToken = token.trim();
  const bot = new Telegraf(botToken);

  bot.start(async (ctx) => {
    try {
      if (ctx.from) {
        await upsertTelegramUser({
          id: ctx.from.id,
          first_name: ctx.from.first_name,
          last_name: ctx.from.last_name,
          username: ctx.from.username,
          language_code: ctx.from.language_code,
        });
      }
      const settings = await getAppSettings();
      const welcome =
        settings.telegramWelcomeMessage ||
        'Welcome to Frames. Send photographs to compose and publish framed albums.';
      await ctx.reply(
        `${welcome}\n\nJust send or forward a photo and I will frame it instantly.\n\nCommands:\n/template — upload a PNG template (admin)\n/destinations — manage sharing destinations (admin)\n/history — view recent sessions\n/help — show help`,
      );
    } catch (error) {
      console.error('Telegram /start handler error:', error);
      await ctx.reply('Welcome to Frames. Please try again in a moment.');
    }
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      [
        'Frames — photo framing bot',
        '',
        'Send or forward any photo and Frames applies the active template instantly.',
        'Use /template to upload a PNG template (admin).',
        'Use /destinations to add Telegram channels/groups for sharing (admin).',
        '',
        'Commands: /template /destinations /history /admin /help',
      ].join('\n'),
    );
  });

  bot.command('new', async (ctx) => {
    if (!ctx.from || !ctx.chat) return;
    const tgId = String(ctx.from.id);
    if (!(await isAdminTelegram(tgId))) {
      await ctx.reply('Only administrators can start publishing sessions.');
      return;
    }
    const dbUser = await getUserByTelegramId(tgId);
    const activeKey = await getActiveTemplateKey();
    let activeTemplateId: number | null = null;
    const templates = await listTemplates({ includeInactive: false });
    for (const t of templates) {
      if (t.previewImageKey === activeKey) {
        activeTemplateId = t.id;
        break;
      }
    }
    const session = await createPublishingSession(
      dbUser?.id ?? null,
      activeTemplateId,
    );
    setState(ctx.chat.id, {
      mode: 'collecting',
      sessionId: session.id,
      seenFiles: new Set(),
    });
    await ctx.reply(
      `Session #${session.id} started. Send your photographs. Use /finish when done, or /cancel to abort.`,
    );
  });

  bot.command('finish', async (ctx) => {
    if (!ctx.chat) return;
    const state = getState(ctx.chat.id);
    if (state.mode !== 'collecting') {
      await ctx.reply('No active collecting session. Use /new to start one.');
      return;
    }
    await processSession(ctx, state.sessionId);
    clearState(ctx.chat.id);
  });

  bot.command('cancel', async (ctx) => {
    if (!ctx.chat) return;
    const state = getState(ctx.chat.id);
    if (state.mode === 'collecting') {
      await updatePublishingSession(state.sessionId, { status: 'CANCELLED' });
    }
    clearState(ctx.chat.id);
    await ctx.reply('Session cancelled.');
  });

  bot.command('template', async (ctx) => {
    if (!ctx.chat || !ctx.from) return;
    if (!(await isAdminTelegram(String(ctx.from.id)))) {
      await ctx.reply('Administrator access required.');
      return;
    }
    setState(ctx.chat.id, { mode: 'awaitTemplateUpload' });
    const activeKey = await getActiveTemplateKey();
    await ctx.reply(
      `Template management.\nActive template key: ${activeKey ?? 'none'}\nSend a PNG image as a file (not as a photo) to upload a new template, or use buttons.`,
      Markup.inlineKeyboard([
        [Markup.button.callback('List templates', 'tpl:list')],
        [Markup.button.callback('Deactivate template', 'tpl:deactivate')],
      ]),
    );
  });

  bot.command('destinations', async (ctx) => {
    if (!ctx.chat || !ctx.from) return;
    if (!(await isAdminTelegram(String(ctx.from.id)))) {
      await ctx.reply('Administrator access required.');
      return;
    }
    await showDestinations(ctx);
  });

  bot.command('history', async (ctx) => {
    if (!ctx.chat || !ctx.from) return;
    if (!(await isAdminTelegram(String(ctx.from.id)))) {
      await ctx.reply('Administrator access required.');
      return;
    }
    const dbUser = await getUserByTelegramId(String(ctx.from.id));
    const sessions = await listRecentPublishingSessions(dbUser?.id ?? null, 10);
    if (sessions.length === 0) {
      await ctx.reply('No previous sessions.');
      return;
    }
    const lines = sessions.map(
      (s) => `#${s.id} ${s.status} — ${s.createdAt}`,
    );
    await ctx.reply(lines.join('\n'));
  });

  bot.command('admin', async (ctx) => {
    if (!ctx.chat || !ctx.from) return;
    if (!(await isAdminTelegram(String(ctx.from.id)))) {
      await ctx.reply('Administrator access required.');
      return;
    }
    try {
      const stats = await getAdminStats();
      await ctx.reply(
        [
          'Admin overview:',
          `Users: ${stats.totalUsers}`,
          `Generations: ${stats.totalGenerations}`,
          `Failed: ${stats.failedJobs}`,
        ].join('\n'),
      );
    } catch (error) {
      console.error('Admin error:', error);
      await ctx.reply('Could not fetch admin overview.');
    }
  });

  // Handle incoming images.
  async function handleIncomingImage(ctx: any, fileId: string, fileSize?: number, fileUniqueId?: string, mediaGroupId?: string) {
    if (!ctx.from || !ctx.chat) return;
    const tgId = String(ctx.from.id);
    if (!(await isAdminTelegram(tgId))) {
      await ctx.reply('Only administrators can use this bot.');
      return;
    }

    const state = getState(ctx.chat.id);

    // Template upload mode.
    if (state.mode === 'awaitTemplateUpload') {
      await handleTemplateUpload(ctx, fileId, fileSize);
      return;
    }

    // Grouped album buffering: apply template to all photos together, then send as a group.
    if (mediaGroupId) {
      bufferMediaGroup(ctx.chat.id, mediaGroupId, fileId, fileSize, fileUniqueId);
      return;
    }

    // Collecting mode.
    if (state.mode === 'collecting') {
      if (fileUniqueId && state.seenFiles.has(fileUniqueId)) {
        return; // duplicate
      }
      if (fileSize && fileSize > MAX_BOT_UPLOAD_BYTES) {
        await ctx.reply('Image too large (max 25 MB).');
        return;
      }
      const tgFile = await bot.telegram.getFile(fileId);
      if (!tgFile.file_path) {
        await ctx.reply('Could not access image. Try again.');
        return;
      }
      const buffer = await downloadTelegramFile(botToken, tgFile.file_path);
      const detectedMime = detectImageMimeFromBytes(buffer);
      if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
        await ctx.reply('Unsupported format. Send JPEG, PNG, or WebP.');
        return;
      }
      const oriented = await sharp(buffer).rotate().metadata();
      const width = oriented.width ?? 0;
      const height = oriented.height ?? 0;
      if (!width || !height) {
        await ctx.reply('Could not read dimensions.');
        return;
      }
      const ext = detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';
      const storageKey = generateStorageKey('uploads', ext);
      await saveObject(storageKey, buffer);

      const photos = await listSessionPhotos(state.sessionId);
      const orderIndex = photos.length;
      await addSessionPhoto(state.sessionId, storageKey, width, height, orderIndex);
      if (fileUniqueId) state.seenFiles.add(fileUniqueId);
      const total = orderIndex + 1;
      await ctx.reply(`${total} photograph${total === 1 ? '' : 's'} received.`);
      return;
    }

    // Default: apply the active template instantly to a single forwarded/uploaded image.
    const activeKey = await getActiveTemplateKey();
    if (!activeKey) {
      await ctx.reply('No active template. Upload one with /template first.');
      return;
    }
    await handleSingleImage(ctx, fileId, fileSize, fileUniqueId);
    return;
  }

  async function handleTemplateUpload(ctx: any, fileId: string, fileSize?: number) {
    if (fileSize && fileSize > MAX_BOT_UPLOAD_BYTES) {
      await ctx.reply('Image too large (max 25 MB).');
      return;
    }
    const tgFile = await bot.telegram.getFile(fileId);
    if (!tgFile.file_path) {
      await ctx.reply('Could not access image. Try again.');
      return;
    }
    const buffer = await downloadTelegramFile(botToken, tgFile.file_path);
    const detectedMime = detectImageMimeFromBytes(buffer);
    if (detectedMime !== 'image/png') {
      await ctx.reply('Template must be a PNG image. Send it as a file, not as a photo, so Telegram does not convert it.');
      return;
    }
    const storageKey = generateStorageKey('assets', 'png');
    await saveObject(storageKey, buffer);

    // Create a template record.
    const { createTemplate } = await import('../../db/repository.js');
    const tpl = await createTemplate({
      name: `Uploaded template ${Date.now()}`,
      slug: `uploaded-${Date.now()}`,
      description: 'Uploaded PNG template',
      category: 'GROUP',
      previewImageKey: storageKey,
      configuration: {
        schemaVersion: 1,
        category: 'GROUP',
        orientations: ['portrait', 'landscape', 'square'],
        palette: (await getAppSettings()).brandColors,
        safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
        showBibleVerse: false,
        defaultHeadline: '',
        layers: [],
      },
      isActive: true,
      isDefault: true,
      sortOrder: 0,
    });

    // Set as active publishing template.
    const settings = await getAppSettings();
    await (await import('../../db/repository.js')).updateAppSettings({
      ...settings,
      activePublishingTemplateId: tpl.id,
    } as any);

    clearState(ctx.chat!.id);
    await ctx.reply(`Template uploaded and set as active (id ${tpl.id}).\nSend or forward any photo and I will frame it instantly.`);
  }

  async function handleSingleImage(ctx: any, fileId: string, fileSize?: number, fileUniqueId?: string) {
    if (fileSize && fileSize > MAX_BOT_UPLOAD_BYTES) {
      await ctx.reply('Image too large (max 25 MB).');
      return;
    }
    const tgFile = await bot.telegram.getFile(fileId);
    if (!tgFile.file_path) {
      await ctx.reply('Could not access image. Try again.');
      return;
    }
    const buffer = await downloadTelegramFile(botToken, tgFile.file_path);
    const detectedMime = detectImageMimeFromBytes(buffer);
    if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
      await ctx.reply('Unsupported format. Send JPEG, PNG, or WebP.');
      return;
    }
    const activeKey = await getActiveTemplateKey();
    if (!activeKey) {
      await ctx.reply('No active template. Upload one with /template first.');
      return;
    }
    const templateBuffer = await readObject(activeKey);
    const templateLayer: CompositionLayer = {
      id: 'template-overlay',
      type: 'IMAGE_ASSET',
      name: 'Template',
      x: 50,
      y: 50,
      width: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: true,
      zIndex: 10,
      fit: 'width',
      anchor: 'center',
    };
    try {
      const composed = await composePhoto({
        originalPhotoBuffer: buffer,
        layers: [templateLayer],
        outputFormat: 'png',
        resolveAssetBuffer: async () => ({ buffer: templateBuffer, mimeType: 'image/png' }),
      });
      const outKey = generateStorageKey('generated', 'png');
      await saveObject(outKey, composed.buffer);
      const destinations = await (await import('../../db/publishing.js')).listPublishingDestinations(true);
      const buttons = destinations.map((d) => [
        Markup.button.callback(`Share to ${d.name}`, `share:${d.id}:${outKey}`),
      ]);
      const replyOpts: any = { caption: 'Framed by Frames' };
      if (buttons.length > 0) replyOpts.reply_markup = Markup.inlineKeyboard(buttons).reply_markup;
      await ctx.replyWithPhoto(Input.fromBuffer(composed.buffer, 'framed.png'), replyOpts);
    } catch (error) {
      console.error('Single image framing error:', error);
      await ctx.reply('Failed to apply template. Please try again.');
    }
  }

  async function processSession(ctx: any, sessionId: number) {
    const session = await getPublishingSession(sessionId);
    if (!session) {
      await ctx.reply('Session not found.');
      return;
    }
    const photos = await listSessionPhotos(sessionId);
    if (photos.length === 0) {
      await ctx.reply('No photographs in this session.');
      await updatePublishingSession(sessionId, { status: 'CANCELLED' });
      return;
    }

    const activeKey = await getActiveTemplateKey();
    if (!activeKey) {
      await ctx.reply('No active template. Upload one with /template first.');
      await updatePublishingSession(sessionId, { status: 'FAILED' });
      return;
    }
    const templateBuffer = await readObject(activeKey);

    await updatePublishingSession(sessionId, { status: 'PROCESSING' });
    await ctx.reply(`Processing ${photos.length} photograph(s)...`);

    const templateLayer: CompositionLayer = {
      id: 'template-overlay',
      type: 'IMAGE_ASSET',
      name: 'Template',
      x: 50,
      y: 50,
      width: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: true,
      zIndex: 10,
      fit: 'width',
      anchor: 'center',
    };

    let completed = 0;
    let failed = 0;

    await mapWithConcurrency(photos, PROCESS_CONCURRENCY, async (photo) => {
      try {
        await updateSessionPhoto(photo.id, { status: 'PROCESSING' });
        const originalBuffer = await readObject(photo.storageKey);
        const composed = await composePhoto({
          originalPhotoBuffer: originalBuffer,
          layers: [templateLayer],
          outputFormat: 'png',
          resolveAssetBuffer: async () => ({
            buffer: templateBuffer,
            mimeType: 'image/png',
          }),
        });
        const outKey = generateStorageKey('generated', 'png');
        await saveObject(outKey, composed.buffer);
        await updateSessionPhoto(photo.id, {
          generatedImageKey: outKey,
          status: 'COMPLETED',
        });
        completed += 1;
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Processing failed';
        await updateSessionPhoto(photo.id, {
          status: 'FAILED',
          errorMessage: msg.slice(0, 500),
        });
        failed += 1;
        console.error('Process photo error:', error);
      }
      // progress update every few
      if ((completed + failed) % 5 === 0 || completed + failed === photos.length) {
        await ctx.reply(`Processed ${completed + failed} of ${photos.length}.`);
      }
    });

    await ctx.reply(
      `Processing completed. ${completed} of ${photos.length} photographs ready.${failed ? ` ${failed} failed.` : ''}`,
    );

    // Build albums from completed photos in order.
    const updatedPhotos = await listSessionPhotos(sessionId);
    const completedPhotos = updatedPhotos.filter(
      (p) => p.status === 'COMPLETED' && p.generatedImageKey,
    );
    const buffers: Buffer[] = [];
    for (const p of completedPhotos) {
      if (!p.generatedImageKey) continue;
      const buf = await readObject(p.generatedImageKey);
      buffers.push(buf);
    }

    // Send albums to admin chat.
    const albums = chunk(buffers, ALBUM_SIZE);
    for (const album of albums) {
      const media = album.map((buf, idx) => ({
        type: 'photo' as const,
        media: Input.fromBuffer(buf, `frame-${idx}.png`),
      }));
      try {
        await bot.telegram.sendMediaGroup(ctx.chat.id, media);
      } catch (error) {
        console.error('Send album error:', error);
        await ctx.reply('Failed to send an album. Results are stored.');
      }
    }

    await updatePublishingSession(sessionId, { status: 'READY' });

    // Offer destinations.
    const destinations = await listPublishingDestinations();
    if (destinations.length > 0) {
      const buttons = destinations.map((d) => [
        Markup.button.callback(`Share to ${d.name}`, `pub:${d.id}:${sessionId}`),
      ]);
    await ctx.reply(
      'Share the results:',
      Markup.inlineKeyboard(buttons),
    );
    } else {
      await ctx.reply('No publishing destinations configured. Use /destinations to add one.');
    }
  }

  async function showDestinations(ctx: any) {
    const destinations = await listPublishingDestinations(true);
    const lines =
      destinations.length === 0
        ? ['No destinations configured.']
        : destinations.map((d) => `#${d.id} ${d.name} (${d.chatId})${d.isActive ? '' : ' [inactive]'}`);
    await ctx.reply(lines.join('\n'));
    const buttons = [
      [Markup.button.callback('Add destination', 'dest:add')],
      ...destinations.map((d) => [
        Markup.button.callback(`Remove #${d.id}`, `dest:remove:${d.id}`),
      ]),
    ];
    await ctx.reply('Manage destinations:', Markup.inlineKeyboard(buttons));
  }

  bot.on(message('photo'), async (ctx) => {
    try {
      const photos = ctx.message.photo;
      const largest = photos[photos.length - 1];
      if (!largest) return;
      await handleIncomingImage(ctx, largest.file_id, largest.file_size, largest.file_unique_id, ctx.message.media_group_id);
    } catch (error) {
      console.error('Telegram photo upload error:', error);
      await ctx.reply('Failed to process your photo. Please try again.');
    }
  });

  bot.on(message('document'), async (ctx) => {
    const mime = ctx.message.document.mime_type || '';
    if (!mime.startsWith('image/')) return;
    try {
      await handleIncomingImage(
        ctx,
        ctx.message.document.file_id,
        ctx.message.document.file_size,
        ctx.message.document.file_unique_id,
        ctx.message.media_group_id,
      );
    } catch (error) {
      console.error('Telegram document image upload error:', error);
      await ctx.reply('Failed to process your image file. Please try again.');
    }
  });

  // Callbacks.
  bot.action('tpl:list', async (ctx) => {
    await ctx.answerCbQuery();
    const templates = await listTemplates({ includeInactive: true });
    const lines =
      templates.length === 0
        ? ['No templates.']
        : templates.map((t) => `#${t.id} ${t.name} ${t.isActive ? '' : '[inactive]'} ${t.isDefault ? '(active)' : ''}`);
    await ctx.reply(lines.join('\n'));
  });

  bot.action('tpl:deactivate', async (ctx) => {
    await ctx.answerCbQuery();
    const settings = await getAppSettings();
    await (await import('../../db/repository.js')).updateAppSettings({
      ...settings,
      activePublishingTemplateId: null,
    } as any);
    await ctx.reply('Active template deactivated.');
  });

  bot.action('dest:add', async (ctx) => {
    await ctx.answerCbQuery();
    if (!ctx.chat) return;
    setState(ctx.chat.id, { mode: 'awaitDestinationAdd' });
    await ctx.reply('Send destination as: name chatId (e.g. "My Channel -1001234567890")');
  });

  bot.action(/^dest:remove:(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const id = Number(ctx.match[1]);
    const ok = await deletePublishingDestination(id);
    await ctx.reply(ok ? `Removed destination #${id}.` : 'Not found.');
  });

  // Handle text for awaitDestinationAdd.
  bot.on(message('text'), async (ctx) => {
    if (!ctx.chat) return;
    const state = getState(ctx.chat.id);
    if (state.mode !== 'awaitDestinationAdd') return;
    const parts = ctx.message.text.trim().split(/\s+/);
    if (parts.length < 2) {
      await ctx.reply('Format: name chatId');
      return;
    }
    const chatId = parts[parts.length - 1];
    const name = parts.slice(0, -1).join(' ');
    if (!(await isAdminTelegram(String(ctx.from?.id)))) {
      await ctx.reply('Admin access required.');
      clearState(ctx.chat.id);
      return;
    }
    const dbUser = await getUserByTelegramId(String(ctx.from?.id));
    const dest = await createPublishingDestination(name, chatId, dbUser?.id ?? null);
    clearState(ctx.chat.id);
    await ctx.reply(`Destination added: #${dest.id} ${dest.name} (${dest.chatId})`);
  });

  bot.action(/^pub:(\d+):(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const destId = Number(ctx.match[1]);
    const sessionId = Number(ctx.match[2]);
    const dests = await listPublishingDestinations(true);
    const dest = dests.find((d) => d.id === destId);
    if (!dest) {
      await ctx.reply('Destination not found.');
      return;
    }
    const photos = await listSessionPhotos(sessionId);
    const completed = photos.filter((p) => p.status === 'COMPLETED' && p.generatedImageKey);
    const buffers: Buffer[] = [];
    for (const p of completed) {
      if (!p.generatedImageKey) continue;
      buffers.push(await readObject(p.generatedImageKey));
    }
    const albums = chunk(buffers, ALBUM_SIZE);
    let ok = true;
    for (const album of albums) {
      const media = album.map((buf, idx) => ({
        type: 'photo' as const,
        media: Input.fromBuffer(buf, `frame-${idx}.png`),
      }));
      try {
        await bot.telegram.sendMediaGroup(dest.chatId, media);
      } catch (error) {
        ok = false;
        console.error('Publish album error:', error);
      }
    }
    if (ok) {
      await updatePublishingSession(sessionId, {
        status: 'PUBLISHED',
        destinationId: destId,
        completedAt: new Date(),
      });
      await ctx.reply(`Shared successfully to ${dest.name}.`);
    } else {
      await ctx.reply(`Publishing failed for ${dest.name}. Check bot permissions.`);
    }
  });


  const mediaGroupBuffers = new Map<string, { chatId: number; photos: Array<{ fileId: string; fileSize?: number; fileUniqueId?: string }>; timer: NodeJS.Timeout }>();
  const sharedAlbums = new Map<string, string[]>();

  function bufferMediaGroup(chatId: number, mediaGroupId: string, fileId: string, fileSize?: number, fileUniqueId?: string) {
    const key = `${chatId}:${mediaGroupId}`;
    const existing = mediaGroupBuffers.get(key);
    if (existing) {
      clearTimeout(existing.timer);
      existing.photos.push({ fileId, fileSize, fileUniqueId });
      existing.timer = setTimeout(() => {
        const buf = mediaGroupBuffers.get(key);
        mediaGroupBuffers.delete(key);
        if (buf) void processMediaGroup(buf.chatId, buf.photos);
      }, 2000);
      mediaGroupBuffers.set(key, existing);
    } else {
      const entry = {
        chatId,
        photos: [{ fileId, fileSize, fileUniqueId }],
        timer: setTimeout(() => {
          const buf = mediaGroupBuffers.get(key);
          mediaGroupBuffers.delete(key);
          if (buf) void processMediaGroup(buf.chatId, buf.photos);
        }, 2000),
      };
      mediaGroupBuffers.set(key, entry);
    }
  }

  async function processMediaGroup(chatId: number, photos: Array<{ fileId: string; fileSize?: number }>) {
    const activeKey = await getActiveTemplateKey();
    if (!activeKey) {
      await bot.telegram.sendMessage(chatId, 'No active template. Upload one with /template first.');
      return;
    }
    const templateBuffer = await readObject(activeKey);
    const templateLayer: CompositionLayer = {
      id: 'template-overlay',
      type: 'IMAGE_ASSET',
      name: 'Template',
      x: 50,
      y: 50,
      width: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: true,
      zIndex: 10,
      fit: 'width',
      anchor: 'center',
    };
    await bot.telegram.sendMessage(chatId, `Framing ${photos.length} photo(s)...`);
    const outKeys: string[] = [];
    const buffers: Buffer[] = [];
    await mapWithConcurrency(photos, PROCESS_CONCURRENCY, async (p) => {
      try {
        const tgFile = await bot.telegram.getFile(p.fileId);
        if (!tgFile.file_path) return;
        const buffer = await downloadTelegramFile(botToken, tgFile.file_path);
        const detectedMime = detectImageMimeFromBytes(buffer);
        if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) return;
        const composed = await composePhoto({
          originalPhotoBuffer: buffer,
          layers: [templateLayer],
          outputFormat: 'png',
          resolveAssetBuffer: async () => ({ buffer: templateBuffer, mimeType: 'image/png' }),
        });
        const outKey = generateStorageKey('generated', 'png');
        await saveObject(outKey, composed.buffer);
        outKeys.push(outKey);
        buffers.push(composed.buffer);
      } catch (error) {
        console.error('Group framing error:', error);
      }
    });

    const chunks = chunk(buffers, ALBUM_SIZE);
    for (const c of chunks) {
      const media = c.map((b, idx) => ({
        type: 'photo' as const,
        media: Input.fromBuffer(b, `framed-${idx}.png`),
      }));
      try {
        await bot.telegram.sendMediaGroup(chatId, media);
      } catch (error) {
        console.error('Send grouped album error:', error);
      }
    }

    if (outKeys.length > 0) {
      const token = crypto.randomBytes(6).toString('hex');
      sharedAlbums.set(token, outKeys);
      const destinations = await listPublishingDestinations(true);
      if (destinations.length > 0) {
        const buttons = destinations.map((d) => [
          Markup.button.callback(`Share all to ${d.name}`, `shareall:${d.id}:${token}`),
        ]);
        await bot.telegram.sendMessage(chatId, 'Share the results:', Markup.inlineKeyboard(buttons));
      }
    }
    await bot.telegram.sendMessage(chatId, `Done. ${buffers.length} of ${photos.length} framed.`);
  }

  bot.action(/^shareall:(\d+):([a-f0-9]+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const destId = Number(ctx.match[1]);
    const token = ctx.match[2];
    const keys = sharedAlbums.get(token);
    if (!keys) {
      await ctx.reply('Result expired. Please resend the photos.');
      return;
    }
    const dests = await listPublishingDestinations(true);
    const dest = dests.find((d) => d.id === destId);
    if (!dest) {
      await ctx.reply('Destination not found.');
      return;
    }
    try {
      const bufs = await Promise.all(keys.map((k) => readObject(k)));
      const chunks = chunk(bufs, ALBUM_SIZE);
      for (const c of chunks) {
        const media = c.map((b, idx) => ({
          type: 'photo' as const,
          media: Input.fromBuffer(b, `framed-${idx}.png`),
        }));
        await bot.telegram.sendMediaGroup(dest.chatId, media);
      }
      await ctx.reply(`Shared to ${dest.name}.`);
    } catch (error) {
      console.error('Share all error:', error);
      await ctx.reply(`Failed to share to ${dest.name}.`);
    }
  });

  bot.action(/^share:(\d+):(.+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const destId = Number(ctx.match[1]);
    const storageKey = ctx.match[2];
    const dests = await listPublishingDestinations(true);
    const dest = dests.find((d) => d.id === destId);
    if (!dest) {
      await ctx.reply('Destination not found.');
      return;
    }
    try {
      const buf = await readObject(storageKey);
      await bot.telegram.sendPhoto(dest.chatId, Input.fromBuffer(buf, 'framed.png'));
      await ctx.reply(`Shared to ${dest.name}.`);
    } catch (error) {
      console.error('Share to destination error:', error);
      await ctx.reply(`Failed to share to ${dest.name}.`);
    }
  });

  cachedBot = bot;
  return bot;
}

export function createTelegramWebhookMiddleware() {
  const bot = getTelegramBot();
  if (!bot) return null;
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  return async (req: Request, res: Response) => {
    if (expectedSecret) {
      const received = req.header('x-telegram-bot-api-secret-token');
      if (received !== expectedSecret) {
        res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
        return;
      }
    }
    try {
      await bot.handleUpdate(req.body);
      if (!res.headersSent) {
        res.status(200).json({ ok: true });
      }
    } catch (error) {
      console.error('Telegram webhook update error:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Webhook processing failed.' });
      }
    }
  };
}

export async function sendGeneratedImageToTelegramUser(params: {
  telegramUserId: string;
  buffer: Buffer;
  filename: string;
  caption: string;
  replyMarkup?: unknown;
}): Promise<{ ok: true; method: 'photo' } | { ok: false; error: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return { ok: false, error: 'Telegram bot token not configured.' };
  }
  const chatId = Number(params.telegramUserId);
  if (!Number.isFinite(chatId)) {
    return { ok: false, error: 'Invalid chat id.' };
  }
  try {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('caption', params.caption);
    form.append('photo', new Blob([new Uint8Array(params.buffer)]), params.filename);
    const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: 'POST',
      body: form,
    });
    if (!response.ok) {
      throw new Error(await response.text());
    }
    return { ok: true, method: 'photo' };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Send failed' };
  }
}
