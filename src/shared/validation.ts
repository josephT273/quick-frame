import { z } from 'zod';

export const photoCategorySchema = z.enum(['SINGLE', 'GROUP']);

export const assetCategorySchema = z.enum([
  'FRAMES',
  'CHURCH_LOGOS',
  'FELLOWSHIP_LOGOS',
  'CHRISTIAN_SYMBOLS',
  'DECORATIVE_ELEMENTS',
  'ILLUSTRATIONS',
  'CAMPAIGN_GRAPHICS',
]);

export const layerTypeSchema = z.enum([
  'ORIGINAL_PHOTO',
  'IMAGE_ASSET',
  'SVG_GRAPHIC',
  'TEXT',
  'DECORATIVE_OVERLAY',
  'BACKGROUND_OVERLAY',
]);

export const ethiopicFontFamilySchema = z.enum([
  'Noto Sans Ethiopic',
  'Noto Serif Ethiopic',
]);

const hexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Invalid hex color');

export const textHighlightSchema = z.object({
  phrase: z.string().min(1).max(200),
  color: hexColorSchema,
  fontWeight: z.number().int().min(400).max(900),
  fontScale: z.number().min(0.8).max(1.8),
  backgroundColor: hexColorSchema.optional(),
  underlineColor: hexColorSchema.optional(),
});

export const textStyleSchema = z.object({
  content: z.string().max(500),
  role: z.enum(['headline', 'verse', 'reference', 'custom']),
  fontFamily: ethiopicFontFamilySchema,
  fontSizePercent: z.number().min(1).max(20),
  fontWeight: z.union([z.literal(400), z.literal(700)]),
  color: hexColorSchema,
  alignment: z.enum(['left', 'center', 'right']),
  lineHeight: z.number().min(1.0).max(2.5),
  letterSpacing: z.number().min(-2).max(12).optional(),
  shadow: z.boolean().optional(),
  highlight: textHighlightSchema.optional(),
});

export const scrimStyleSchema = z.object({
  gradientDirection: z.enum(['bottom-up', 'top-down', 'vignette', 'band-bottom']),
  color: hexColorSchema,
  maxOpacity: z.number().min(0).max(0.95),
  coveragePercent: z.number().min(10).max(100),
});

export const decorativeStyleSchema = z.object({
  motif: z.enum(['hairline-divider', 'gold-rule', 'minimal-corner-frame', 'accent-dot-rule']),
  color: hexColorSchema,
  strokeWidth: z.number().min(0.5).max(8).optional(),
});

export const compositionLayerSchema = z.object({
  id: z.string().min(1).max(100),
  type: layerTypeSchema,
  name: z.string().min(1).max(120),
  assetId: z.number().int().positive().optional(),
  source: z.string().max(400).optional(),
  x: z.number().min(-50).max(150),
  y: z.number().min(-50).max(150),
  width: z.number().min(2).max(120),
  height: z.number().min(2).max(120).optional(),
  rotation: z.number().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
  zIndex: z.number().int().min(0).max(1000),
  fit: z.enum(['width']).optional(),
  anchor: z.enum(['top', 'center', 'bottom']).optional(),
  textStyle: textStyleSchema.optional(),
  scrimStyle: scrimStyleSchema.optional(),
  decorativeStyle: decorativeStyleSchema.optional(),
});

export const templateConfigurationSchema = z.object({
  schemaVersion: z.number().int().min(1).default(1),
  category: photoCategorySchema,
  orientations: z.array(z.enum(['portrait', 'landscape', 'square'])).min(1),
  palette: z.object({
    primary: hexColorSchema,
    accent: hexColorSchema,
    ivory: hexColorSchema,
    white: hexColorSchema,
    charcoal: hexColorSchema,
  }),
  safeArea: z.object({
    top: z.number().min(0).max(30),
    right: z.number().min(0).max(30),
    bottom: z.number().min(0).max(30),
    left: z.number().min(0).max(30),
  }),
  showBibleVerse: z.boolean(),
  defaultHeadline: z.string().min(1).max(200),
  defaultVerse: z.string().max(500).optional(),
  defaultReference: z.string().max(120).optional(),
  layers: z.array(compositionLayerSchema).max(40),
});

export const createGenerationSchema = z.object({
  originalImageKey: z.string().min(1).max(300),
  templateId: z.number().int().positive().nullable().optional(),
  category: photoCategorySchema,
  outputFormat: z.enum(['png', 'jpeg']).default('png'),
  layers: z.array(compositionLayerSchema).min(1).max(40),
  idempotencyKey: z.string().max(120).optional(),
});

export const adminTemplateUpsertSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens'),
  description: z.string().min(2).max(400),
  category: photoCategorySchema,
  previewImageKey: z.string().max(300).nullable().optional(),
  configuration: templateConfigurationSchema,
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

export const adminAssetUpdateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(400).optional(),
  category: assetCategorySchema.optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const appSettingsUpdateSchema = z.object({
  appName: z.string().min(2).max(100).optional(),
  appTaglineAmharic: z.string().max(120).optional(),
  brandColors: z
    .object({
      primary: hexColorSchema,
      accent: hexColorSchema,
      ivory: hexColorSchema,
      white: hexColorSchema,
      charcoal: hexColorSchema,
    })
    .optional(),
  defaultSingleHeadline: z.string().min(1).max(200).optional(),
  defaultGroupHeadline: z.string().min(1).max(200).optional(),
  defaultBibleVerse: z.string().min(1).max(500).optional(),
  defaultBibleReference: z.string().min(1).max(120).optional(),
  defaultHighlightPhrase: z.string().min(1).max(200).optional(),
  maxUploadMb: z.number().int().min(1).max(50).optional(),
  allowedExportFormats: z.array(z.enum(['png', 'jpeg'])).min(1).optional(),
  retentionHours: z.number().int().min(1).max(8760).optional(),
  dailyGenerationLimit: z.number().int().min(1).max(1000).optional(),
  telegramWelcomeMessage: z.string().min(5).max(1000).optional(),
  maintenanceMode: z.boolean().optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['USER', 'ADMIN']),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});
