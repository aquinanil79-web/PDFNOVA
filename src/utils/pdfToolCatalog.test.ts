import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PDF_TOOLS,
  getToolById,
  getToolsByCategory,
  parsePageRangeSpec,
  searchTools,
  formatBytes,
} from './pdfToolCatalog';

test('catalog covers all 6 categories and key tools', () => {
  assert.ok(PDF_TOOLS.length >= 45);
  assert.ok(getToolById('merge-pdf'));
  assert.ok(getToolById('compress-pdf'));
  assert.ok(getToolById('ocr-pdf'));
  assert.ok(getToolById('redact-pdf'));
  assert.ok(getToolsByCategory('organize').length >= 9);
  assert.ok(getToolsByCategory('security').length >= 6);
});

test('parsePageRangeSpec handles single pages, ranges, reverse ranges, and bounds', () => {
  assert.deepEqual(parsePageRangeSpec('1, 3-5, 99', 6), [1, 3, 4, 5]);
  assert.deepEqual(parsePageRangeSpec('4-2, 2', 5, { deduplicate: true }), [4, 3, 2]);
  assert.deepEqual(parsePageRangeSpec('3, 1, 2', 5, { preserveOrder: false }), [1, 2, 3]);
  assert.deepEqual(parsePageRangeSpec('', 5), []);
});

test('searchTools filters accurately by name and description', () => {
  const ocrMatches = searchTools('malayalam');
  assert.ok(ocrMatches.some((t) => t.id === 'ocr-pdf'));
  const wordMatches = searchTools('word');
  assert.ok(wordMatches.some((t) => t.id === 'pdf-to-word'));
  assert.ok(wordMatches.some((t) => t.id === 'word-to-pdf'));
});

test('formatBytes formats human-readable sizes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1572864), '1.5 MB');
});
