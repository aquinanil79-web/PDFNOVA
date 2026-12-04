import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFilename,
  resolveSafePath,
  validateMagicBytes,
  validatePublicHttpUrl,
} from './pdfSecurity';

test('sanitizeFilename prevents path traversal and strips unsafe characters', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('report<2026>?.pdf'), 'report_2026_.pdf');
  assert.equal(sanitizeFilename(''), 'document.pdf');
});

test('resolveSafePath confines paths inside storage root', () => {
  const safe = resolveSafePath('/tmp/pdfnova_storage', '12345_abc.pdf');
  assert.equal(safe, '/tmp/pdfnova_storage/12345_abc.pdf');
  assert.throws(() => resolveSafePath('/tmp/pdfnova_storage', '../secret.txt'));
  assert.throws(() => resolveSafePath('/tmp/pdfnova_storage', 'sub/file.pdf'));
});

test('validateMagicBytes checks PDF, PNG, JPG, and ZIP headers accurately', () => {
  assert.equal(validateMagicBytes(Buffer.from('%PDF-1.7\n...'), 'pdf'), true);
  assert.equal(validateMagicBytes(Buffer.from('not a pdf'), 'pdf'), false);
  assert.equal(
    validateMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'png'),
    true
  );
  assert.equal(validateMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'jpg'), true);
  assert.equal(validateMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]), 'zip'), true);
});

test('validatePublicHttpUrl blocks SSRF private and localhost targets', () => {
  assert.equal(validatePublicHttpUrl('https://example.com/article').hostname, 'example.com');
  assert.throws(() => validatePublicHttpUrl('http://localhost:3000/secret'));
  assert.throws(() => validatePublicHttpUrl('http://127.0.0.1:8080'));
  assert.throws(() => validatePublicHttpUrl('http://169.254.169.254/latest/meta-data/'));
  assert.throws(() => validatePublicHttpUrl('http://10.0.0.5/internal'));
  assert.throws(() => validatePublicHttpUrl('file:///etc/passwd'));
});
