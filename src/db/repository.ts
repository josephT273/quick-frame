import { and, desc, eq, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  applicationSettings,
  assets,
  generationJobs,
  generationLayers,
  templates,
  templateVersions,
  userAssets,
  users,
} from './schema.ts';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_SVG_ASSETS,
  DEFAULT_TEMPLATES,
} from '../shared/defaults.ts';
import type {
  AdminStats,
  AppSettings,
  AssetCategory,
  AssetRecord,
  AuthUser,
  CompositionLayer,
  GenerationJobRecord,
  JobStatus,
  OutputFormat,
  PhotoCategory,
  TemplateConfiguration,
  TemplateRecord,
  UserRole,
} from '../shared/types.ts';
import { saveObject } from '../lib/storage/local-storage.ts';
import type { TelegramWebAppUser } from '../lib/auth/telegram.ts';

const INITIAL_ADMIN_EMAIL = 'josephtadessem@gmail.com';

let seedPromise: Promise<void> | null = null;

function getAdminEmails(): Set<string> {
  const set = new Set<string>([INITIAL_ADMIN_EMAIL]);
  const raw = process.env.ADMIN_EMAILS || '';
  for (const entry of raw.split(',')) {
    const clean = entry.trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return set;
}

function getAdminTelegramIds(): Set<string> {
  const set = new Set<string>();
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  for (const entry of raw.split(',')) {
    const clean = entry.trim();
    if (clean) set.add(clean);
  }
  return set;
}

function mapTemplateRow(row: typeof templates.$inferSelect): TemplateRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category as PhotoCategory,
    previewImageKey: row.previewImageKey,
    configuration: row.configuration as TemplateConfiguration,
    version: row.version,
    isActive: row.isActive,
    isDefault: row.isDefault,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAssetRow(row: typeof assets.$inferSelect): AssetRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as AssetCategory,
    storageKey: row.storageKey,
    url: `/api/assets/file/${row.id}`,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    fileSize: row.fileSize,
    isFeatured: row.isFeatured,
    isActive: row.isActive,
    isPublic: row.isPublic,
    ownerUserId: row.ownerUserId,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapJobRow(
  row: typeof generationJobs.$inferSelect,
  templateName?: string
): GenerationJobRecord {
  return {
    id: row.id,
    userId: row.userId,
    templateId: row.templateId,
    templateName,
    category: row.category as PhotoCategory,
    status: row.status as JobStatus,
    originalImageKey: row.originalImageKey,
    generatedImageKey: row.generatedImageKey,
    originalWidth: row.originalWidth,
    originalHeight: row.originalHeight,
    outputFormat: row.outputFormat as OutputFormat,
    errorMessage: row.errorMessage,
    downloadUrl:
      row.status === 'COMPLETED' && row.generatedImageKey
        ? `/api/generations/${row.id}/file?download=1`
        : null,
    previewUrl:
      row.status === 'COMPLETED' && row.generatedImageKey
        ? `/api/generations/${row.id}/file`
        : null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

/**
 * Lazily seeds default templates, SVG assets, and application settings once per process
 * when the first HTTP request interacts with the database (never at module load time).
 */
export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const existingTemplates = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(templates);
        if ((existingTemplates[0]?.count ?? 0) === 0) {
          for (const tpl of DEFAULT_TEMPLATES) {
            const inserted = await db
              .insert(templates)
              .values({
                name: tpl.name,
                slug: tpl.slug,
                description: tpl.description,
                category: tpl.category,
                configuration: tpl.configuration,
                version: 1,
                isActive: true,
                isDefault: tpl.isDefault,
                sortOrder: tpl.sortOrder,
              })
              .onConflictDoNothing({ target: templates.slug })
              .returning();

            if (inserted[0]) {
              await db.insert(templateVersions).values({
                templateId: inserted[0].id,
                version: 1,
                configuration: tpl.configuration,
              });
            }
          }
        }

        const existingAssets = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(assets);
        if ((existingAssets[0]?.count ?? 0) === 0) {
          for (const item of DEFAULT_SVG_ASSETS) {
            const storageKey = `assets/seed-${item.slug}.svg`;
            const buf = Buffer.from(item.svg, 'utf8');
            await saveObject(storageKey, buf);
            const isWide = item.svg.includes('viewBox="0 0 384 96"');
            await db.insert(assets).values({
              name: item.name,
              description: item.description,
              category: item.category,
              storageKey,
              mimeType: 'image/svg+xml',
              width: isWide ? 384 : 256,
              height: isWide ? 96 : 256,
              fileSize: buf.length,
              isFeatured: item.isFeatured,
              isActive: true,
              isPublic: true,
              sortOrder: item.sortOrder,
            });
          }
        } else {
          // Ensure built-in SVG asset files exist on disk if container filesystem restarted
          for (const item of DEFAULT_SVG_ASSETS) {
            const storageKey = `assets/seed-${item.slug}.svg`;
            await saveObject(storageKey, Buffer.from(item.svg, 'utf8'));
          }
        }

        await db
          .insert(applicationSettings)
          .values({
            key: 'global',
            value: DEFAULT_APP_SETTINGS,
          })
          .onConflictDoNothing({ target: applicationSettings.key });
      } catch (error) {
        seedPromise = null;
        console.error('Failed to ensure database seed data:', error);
        throw new Error('Database initialization failed. Please try again shortly.', {
          cause: error,
        });
      }
    })();
  }
  return seedPromise;
}

