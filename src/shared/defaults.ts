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
  ALL: { en: 'All', am: 'ሁሉም' },
  CHURCH_LOGOS: { en: 'Church Logos', am: 'የቤተክርስቲያን ዓርማ' },
  FELLOWSHIP_LOGOS: { en: 'Fellowship Logos', am: 'የኅብረት ዓርማ' },
  CHRISTIAN_SYMBOLS: { en: 'Christian Symbols', am: 'ክርስቲያናዊ ምልክቶች' },
  DECORATIVE_ELEMENTS: { en: 'Decorative', am: 'ጌጦች' },
  ILLUSTRATIONS: { en: 'Illustrations', am: 'ሥዕሎች' },
  CAMPAIGN_GRAPHICS: { en: 'Campaign', am: 'የዘመቻ ግራፊክስ' },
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
    label: 'Fellowship Group',
    category: 'GROUP',
    url: '/src/assets/images/sample_fellowship_group_1795290354158.jpg',
    aspect: '4:3 Group',
  },
  {
    key: 'sample:landscape-gathering',
    label: 'Courtyard Gathering',
    category: 'GROUP',
    url: '/src/assets/images/sample_gathering_landscape_1795290354390.jpg',
    aspect: '16:9 Wide',
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'Selam Frame',
  appTaglineAmharic: 'የክርስቲያን ፎቶ ቅንብር መድረክ',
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
    'እንኳን ወደ ሰላም ፍሬም በደህና መጡ!\n\nፎቶዎን ይጫኑ፣ የሚወዱትን ዲዛይን ይምረጡ፣ ዓርማ ወይም ክርስቲያናዊ ምልክት ያክሉ እና የተዘጋጀውን የኅብረት ፎቶዎን በጥራት ያውርዱ።\n\nWelcome to Selam Frame. Upload your photograph, choose a Minimal Portrait design, add logos or graphics, and generate your personalized fellowship image.',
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
  // 1. Minimal Portrait (Default Single-Person)
  {
    name: 'Minimal Portrait',
    slug: 'minimal-portrait',
    description: 'Balanced individual hierarchy with headline, Deuteronomy 32:12 scripture, and gold emphasis on ብቻውን መራው.',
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
          name: 'Forest Lower Scrim',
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
          name: 'Single Headline',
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
          name: 'Gold Scripture Rule',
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
  // 2. Elegant Scripture (Single-Person)
  {
    name: 'Elegant Scripture',
    slug: 'elegant-scripture',
    description: 'Editorial serif Ethiopic headline with subtle hairline framing, Deuteronomy 32:12 scripture, and warm ivory contrast.',
    category: 'SINGLE',
    isDefault: false,
    sortOrder: 2,
    configuration: {
      schemaVersion: 1,
      category: 'SINGLE',
      orientations: ['portrait', 'landscape', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 7, right: 7, bottom: 6, left: 7 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_SINGLE_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-bottom',
          type: 'BACKGROUND_OVERLAY',
          name: 'Deep Editorial Gradient',
          x: 50,
          y: 100,
          width: 100,
          height: 46,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'bottom-up',
            color: '#0D2923',
            maxOpacity: 0.84,
            coveragePercent: 46,
          },
        },
        {
          id: 'decor-corners',
          type: 'DECORATIVE_OVERLAY',
          name: 'Minimal Corner Frame',
          x: 50,
          y: 50,
          width: 92,
          height: 92,
          rotation: 0,
          opacity: 0.65,
          visible: true,
          locked: false,
          zIndex: 15,
          decorativeStyle: {
            motif: 'minimal-corner-frame',
            color: '#D6AE55',
            strokeWidth: 1.5,
          },
        },
        {
          id: 'text-headline',
          type: 'TEXT',
          name: 'Serif Headline',
          x: 50,
          y: 70.5,
          width: 84,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 30,
          textStyle: {
            content: DEFAULT_SINGLE_HEADLINE,
            role: 'headline',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 5.5,
            fontWeight: 700,
            color: '#FFFFFF',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
        {
          id: 'decor-divider',
          type: 'DECORATIVE_OVERLAY',
          name: 'Gold Dot Divider',
          x: 50,
          y: 77.5,
          width: 24,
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
          width: 84,
          rotation: 0,
          opacity: 0.98,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 3.0,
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
          y: 94.5,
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
            fontSizePercent: 2.2,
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
  // 3. Modern Fellowship (Single-Person)
  {
    name: 'Modern Fellowship',
    slug: 'modern-fellowship',
    description: 'Clean forest-green lower band with individual headline and Deuteronomy 32:12 scripture.',
    category: 'SINGLE',
    isDefault: false,
    sortOrder: 3,
    configuration: {
      schemaVersion: 1,
      category: 'SINGLE',
      orientations: ['portrait', 'landscape', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 5, right: 6, bottom: 5, left: 6 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_SINGLE_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-bottom',
          type: 'BACKGROUND_OVERLAY',
          name: 'Campaign Bottom Band',
          x: 50,
          y: 100,
          width: 100,
          height: 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'band-bottom',
            color: '#123B32',
            maxOpacity: 0.9,
            coveragePercent: 32,
          },
        },
        {
          id: 'decor-rule-left',
          type: 'DECORATIVE_OVERLAY',
          name: 'Top Gold Hairline',
          x: 50,
          y: 68,
          width: 100,
          height: 1.5,
          rotation: 0,
          opacity: 0.85,
          visible: true,
          locked: false,
          zIndex: 20,
          decorativeStyle: {
            motif: 'hairline-divider',
            color: '#D6AE55',
            strokeWidth: 2,
          },
        },
        {
          id: 'text-headline',
          type: 'TEXT',
          name: 'Campaign Headline',
          x: 50,
          y: 74.5,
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
            fontSizePercent: 5.4,
            fontWeight: 700,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: false,
          },
        },
        {
          id: 'text-bible-verse',
          type: 'TEXT',
          name: 'Bible Verse',
          x: 50,
          y: 85,
          width: 88,
          rotation: 0,
          opacity: 0.96,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 2.95,
            fontWeight: 400,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.38,
            shadow: false,
            highlight: {
              phrase: DEFAULT_HIGHLIGHT_PHRASE,
              color: '#D6AE55',
              fontWeight: 700,
              fontScale: 1.15,
              underlineColor: '#D6AE55',
            },
          },
        },
        {
          id: 'text-bible-ref',
          type: 'TEXT',
          name: 'Bible Reference',
          x: 50,
          y: 94,
          width: 66,
          rotation: 0,
          opacity: 0.9,
          visible: true,
          locked: false,
          zIndex: 32,
          textStyle: {
            content: DEFAULT_BIBLE_REFERENCE,
            role: 'reference',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 2.2,
            fontWeight: 700,
            color: '#D6AE55',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: false,
          },
        },
      ],
    },
  },
  // 4. Minimal Group (Default Group Photograph)
  {
    name: 'Minimal Group',
    slug: 'minimal-group',
    description: 'Balanced group hierarchy with headline, Deuteronomy 32:12 scripture, and gold emphasis on ብቻውን መራው.',
    category: 'GROUP',
    isDefault: true,
    sortOrder: 4,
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
          name: 'Forest Lower Scrim',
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
          name: 'Gold Scripture Rule',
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
  // 5. Elegant Scripture Group
  {
    name: 'Elegant Scripture Group',
    slug: 'elegant-scripture-group',
    description: 'Editorial serif treatment framed with subtle golden corner accents and elevated scripture emphasis.',
    category: 'GROUP',
    isDefault: false,
    sortOrder: 5,
    configuration: {
      schemaVersion: 1,
      category: 'GROUP',
      orientations: ['landscape', 'portrait', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 7, right: 7, bottom: 6, left: 7 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_GROUP_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-group-editorial',
          type: 'BACKGROUND_OVERLAY',
          name: 'Editorial Scrim',
          x: 50,
          y: 100,
          width: 100,
          height: 46,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'bottom-up',
            color: '#123B32',
            maxOpacity: 0.88,
            coveragePercent: 46,
          },
        },
        {
          id: 'decor-group-corners',
          type: 'DECORATIVE_OVERLAY',
          name: 'Gold Corner Accents',
          x: 50,
          y: 50,
          width: 93,
          height: 92,
          rotation: 0,
          opacity: 0.6,
          visible: true,
          locked: false,
          zIndex: 15,
          decorativeStyle: {
            motif: 'minimal-corner-frame',
            color: '#D6AE55',
            strokeWidth: 1.4,
          },
        },
        {
          id: 'text-group-headline',
          type: 'TEXT',
          name: 'Group Headline',
          x: 50,
          y: 73,
          width: 86,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 30,
          textStyle: {
            content: DEFAULT_GROUP_HEADLINE,
            role: 'headline',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 5.6,
            fontWeight: 700,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: true,
          },
        },
        {
          id: 'text-bible-verse',
          type: 'TEXT',
          name: 'Bible Verse',
          x: 50,
          y: 85.5,
          width: 84,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 3.15,
            fontWeight: 400,
            color: '#FFFFFF',
            alignment: 'center',
            lineHeight: 1.44,
            shadow: true,
            highlight: {
              phrase: DEFAULT_HIGHLIGHT_PHRASE,
              color: '#D6AE55',
              fontWeight: 700,
              fontScale: 1.16,
              backgroundColor: '#123B32',
            },
          },
        },
        {
          id: 'text-bible-ref',
          type: 'TEXT',
          name: 'Bible Reference',
          x: 50,
          y: 94,
          width: 66,
          rotation: 0,
          opacity: 0.94,
          visible: true,
          locked: false,
          zIndex: 32,
          textStyle: {
            content: DEFAULT_BIBLE_REFERENCE,
            role: 'reference',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 2.35,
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
  // 6. Fellowship Campaign (Group)
  {
    name: 'Fellowship Campaign',
    slug: 'fellowship-campaign',
    description: 'Clean forest-green lower band built for church fellowship campaigns and wide group gatherings.',
    category: 'GROUP',
    isDefault: false,
    sortOrder: 6,
    configuration: {
      schemaVersion: 1,
      category: 'GROUP',
      orientations: ['landscape', 'portrait', 'square'],
      palette: DEFAULT_PALETTE,
      safeArea: { top: 5, right: 6, bottom: 5, left: 6 },
      showBibleVerse: true,
      defaultHeadline: DEFAULT_GROUP_HEADLINE,
      defaultVerse: DEFAULT_BIBLE_VERSE,
      defaultReference: DEFAULT_BIBLE_REFERENCE,
      layers: [
        {
          id: 'scrim-campaign-band',
          type: 'BACKGROUND_OVERLAY',
          name: 'Campaign Bottom Band',
          x: 50,
          y: 100,
          width: 100,
          height: 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 10,
          scrimStyle: {
            gradientDirection: 'band-bottom',
            color: '#123B32',
            maxOpacity: 0.9,
            coveragePercent: 32,
          },
        },
        {
          id: 'decor-campaign-hairline',
          type: 'DECORATIVE_OVERLAY',
          name: 'Top Gold Hairline',
          x: 50,
          y: 68,
          width: 100,
          height: 1.5,
          rotation: 0,
          opacity: 0.85,
          visible: true,
          locked: false,
          zIndex: 20,
          decorativeStyle: {
            motif: 'hairline-divider',
            color: '#D6AE55',
            strokeWidth: 2,
          },
        },
        {
          id: 'text-group-headline',
          type: 'TEXT',
          name: 'Campaign Headline',
          x: 50,
          y: 74.5,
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
            fontSizePercent: 5.4,
            fontWeight: 700,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: false,
          },
        },
        {
          id: 'text-bible-verse',
          type: 'TEXT',
          name: 'Bible Verse',
          x: 50,
          y: 85,
          width: 88,
          rotation: 0,
          opacity: 0.96,
          visible: true,
          locked: false,
          zIndex: 31,
          textStyle: {
            content: DEFAULT_BIBLE_VERSE,
            role: 'verse',
            fontFamily: 'Noto Serif Ethiopic',
            fontSizePercent: 2.95,
            fontWeight: 400,
            color: '#F7F3E8',
            alignment: 'center',
            lineHeight: 1.38,
            shadow: false,
            highlight: {
              phrase: DEFAULT_HIGHLIGHT_PHRASE,
              color: '#D6AE55',
              fontWeight: 700,
              fontScale: 1.15,
              underlineColor: '#D6AE55',
            },
          },
        },
        {
          id: 'text-bible-ref',
          type: 'TEXT',
          name: 'Bible Reference',
          x: 50,
          y: 94,
          width: 66,
          rotation: 0,
          opacity: 0.9,
          visible: true,
          locked: false,
          zIndex: 32,
          textStyle: {
            content: DEFAULT_BIBLE_REFERENCE,
            role: 'reference',
            fontFamily: 'Noto Sans Ethiopic',
            fontSizePercent: 2.2,
            fontWeight: 700,
            color: '#D6AE55',
            alignment: 'center',
            lineHeight: 1.2,
            shadow: false,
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

export const DEFAULT_SVG_ASSETS: SeedSvgAsset[] = [
  {
    slug: 'lalibela-cross-gold',
    name: 'Lalibela Cross (Gold)',
    description: 'Traditional Ethiopian ornate Lalibela cross silhouette in warm gold.',
    category: 'CHRISTIAN_SYMBOLS',
    isFeatured: true,
    sortOrder: 1,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <g stroke="#D6AE55" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 22V234M22 128H234"/>
    <path d="M104 44H152M104 212H152M44 104V152M212 104V152"/>
    <rect x="92" y="92" width="72" height="72" rx="6" fill="#D6AE55" fill-opacity="0.14"/>
    <path d="M128 60L148 92H108L128 60ZM128 196L148 164H108L128 196ZM60 128L92 108V148L60 128ZM196 128L164 108V148L196 128Z" fill="#D6AE55"/>
    <circle cx="128" cy="128" r="14" fill="#F7F3E8" stroke="#D6AE55" stroke-width="6"/>
  </g>
</svg>`,
  },
  {
    slug: 'axum-cross-ivory',
    name: 'Axum Cross (Ivory)',
    description: 'Minimalist Ethiopian Axum cross emblem with balanced geometric arms.',
    category: 'CHRISTIAN_SYMBOLS',
    isFeatured: true,
    sortOrder: 2,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <g stroke="#F7F3E8" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 28V228M28 128H228"/>
    <circle cx="128" cy="28" r="10" fill="#D6AE55" stroke="none"/>
    <circle cx="128" cy="228" r="10" fill="#D6AE55" stroke="none"/>
    <circle cx="28" cy="128" r="10" fill="#D6AE55" stroke="none"/>
    <circle cx="228" cy="128" r="10" fill="#D6AE55" stroke="none"/>
    <polygon points="128,74 182,128 128,182 74,128" fill="#123B32" fill-opacity="0.72" stroke="#D6AE55" stroke-width="7"/>
    <path d="M128 96V160M96 128H160" stroke="#F7F3E8" stroke-width="7"/>
  </g>
</svg>`,
  },
  {
    slug: 'minimal-latin-cross',
    name: 'Minimalist Cross',
    description: 'Clean, restrained Christian cross with crisp proportions.',
    category: 'CHRISTIAN_SYMBOLS',
    isFeatured: true,
    sortOrder: 3,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <rect x="116" y="24" width="24" height="208" rx="4" fill="#F7F3E8"/>
  <rect x="52" y="76" width="152" height="24" rx="4" fill="#F7F3E8"/>
  <rect x="122" y="34" width="12" height="188" rx="2" fill="#D6AE55" fill-opacity="0.45"/>
</svg>`,
  },
  {
    slug: 'fellowship-emblem-seal',
    name: 'Fellowship Emblem',
    description: 'Circular Ethiopian Christian fellowship crest in deep forest green and gold.',
    category: 'FELLOWSHIP_LOGOS',
    isFeatured: true,
    sortOrder: 4,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <circle cx="128" cy="128" r="112" fill="#123B32" fill-opacity="0.92" stroke="#D6AE55" stroke-width="7"/>
  <circle cx="128" cy="128" r="96" stroke="#F7F3E8" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="6 6"/>
  <path d="M128 62V194M78 112H178" stroke="#D6AE55" stroke-width="11" stroke-linecap="round"/>
  <path d="M90 176C106 164 150 164 166 176" stroke="#F7F3E8" stroke-width="5" stroke-linecap="round"/>
  <circle cx="128" cy="112" r="10" fill="#F7F3E8"/>
</svg>`,
  },
  {
    slug: 'church-heritage-crest',
    name: 'Church Heritage Crest',
    description: 'Shield-shaped church emblem with subtle cross and olive motif.',
    category: 'CHURCH_LOGOS',
    isFeatured: true,
    sortOrder: 5,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <path d="M128 20L212 52V126C212 180 176 216 128 236C80 216 44 180 44 126V52L128 20Z" fill="#123B32" fill-opacity="0.9" stroke="#D6AE55" stroke-width="8"/>
  <path d="M128 38L196 64V124C196 168 168 198 128 216C88 198 60 168 60 124V64L128 38Z" stroke="#F7F3E8" stroke-opacity="0.4" stroke-width="2"/>
  <path d="M128 70V178M88 110H168" stroke="#F7F3E8" stroke-width="12" stroke-linecap="round"/>
  <circle cx="128" cy="110" r="12" fill="#D6AE55"/>
</svg>`,
  },
  {
    slug: 'youth-fellowship-mark',
    name: 'Youth Fellowship Mark',
    description: 'Modern monogram badge for youth and university Christian fellowships.',
    category: 'FELLOWSHIP_LOGOS',
    isFeatured: false,
    sortOrder: 6,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <rect x="24" y="24" width="208" height="208" rx="44" fill="#123B32" fill-opacity="0.88" stroke="#D6AE55" stroke-width="7"/>
  <path d="M72 178C72 140 97 116 128 116C159 116 184 140 184 178" stroke="#F7F3E8" stroke-width="8" stroke-linecap="round"/>
  <path d="M128 56V154M96 88H160" stroke="#D6AE55" stroke-width="10" stroke-linecap="round"/>
  <circle cx="88" cy="156" r="10" fill="#D6AE55"/>
  <circle cx="168" cy="156" r="10" fill="#D6AE55"/>
</svg>`,
  },
  {
    slug: 'peace-dove-gold',
    name: 'Dove of Peace',
    description: 'Graceful minimalist dove in flight carrying an olive sprig.',
    category: 'ILLUSTRATIONS',
    isFeatured: true,
    sortOrder: 7,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <path d="M40 166C78 164 114 146 138 118C118 94 110 62 122 36C146 58 164 84 172 108C190 98 208 98 224 108C210 120 198 134 190 152C176 184 140 202 96 198C76 196 56 184 40 166Z" fill="#F7F3E8" fill-opacity="0.94" stroke="#D6AE55" stroke-width="6" stroke-linejoin="round"/>
  <path d="M178 116C198 112 216 116 232 126" stroke="#D6AE55" stroke-width="5" stroke-linecap="round"/>
  <circle cx="182" cy="116" r="4" fill="#123B32"/>
  <path d="M204 128C210 136 220 140 230 138" stroke="#D6AE55" stroke-width="4" stroke-linecap="round"/>
</svg>`,
  },
  {
    slug: 'open-scripture-book',
    name: 'Open Scripture',
    description: 'Minimal line-art open Bible with subtle cross light rays.',
    category: 'ILLUSTRATIONS',
    isFeatured: false,
    sortOrder: 8,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <path d="M128 84C104 68 64 66 34 78V194C64 182 104 184 128 200C152 184 192 182 222 194V78C192 66 152 68 128 84Z" fill="#123B32" fill-opacity="0.82" stroke="#F7F3E8" stroke-width="7" stroke-linejoin="round"/>
  <path d="M128 84V200" stroke="#D6AE55" stroke-width="6"/>
  <path d="M128 24V58M112 40H144" stroke="#D6AE55" stroke-width="6" stroke-linecap="round"/>
  <path d="M56 108H106M56 132H106M150 108H200M150 132H200" stroke="#F7F3E8" stroke-opacity="0.65" stroke-width="4" stroke-linecap="round"/>
</svg>`,
  },
  {
    slug: 'tibeb-gold-ornament',
    name: 'Ethiopian Tibeb Accent',
    description: 'Subtle horizontal woven Ethiopian tibeb geometric border motif in warm gold.',
    category: 'DECORATIVE_ELEMENTS',
    isFeatured: true,
    sortOrder: 9,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 96" width="384" height="96" fill="none">
  <path d="M16 48H368" stroke="#D6AE55" stroke-width="3" stroke-opacity="0.7"/>
  <g fill="#D6AE55">
    <polygon points="192,16 220,48 192,80 164,48"/>
    <polygon points="128,28 148,48 128,68 108,48" fill-opacity="0.85"/>
    <polygon points="256,28 276,48 256,68 236,48" fill-opacity="0.85"/>
    <polygon points="74,36 86,48 74,60 62,48" fill-opacity="0.7"/>
    <polygon points="310,36 322,48 310,60 298,48" fill-opacity="0.7"/>
  </g>
  <polygon points="192,28 208,48 192,68 176,48" fill="#123B32"/>
  <circle cx="192" cy="48" r="6" fill="#F7F3E8"/>
</svg>`,
  },
  {
    slug: 'olive-wreath-divider',
    name: 'Olive Branch Divider',
    description: 'Delicate symmetric olive sprig ornament for scripture headers.',
    category: 'DECORATIVE_ELEMENTS',
    isFeatured: false,
    sortOrder: 10,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 96" width="384" height="96" fill="none">
  <path d="M36 52C92 52 132 48 168 48M348 52C292 52 252 48 216 48" stroke="#D6AE55" stroke-width="4" stroke-linecap="round"/>
  <path d="M192 22V74M172 48H212" stroke="#F7F3E8" stroke-width="5" stroke-linecap="round"/>
  <ellipse cx="122" cy="34" rx="16" ry="7" transform="rotate(-22 122 34)" fill="#D6AE55"/>
  <ellipse cx="86" cy="40" rx="14" ry="6" transform="rotate(-18 86 40)" fill="#D6AE55" fill-opacity="0.8"/>
  <ellipse cx="262" cy="34" rx="16" ry="7" transform="rotate(22 262 34)" fill="#D6AE55"/>
  <ellipse cx="298" cy="40" rx="14" ry="6" transform="rotate(18 298 40)" fill="#D6AE55" fill-opacity="0.8"/>
</svg>`,
  },
  {
    slug: 'church-choir-seal',
    name: 'Choir & Worship Seal',
    description: 'Church worship emblem featuring a stylized Ethiopian begena harp and cross.',
    category: 'CHURCH_LOGOS',
    isFeatured: false,
    sortOrder: 11,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <circle cx="128" cy="128" r="108" fill="#123B32" fill-opacity="0.9" stroke="#D6AE55" stroke-width="6"/>
  <path d="M78 72H178M88 72L96 176H160L168 72" stroke="#F7F3E8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M110 72V176M128 72V176M146 72V176" stroke="#D6AE55" stroke-width="4"/>
  <rect x="84" y="160" width="88" height="28" rx="6" fill="#D6AE55"/>
</svg>`,
  },
  {
    slug: 'campaign-participation-stamp',
    name: 'Campaign Gold Crest',
    description: 'Minimalist diamond participation badge designed for fellowship campaigns.',
    category: 'CAMPAIGN_GRAPHICS',
    isFeatured: true,
    sortOrder: 12,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">
  <polygon points="128,18 238,128 128,238 18,128" fill="#123B32" fill-opacity="0.88" stroke="#D6AE55" stroke-width="7"/>
  <polygon points="128,38 218,128 128,218 38,128" stroke="#F7F3E8" stroke-opacity="0.5" stroke-width="2"/>
  <path d="M128 74V182M86 116H170" stroke="#D6AE55" stroke-width="11" stroke-linecap="round"/>
  <circle cx="128" cy="116" r="10" fill="#F7F3E8"/>
</svg>`,
  },
];
