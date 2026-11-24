import path from 'node:path';

const DANGEROUS_SVG_TAGS = [
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'meta',
  'link',
  'base',
  'form',
  'input',
  'textarea',
  'button',
  'audio',
  'video',
  'animate',
  'set',
];

/**
 * Sanitizes an untrusted SVG string before storing or rendering.
 * Strips script/active tags, inline event handlers, javascript:/data: URIs,
 * and external http(s) references that could cause XSS or SSRF.
 */
export function sanitizeSvg(rawSvg: string): { ok: true; svg: string } | { ok: false; error: string } {
  const trimmed = rawSvg.trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) {
    return { ok: false, error: 'File does not contain a valid root <svg> element.' };
  }

  // Strip XML declarations and DOCTYPE/ENTITY declarations (prevents XXE / billion laughs)
  let cleaned = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '');

  // Strip dangerous elements including their contents
  for (const tag of DANGEROUS_SVG_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfClosingRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    cleaned = cleaned.replace(pairRegex, '').replace(selfClosingRegex, '');
  }

  // Strip inline event handlers (onload=, onclick=, onerror=, etc.)
  cleaned = cleaned.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip javascript:, vbscript:, data:text/html, or external http(s): in href / xlink:href / src
  cleaned = cleaned.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript:|vbscript:|data:|https?:|\/\/)[^"]*"|'\s*(?:javascript:|vbscript:|data:|https?:|\/\/)[^']*')/gi,
    ''
  );

  // Strip CSS url(...) pointing to external hosts or javascript:
  cleaned = cleaned.replace(/url\(\s*['"]?\s*(?:https?:|javascript:|data:|\/\/)[^)]*\)/gi, 'none');

  // Verify the sanitized result still starts and ends with <svg>
  const finalSvg = cleaned.trim();
  if (!/<svg[\s>]/i.test(finalSvg) || !/<\/svg>\s*$/i.test(finalSvg)) {
    return { ok: false, error: 'SVG structure became invalid after sanitization.' };
  }

  return { ok: true, svg: finalSvg };
}

/**
 * Validates raster/vector image magic bytes rather than trusting filename extensions.
 */
export function detectImageMimeFromBytes(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml' | null {
  if (buffer.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // SVG: UTF-8 text containing <svg
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString('utf8').trimStart();
  if (/^(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) {
    return 'image/svg+xml';
  }

  return null;
}

/**
 * Resolves a storage key safely inside baseDir, preventing path traversal.
 */
export function resolveConfinedPath(baseDir: string, relativeKey: string): string {
  const normalizedBase = path.resolve(baseDir);
  const cleanedKey = relativeKey.replace(/^\/+/, '');
  const resolved = path.resolve(normalizedBase, cleanedKey);
  if (resolved !== normalizedBase && !resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('Invalid storage path outside permitted directory.');
  }
  return resolved;
}
