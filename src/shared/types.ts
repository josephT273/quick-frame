export type PhotoCategory = 'SINGLE' | 'GROUP';

export type AssetCategory =
  | 'FRAMES'
  | 'CHURCH_LOGOS'
  | 'FELLOWSHIP_LOGOS'
  | 'CHRISTIAN_SYMBOLS'
  | 'DECORATIVE_ELEMENTS'
  | 'ILLUSTRATIONS'
  | 'CAMPAIGN_GRAPHICS';

export type LayerType =
  | 'ORIGINAL_PHOTO'
  | 'IMAGE_ASSET'
  | 'SVG_GRAPHIC'
  | 'TEXT'
  | 'DECORATIVE_OVERLAY'
  | 'BACKGROUND_OVERLAY';

export type TextRole = 'headline' | 'verse' | 'reference' | 'custom';

export type EthiopicFontFamily = 'Noto Sans Ethiopic' | 'Noto Serif Ethiopic';

export type TextAlignment = 'left' | 'center' | 'right';

export type OutputFormat = 'png' | 'jpeg';

export type LayerFit = 'width';

export type LayerAnchor = 'top' | 'center' | 'bottom';

export type UserRole = 'USER' | 'ADMIN';

export type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface TextHighlightConfig {
  phrase: string;
  color: string;
  fontWeight: number;
  fontScale: number; // e.g. 1.12
  backgroundColor?: string;
  underlineColor?: string;
}

export interface TextStyleConfig {
  content: string;
  role: TextRole;
  fontFamily: EthiopicFontFamily;
  fontSizePercent: number; // percentage of min(width, height) e.g. 5.5
  fontWeight: 400 | 700;
  color: string;
  alignment: TextAlignment;
  lineHeight: number;
  letterSpacing?: number;
  shadow?: boolean;
  highlight?: TextHighlightConfig;
}

export interface ScrimStyleConfig {
  gradientDirection: 'bottom-up' | 'top-down' | 'vignette' | 'band-bottom';
  color: string;
  maxOpacity: number;
  coveragePercent: number;
}

export interface DecorativeStyleConfig {
  motif: 'hairline-divider' | 'gold-rule' | 'minimal-corner-frame' | 'accent-dot-rule';
  color: string;
  strokeWidth?: number;
}

export interface CompositionLayer {
  id: string;
  type: LayerType;
  name: string;
  assetId?: number;
  source?: string; // URL or storage key for graphic overlays
  x: number; // 0-100 percent (center anchor for graphics & centered text)
  y: number; // 0-100 percent
  width: number; // 0-100 percent of canvas width
  height?: number; // optional percent of canvas height (graphics preserve natural aspect ratio)
  rotation: number; // degrees (-180..180)
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
  zIndex: number;
  fit?: LayerFit; // 'width': scale graphic to full canvas width (frame overlays)
  anchor?: LayerAnchor; // vertical anchor for fitted graphics (default: center)
  textStyle?: TextStyleConfig;
  scrimStyle?: ScrimStyleConfig;
  decorativeStyle?: DecorativeStyleConfig;
}

export interface SafeAreaConfig {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TemplatePalette {
  primary: string;
  accent: string;
  ivory: string;
  white: string;
  charcoal: string;
}

export interface TemplateConfiguration {
  schemaVersion: number;
  category: PhotoCategory;
  orientations: Array<'portrait' | 'landscape' | 'square'>;
  palette: TemplatePalette;
  safeArea: SafeAreaConfig;
  showBibleVerse: boolean;
  defaultHeadline: string;
  defaultVerse?: string;
  defaultReference?: string;
  layers: CompositionLayer[];
}

export interface TemplateRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  category: PhotoCategory;
  previewImageKey: string | null;
  configuration: TemplateConfiguration;
  version: number;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssetRecord {
  id: number;
  name: string;
  description: string;
  category: AssetCategory;
  storageKey: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  fileSize: number;
  isFeatured: boolean;
  isActive: boolean;
  isPublic: boolean;
  ownerUserId: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface GenerationJobRecord {
  id: number;
  userId: number | null;
  templateId: number | null;
  templateName?: string;
  category: PhotoCategory;
  status: JobStatus;
  originalImageKey: string;
  generatedImageKey: string | null;
  originalWidth: number;
  originalHeight: number;
  outputFormat: OutputFormat;
  errorMessage: string | null;
  downloadUrl?: string | null;
  previewUrl?: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AppSettings {
  appName: string;
  appTaglineAmharic: string;
  brandColors: TemplatePalette;
  defaultSingleHeadline: string;
  defaultGroupHeadline: string;
  defaultBibleVerse: string;
  defaultBibleReference: string;
  defaultHighlightPhrase: string;
  maxUploadMb: number;
  allowedExportFormats: OutputFormat[];
  retentionHours: number;
  dailyGenerationLimit: number;
  	telegramWelcomeMessage: string;
	maintenanceMode: boolean;
	activePublishingTemplateId?: number | null;
}

export interface AuthUser {
  id: number;
  uid: string;
  telegramUserId: string | null;
  email: string | null;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  status: string;
  authSource: 'telegram' | 'neon';
}

export interface UploadedPhotoInfo {
  storageKey: string;
  previewUrl: string;
  width: number;
  height: number;
  format: string;
  fileSize: number;
  exifCorrected: boolean;
  isSample?: boolean;
  label?: string;
}

export interface AdminStats {
  totalUsers: number;
  totalGenerations: number;
  singleGenerations: number;
  groupGenerations: number;
  failedJobs: number;
  topTemplates: Array<{ templateId: number | null; name: string; count: number }>;
  topAssets: Array<{ assetId: number; name: string; count: number }>;
  recentJobs: GenerationJobRecord[];
}
