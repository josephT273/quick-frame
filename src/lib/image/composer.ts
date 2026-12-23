import path from 'node:path';
import fs from 'node:fs';
import sharp, { type OverlayOptions } from 'sharp';
import { Resvg } from '@resvg/resvg-js';
import type {
  CompositionLayer,
  OutputFormat,
  TextHighlightConfig,
  TextStyleConfig,
} from '../../shared/types.ts';

const FONT_DIR = path.resolve(process.cwd(), 'public', 'fonts');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

/**
 * Loads a bundled overlay graphic (for example `/template.png`) from the
 * public directory. Only paths inside `public/` are allowed.
 */
export async function loadPublicOverlaySource(
  source: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (!source.startsWith('/')) return null;
  const cleanPath = source.split('?')[0].split('#')[0];
  const fullPath = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (fullPath !== PUBLIC_DIR && !fullPath.startsWith(PUBLIC_DIR + path.sep)) {
    return null;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
  };
  const mimeType = mimeTypes[ext];
  if (!mimeType) return null;
  try {
    const buffer = await fs.promises.readFile(fullPath);
    return { buffer, mimeType };
  } catch {
    return null;
  }
}

function getBundledFontFiles(): string[] {
  const candidates = [
    'NotoSansEthiopic-Regular.ttf',
    'NotoSansEthiopic-Bold.ttf',
    'NotoSerifEthiopic-Regular.ttf',
    'NotoSerifEthiopic-Bold.ttf',
    'NotoSans-Regular.ttf',
    'NotoSans-Bold.ttf',
  ];
  const existing: string[] = [];
  for (const name of candidates) {
    const full = path.join(FONT_DIR, name);
    if (fs.existsSync(full)) {
      existing.push(full);
    }
  }
  return existing;
}

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface TextRun {
  text: string;
  highlighted: boolean;
}

/**
 * Splits a single line of text into normal vs. highlighted runs (e.g. "ብቻውን መራው").
 */
export function splitTextIntoRuns(text: string, phrase?: string): TextRun[] {
  if (!phrase || !phrase.trim()) {
    return [{ text, highlighted: false }];
  }
  const idx = text.indexOf(phrase);
  if (idx === -1) {
    return [{ text, highlighted: false }];
  }
  const runs: TextRun[] = [];
  if (idx > 0) {
    runs.push({ text: text.slice(0, idx), highlighted: false });
  }
  runs.push({ text: phrase, highlighted: true });
  const rest = text.slice(idx + phrase.length);
  if (rest.length > 0) {
    runs.push(...splitTextIntoRuns(rest, phrase));
  }
  return runs;
}

/**
 * Wraps Amharic / Latin text cleanly to fit within maxWidthPx without breaking words
 * or splitting the highlighted phrase mid-phrase whenever possible.
 */