export async function upsertNeonAuthUser(
  uid: string,
  email: string | null,
  displayName?: string | null,
  isNeonAdmin?: boolean
): Promise<AuthUser> {
  try {
    const normalizedEmail = email ? email.trim().toLowerCase() : null;
    const shouldBeAdmin = Boolean(
      isNeonAdmin || (normalizedEmail && getAdminEmails().has(normalizedEmail))
    );
    const parts = (displayName || '').trim().split(/\s+/);
    const firstName = parts[0] || (normalizedEmail ? normalizedEmail.split('@')[0] : 'Member');
    const lastName = parts.length > 1 ? parts.slice(1).join(' ') : null;

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

    const roleToAssign: UserRole =
      existing[0]?.role === 'ADMIN' || shouldBeAdmin ? 'ADMIN' : 'USER';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        firstName,
        lastName,
        role: roleToAssign,
        status: 'ACTIVE',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          firstName,
          lastName,
          role: roleToAssign,
          updatedAt: new Date(),
        },
      })
      .returning();

    const row = result[0];
    return {
      id: row.id,
      uid: row.uid,
      telegramUserId: row.telegramUserId,
      email: row.email,
      username: row.username,
      firstName: row.firstName,
      lastName: row.lastName,
      role: row.role as UserRole,
      status: row.status,
      authSource: 'neon',
    };
  } catch (error) {
    console.error('Database error upserting Neon Auth user:', error);
    throw new Error('Unable to synchronize user account.', { cause: error });
  }
}

export async function upsertTelegramUser(tgUser: TelegramWebAppUser): Promise<AuthUser> {
  try {
    const telegramId = String(tgUser.id);
    const uid = `tg:${telegramId}`;
    const shouldBeAdmin = getAdminTelegramIds().has(telegramId);

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const roleToAssign: UserRole =
      existing[0]?.role === 'ADMIN' || shouldBeAdmin ? 'ADMIN' : 'USER';

    const result = await db
      .insert(users)
      .values({
        uid,
        telegramUserId: telegramId,
        username: tgUser.username ?? null,
        firstName: tgUser.first_name,
        lastName: tgUser.last_name ?? null,
        role: roleToAssign,
        status: 'ACTIVE',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          telegramUserId: telegramId,
          username: tgUser.username ?? null,
          firstName: tgUser.first_name,
          lastName: tgUser.last_name ?? null,
          role: roleToAssign,
          updatedAt: new Date(),
        },
      })
      .returning();

    const row = result[0];
    return {
      id: row.id,
      uid: row.uid,
      telegramUserId: row.telegramUserId,
      email: row.email,
      username: row.username,
      firstName: row.firstName,
      lastName: row.lastName,
      role: row.role as UserRole,
      status: row.status,
      authSource: 'telegram',
    };
  } catch (error) {
    console.error('Database error upserting Telegram user:', error);
    throw new Error('Unable to synchronize Telegram user.', { cause: error });
  }
}

