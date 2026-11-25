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

export const DEFAULT_SINGLE_HEADLINE = 'እኔም እገኛለዉ';
export const DEFAULT_GROUP_HEADLINE = 'እኛም እንገኛለን';
export const DEFAULT_BIBLE_VERSE = 'እግዚአብሔር ብቻውን መራው፤ ከእርሱም ጋር ሌላ አምላክ አልነበረም።';
export const DEFAULT_BIBLE_REFERENCE = 'ኦሪት ዘዳግም 32:12';
export const DEFAULT_HIGHLIGHT_PHRASE = 'ብቻውን መራው';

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

export const DEFAULT_TEMPLATES: SeedTemplateInput[] = [
  {
    name: 'Classic Individual',
    slug: 'classic-individual',
    description: 'Clean individual frame with lower gradient scrim, verse, and highlighted ብቻውን መራው.',
    category: 'SINGLE',
    isDefault: true,
    sortOrder: 1,
    configuration: {
      schemaVersion: 1,
      category: 'SINGLE',
      orientations: ['portrait', 'landscape', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 6, right: 6, bottom: 5, left: 6 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_SINGLE_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-bottom',
          type: 'BACKGROUND_OVERLAY',
          name: 'Soft Lower Scrim',
          x: 50,
          y: 100,
          width: 100,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'bottom-up',
            color: '#0E2E27',
            maxOpacity: 0.84,
            coveragePercent: 44,
          },
        },
        {
          id: 'text-headline',
          type: 'TEXT',
          name: 'Individual Headline',
          x: 50,
          y: 70.5,
          width: 88,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 30,
          textStyle: {
            content: DEFAULT_SINGLE_HEADLINE,
            role: 'headline',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 5.6,
            fontWeight: 700,
            color: '#FFFFFF',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
        {
          id: 'decor-gold-rule',
          type: 'DECORATIVE_OVERLAY',
          name: 'Gold Accent Rule',
          x: 50,
          y: 77.5,
          width: 22,
          height: 2,
          rotation: 0,
          opacity: 0.9,
          visible: true,
          locked: false,
          zIndex: 25,
          decorativeStyle: {
            motif: 'accent-dot-rule',
            color: '#D6AE55',
            strokeWidth: 1.5,
          },
        },
        {
          id: 'text-bible-verse',
          type: 'TEXT',
          name: 'Bible Verse',
          x: 50,
          y: 86,
          width: 86,
          rotation: 0,
          opacity: 0.98,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 3.05,
            fontWeight: 400,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.44,
            shadow: true,
            highlight: {
              phrase: DEFAULT_HIGHLIGHT_PHRASE,
              color: '#D6AE55',
              fontWeight: 700,
              fontScale: 1.15,
            },
          },
        },
        {
          id: 'text-bible-ref',
          type: 'TEXT',
          name: 'Bible Reference',
          x: 50,
          y: 95,
          width: 70,
          rotation: 0,
          opacity: 0.92,
          visible: true,
          locked: false,
          zIndex: 32,
          textStyle: {
            content: DEFAULT_BIBLE_REFERENCE,
            role: 'reference',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 2.25,
            fontWeight: 700,
            color: '#D6AE55',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
      ],
    },
  },
  {
    name: 'Classic Group',
    slug: 'classic-group',
    description: 'Clean group frame with lower gradient scrim, verse, and highlighted ብቻውን መራው.',
    category: 'GROUP',
    isDefault: true,
    sortOrder: 2,
    configuration: {
      schemaVersion: 1,
      category: 'GROUP',
      orientations: ['landscape', 'portrait', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 6, right: 6, bottom: 5, left: 6 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_GROUP_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-group-bottom',
          type: 'BACKGROUND_OVERLAY',
          name: 'Group Lower Scrim',
          x: 50,
          y: 100,
          width: 100,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'bottom-up',
            color: '#0E2E27',
            maxOpacity: 0.84,
            coveragePercent: 44,
          },
        },
        {
          id: 'text-group-headline',
          type: 'TEXT',
          name: 'Group Headline',
          x: 50,
          y: 70.5,
          width: 88,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 30,
          textStyle: {
            content: DEFAULT_GROUP_HEADLINE,
            role: 'headline',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 5.6,
            fontWeight: 700,
            color: '#FFFFFF',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
        {
          id: 'decor-group-rule',
          type: 'DECORATIVE_OVERLAY',
          name: 'Gold Accent Rule',
          x: 50,
          y: 77.5,
          width: 22,
          height: 2,
          rotation: 0,
          opacity: 0.9,
          visible: true,
          locked: false,
          zIndex: 25,
          decorativeStyle: {
            motif: 'accent-dot-rule',
            color: '#D6AE55',
            strokeWidth: 1.5,
          },
        },
        {
          id: 'text-bible-verse',
          type: 'TEXT',
          name: 'Bible Verse',
          x: 50,
          y: 86,
          width: 86,
          rotation: 0,
          opacity: 0.98,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 3.05,
            fontWeight: 400,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.44,
            shadow: true,
            highlight: {
              phrase: DEFAULT_HIGHLIGHT_PHRASE,
              color: '#D6AE55',
              fontWeight: 700,
              fontScale: 1.15,
            },
          },
        },
        {
          id: 'text-bible-ref',
          type: 'TEXT',
          name: 'Bible Reference',
          x: 50,
          y: 95,
          width: 70,
          rotation: 0,
          opacity: 0.92,
          visible: true,
          locked: false,
          zIndex: 32,
          textStyle: {
            content: DEFAULT_BIBLE_REFERENCE,
            role: 'reference',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 2.25,
            fontWeight: 700,
            color: '#D6AE55',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
      ],
    },
  },
];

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