export function wrapMultilineText(
  content: string,
  maxWidthPx: number,
  fontSizePx: number,
  highlightPhrase?: string
): string[] {
  const paragraphs = content.split(/\r?\n/);
  // Ethiopic characters average ~0.72em width; keep a conservative 0.78em factor for safe wrapping
  const avgCharPx = Math.max(fontSizePx * 0.76, 6);
  const maxChars = Math.max(8, Math.floor(maxWidthPx / avgCharPx));

  const result: string[] = [];
  const placeholder = '\uE000HIGHLIGHT\uE001';

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }

    // Keep the highlight phrase atomic so it stays visually coherent on one line when feasible
    const working =
      highlightPhrase && highlightPhrase.trim() && trimmed.includes(highlightPhrase)
        ? trimmed.split(highlightPhrase).join(placeholder)
        : trimmed;

    const tokens = working.split(/\s+/);
    let currentLine = '';

    for (const rawToken of tokens) {
      const token = rawToken.split(placeholder).join(highlightPhrase ?? '');
      if (!currentLine) {
        currentLine = token;
      } else if (currentLine.length + 1 + token.length <= maxChars) {
        currentLine = `${currentLine} ${token}`;
      } else {
        result.push(currentLine);
        currentLine = token;
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

function buildScrimSvg(layer: CompositionLayer, width: number, height: number): string {
  const style = layer.scrimStyle;
  if (!style || !layer.visible || layer.opacity <= 0) return '';

  const gradId = `scrim_${layer.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const effectiveOpacity = Math.max(0, Math.min(1, style.maxOpacity * layer.opacity));
  const coverage = Math.max(10, Math.min(100, style.coveragePercent));

  if (style.gradientDirection === 'band-bottom') {
    const bandHeight = Math.round((height * coverage) / 100);
    const bandTop = height - bandHeight;
    return `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${escapeXml(style.color)}" stop-opacity="${(effectiveOpacity * 0.92).toFixed(3)}" />
          <stop offset="100%" stop-color="${escapeXml(style.color)}" stop-opacity="${effectiveOpacity.toFixed(3)}" />
        </linearGradient>
      </defs>
      <rect x="0" y="${bandTop}" width="${width}" height="${bandHeight}" fill="url(#${gradId})" />
    `;
  }

  if (style.gradientDirection === 'top-down') {
    const h = Math.round((height * coverage) / 100);
    return `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${escapeXml(style.color)}" stop-opacity="${effectiveOpacity.toFixed(3)}" />
          <stop offset="60%" stop-color="${escapeXml(style.color)}" stop-opacity="${(effectiveOpacity * 0.45).toFixed(3)}" />
          <stop offset="100%" stop-color="${escapeXml(style.color)}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${width}" height="${h}" fill="url(#${gradId})" />
    `;
  }

  if (style.gradientDirection === 'vignette') {
    return `
      <defs>
        <radialGradient id="${gradId}" cx="50%" cy="50%" r="72%">
          <stop offset="48%" stop-color="${escapeXml(style.color)}" stop-opacity="0" />
          <stop offset="100%" stop-color="${escapeXml(style.color)}" stop-opacity="${effectiveOpacity.toFixed(3)}" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#${gradId})" />
    `;
  }

  // Default: bottom-up gentle portrait scrim
  const h = Math.round((height * coverage) / 100);
  const top = height - h;
  return `
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${escapeXml(style.color)}" stop-opacity="0" />
        <stop offset="42%" stop-color="${escapeXml(style.color)}" stop-opacity="${(effectiveOpacity * 0.48).toFixed(3)}" />
        <stop offset="100%" stop-color="${escapeXml(style.color)}" stop-opacity="${effectiveOpacity.toFixed(3)}" />
      </linearGradient>
    </defs>
    <rect x="0" y="${top}" width="${width}" height="${h}" fill="url(#${gradId})" />
  `;
}

function buildDecorativeSvg(layer: CompositionLayer, width: number, height: number): string {
  const style = layer.decorativeStyle;
  if (!style || !layer.visible || layer.opacity <= 0) return '';

  const minDim = Math.min(width, height);
  const cx = (layer.x / 100) * width;
  const cy = (layer.y / 100) * height;
  const w = (layer.width / 100) * width;
  const h = ((layer.height ?? 10) / 100) * height;
  const strokeW = Math.max(1.5, ((style.strokeWidth ?? 2) / 1000) * minDim);
  const color = escapeXml(style.color);

  let body = '';
  if (style.motif === 'minimal-corner-frame') {
    const left = cx - w / 2;
    const right = cx + w / 2;
    const top = cy - h / 2;
    const bottom = cy + h / 2;
    const arm = Math.round(minDim * 0.045);
    body = `
      <path d="M ${left} ${top + arm} L ${left} ${top} L ${left + arm} ${top}" stroke="${color}" stroke-width="${strokeW}" fill="none" />
      <path d="M ${right - arm} ${top} L ${right} ${top} L ${right} ${top + arm}" stroke="${color}" stroke-width="${strokeW}" fill="none" />
      <path d="M ${left} ${bottom - arm} L ${left} ${bottom} L ${left + arm} ${bottom}" stroke="${color}" stroke-width="${strokeW}" fill="none" />
      <path d="M ${right - arm} ${bottom} L ${right} ${bottom} L ${right} ${bottom - arm}" stroke="${color}" stroke-width="${strokeW}" fill="none" />
    `;
  } else if (style.motif === 'accent-dot-rule') {
    const left = cx - w / 2;
    const right = cx + w / 2;
    const gap = Math.max(10, minDim * 0.02);
    const dotR = Math.max(3, strokeW * 1.4);
    body = `
      <line x1="${left}" y1="${cy}" x2="${cx - gap}" y2="${cy}" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" />
      <polygon points="${cx},${cy - dotR} ${cx + dotR},${cy} ${cx},${cy + dotR} ${cx - dotR},${cy}" fill="${color}" />
      <line x1="${cx + gap}" y1="${cy}" x2="${right}" y2="${cy}" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" />
    `;
  } else {
    // 'gold-rule' or 'hairline-divider'
    const left = cx - w / 2;
    const right = cx + w / 2;
    body = `<line x1="${left}" y1="${cy}" x2="${right}" y2="${cy}" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" />`;
  }

  const transform = layer.rotation ? ` transform="rotate(${layer.rotation} ${cx} ${cy})"` : '';
  return `<g opacity="${layer.opacity.toFixed(3)}"${transform}>${body}</g>`;
}

function buildTextSvg(layer: CompositionLayer, width: number, height: number): string {
  const style: TextStyleConfig | undefined = layer.textStyle;
  if (!style || !layer.visible || layer.opacity <= 0 || !style.content.trim()) return '';

  const minDim = Math.min(width, height);
  const fontSizePx = Math.max(14, (style.fontSizePercent / 100) * minDim);
  const lineHeightPx = fontSizePx * style.lineHeight;
  const maxWidthPx = Math.max(80, (layer.width / 100) * width);

  const highlight: TextHighlightConfig | undefined = style.highlight;
  const lines = wrapMultilineText(style.content, maxWidthPx, fontSizePx, highlight?.phrase);

  const cx = (layer.x / 100) * width;
  const cy = (layer.y / 100) * height;
  const totalBlockHeight = lines.length * lineHeightPx;
  const startY = cy - totalBlockHeight / 2 + fontSizePx * 0.82;

  let textAnchor: 'start' | 'middle' | 'end' = 'middle';
  let anchorX = cx;
  if (style.alignment === 'left') {
    textAnchor = 'start';
    anchorX = cx - maxWidthPx / 2;
  } else if (style.alignment === 'right') {
    textAnchor = 'end';
    anchorX = cx + maxWidthPx / 2;
  }

  const fontStack = `'${style.fontFamily}', 'Noto Sans Ethiopic', 'Noto Sans', sans-serif`;
  const shadowColor = 'rgba(0,0,0,0.58)';
  const shadowOffset = Math.max(1.5, fontSizePx * 0.045);

  const renderTextElements = (isShadowPass: boolean): string => {
    return lines
      .map((line, lineIdx) => {
        const yPos = startY + lineIdx * lineHeightPx + (isShadowPass ? shadowOffset : 0);
        const xPos = anchorX + (isShadowPass ? shadowOffset * 0.5 : 0);
        const runs = splitTextIntoRuns(line, highlight?.phrase);

        const spans = runs
          .map((run) => {
            if (run.highlighted && highlight) {
              const hSize = Math.round(fontSizePx * highlight.fontScale);
              const hFill = isShadowPass ? shadowColor : escapeXml(highlight.color);
              const decoration =
                !isShadowPass && highlight.underlineColor ? ' text-decoration="underline"' : '';
              return `<tspan font-size="${hSize}" font-weight="${highlight.fontWeight}" fill="${hFill}"${decoration}>${escapeXml(run.text)}</tspan>`;
            }
            const fill = isShadowPass ? shadowColor : escapeXml(style.color);
            return `<tspan fill="${fill}">${escapeXml(run.text)}</tspan>`;
          })
          .join('');

        return `<text x="${xPos.toFixed(1)}" y="${yPos.toFixed(1)}" text-anchor="${textAnchor}" font-family="${fontStack}" font-size="${fontSizePx.toFixed(1)}" font-weight="${style.fontWeight}">${spans}</text>`;
      })
      .join('');
  };

  const transform = layer.rotation ? ` transform="rotate(${layer.rotation} ${cx} ${cy})"` : '';
  const shadowSvg = style.shadow ? `<g opacity="0.72">${renderTextElements(true)}</g>` : '';
  const mainSvg = renderTextElements(false);

  return `<g opacity="${layer.opacity.toFixed(3)}"${transform}>${shadowSvg}${mainSvg}</g>`;
}

/**
 * Generates the deterministic full-canvas vector SVG overlay for scrims,
 * decorative motifs, and Amharic/Ethiopic typography.
 */
export function buildVectorOverlaySvg(
  layers: CompositionLayer[],
  width: number,
  height: number
): string {
  const ordered = [...layers]
    .filter((l) => l.visible && l.type !== 'ORIGINAL_PHOTO')
    .sort((a, b) => a.zIndex - b.zIndex);

  const fragments: string[] = [];
  for (const layer of ordered) {
    if (layer.type === 'BACKGROUND_OVERLAY') {
      fragments.push(buildScrimSvg(layer, width, height));
    } else if (layer.type === 'DECORATIVE_OVERLAY') {
      fragments.push(buildDecorativeSvg(layer, width, height));
    } else if (layer.type === 'TEXT') {
      fragments.push(buildTextSvg(layer, width, height));
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${fragments.join('\n')}</svg>`;
}

export async function renderSvgToPngBuffer(svgString: string, width: number): Promise<Buffer> {
  const fontFiles = getBundledFontFiles();
  const resvg = new Resvg(svgString, {
    fitTo: {
      mode: 'width',
      value: width,
    },
    font: {
      fontFiles,
      loadSystemFonts: false,
      defaultFontFamily: 'Noto Sans Ethiopic',
    },
    background: 'rgba(0, 0, 0, 0)',
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

/**
 * Applies opacity to an RGBA PNG buffer without losing transparent background pixels.
 */
async function applyAlphaOpacity(pngBuffer: Buffer, opacity: number): Promise<Buffer> {
  if (opacity >= 0.995) return pngBuffer;
  const clamped = Math.max(0, Math.min(1, opacity));
  const { data, info } = await sharp(pngBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.from(data);
  for (let i = 3; i < out.length; i += 4) {
    out[i] = Math.round(out[i] * clamped);
  }
  return sharp(out, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

/**
 * Crops an overlay image cleanly if its positioned bounding box extends beyond
 * canvas edges, preventing Sharp composite boundary errors.
 */
async function prepareOverlayForCanvas(
  overlayPng: Buffer,
  centerX: number,
  centerY: number,
  canvasWidth: number,
  canvasHeight: number
): Promise<{ input: Buffer; left: number; top: number } | null> {
  const meta = await sharp(overlayPng).metadata();
  const ow = meta.width ?? 0;
  const oh = meta.height ?? 0;
  if (ow <= 0 || oh <= 0) return null;

  let left = Math.round(centerX - ow / 2);
  let top = Math.round(centerY - oh / 2);

  let extractLeft = 0;
  let extractTop = 0;
  let extractWidth = ow;
  let extractHeight = oh;

  if (left < 0) {
    extractLeft = -left;
    extractWidth -= extractLeft;
    left = 0;
  }
  if (top < 0) {
    extractTop = -top;
    extractHeight -= extractTop;
    top = 0;
  }
  if (left + extractWidth > canvasWidth) {
    extractWidth = canvasWidth - left;
  }
  if (top + extractHeight > canvasHeight) {
    extractHeight = canvasHeight - top;
  }

  if (extractWidth <= 0 || extractHeight <= 0) {
    return null;
  }

  let finalBuffer = overlayPng;
  if (extractLeft > 0 || extractTop > 0 || extractWidth < ow || extractHeight < oh) {
    finalBuffer = await sharp(overlayPng)
      .extract({
        left: extractLeft,
        top: extractTop,
        width: extractWidth,
        height: extractHeight,
      })
      .png()
      .toBuffer();
  }

  return { input: finalBuffer, left, top };
}

export interface ComposePhotoInput {
  originalPhotoBuffer: Buffer;
  layers: CompositionLayer[];
  outputFormat: OutputFormat;
  resolveAssetBuffer: (layer: CompositionLayer) => Promise<{ buffer: Buffer; mimeType: string } | null>;
}

export interface ComposePhotoResult {
  buffer: Buffer;
  width: number;
  height: number;
  format: OutputFormat;
  exifCorrected: boolean;
}

/**
 * Deterministic photo composition engine:
 * 1. Decodes original photograph and normalizes EXIF orientation via `.rotate()`
 *    WITHOUT stretching, cropping, or altering people's faces/proportions.
 * 2. Preserves exact post-EXIF dimensions (e.g., 1920x1080 -> 1920x1080).
 * 3. Composites all visible scrims, graphic assets (PNG/WebP/SVG with transparency),
 *    decorative motifs, and Ethiopic typography in exact zIndex order.
 */
export async function composePhoto(input: ComposePhotoInput): Promise<ComposePhotoResult> {
  const rawMeta = await sharp(input.originalPhotoBuffer).metadata();
  const exifCorrected = Boolean(rawMeta.orientation && rawMeta.orientation !== 1);

  // Normalize EXIF orientation into upright pixel buffer while preserving exact aspect & resolution
  const orientedResult = await sharp(input.originalPhotoBuffer)
    .rotate()
    .ensureAlpha()
    .png({ compressionLevel: 2 })
    .toBuffer({ resolveWithObject: true });

  const width = orientedResult.info.width;
  const height = orientedResult.info.height;
  if (!width || !height) {
    throw new Error('Could not determine photograph dimensions.');
  }

  const orderedLayers = [...input.layers]
    .filter((l) => l.visible && l.type !== 'ORIGINAL_PHOTO' && l.opacity > 0)
    .sort((a, b) => a.zIndex - b.zIndex);

  const compositeInputs: OverlayOptions[] = [];

  // Process layers in zIndex order, batching consecutive vector layers together for crisp efficiency
  let pendingVectorLayers: CompositionLayer[] = [];

  const flushVectorBatch = async () => {
    if (pendingVectorLayers.length === 0) return;
    const svg = buildVectorOverlaySvg(pendingVectorLayers, width, height);
    const pngBuf = await renderSvgToPngBuffer(svg, width);
    compositeInputs.push({ input: pngBuf, left: 0, top: 0 });
    pendingVectorLayers = [];
  };

  for (const layer of orderedLayers) {
    if (
      layer.type === 'BACKGROUND_OVERLAY' ||
      layer.type === 'DECORATIVE_OVERLAY' ||
      layer.type === 'TEXT'
    ) {
      pendingVectorLayers.push(layer);
      continue;
    }

    if (layer.type === 'IMAGE_ASSET' || layer.type === 'SVG_GRAPHIC') {
      await flushVectorBatch();
      let assetData = await input.resolveAssetBuffer(layer);
      if (!assetData && layer.source) {
        assetData = await loadPublicOverlaySource(layer.source);
      }
      if (!assetData) continue;

      const fullWidth = layer.fit === 'width' || layer.width >= 99;
      const targetWidthPx = fullWidth
        ? width
        : Math.max(16, Math.round((layer.width / 100) * width));
      let overlayPng: Buffer;

      if (assetData.mimeType === 'image/svg+xml') {
        overlayPng = await renderSvgToPngBuffer(assetData.buffer.toString('utf8'), targetWidthPx);
      } else {
        overlayPng = await sharp(assetData.buffer)
          .rotate()
          .resize({ width: targetWidthPx, withoutEnlargement: false, fit: 'inside' })
          .ensureAlpha()
          .png()
          .toBuffer();
      }

      if (layer.rotation && Math.abs(layer.rotation) > 0.01) {
        overlayPng = await sharp(overlayPng)
          .rotate(layer.rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer();
      }

      if (layer.opacity < 0.995) {
        overlayPng = await applyAlphaOpacity(overlayPng, layer.opacity);
      }

      let cx = (layer.x / 100) * width;
      let cy = (layer.y / 100) * height;
      if (fullWidth && layer.anchor) {
        // Keep full-width frame overlays (e.g. the graduation frame) aligned to a
        // canvas edge instead of centering them, so their bottom band is never cropped.
        const overlayMeta = await sharp(overlayPng).metadata();
        const overlayHeight = overlayMeta.height ?? 0;
        cx = width / 2;
        if (layer.anchor === 'bottom') {
          cy = height - overlayHeight / 2;
        } else if (layer.anchor === 'top') {
          cy = overlayHeight / 2;
        } else {
          cy = height / 2;
        }
      }
      const positioned = await prepareOverlayForCanvas(overlayPng, cx, cy, width, height);
      if (positioned) {
        compositeInputs.push(positioned);
      }
    }
  }

  await flushVectorBatch();

  let pipeline = sharp(orientedResult.data).composite(compositeInputs);

  let outBuffer: Buffer;
  if (input.outputFormat === 'jpeg') {
    outBuffer = await pipeline
      .flatten({ background: { r: 18, g: 59, b: 50 } })
      .jpeg({ quality: 94, mozjpeg: true })
      .toBuffer();
  } else {
    outBuffer = await pipeline.png({ compressionLevel: 6 }).toBuffer();
  }

  return {
    buffer: outBuffer,
    width,
    height,
    format: input.outputFormat,
    exifCorrected,
  };
}