export async function getUserByTelegramId(telegramId: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.telegramUserId, telegramId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database error fetching user by Telegram ID:', error);
    throw new Error('Database query failed.', { cause: error });
  }
}

export async function getAppSettings(): Promise<AppSettings> {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(applicationSettings)
      .where(eq(applicationSettings.key, 'global'))
      .limit(1);

    if (!rows[0]) {
      return DEFAULT_APP_SETTINGS;
    }
    return {
      ...DEFAULT_APP_SETTINGS,
      ...(rows[0].value as Partial<AppSettings>),
    };
  } catch (error) {
    console.error('Database error loading settings:', error);
    throw new Error('Failed to load application settings.', { cause: error });
  }
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  try {
    const current = await getAppSettings();
    const merged: AppSettings = {
      ...current,
      ...patch,
      brandColors: patch.brandColors
        ? { ...current.brandColors, ...patch.brandColors }
        : current.brandColors,
    };

    await db
      .insert(applicationSettings)
      .values({ key: 'global', value: merged, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: applicationSettings.key,
        set: { value: merged, updatedAt: new Date() },
      });

    return merged;
  } catch (error) {
    console.error('Database error updating settings:', error);
    throw new Error('Failed to update application settings.', { cause: error });
  }
}

export async function listTemplates(options?: {
  category?: PhotoCategory;
  includeInactive?: boolean;
}): Promise<TemplateRecord[]> {
  try {
    await ensureSeeded();
    const conditions = [];
    if (options?.category) {
      conditions.push(eq(templates.category, options.category));
    }
    if (!options?.includeInactive) {
      conditions.push(eq(templates.isActive, true));
    }

    const query =
      conditions.length > 0
        ? db
            .select()
            .from(templates)
            .where(and(...conditions))
            .orderBy(templates.sortOrder, templates.id)
        : db.select().from(templates).orderBy(templates.sortOrder, templates.id);

    const rows = await query;
    return rows.map(mapTemplateRow);
  } catch (error) {
    console.error('Database error listing templates:', error);
    throw new Error('Failed to load templates.', { cause: error });
  }
}

export async function getTemplateById(id: number): Promise<TemplateRecord | null> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(templates).where(eq(templates.id, id)).limit(1);
    return rows[0] ? mapTemplateRow(rows[0]) : null;
  } catch (error) {
    console.error('Database error fetching template:', error);
    throw new Error('Failed to load template details.', { cause: error });
  }
}

export async function createTemplate(input: {
  name: string;
  slug: string;
  description: string;
  category: PhotoCategory;
  previewImageKey?: string | null;
  configuration: TemplateConfiguration;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
}): Promise<TemplateRecord> {
  try {
    if (input.isDefault) {
      await db
        .update(templates)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(templates.category, input.category));
    }

    const inserted = await db
      .insert(templates)
      .values({
        name: input.name,
        slug: input.slug,
        description: input.description,
        category: input.category,
        previewImageKey: input.previewImageKey ?? null,
        configuration: input.configuration,
        version: 1,
        isActive: input.isActive,
        isDefault: input.isDefault,
        sortOrder: input.sortOrder,
      })
      .returning();

    const row = inserted[0];
    await db.insert(templateVersions).values({
      templateId: row.id,
      version: 1,
      configuration: input.configuration,
    });
    return mapTemplateRow(row);
  } catch (error) {
    console.error('Database error creating template:', error);
    throw new Error('Failed to create template. Ensure the slug is unique.', { cause: error });
  }
}

