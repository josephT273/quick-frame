import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    telegramUserId: text('telegram_user_id'),
    email: text('email'),
    username: text('username'),
    firstName: text('first_name'),
    lastName: text('last_name'),
    role: text('role').notNull().default('USER'),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_telegram_user_id_idx').on(table.telegramUserId),
    index('users_role_idx').on(table.role),
  ]
);

export const templates = pgTable(
  'templates',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    category: text('category').notNull(), // 'SINGLE' | 'GROUP'
    previewImageKey: text('preview_image_key'),
    configuration: jsonb('configuration').notNull(),
    version: integer('version').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
    isDefault: boolean('is_default').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('templates_category_active_idx').on(table.category, table.isActive),
    index('templates_sort_order_idx').on(table.sortOrder),
  ]
);

export const templateVersions = pgTable(
  'template_versions',
  {
    id: serial('id').primaryKey(),
    templateId: integer('template_id')
      .notNull()
      .references(() => templates.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    configuration: jsonb('configuration').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('template_versions_template_idx').on(table.templateId, table.version)]
);

export const assets = pgTable(
  'assets',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull(), // 'CHURCH_LOGOS' | 'FELLOWSHIP_LOGOS' | 'CHRISTIAN_SYMBOLS' | 'DECORATIVE_ELEMENTS' | 'ILLUSTRATIONS' | 'CAMPAIGN_GRAPHICS'
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull(),
    width: integer('width').notNull().default(512),
    height: integer('height').notNull().default(512),
    fileSize: integer('file_size').notNull().default(0),
    isFeatured: boolean('is_featured').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    isPublic: boolean('is_public').notNull().default(true),
    ownerUserId: integer('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('assets_category_active_idx').on(table.category, table.isActive),
    index('assets_owner_idx').on(table.ownerUserId),
  ]
);

export const userAssets = pgTable(
  'user_assets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assetId: integer('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('user_assets_user_idx').on(table.userId)]
);

export const generationJobs = pgTable(
  'generation_jobs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    sessionKey: text('session_key'),
    templateId: integer('template_id').references(() => templates.id, { onDelete: 'set null' }),
    category: text('category').notNull(), // 'SINGLE' | 'GROUP'
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
    originalImageKey: text('original_image_key').notNull(),
    generatedImageKey: text('generated_image_key'),
    originalWidth: integer('original_width').notNull(),
    originalHeight: integer('original_height').notNull(),
    outputFormat: text('output_format').notNull().default('png'), // 'png' | 'jpeg'
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('generation_jobs_user_idx').on(table.userId),
    index('generation_jobs_session_idx').on(table.sessionKey),
    index('generation_jobs_status_idx').on(table.status),
    index('generation_jobs_template_idx').on(table.templateId),
  ]
);

export const generationLayers = pgTable(
  'generation_layers',
  {
    id: serial('id').primaryKey(),
    generationJobId: integer('generation_job_id')
      .notNull()
      .references(() => generationJobs.id, { onDelete: 'cascade' }),
    layerType: text('layer_type').notNull(), // 'ORIGINAL_PHOTO' | 'IMAGE_ASSET' | 'SVG_GRAPHIC' | 'TEXT' | 'DECORATIVE_OVERLAY' | 'BACKGROUND_OVERLAY'
    assetId: integer('asset_id').references(() => assets.id, { onDelete: 'set null' }),
    configuration: jsonb('configuration').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('generation_layers_job_idx').on(table.generationJobId)]
);

export const applicationSettings = pgTable('application_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const publishingDestinations = pgTable(
  'publishing_destinations',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    chatId: text('chat_id').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('publishing_destinations_chat_idx').on(table.chatId)]
);

export const publishingSessions = pgTable(
  'publishing_sessions',
  {
    id: serial('id').primaryKey(),
    adminUserId: integer('admin_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('COLLECTING'), // COLLECTING | PROCESSING | READY | PUBLISHED | CANCELLED | FAILED
    activeTemplateId: integer('active_template_id').references(() => templates.id, {
      onDelete: 'set null',
    }),
    destinationId: integer('destination_id').references(
      () => publishingDestinations.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('publishing_sessions_admin_idx').on(table.adminUserId, table.status)]
);

export const sessionPhotos = pgTable(
  'session_photos',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => publishingSessions.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    originalWidth: integer('original_width').notNull(),
    originalHeight: integer('original_height').notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    generatedImageKey: text('generated_image_key'),
    status: text('status').notNull().default('PENDING'), // PENDING | PROCESSING | COMPLETED | FAILED
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('session_photos_session_idx').on(table.sessionId, table.orderIndex)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  generationJobs: many(generationJobs),
  userAssets: many(userAssets),
}));

export const templatesRelations = relations(templates, ({ many }) => ({
  versions: many(templateVersions),
  generationJobs: many(generationJobs),
}));

export const templateVersionsRelations = relations(templateVersions, ({ one }) => ({
  template: one(templates, {
    fields: [templateVersions.templateId],
    references: [templates.id],
  }),
}));

export const assetsRelations = relations(assets, ({ one, many }) => ({
  owner: one(users, {
    fields: [assets.ownerUserId],
    references: [users.id],
  }),
  generationLayers: many(generationLayers),
}));

export const generationJobsRelations = relations(generationJobs, ({ one, many }) => ({
  user: one(users, {
    fields: [generationJobs.userId],
    references: [users.id],
  }),
  template: one(templates, {
    fields: [generationJobs.templateId],
    references: [templates.id],
  }),
  layers: many(generationLayers),
}));

export const generationLayersRelations = relations(generationLayers, ({ one }) => ({
  job: one(generationJobs, {
    fields: [generationLayers.generationJobId],
    references: [generationJobs.id],
  }),
  asset: one(assets, {
    fields: [generationLayers.assetId],
    references: [assets.id],
  }),
}));
