import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { resolveSafePath } from './pdfSecurity.ts';

export const STORAGE_ROOT = path.resolve('/tmp/pdfnova_storage');

interface EphemeralEntry {
  fileKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  ownerUid: string;
  downloadToken: string;
  expiresAt: number;
}

const ephemeralRegistry = new Map<string, EphemeralEntry>();

export async function ensureStorageDir(): Promise<void> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
}

export function generateFileKey(ext: string): string {
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  return `${Date.now()}_${crypto.randomBytes(12).toString('hex')}.${safeExt}`;
}

export function createScopedDownloadToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export async function saveFileBuffer(input: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  extension: string;
  ownerUid: string;
  ttlHours?: number;
}): Promise<{
  fileKey: string;
  downloadToken: string;
  expiresAt: Date;
  sizeBytes: number;
}> {
  await ensureStorageDir();
  const fileKey = generateFileKey(input.extension);
  const targetPath = resolveSafePath(STORAGE_ROOT, fileKey);
  await fs.writeFile(targetPath, input.buffer);

  const ttlMs = (input.ttlHours ?? 24) * 60 * 60 * 1000;
  const expiresAtMs = Date.now() + ttlMs;
  const downloadToken = createScopedDownloadToken();

  ephemeralRegistry.set(fileKey, {
    fileKey,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.buffer.length,
    ownerUid: input.ownerUid,
    downloadToken,
    expiresAt: expiresAtMs,
  });

  return {
    fileKey,
    downloadToken,
    expiresAt: new Date(expiresAtMs),
    sizeBytes: input.buffer.length,
  };
}

export function getEphemeralEntry(fileKey: string): EphemeralEntry | undefined {
  const entry = ephemeralRegistry.get(fileKey);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    ephemeralRegistry.delete(fileKey);
    return undefined;
  }
  return entry;
}

export async function readStoredFile(fileKey: string): Promise<Buffer> {
  const targetPath = resolveSafePath(STORAGE_ROOT, fileKey);
  return await fs.readFile(targetPath);
}

export async function deleteStoredFile(fileKey: string): Promise<void> {
  ephemeralRegistry.delete(fileKey);
  try {
    const targetPath = resolveSafePath(STORAGE_ROOT, fileKey);
    await fs.unlink(targetPath);
  } catch {
    // Already removed
  }
}

export async function cleanupExpiredFiles(): Promise<number> {
  let removed = 0;
  const now = Date.now();
  for (const [key, entry] of ephemeralRegistry.entries()) {
    if (now > entry.expiresAt) {
      await deleteStoredFile(key);
      removed++;
    }
  }
  return removed;
}
