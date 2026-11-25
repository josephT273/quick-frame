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
import type { CompositionLayer } from '../../shared/types.ts';

const TEST_SINGLE_HEADLINE = 'እኔም እገኛለዉ';
const TEST_GROUP_HEADLINE = 'እኛም እንገኛለን';
const TEST_BIBLE_VERSE = 'እግዚአብሔር ብቻውን መራው፤ ከእርሱም ጋር ሌላ አምላክ አልነበረም።';
const TEST_BIBLE_REFERENCE = 'ኦሪት ዘዳግም 32:12';
const TEST_HIGHLIGHT_PHRASE = 'ብቻውን መራው';

const TEST_SINGLE_LAYERS: CompositionLayer[] = [
  {
    id: 'scrim-bottom',
    type: 'BACKGROUND_OVERLAY',
    name: 'Soft Lower Scrim',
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
      gradientDirection: 'bottom-up',
      color: '#123B32',
      maxOpacity: 0.72,
      coveragePercent: 36,
    },
  },
  {
    id: 'text-headline',
    type: 'TEXT',
    name: 'Single Headline',
    x: 50,
    y: 89,
    width: 86,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 30,
    textStyle: {
      content: TEST_SINGLE_HEADLINE,
      role: 'headline',
      fontFamily: 'Noto Sans Ethiopic',
      fontSizePercent: 6.4,
      fontWeight: 700,
      color: '#F7F3E8',
      alignment: 'center',
      lineHeight: 1.25,
      shadow: true,
    },
  },
];

const TEST_GROUP_LAYERS: CompositionLayer[] = [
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
      content: TEST_GROUP_HEADLINE,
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
      content: TEST_BIBLE_VERSE,
      role: 'verse',
      fontFamily: 'Noto Serif Ethiopic',
      fontSizePercent: 3.05,
      fontWeight: 400,
      color: '#F7F3E8',
      alignment: 'center',
      lineHeight: 1.44,
      shadow: true,
      highlight: {
        phrase: TEST_HIGHLIGHT_PHRASE,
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
      content: TEST_BIBLE_REFERENCE,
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
];

const TEST_SVG_ASSET = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect x="108" y="32" width="40" height="192" rx="8" fill="#D6AE55"/></svg>`;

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
  const cases = [
    { w: 1080, h: 1920 },
    { w: 1920, h: 1080 },
    { w: 1200, h: 1200 },
  ];

  for (const { w, h } of cases) {
    const input = await createSolidPhoto(w, h);
    const out = await composePhoto({
      originalPhotoBuffer: input,
      layers: TEST_SINGLE_LAYERS,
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

  const out = await composePhoto({
    originalPhotoBuffer: rawPortraitAsLandscape,
    layers: TEST_SINGLE_LAYERS,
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
  const svg = buildVectorOverlaySvg(TEST_SINGLE_LAYERS, 1080, 1440);
  assert.ok(svg.includes('እኔም እገኛለዉ'));
});

test('group template renders headline, Deuteronomy 32:12 verse, reference, and distinctive gold styling on ብቻውን መራው', () => {
  const runs = splitTextIntoRuns(TEST_BIBLE_VERSE, TEST_HIGHLIGHT_PHRASE);
  assert.equal(runs.some((r) => r.highlighted && r.text === 'ብቻውን መራው'), true);

  const svg = buildVectorOverlaySvg(TEST_GROUP_LAYERS, 1600, 1200);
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
      content: TEST_BIBLE_VERSE,
      role: 'verse',
      fontFamily: 'Noto Serif Ethiopic',
      fontSizePercent: 6,
      fontWeight: 700,
      color: '#FFFFFF',
      alignment: 'center',
      lineHeight: 1.4,
      highlight: {
        phrase: TEST_HIGHLIGHT_PHRASE,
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
  const crossSvg = Buffer.from(TEST_SVG_ASSET, 'utf8');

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
    ...TEST_SINGLE_LAYERS,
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
  const lines = wrapMultilineText(TEST_BIBLE_VERSE, 420, 28, TEST_HIGHLIGHT_PHRASE);
  assert.ok(lines.length >= 2, 'Long Amharic verse should wrap across multiple lines');
  const joinedHasPhraseIntact = lines.some((line) => line.includes(TEST_HIGHLIGHT_PHRASE));
  assert.equal(joinedHasPhraseIntact, true, 'Highlighted phrase should remain intact on one line');
});
