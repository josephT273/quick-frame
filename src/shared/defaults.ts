import type {
  AppSettings,
  AssetCategory,
  PhotoCategory,
  TemplateConfiguration,
  TemplatePalette,
} from './types.ts';

export const DEFAULT_PALETTE: TemplatePalette = {
  primary: '#123B32',
  accent: '#D6AE55',
  ivory: '#F7F3E8',
  white: '#FFFFFF',
  charcoal: '#242424',
};

export const DEFAULT_SINGLE_HEADLINE = '';
export const DEFAULT_GROUP_HEADLINE = '';
export const DEFAULT_BIBLE_VERSE = '';
export const DEFAULT_BIBLE_REFERENCE = '';
export const DEFAULT_HIGHLIGHT_PHRASE = '';

export const ASSET_CATEGORY_LABELS: Record<'ALL' | AssetCategory, { en: string; am: string }> = {
  ALL: { en: 'All', am: 'All' },
  FRAMES: { en: 'Frames', am: 'Frames' },
  CHURCH_LOGOS: { en: 'Logos', am: 'Logos' },
  FELLOWSHIP_LOGOS: { en: 'Badges', am: 'Badges' },
  CHRISTIAN_SYMBOLS: { en: 'Symbols', am: 'Symbols' },
  DECORATIVE_ELEMENTS: { en: 'Decorative', am: 'Decorative' },
  ILLUSTRATIONS: { en: 'Illustrations', am: 'Illustrations' },
  CAMPAIGN_GRAPHICS: { en: 'Campaign', am: 'Campaign' },
};

export const SAMPLE_PHOTOS: Array<{
  key: string;
  label: string;
  category: PhotoCategory;
  url: string;
  aspect: string;
}> = [
  {
    key: 'sample:single-portrait',
    label: 'Single Portrait',
    category: 'SINGLE',
    url: '/src/assets/images/sample_portrait_single_1795290355045.jpg',
    aspect: '3:4 Portrait',
  },
  {
    key: 'sample:group-fellowship',
    label: 'Group Photo',
    category: 'GROUP',
    url: '/src/assets/images/sample_fellowship_group_1795290354158.jpg',
    aspect: '4:3 Group',
  },
  {
    key: 'sample:landscape-gathering',
    label: 'Wide Gathering',
    category: 'GROUP',
    url: '/src/assets/images/sample_gathering_landscape_1795290354390.jpg',
    aspect: '16:9 Wide',
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'Frames',
  appTaglineAmharic: 'Photo & Frame Composition Studio',
  brandColors: DEFAULT_PALETTE,
  defaultSingleHeadline: DEFAULT_SINGLE_HEADLINE,
  defaultGroupHeadline: DEFAULT_GROUP_HEADLINE,
  defaultBibleVerse: DEFAULT_BIBLE_VERSE,
  defaultBibleReference: DEFAULT_BIBLE_REFERENCE,
  defaultHighlightPhrase: DEFAULT_HIGHLIGHT_PHRASE,
  maxUploadMb: 15,
  allowedExportFormats: ['png', 'jpeg'],
  retentionHours: 72,
  dailyGenerationLimit: 50,
  telegramWelcomeMessage:
    'Welcome to Frames!\n\nUpload your photo right here in chat or open the Frames Studio to apply frames and overlays at full lossless quality.',
  maintenanceMode: false,
};

export interface SeedTemplateInput {
  name: string;
  slug: string;
  description: string;
  category: PhotoCategory;
  isDefault: boolean;
  sortOrder: number;
  configuration: TemplateConfiguration;
}

export const DEFAULT_TEMPLATES: SeedTemplateInput[] = [];

export interface SeedSvgAsset {
  slug: string;
  name: string;
  description: string;
  category: AssetCategory;
  isFeatured: boolean;
  sortOrder: number;
  svg: string;
}

export const DEFAULT_SVG_ASSETS: SeedSvgAsset[] = [];
