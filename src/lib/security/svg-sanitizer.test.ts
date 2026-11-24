import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectImageMimeFromBytes,
  resolveConfinedPath,
  sanitizeSvg,
} from './svg-sanitizer.ts';

test('sanitizes dangerous scripts, event handlers, foreignObject, and external URLs in SVG', () => {
  const malicious = `
    <?xml version="1.0"?>
    <!DOCTYPE svg [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">
      <script>fetch('https://evil.example')</script>
      <foreignObject width="100" height="100"><div>bad</div></foreignObject>
      <image href="https://evil.example/ssrf.png" width="50" height="50" />
      <path d="M50 10V90M20 40H80" stroke="#D6AE55" stroke-width="6" onclick="evil()" />
    </svg>
  `;

  const result = sanitizeSvg(malicious);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.svg.includes('<script'), false);
    assert.equal(result.svg.includes('onload='), false);
    assert.equal(result.svg.includes('onclick='), false);
    assert.equal(result.svg.includes('foreignObject'), false);
    assert.equal(result.svg.includes('https://evil.example'), false);
    assert.equal(result.svg.includes('<!DOCTYPE'), false);
    assert.ok(result.svg.includes('M50 10V90M20 40H80'));
  }
});

test('detects actual file MIME types from magic bytes and rejects disguised text', () => {
  const fakePng = Buffer.from('not really a png file');
  assert.equal(detectImageMimeFromBytes(fakePng), null);

  const realPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(detectImageMimeFromBytes(realPngHeader), 'image/png');

  const realJpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  assert.equal(detectImageMimeFromBytes(realJpegHeader), 'image/jpeg');

  const realSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.equal(detectImageMimeFromBytes(realSvg), 'image/svg+xml');
});

test('blocks path traversal outside storage base directory', () => {
  const safe = resolveConfinedPath('/tmp/storage', 'uploads/photo1.jpg');
  assert.equal(safe, '/tmp/storage/uploads/photo1.jpg');

  assert.throws(() => {
    resolveConfinedPath('/tmp/storage', '../../etc/passwd');
  });
});
