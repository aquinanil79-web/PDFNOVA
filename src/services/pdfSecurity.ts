import path from 'path';
import net from 'net';

export function sanitizeFilename(name: string, fallback = 'document.pdf'): string {
  const base = path.basename(name || fallback).replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_').trim();
  if (!base || base === '.' || base === '..') return fallback;
  return base.slice(0, 180);
}

export function resolveSafePath(baseDir: string, fileKey: string): string {
  if (!/^[a-zA-Z0-9._-]+$/.test(fileKey)) {
    throw new Error('Invalid file identifier.');
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, fileKey);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Access outside storage boundary denied.');
  }
  return resolvedTarget;
}

export function validateMagicBytes(
  buffer: Buffer,
  expectedKind: 'pdf' | 'png' | 'jpg' | 'zip' | 'text'
): boolean {
  if (!buffer || buffer.length === 0) return false;
  if (expectedKind === 'pdf') {
    const head = buffer.subarray(0, 1024).toString('latin1');
    return head.includes('%PDF-');
  }
  if (expectedKind === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (expectedKind === 'jpg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (expectedKind === 'zip') {
    // DOCX, XLSX, PPTX, and ZIP all begin with PK\x03\x04 or PK\x05\x06
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  return true;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
}

export function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid URL starting with https:// or http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname === '0.0.0.0'
  ) {
    throw new Error('Local and private network URLs are not permitted.');
  }

  const ipType = net.isIP(hostname.replace(/^\[|\]$/g, ''));
  if (ipType === 4 && isPrivateIpv4(hostname)) {
    throw new Error('Private IPv4 addresses are not permitted.');
  }
  if (ipType === 6) {
    const cleaned = hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (cleaned === '::1' || cleaned.startsWith('fe80:') || cleaned.startsWith('fc') || cleaned.startsWith('fd')) {
      throw new Error('Private IPv6 addresses are not permitted.');
    }
  }

  return parsed;
}