export async function updateTemplate(
  id: number,
  input: {
    name: string;
    slug: string;
    description: string;
    category: PhotoCategory;
    previewImageKey?: string | null;
    configuration: TemplateConfiguration;
    isActive: boolean;
    isDefault: boolean;
    sortOrder: number;
  }
): Promise<TemplateRecord | null> {
  try {
    const existing = await db.select().from(templates).where(eq(templates.id, id)).limit(1);
    if (!existing[0]) return null;

    if (input.isDefault) {
      await db
        .update(templates)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(templates.category, input.category));
    }

    const nextVersion = existing[0].version + 1;
    const updated = await db
      .update(templates)
      .set({
        name: input.name,
        slug: input.slug,
        description: input.description,
        category: input.category,
        previewImageKey: input.previewImageKey ?? existing[0].previewImageKey,
        configuration: input.configuration,
        version: nextVersion,
        isActive: input.isActive,
        isDefault: input.isDefault,
        sortOrder: input.sortOrder,
        updatedAt: new Date(),
      })
      .where(eq(templates.id, id))
      .returning();

    await db.insert(templateVersions).values({
      templateId: id,
      version: nextVersion,
      configuration: input.configuration,
    });

    return updated[0] ? mapTemplateRow(updated[0]) : null;
  } catch (error) {
    console.error('Database error updating template:', error);
    throw new Error('Failed to update template.', { cause: error });
  }
}

