import sharp from 'sharp';
import { sanitizeSvg } from '../security/svg-sanitizer.ts';

export interface FrameConvertOptions {
  removeBackground?: boolean;
  convertToSvg?: boolean;
}

export interface ConvertedFrameResult {
  buffer: Buffer;
  mimeType: 'image/png' | 'image/svg+xml';
  width: number;
  height: number;
}

/**
 * Converts an uploaded frame image (JPEG, PNG, WebP, or SVG) into a
 * transparent overlay-compatible PNG or SVG for compositing over any photo.
 */
export async function convertFrameImageForOverlay(
  inputBuffer: Buffer,
  detectedMime: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml',
  options: FrameConvertOptions = {}
): Promise<ConvertedFrameResult> {
  if (detectedMime === 'image/svg+xml') {
    const sanitized = sanitizeSvg(inputBuffer.toString('utf8'));
    if (!sanitized.ok) {
      throw new Error(sanitized.error);
    }
    const svgBuffer = Buffer.from(sanitized.svg, 'utf8');
    const meta = await sharp(svgBuffer).metadata().catch(() => null);
    return {
      buffer: svgBuffer,
      mimeType: 'image/svg+xml',
      width: meta?.width ?? 512,
      height: meta?.height ?? 512,
    };
  }

  const base = sharp(inputBuffer).rotate().ensureAlpha();
  const { data, info } = await base.raw().toBuffer({ resolveWithObject: true });

  if (options.removeBackground) {
    // Convert near-white background pixels to transparent alpha with soft edge falloff
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const minChannel = Math.min(r, g, b);
      if (minChannel >= 242) {
        data[i + 3] = 0;
      } else if (minChannel >= 220) {
        const factor = (242 - minChannel) / 22;
        data[i + 3] = Math.round(a * factor);
      }
    }
  }

  const pngBuffer = await sharp(data, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();

  if (options.convertToSvg) {
    const base64 = pngBuffer.toString('base64');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${info.width} ${info.height}" width="${info.width}" height="${info.height}"><image href="data:image/png;base64,${base64}" width="${info.width}" height="${info.height}" preserveAspectRatio="xMidYMid meet"/></svg>`;
    return {
      buffer: Buffer.from(svg, 'utf8'),
      mimeType: 'image/svg+xml',
      width: info.width,
      height: info.height,
    };
  }

  return {
    buffer: pngBuffer,
    mimeType: 'image/png',
    width: info.width,
    height: info.height,
  };
}
