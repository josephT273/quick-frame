import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';
import { resolveConfinedPath } from '../security/svg-sanitizer.ts';

const SAMPLE_KEY_TO_REL_PATH: Record<string, string> = {
  'sample:single-portrait': 'src/assets/images/sample_portrait_single_1795290355045.jpg',
  'sample:group-fellowship': 'src/assets/images/sample_fellowship_group_1795290354158.jpg',
  'sample:landscape-gathering': 'src/assets/images/sample_gathering_landscape_1795290354390.jpg',
};

let filesClient: Files | null = null;

function getStorageClient(): Files {
  if (!filesClient) {
    const bucket = process.env.NEON_STORAGE_BUCKET || 'upload';
    filesClient = new Files({
      adapter: neon({ bucket }),
    });
  }
  return filesClient;
}

function inferContentType(storageKey: string): string {
  const ext = path.extname(storageKey).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

export async function ensureStorageDirs(): Promise<void> {
  // No-op for Neon Object Storage; buckets are provisioned via neon.ts.
}

export function generateStorageKey(
  bucket: 'uploads' | 'generated' | 'assets',
  extension: string
): string {
  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const id = crypto.randomBytes(16).toString('hex');
  return `${bucket}/${id}.${safeExt}`;
}

export async function saveObject(storageKey: string, data: Buffer | string): Promise<string> {
  const client = getStorageClient();
  const body = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  await client.upload(storageKey, body, {
    contentType: inferContentType(storageKey),
  });
  return storageKey;
}

export async function readObject(storageKey: string): Promise<Buffer> {
  if (storageKey.startsWith('sample:')) {
    const rel = SAMPLE_KEY_TO_REL_PATH[storageKey];
    if (!rel) {
      throw new Error('Unknown sample photograph key.');
    }
    const samplePath = resolveConfinedPath(process.cwd(), rel);
    return fs.readFile(samplePath);
  }

  const client = getStorageClient();
  const file = await client.download(storageKey);
  return Buffer.from(await file.arrayBuffer());
}

export async function objectExists(storageKey: string): Promise<boolean> {
  try {
    if (storageKey.startsWith('sample:')) {
      const rel = SAMPLE_KEY_TO_REL_PATH[storageKey];
      if (!rel) return false;
      const samplePath = resolveConfinedPath(process.cwd(), rel);
      await fs.access(samplePath);
      return true;
    }
    const client = getStorageClient();
    return await client.exists(storageKey);
  } catch {
    return false;
  }
}

export async function deleteObject(storageKey: string): Promise<void> {
  if (!storageKey || storageKey.startsWith('sample:')) return;
  try {
    const client = getStorageClient();
    await client.delete(storageKey);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code !== 'NOT_FOUND') {
      throw err;
    }
  }
}

export async function cleanupExpiredObjects(
  bucket: 'uploads' | 'generated',
  retentionHours: number
): Promise<number> {
  const client = getStorageClient();
  let removed = 0;
  try {
    const cutoffMs = Date.now() - retentionHours * 3600 * 1000;
    for await (const item of client.listAll({ prefix: `${bucket}/` })) {
      if (item.lastModified && item.lastModified < cutoffMs) {
        await client.delete(item.key);
        removed += 1;
      }
    }
  } catch {
    return removed;
  }
  return removed;
}