export async function deleteTemplate(id: number): Promise<boolean> {
  try {
    const deleted = await db.delete(templates).where(eq(templates.id, id)).returning({ id: templates.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error deleting template:', error);
    throw new Error('Failed to delete template.', { cause: error });
  }
}

export async function listAssets(options?: {
  category?: AssetCategory;
  includeInactive?: boolean;
  userId?: number | null;
}): Promise<AssetRecord[]> {
  try {
    await ensureSeeded();
    const conditions = [];
    if (options?.category) {
      conditions.push(eq(assets.category, options.category));
    }
    if (!options?.includeInactive) {
      conditions.push(eq(assets.isActive, true));
    }
    if (!options?.includeInactive) {
      if (options?.userId) {
        conditions.push(or(eq(assets.isPublic, true), eq(assets.ownerUserId, options.userId))!);
      } else {
        conditions.push(eq(assets.isPublic, true));
      }
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(assets)
            .where(and(...conditions))
            .orderBy(desc(assets.isFeatured), assets.sortOrder, assets.id)
        : await db
            .select()
            .from(assets)
            .orderBy(desc(assets.isFeatured), assets.sortOrder, assets.id);

    return rows.map(mapAssetRow);
  } catch (error) {
    console.error('Database error listing assets:', error);
    throw new Error('Failed to load graphic assets.', { cause: error });
  }
}

export async function getAssetById(id: number): Promise<AssetRecord | null> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(assets).where(eq(assets.id, id)).limit(1);
    return rows[0] ? mapAssetRow(rows[0]) : null;
  } catch (error) {
    console.error('Database error getting asset:', error);
    throw new Error('Failed to load asset.', { cause: error });
  }
}

export async function createAssetRecord(input: {
  name: string;
  description: string;
  category: AssetCategory;
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  fileSize: number;
  isFeatured: boolean;
  isPublic: boolean;
  ownerUserId?: number | null;
  sortOrder?: number;
}): Promise<AssetRecord> {
  try {
    const inserted = await db
      .insert(assets)
      .values({
        name: input.name,
        description: input.description,
        category: input.category,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        width: input.width,
        height: input.height,
        fileSize: input.fileSize,
        isFeatured: input.isFeatured,
        isActive: true,
        isPublic: input.isPublic,
        ownerUserId: input.ownerUserId ?? null,
        sortOrder: input.sortOrder ?? 100,
      })
      .returning();

    const row = inserted[0];
    if (input.ownerUserId && !input.isPublic) {
      await db.insert(userAssets).values({
        userId: input.ownerUserId,
        assetId: row.id,
        storageKey: row.storageKey,
      });
    }
    return mapAssetRow(row);
  } catch (error) {
    console.error('Database error creating asset:', error);
    throw new Error('Failed to save asset.', { cause: error });
  }
}

export async function updateAssetRecord(
  id: number,
  patch: Partial<{
    name: string;
    description: string;
    category: AssetCategory;
    isFeatured: boolean;
    isActive: boolean;
    sortOrder: number;
  }>
): Promise<AssetRecord | null> {
  try {
    const updated = await db
      .update(assets)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(eq(assets.id, id))
      .returning();
    return updated[0] ? mapAssetRow(updated[0]) : null;
  } catch (error) {
    console.error('Database error updating asset:', error);
    throw new Error('Failed to update asset.', { cause: error });
  }
}

export async function deleteAssetRecord(id: number): Promise<{ storageKey: string } | null> {
  try {
    const deleted = await db
      .delete(assets)
      .where(eq(assets.id, id))
      .returning({ storageKey: assets.storageKey });
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database error deleting asset:', error);
    throw new Error('Failed to delete asset.', { cause: error });
  }
}

export async function createGenerationJobRecord(input: {
  userId: number | null;
  sessionKey: string | null;
  templateId: number | null;
  category: PhotoCategory;
  originalImageKey: string;
  originalWidth: number;
  originalHeight: number;
  outputFormat: OutputFormat;
  layers: CompositionLayer[];
}): Promise<GenerationJobRecord> {
  try {
    const inserted = await db
      .insert(generationJobs)
      .values({
        userId: input.userId,
        sessionKey: input.sessionKey,
        templateId: input.templateId,
        category: input.category,
        status: 'PROCESSING',
        originalImageKey: input.originalImageKey,
        originalWidth: input.originalWidth,
        originalHeight: input.originalHeight,
        outputFormat: input.outputFormat,
      })
      .returning();

    const job = inserted[0];

    if (input.layers.length > 0) {
      await db.insert(generationLayers).values(
        input.layers.map((layer, index) => ({
          generationJobId: job.id,
          layerType: layer.type,
          assetId: layer.assetId ?? null,
          configuration: layer,
          sortOrder: index,
        }))
      );
    }

    return mapJobRow(job);
  } catch (error) {
    console.error('Database error creating generation job:', error);
    throw new Error('Failed to create generation job.', { cause: error });
  }
}

export async function markGenerationJobCompleted(
  jobId: number,
  generatedImageKey: string,
  width: number,
  height: number
): Promise<GenerationJobRecord | null> {
  try {
    const updated = await db
      .update(generationJobs)
      .set({
        status: 'COMPLETED',
        generatedImageKey,
        originalWidth: width,
        originalHeight: height,
        completedAt: new Date(),
      })
      .where(eq(generationJobs.id, jobId))
      .returning();
    return updated[0] ? mapJobRow(updated[0]) : null;
  } catch (error) {
    console.error('Database error completing generation job:', error);
    throw new Error('Failed to finalize generation record.', { cause: error });
  }
}

export async function markGenerationJobFailed(jobId: number, errorMessage: string): Promise<void> {
  try {
    await db
      .update(generationJobs)
      .set({
        status: 'FAILED',
        errorMessage: errorMessage.slice(0, 500),
      })
      .where(eq(generationJobs.id, jobId));
  } catch (error) {
    console.error('Database error marking job failed:', error);
  }
}

export async function listGenerationJobsForOwner(owner: {
  userId: number | null;
  sessionKey: string | null;
}): Promise<GenerationJobRecord[]> {
  try {
    if (!owner.userId && !owner.sessionKey) return [];

    const condition = owner.userId
      ? owner.sessionKey
        ? or(eq(generationJobs.userId, owner.userId), eq(generationJobs.sessionKey, owner.sessionKey))
        : eq(generationJobs.userId, owner.userId)
      : eq(generationJobs.sessionKey, owner.sessionKey!);

    const rows = await db
      .select({
        job: generationJobs,
        templateName: templates.name,
      })
      .from(generationJobs)
      .leftJoin(templates, eq(generationJobs.templateId, templates.id))
      .where(condition!)
      .orderBy(desc(generationJobs.createdAt))
      .limit(40);

    return rows.map((r) => mapJobRow(r.job, r.templateName ?? undefined));
  } catch (error) {
    console.error('Database error listing user generation history:', error);
    throw new Error('Failed to load generation history.', { cause: error });
  }
}

export async function getGenerationJobById(id: number) {
  try {
    const rows = await db
      .select()
      .from(generationJobs)
      .where(eq(generationJobs.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database error fetching generation job:', error);
    throw new Error('Failed to load generation record.', { cause: error });
  }
}

export async function deleteGenerationJobRecord(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(generationJobs)
      .where(eq(generationJobs.id, id))
      .returning({ id: generationJobs.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error deleting generation job:', error);
    throw new Error('Failed to delete generation record.', { cause: error });
  }
}

export async function listAllUsers() {
  try {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt)).limit(200);
    return rows.map((r) => ({
      id: r.id,
      uid: r.uid,
      telegramUserId: r.telegramUserId,
      email: r.email,
      username: r.username,
      firstName: r.firstName,
      lastName: r.lastName,
      role: r.role as UserRole,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database error listing users:', error);
    throw new Error('Failed to load users.', { cause: error });
  }
}

export async function updateUserRoleAndStatus(
  id: number,
  role: UserRole,
  status?: 'ACTIVE' | 'SUSPENDED'
) {
  try {
    const updated = await db
      .update(users)
      .set({
        role,
        ...(status ? { status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database error updating user role:', error);
    throw new Error('Failed to update user role.', { cause: error });
  }
}

export async function getAdminStats(): Promise<AdminStats> {
  try {
    await ensureSeeded();

    const [userCountRes, jobCountsRes, topTemplatesRes, topAssetsRes, recentJobsRes] =
      await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(users),
        db
          .select({
            total: sql<number>`count(*)::int`,
            single: sql<number>`count(*) filter (where ${generationJobs.category} = 'SINGLE' and ${generationJobs.status} = 'COMPLETED')::int`,
            group: sql<number>`count(*) filter (where ${generationJobs.category} = 'GROUP' and ${generationJobs.status} = 'COMPLETED')::int`,
            failed: sql<number>`count(*) filter (where ${generationJobs.status} = 'FAILED')::int`,
          })
          .from(generationJobs),
        db
          .select({
            templateId: generationJobs.templateId,
            name: sql<string>`coalesce(${templates.name}, 'Custom Layout')`,
            count: sql<number>`count(*)::int`,
          })
          .from(generationJobs)
          .leftJoin(templates, eq(generationJobs.templateId, templates.id))
          .groupBy(generationJobs.templateId, templates.name)
          .orderBy(desc(sql`count(*)`))
          .limit(6),
        db
          .select({
            assetId: assets.id,
            name: assets.name,
            count: sql<number>`count(*)::int`,
          })
          .from(generationLayers)
          .innerJoin(assets, eq(generationLayers.assetId, assets.id))
          .groupBy(assets.id, assets.name)
          .orderBy(desc(sql`count(*)`))
          .limit(6),
        db
          .select({
            job: generationJobs,
            templateName: templates.name,
          })
          .from(generationJobs)
          .leftJoin(templates, eq(generationJobs.templateId, templates.id))
          .orderBy(desc(generationJobs.createdAt))
          .limit(12),
      ]);

    const counts = jobCountsRes[0] ?? { total: 0, single: 0, group: 0, failed: 0 };

    return {
      totalUsers: userCountRes[0]?.count ?? 0,
      totalGenerations: counts.total,
      singleGenerations: counts.single,
      groupGenerations: counts.group,
      failedJobs: counts.failed,
      topTemplates: topTemplatesRes,
      topAssets: topAssetsRes,
      // Privacy safeguard: omit direct photo URLs in admin overview so admins do not get unrestricted photo browsing
      recentJobs: recentJobsRes.map((r) => ({
        ...mapJobRow(r.job, r.templateName ?? undefined),
        previewUrl: null,
        downloadUrl: null,
      })),
    };
  } catch (error) {
    console.error('Database error computing admin stats:', error);
    throw new Error('Failed to load dashboard statistics.', { cause: error });
  }
}
