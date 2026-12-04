import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSamplePdfBuffer,
  extractPdfDetails,
  processPdfTool,
  generateStudentDocumentPdf,
} from './pdfEngine';
import { validateMagicBytes } from './pdfSecurity';

test('sample PDF generation and inspection return 3 pages and real text', async () => {
  const buf = await generateSamplePdfBuffer();
  assert.ok(validateMagicBytes(buf, 'pdf'));
  const info = await extractPdfDetails(buf);
  assert.equal(info.pageCount, 3);
  assert.ok(info.fullText.includes('PDFNova'));
  assert.ok(info.links.length >= 1);
});

test('merge, split, rotate, watermark, metadata strip, and compress produce valid outputs', async () => {
  const sample = await generateSamplePdfBuffer();
  const inputFile = {
    originalname: 'sample.pdf',
    mimetype: 'application/pdf',
    buffer: sample,
  };

  const merged = await processPdfTool('merge-pdf', [inputFile, inputFile]);
  assert.equal(merged.pageCount, 6);
  assert.ok(validateMagicBytes(merged.buffer, 'pdf'));

  const split = await processPdfTool('split-pdf', [inputFile], { splitMode: 'all', everyN: 1 });
  assert.ok(validateMagicBytes(split.buffer, 'zip'));

  const rotated = await processPdfTool('rotate-pdf', [inputFile], { angle: 90 });
  assert.equal(rotated.pageCount, 3);
  assert.ok(validateMagicBytes(rotated.buffer, 'pdf'));

  const watermarked = await processPdfTool('add-watermark', [inputFile], { text: 'INTERNAL' });
  assert.ok(validateMagicBytes(watermarked.buffer, 'pdf'));

  const cleaned = await processPdfTool('remove-metadata', [inputFile]);
  const cleanInfo = await extractPdfDetails(cleaned.buffer);
  assert.equal(cleanInfo.metadata.author, '');
  assert.equal(cleanInfo.metadata.title, '');

  const compressed = await processPdfTool('compress-pdf', [inputFile], { level: 'balanced' });
  assert.ok(validateMagicBytes(compressed.buffer, 'pdf'));
});

test('Office conversions (Word, Excel, PowerPoint, Markdown) and password protection work end-to-end', async () => {
  const sample = await generateSamplePdfBuffer();
  const inputFile = {
    originalname: 'sample.pdf',
    mimetype: 'application/pdf',
    buffer: sample,
  };

  const docx = await processPdfTool('pdf-to-word', [inputFile]);
  assert.ok(validateMagicBytes(docx.buffer, 'zip'));
  assert.ok(docx.fileName.endsWith('.docx'));

  const backToPdf = await processPdfTool('word-to-pdf', [
    { originalname: 'test.docx', mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx.buffer },
  ]);
  assert.ok(validateMagicBytes(backToPdf.buffer, 'pdf'));

  const xlsx = await processPdfTool('pdf-to-excel', [inputFile]);
  assert.ok(validateMagicBytes(xlsx.buffer, 'zip'));

  const pptx = await processPdfTool('pdf-to-powerpoint', [inputFile]);
  assert.ok(validateMagicBytes(pptx.buffer, 'zip'));

  const md = await processPdfTool('pdf-to-markdown', [inputFile]);
  assert.ok(md.buffer.toString('utf8').includes('## Page 1'));

  const protectedPdf = await processPdfTool('protect-pdf', [inputFile], { password: 'pass123' });
  assert.ok(validateMagicBytes(protectedPdf.buffer, 'pdf'));

  const unlocked = await processPdfTool(
    'unlock-pdf',
    [{ originalname: 'locked.pdf', mimetype: 'application/pdf', buffer: protectedPdf.buffer }],
    { password: 'pass123' }
  );
  assert.ok(validateMagicBytes(unlocked.buffer, 'pdf'));
});

test('student document generators produce valid PDFs', async () => {
  const cover = await generateStudentDocumentPdf({
    template: 'cover',
    title: 'Distributed Systems Paper',
    authorName: 'Student',
  });
  assert.equal(cover.pageCount, 1);
  assert.ok(validateMagicBytes(cover.buffer, 'pdf'));
});
