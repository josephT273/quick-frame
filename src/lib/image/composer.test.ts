import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  buildVectorOverlaySvg,
  composePhoto,
  renderSvgToPngBuffer,
  splitTextIntoRuns,
  wrapMultilineText,
} from './composer.ts';
import {
  DEFAULT_BIBLE_REFERENCE,
  DEFAULT_BIBLE_VERSE,
  DEFAULT_GROUP_HEADLINE,
  DEFAULT_HIGHLIGHT_PHRASE,
  DEFAULT_SINGLE_HEADLINE,
  DEFAULT_SVG_ASSETS,
  DEFAULT_TEMPLATES,
} from '../../shared/defaults.ts';
import type { CompositionLayer } from '../../shared/types.ts';

async function createSolidPhoto(
  width: number,
  height: number,
  color = { r: 210, g: 205, b: 192 }
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: color,
    },
  })
    .jpeg({ quality: 92 })
    .toBuffer();
}

test('preserves exact portrait, landscape, and square photograph dimensions without cropping', async () => {
  const minimalPortrait = DEFAULT_TEMPLATES.find((t) => t.slug === 'minimal-portrait')!;
  const cases = [
    { w: 1080, h: 1920 },
    { w: 1920, h: 1080 },
    { w: 1200, h: 1200 },
  ];

  for (const { w, h } of cases) {
    const input = await createSolidPhoto(w, h);
    const out = await composePhoto({
      originalPhotoBuffer: input,
      layers: minimalPortrait.configuration.layers,
      outputFormat: 'png',
      resolveAssetBuffer: async () => null,
    });

    assert.equal(out.width, w);
    assert.equal(out.height, h);
    const meta = await sharp(out.buffer).metadata();
    assert.equal(meta.width, w);
    assert.equal(meta.height, h);
    assert.equal(meta.format, 'png');
  }
});

test('normalizes EXIF orientation 6 (90° CW) into upright dimensions without stretching', async () => {
  const rawPortraitAsLandscape = await sharp({
    create: {
      width: 1200,
      height: 800,
      channels: 3,
      background: { r: 160, g: 170, b: 165 },
    },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();

  const minimalPortrait = DEFAULT_TEMPLATES.find((t) => t.slug === 'minimal-portrait')!;
  const out = await composePhoto({
    originalPhotoBuffer: rawPortraitAsLandscape,
    layers: minimalPortrait.configuration.layers,
    outputFormat: 'jpeg',
    resolveAssetBuffer: async () => null,
  });

  assert.equal(out.exifCorrected, true);
  assert.equal(out.width, 800);
  assert.equal(out.height, 1200);
  const meta = await sharp(out.buffer).metadata();
  assert.equal(meta.width, 800);
  assert.equal(meta.height, 1200);
  assert.equal(meta.format, 'jpeg');
});

test('single-person template uses exact Amharic headline እኔም እገኛለዉ', () => {
  const singleTpl = DEFAULT_TEMPLATES.find((t) => t.slug === 'minimal-portrait')!;
  assert.equal(singleTpl.configuration.defaultHeadline, DEFAULT_SINGLE_HEADLINE);
  const svg = buildVectorOverlaySvg(singleTpl.configuration.layers, 1080, 1440);
  assert.ok(svg.includes('እኔም እገኛለዉ'));
});

test('group template renders headline, Deuteronomy 32:12 verse, reference, and distinctive gold styling on ብቻውን መራው', () => {
  const groupTpl = DEFAULT_TEMPLATES.find((t) => t.slug === 'minimal-group')!;
  assert.equal(groupTpl.configuration.defaultHeadline, DEFAULT_GROUP_HEADLINE);
  assert.equal(groupTpl.configuration.defaultVerse, DEFAULT_BIBLE_VERSE);
  assert.equal(groupTpl.configuration.defaultReference, DEFAULT_BIBLE_REFERENCE);

  const runs = splitTextIntoRuns(DEFAULT_BIBLE_VERSE, DEFAULT_HIGHLIGHT_PHRASE);
  assert.equal(runs.some((r) => r.highlighted && r.text === 'ብቻውን መራው'), true);

  const svg = buildVectorOverlaySvg(groupTpl.configuration.layers, 1600, 1200);
  assert.ok(svg.includes('እኛም እንገኛለን'));
  assert.ok(svg.includes('ኦሪት ዘዳግም 32:12'));
  assert.ok(
    svg.includes('fill="#D6AE55"') && svg.includes('ብቻውን መራው'),
    'Highlighted phrase must receive dedicated gold styling'
  );
});

test('rasterizes real Ethiopic glyphs with bundled Noto Ethiopic fonts (non-empty ink pixels)', async () => {
  const textLayer: CompositionLayer = {
    id: 'test-amharic',
    type: 'TEXT',
    name: 'Amharic Check',
    x: 50,
    y: 50,
    width: 85,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 10,
    textStyle: {
      content: DEFAULT_BIBLE_VERSE,
      role: 'verse',
      fontFamily: 'Noto Serif Ethiopic',
      fontSizePercent: 6,
      fontWeight: 700,
      color: '#FFFFFF',
      alignment: 'center',
      lineHeight: 1.4,
      highlight: {
        phrase: DEFAULT_HIGHLIGHT_PHRASE,
        color: '#D6AE55',
        fontWeight: 700,
        fontScale: 1.15,
      },
    },
  };

  const svg = buildVectorOverlaySvg([textLayer], 800, 400);
  const png = await renderSvgToPngBuffer(svg, 800);
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  let nonTransparentPixels = 0;
  let goldPixels = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a > 20) nonTransparentPixels += 1;
    // Detect warm gold (#D6AE55 -> ~214, 174, 85) rendered for ብቻውን መራው
    if (a > 120 && r > 180 && g > 140 && b < 120) {
      goldPixels += 1;
    }
  }

  assert.ok(nonTransparentPixels > 1000, 'Expected real rasterized Ethiopic glyph pixels');
  assert.ok(goldPixels > 150, 'Expected gold highlighted pixels for ብቻውን መራው');
});

