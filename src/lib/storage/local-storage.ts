import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { resolveConfinedPath } from '../security/svg-sanitizer.ts';

const STORAGE_ROOT = path.resolve(process.cwd(), process.env.STORAGE_DIR || 'storage');

const SAMPLE_KEY_TO_REL_PATH: Record<string, string> = {
  'sample:single-portrait': 'src/assets/images/sample_portrait_single_1795290355045.jpg',
  'sample:group-fellowship': 'src/assets/images/sample_fellowship_group_1795290354158.jpg',
  'sample:landscape-gathering': 'src/assets/images/sample_gathering_landscape_1795290354390.jpg',
};

export async function ensureStorageDirs(): Promise<void> {
  await Promise.all([
    fs.mkdir(path.join(STORAGE_ROOT, 'uploads'), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, 'generated'), { recursive: true }),
    fs.mkdir(path.join(STORAGE_ROOT, 'assets'), { recursive: true }),
  ]);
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
  await ensureStorageDirs();
  const filePath = resolveConfinedPath(STORAGE_ROOT, storageKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, data);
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

  const filePath = resolveConfinedPath(STORAGE_ROOT, storageKey);
  return fs.readFile(filePath);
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
    const filePath = resolveConfinedPath(STORAGE_ROOT, storageKey);
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function deleteObject(storageKey: string): Promise<void> {
  if (!storageKey || storageKey.startsWith('sample:')) return;
  try {
    const filePath = resolveConfinedPath(STORAGE_ROOT, storageKey);
    await fs.unlink(filePath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function cleanupExpiredObjects(
  bucket: 'uploads' | 'generated',
  retentionHours: number
): Promise<number> {
  const dir = resolveConfinedPath(STORAGE_ROOT, bucket);
  let removed = 0;
  try {
    const files = await fs.readdir(dir);
    const cutoffMs = Date.now() - retentionHours * 3600 * 1000;
    for (const file of files) {
      const fullPath = resolveConfinedPath(dir, file);
      const stat = await fs.stat(fullPath);
      if (stat.isFile() && stat.mtimeMs < cutoffMs) {
        await fs.unlink(fullPath);
        removed += 1;
      }
    }
  } catch {
    return removed;
  }
  return removed;
}