test('composites multiple transparent SVG and PNG overlays with rotation, opacity, and z-order', async () => {
  const base = await createSolidPhoto(1000, 1000, { r: 240, g: 240, b: 240 });
  const crossSvg = Buffer.from(DEFAULT_SVG_ASSETS[0].svg, 'utf8');

  // Transparent PNG red emblem
  const transparentPng = await sharp({
    create: {
      width: 200,
      height: 200,
      channels: 4,
      background: { r: 18, g: 59, b: 50, alpha: 0.9 },
    },
  })
    .png()
    .toBuffer();

  const layers: CompositionLayer[] = [
    ...DEFAULT_TEMPLATES[0].configuration.layers,
    {
      id: 'svg-cross',
      type: 'SVG_GRAPHIC',
      name: 'Lalibela Cross',
      assetId: 1,
      x: 18,
      y: 18,
      width: 18,
      rotation: 12,
      opacity: 0.9,
      visible: true,
      locked: false,
      zIndex: 40,
    },
    {
      id: 'png-badge',
      type: 'IMAGE_ASSET',
      name: 'PNG Emblem',
      assetId: 2,
      x: 82,
      y: 18,
      width: 15,
      rotation: -10,
      opacity: 0.75,
      visible: true,
      locked: false,
      zIndex: 41,
    },
  ];

  const out = await composePhoto({
    originalPhotoBuffer: base,
    layers,
    outputFormat: 'png',
    resolveAssetBuffer: async (layer) => {
      if (layer.assetId === 1) return { buffer: crossSvg, mimeType: 'image/svg+xml' };
      if (layer.assetId === 2) return { buffer: transparentPng, mimeType: 'image/png' };
      return null;
    },
  });

  assert.equal(out.width, 1000);
  assert.equal(out.height, 1000);
  assert.ok(out.buffer.length > 5000);
});

test('wraps long multiline Amharic text without splitting highlighted phrase', () => {
  const lines = wrapMultilineText(DEFAULT_BIBLE_VERSE, 420, 28, DEFAULT_HIGHLIGHT_PHRASE);
  assert.ok(lines.length >= 2, 'Long Amharic verse should wrap across multiple lines');
  const joinedHasPhraseIntact = lines.some((line) => line.includes(DEFAULT_HIGHLIGHT_PHRASE));
  assert.equal(joinedHasPhraseIntact, true, 'Highlighted phrase should remain intact on one line');
});
