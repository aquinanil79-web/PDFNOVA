import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  PDFName,
  PageSizes,
} from 'pdf-lib';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as docxLib from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import { createWorker } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parsePageRangeSpec } from '../utils/pdfToolCatalog.ts';
import { sanitizeFilename, validateMagicBytes, validatePublicHttpUrl } from './pdfSecurity.ts';
import { runMultimodalOcr } from './aiService.ts';

const execFileAsync = promisify(execFile);

export interface UploadedInputFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export interface PdfProcessResult {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  pageCount: number;
  summary: string;
  extractedText?: string;
  metadata?: Record<string, unknown>;
}

export interface AnnotationItem {
  id?: string;
  type: 'text' | 'highlight' | 'rect' | 'circle' | 'line' | 'freehand' | 'comment' | 'image';
  page: number; // 1-based
  x: number; // 0..1 normalized from left
  y: number; // 0..1 normalized from top
  w?: number; // 0..1 normalized
  h?: number; // 0..1 normalized
  x2?: number;
  y2?: number;
  points?: { x: number; y: number }[];
  text?: string;
  fontSize?: number;
  color?: string;
  opacity?: number;
  imageDataUrl?: string;
}

function hexToRgbTuple(hex?: string): [number, number, number] {
  if (!hex) return [0.06, 0.09, 0.16];
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [r, g, b];
  }
  return [0.06, 0.09, 0.16];
}

function toWinAnsiSafe(text: string): string {
  // Replace non-WinAnsi glyphs with ASCII approximations for pdf-lib StandardFonts
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const result: string[] = [];
  const paragraphs = text.split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current += ' ' + word;
      } else {
        result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

async function createTempWorkDir(): Promise<string> {
  const dir = path.join(os.tmpdir(), `pdfnova_work_${crypto.randomBytes(8).toString('hex')}`);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function runGhostscript(args: string[]): Promise<void> {
  await execFileAsync('gs', ['-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', ...args], {
    timeout: 60000,
    maxBuffer: 20 * 1024 * 1024,
  });
}

export async function extractPdfDetails(buffer: Buffer): Promise<{
  pageCount: number;
  pages: { pageNumber: number; width: number; height: number; rotation: number; text: string }[];
  fullText: string;
  links: { page: number; url: string }[];
  formFields: { name: string; type: string; value: string }[];
  metadata: Record<string, string>;
}> {
  if (!validateMagicBytes(buffer, 'pdf')) {
    throw new Error('The uploaded file is not a valid PDF document.');
  }

  // Inspect with pdf-lib for metadata & form fields
  const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const formFields: { name: string; type: string; value: string }[] = [];
  try {
    const form = pdfDoc.getForm();
    for (const field of form.getFields()) {
      const ctor = field.constructor?.name || 'Field';
      let val = '';
      try {
        if ('getText' in field && typeof (field as { getText: () => string }).getText === 'function') {
          val = (field as { getText: () => string }).getText() || '';
        } else if ('isChecked' in field && typeof (field as { isChecked: () => boolean }).isChecked === 'function') {
          val = (field as { isChecked: () => boolean }).isChecked() ? 'true' : 'false';
        }
      } catch {
        val = '';
      }
      formFields.push({ name: field.getName(), type: ctor, value: val });
    }
  } catch {
    // No AcroForm
  }

  const metadata: Record<string, string> = {
    title: pdfDoc.getTitle() || '',
    author: pdfDoc.getAuthor() || '',
    subject: pdfDoc.getSubject() || '',
    creator: pdfDoc.getCreator() || '',
    producer: pdfDoc.getProducer() || '',
  };

  // Extract per-page text and links via pdfjs-dist
  const dataCopy = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: dataCopy,
    useWorkerFetch: false,
    verbosity: 0,
  });
  const doc = await loadingTask.promise;
  const pages: { pageNumber: number; width: number; height: number; rotation: number; text: string }[] = [];
  const links: { page: number; url: string }[] = [];

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const lines: string[] = [];
    let lastY: number | null = null;
    let lineBuf = '';

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : 0;
      if (lastY !== null && Math.abs(y - lastY) > 4) {
        if (lineBuf.trim()) lines.push(lineBuf.trim());
        lineBuf = item.str;
      } else {
        lineBuf += (lineBuf && item.str && !lineBuf.endsWith(' ') ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (lineBuf.trim()) lines.push(lineBuf.trim());

    const pageText = lines.join('\n');
    pages.push({
      pageNumber: i,
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
      rotation: page.rotate || 0,
      text: pageText,
    });

    // Extract URI annotations + text URLs
    const annots = await page.getAnnotations();
    for (const annot of annots) {
      if (annot?.url) {
        links.push({ page: i, url: String(annot.url) });
      }
    }
    const urlMatches = pageText.match(/https?:\/\/[^\s)>"']+/g) || [];
    for (const u of urlMatches) {
      if (!links.some((l) => l.page === i && l.url === u)) {
        links.push({ page: i, url: u });
      }
    }
  }

  await loadingTask.destroy();

  const fullText = pages
    .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
    .join('\n\n');

  return {
    pageCount: pages.length,
    pages,
    fullText,
    links,
    formFields,
    metadata,
  };
}

export async function generateSamplePdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle('PDFNova Sample Quarterly Report');
  doc.setAuthor('PDFNova Editorial');
  doc.setSubject('Product & Financial Overview');

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const pagesData = [
    {
      title: 'Q3 Operational & Document Intelligence Brief',
      subtitle: 'Executive Summary & Key Metrics',
      paragraphs: [
        'PDFNova enables teams, students, and analysts to process PDF workflows with deterministic precision.',
        'Key metrics across Q3 show document processing latency dropped by 42% while OCR accuracy reached 99.1% across multilingual archives.',
        'Total Documents Processed: 14,820 | Average Compression Ratio: 58% | Active Workspaces: 1,240',
        'For further documentation visit https://pdfnova.example.com/docs or review section 2 on page 2.',
      ],
    },
    {
      title: 'Financial & Storage Allocation Table',
      subtitle: 'Departmental Breakdown (USD)',
      paragraphs: [
        'Department          Q2 Spend      Q3 Spend      Variance',
        'Engineering         $42,000       $38,500       -8.3%',
        'Research & AI       $31,200       $36,900       +18.2%',
        'Student Access      $12,400       $14,800       +19.3%',
        'Security & Audit    $18,000       $19,200       +6.6%',
      ],
    },
    {
      title: 'Academic Study & Retention Policy Notes',
      subtitle: 'Privacy, Security & OCR Standards',
      paragraphs: [
        'All temporary document artifacts expire automatically after the configured retention window.',
        'Browser-local processing keeps sensitive PDFs on the user device whenever server conversion is not required.',
        'Supported OCR languages include English, Malayalam, Hindi, Spanish, French, German, and Arabic.',
      ],
    },
  ];

  for (let i = 0; i < pagesData.length; i++) {
    const page = doc.addPage(PageSizes.A4);
    const { height, width } = page.getSize();
    const item = pagesData[i];

    page.drawRectangle({
      x: 48,
      y: height - 96,
      width: width - 96,
      height: 52,
      color: rgb(0.95, 0.96, 0.99),
    });

    page.drawText(item.title, {
      x: 62,
      y: height - 70,
      size: 16,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    page.drawText(item.subtitle, {
      x: 62,
      y: height - 88,
      size: 10,
      font: fontRegular,
      color: rgb(0.39, 0.4, 0.95),
    });

    let yCursor = height - 138;
    for (const para of item.paragraphs) {
      const wrapped = wrapTextLines(para, 76);
      for (const line of wrapped) {
        page.drawText(line, {
          x: 52,
          y: yCursor,
          size: 11,
          font: fontRegular,
          color: rgb(0.18, 0.22, 0.3),
        });
        yCursor -= 18;
      }
      yCursor -= 10;
    }

    page.drawText(`PDFNova Sample Document — Page ${i + 1} of ${pagesData.length}`, {
      x: 52,
      y: 36,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  }

  const bytes = await doc.save({ useObjectStreams: false });
  return Buffer.from(bytes);
}

async function renderTextLinesToPdf(title: string, lines: string[], landscape = false): Promise<Buffer> {
  const doc = await PDFDocument.create();
  if (title) doc.setTitle(toWinAnsiSafe(title));
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const pageSize: [number, number] = landscape
    ? [PageSizes.A4[1], PageSizes.A4[0]]
    : PageSizes.A4;

  let page = doc.addPage(pageSize);
  const { width, height } = page.getSize();
  const marginX = 50;
  const maxChars = landscape ? 110 : 82;
  let y = height - 56;

  if (title) {
    page.drawText(toWinAnsiSafe(title).slice(0, 90), {
      x: marginX,
      y,
      size: 16,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 28;
  }

  for (const rawLine of lines) {
    const wrapped = wrapTextLines(toWinAnsiSafe(rawLine), maxChars);
    for (const line of wrapped) {
      if (y < 52) {
        page = doc.addPage(pageSize);
        y = height - 52;
      }
      if (line.length > 0) {
        page.drawText(line, {
          x: marginX,
          y,
          size: 10.5,
          font: fontRegular,
          color: rgb(0.15, 0.18, 0.25),
        });
      }
      y -= 15.5;
    }
  }

  const bytes = await doc.save({ useObjectStreams: false });
  return Buffer.from(bytes);
}

export async function processPdfTool(
  toolId: string,
  files: UploadedInputFile[],
  options: Record<string, unknown> = {}
): Promise<PdfProcessResult> {
  const firstFile = files[0];
  const baseName = firstFile ? sanitizeFilename(firstFile.originalname).replace(/\.[^.]+$/, '') : 'document';

  switch (toolId) {
    case 'merge-pdf': {
      if (files.length < 2) {
        throw new Error('Please upload at least 2 PDF files to merge.');
      }
      const merged = await PDFDocument.create();
      for (const file of files) {
        if (!validateMagicBytes(file.buffer, 'pdf')) {
          throw new Error(`"${file.originalname}" is not a valid PDF file.`);
        }
        const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const bytes = await merged.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_merged.pdf`,
        mimeType: 'application/pdf',
        pageCount: merged.getPageCount(),
        summary: `Merged ${files.length} PDF files into ${merged.getPageCount()} pages.`,
      };
    }

    case 'split-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file to split.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      const splitMode = String(options.splitMode || 'all');
      const rangeSpec = String(options.ranges || '');

      const zip = new JSZip();
      let partIndex = 1;

      if (splitMode === 'ranges' && rangeSpec.trim()) {
        const groups = rangeSpec.split(';').map((g) => g.trim()).filter(Boolean);
        const specs = groups.length > 0 ? groups : [rangeSpec];
        for (const spec of specs) {
          const pages = parsePageRangeSpec(spec, total, { preserveOrder: true, deduplicate: true });
          if (pages.length === 0) continue;
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, pages.map((p) => p - 1));
          copied.forEach((p) => out.addPage(p));
          const bytes = await out.save({ useObjectStreams: false });
          if (specs.length === 1) {
            return {
              buffer: Buffer.from(bytes),
              fileName: `${baseName}_split.pdf`,
              mimeType: 'application/pdf',
              pageCount: out.getPageCount(),
              summary: `Extracted ${out.getPageCount()} pages from "${firstFile.originalname}".`,
            };
          }
          zip.file(`${baseName}_part_${partIndex++}.pdf`, bytes);
        }
      } else {
        const everyN = Math.max(1, Number(options.everyN || 1));
        for (let i = 0; i < total; i += everyN) {
          const out = await PDFDocument.create();
          const indices = [];
          for (let j = i; j < Math.min(i + everyN, total); j++) indices.push(j);
          const copied = await out.copyPages(src, indices);
          copied.forEach((p) => out.addPage(p));
          const bytes = await out.save({ useObjectStreams: false });
          zip.file(`${baseName}_part_${partIndex++}.pdf`, bytes);
        }
      }

      const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
      return {
        buffer: zipBuf,
        fileName: `${baseName}_split.zip`,
        mimeType: 'application/zip',
        pageCount: total,
        summary: `Split ${total} pages into ${partIndex - 1} separate PDF files (ZIP).`,
      };
    }

    case 'organize-pdf':
    case 'reorder-pages': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      let sequence: { page: number; rotate?: number }[] = [];

      if (Array.isArray(options.pageSequence) && options.pageSequence.length > 0) {
        sequence = (options.pageSequence as { page: number; rotate?: number }[]).filter(
          (item) => item.page >= 1 && item.page <= total
        );
      } else if (typeof options.orderSpec === 'string' && options.orderSpec.trim()) {
        const parsed = parsePageRangeSpec(options.orderSpec, total, { preserveOrder: true, deduplicate: false });
        sequence = parsed.map((p) => ({ page: p }));
      } else {
        sequence = Array.from({ length: total }, (_, idx) => ({ page: idx + 1 }));
      }

      if (sequence.length === 0) {
        throw new Error('At least one valid page must remain in the organized PDF.');
      }

      const out = await PDFDocument.create();
      for (const item of sequence) {
        const [copied] = await out.copyPages(src, [item.page - 1]);
        if (item.rotate) {
          const currentRot = copied.getRotation().angle;
          copied.setRotation(degrees((currentRot + item.rotate) % 360));
        }
        out.addPage(copied);
      }
      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_organized.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Organized document into ${out.getPageCount()} pages.`,
      };
    }

    case 'extract-pages': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      const pages = parsePageRangeSpec(String(options.pages || '1'), total, {
        preserveOrder: true,
        deduplicate: true,
      });
      if (pages.length === 0) {
        throw new Error(`Specify valid page numbers between 1 and ${total}.`);
      }
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, pages.map((p) => p - 1));
      copied.forEach((p) => out.addPage(p));
      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_extracted.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Extracted ${out.getPageCount()} page(s): ${pages.join(', ')}.`,
      };
    }

    case 'delete-pages': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      const toDelete = new Set(
        parsePageRangeSpec(String(options.pages || ''), total, { deduplicate: true })
      );
      if (toDelete.size === 0) {
        throw new Error(`Specify pages to delete (1-${total}).`);
      }
      const keepIndices = [];
      for (let i = 1; i <= total; i++) {
        if (!toDelete.has(i)) keepIndices.push(i - 1);
      }
      if (keepIndices.length === 0) {
        throw new Error('Cannot delete every page in the document.');
      }
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, keepIndices);
      copied.forEach((p) => out.addPage(p));
      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_trimmed.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Deleted ${toDelete.size} page(s); ${out.getPageCount()} pages remain.`,
      };
    }

    case 'duplicate-pages': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      const toDuplicate = new Set(
        parsePageRangeSpec(String(options.pages || '1'), total, { deduplicate: true })
      );
      const copies = Math.min(10, Math.max(1, Number(options.copies || 1)));
      const out = await PDFDocument.create();
      for (let i = 1; i <= total; i++) {
        const [orig] = await out.copyPages(src, [i - 1]);
        out.addPage(orig);
        if (toDuplicate.has(i)) {
          for (let c = 0; c < copies; c++) {
            const [dup] = await out.copyPages(src, [i - 1]);
            out.addPage(dup);
          }
        }
      }
      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_duplicated.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Duplicated selected pages; output now has ${out.getPageCount()} pages.`,
      };
    }

    case 'rotate-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = doc.getPageCount();
      const angle = Number(options.angle || 90);
      const targetSpec = String(options.pages || '').trim();
      const targetSet = targetSpec
        ? new Set(parsePageRangeSpec(targetSpec, total, { deduplicate: true }))
        : null;

      doc.getPages().forEach((page, idx) => {
        if (!targetSet || targetSet.has(idx + 1)) {
          const cur = page.getRotation().angle;
          page.setRotation(degrees((cur + angle) % 360));
        }
      });

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_rotated.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Rotated ${targetSet ? targetSet.size : total} page(s) by ${angle} degrees.`,
      };
    }

    case 'insert-blank-pages': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const total = src.getPageCount();
      const afterPage = Math.min(total, Math.max(0, Number(options.afterPage ?? total)));
      const blankCount = Math.min(20, Math.max(1, Number(options.count || 1)));
      const firstSize = src.getPage(0).getSize();
      const out = await PDFDocument.create();

      if (afterPage === 0) {
        for (let b = 0; b < blankCount; b++) out.addPage([firstSize.width, firstSize.height]);
      }
      for (let i = 1; i <= total; i++) {
        const [copied] = await out.copyPages(src, [i - 1]);
        out.addPage(copied);
        if (i === afterPage) {
          const sz = copied.getSize();
          for (let b = 0; b < blankCount; b++) out.addPage([sz.width, sz.height]);
        }
      }

      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_with_blanks.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Inserted ${blankCount} blank page(s) after page ${afterPage}.`,
      };
    }

    case 'compress-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const level = String(options.level || 'balanced'); // 'high' | 'balanced' | 'maximum'
      const preset =
        level === 'high' ? '/printer' : level === 'maximum' ? '/screen' : '/ebook';
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        const outPath = path.join(workDir, 'compressed.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript([
          '-sDEVICE=pdfwrite',
          '-dCompatibilityLevel=1.4',
          `-dPDFSETTINGS=${preset}`,
          '-dDetectDuplicateImages=true',
          '-dCompressFonts=true',
          '-dSubsetFonts=true',
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        let resultBuf = await fs.readFile(outPath);
        // Also test pdf-lib object stream compaction in case gs slightly grew a tiny vector PDF
        const pdfDoc = await PDFDocument.load(resultBuf, { ignoreEncryption: true });
        const compactBuf = Buffer.from(await pdfDoc.save({ useObjectStreams: true }));
        if (compactBuf.length < resultBuf.length) {
          resultBuf = compactBuf;
        }
        const originalSize = firstFile.buffer.length;
        const compressedSize = resultBuf.length;
        const deltaPct = Math.round(((originalSize - compressedSize) / originalSize) * 100);
        return {
          buffer: resultBuf,
          fileName: `${baseName}_compressed.pdf`,
          mimeType: 'application/pdf',
          pageCount: pdfDoc.getPageCount(),
          summary:
            deltaPct > 0
              ? `Compressed by ${deltaPct}% (${originalSize} B -> ${compressedSize} B) using ${level} preset.`
              : `Optimized stream tables (${originalSize} B -> ${compressedSize} B) using ${level} preset.`,
          metadata: {
            originalBytes: originalSize,
            compressedBytes: compressedSize,
            savedPercent: Math.max(0, deltaPct),
            level,
          },
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'pdf-to-word': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const info = await extractPdfDetails(firstFile.buffer);
      const children: docxLib.Paragraph[] = [];
      for (const page of info.pages) {
        children.push(
          new docxLib.Paragraph({
            heading: docxLib.HeadingLevel.HEADING_2,
            children: [new docxLib.TextRun(`Page ${page.pageNumber}`)],
            spacing: { before: 240, after: 120 },
          })
        );
        const lines = page.text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length === 0) {
          children.push(
            new docxLib.Paragraph({
              children: [new docxLib.TextRun('(No selectable text found on this page)')],
            })
          );
        } else {
          for (const line of lines) {
            children.push(
              new docxLib.Paragraph({
                children: [new docxLib.TextRun(line)],
                spacing: { after: 100 },
              })
            );
          }
        }
      }
      const wordDoc = new docxLib.Document({
        sections: [{ children }],
      });
      const docxBuf = await docxLib.Packer.toBuffer(wordDoc);
      return {
        buffer: Buffer.from(docxBuf),
        fileName: `${baseName}.docx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        pageCount: info.pageCount,
        summary: `Converted ${info.pageCount} PDF page(s) to an editable Word (.docx) document.`,
      };
    }

    case 'pdf-to-excel':
    case 'extract-tables': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const info = await extractPdfDetails(firstFile.buffer);
      const wb = XLSX.utils.book_new();
      for (const page of info.pages) {
        const rows = page.text
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0)
          .map((line) => line.split(/\s{2,}|\t|\s\|\s/).map((cell) => cell.trim()));
        const ws = XLSX.utils.aoa_to_sheet(rows.length > 0 ? rows : [['(Empty page)']]);
        XLSX.utils.book_append_sheet(wb, ws, `Page_${page.pageNumber}`);
      }
      const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      return {
        buffer: xlsxBuf,
        fileName: `${baseName}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pageCount: info.pageCount,
        summary: `Extracted tabular data from ${info.pageCount} page(s) into Excel (.xlsx).`,
      };
    }

    case 'pdf-to-powerpoint': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript([
          '-sDEVICE=png16m',
          '-r150',
          `-sOutputFile=${path.join(workDir, 'slide_%03d.png')}`,
          inPath,
        ]);
        const entries = (await fs.readdir(workDir))
          .filter((f) => f.endsWith('.png'))
          .sort();
        if (entries.length === 0) {
          throw new Error('Unable to rasterize PDF pages for slides.');
        }

        const pptx = new PptxGenJS();
        pptx.layout = 'LAYOUT_16x9';
        for (const imgName of entries) {
          const slide = pptx.addSlide();
          const imgBuf = await fs.readFile(path.join(workDir, imgName));
          slide.addImage({
            data: `data:image/png;base64,${imgBuf.toString('base64')}`,
            x: 0.4,
            y: 0.3,
            w: 9.2,
            h: 5.0,
            sizing: { type: 'contain', w: 9.2, h: 5.0 },
          });
        }
        const pptxOut = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
        return {
          buffer: pptxOut,
          fileName: `${baseName}.pptx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          pageCount: entries.length,
          summary: `Created a ${entries.length}-slide PowerPoint (.pptx) presentation.`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'pdf-to-jpg':
    case 'pdf-to-png':
    case 'extract-images': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const isPng = toolId === 'pdf-to-png' || toolId === 'extract-images';
      const dpi = Math.min(300, Math.max(72, Number(options.dpi || 150)));
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        const ext = isPng ? 'png' : 'jpg';
        const device = isPng ? 'png16m' : 'jpeg';
        await runGhostscript([
          `-sDEVICE=${device}`,
          `-r${dpi}`,
          `-sOutputFile=${path.join(workDir, `page_%03d.${ext}`)}`,
          inPath,
        ]);
        const entries = (await fs.readdir(workDir))
          .filter((f) => f.endsWith(`.${ext}`))
          .sort();
        if (entries.length === 0) {
          throw new Error('No page images could be rendered.');
        }
        if (entries.length === 1 && toolId !== 'extract-images') {
          const singleBuf = await fs.readFile(path.join(workDir, entries[0]));
          return {
            buffer: singleBuf,
            fileName: `${baseName}_page_1.${ext}`,
            mimeType: isPng ? 'image/png' : 'image/jpeg',
            pageCount: 1,
            summary: `Rendered page 1 at ${dpi} DPI as ${ext.toUpperCase()}.`,
          };
        }
        const zip = new JSZip();
        for (const fname of entries) {
          zip.file(fname, await fs.readFile(path.join(workDir, fname)));
        }
        const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
        return {
          buffer: zipBuf,
          fileName: `${baseName}_${ext}_pages.zip`,
          mimeType: 'application/zip',
          pageCount: entries.length,
          summary: `Exported ${entries.length} ${ext.toUpperCase()} image(s) at ${dpi} DPI into ZIP.`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'word-to-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'zip')) {
        throw new Error('Please upload a valid .docx Word document.');
      }
      const { value } = await mammoth.extractRawText({ buffer: firstFile.buffer });
      const lines = value.split(/\r?\n/);
      const pdfBuf = await renderTextLinesToPdf(baseName, lines);
      const doc = await PDFDocument.load(pdfBuf);
      return {
        buffer: pdfBuf,
        fileName: `${baseName}.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Converted Word document into a ${doc.getPageCount()}-page PDF.`,
      };
    }

    case 'excel-to-pdf': {
      if (!firstFile) {
        throw new Error('Please upload a valid .xlsx or .csv file.');
      }
      const wb = XLSX.read(firstFile.buffer, { type: 'buffer' });
      const lines: string[] = [];
      for (const sheetName of wb.SheetNames) {
        lines.push(`=== Sheet: ${sheetName} ===`);
        const sheet = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<(string | number | boolean)[]>(sheet, { header: 1 });
        for (const row of rows) {
          lines.push(row.map((cell) => String(cell ?? '')).join('  |  '));
        }
        lines.push('');
      }
      const pdfBuf = await renderTextLinesToPdf(baseName, lines, true);
      const doc = await PDFDocument.load(pdfBuf);
      return {
        buffer: pdfBuf,
        fileName: `${baseName}.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Converted ${wb.SheetNames.length} spreadsheet tab(s) into a ${doc.getPageCount()}-page landscape PDF.`,
      };
    }

    case 'powerpoint-to-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'zip')) {
        throw new Error('Please upload a valid .pptx PowerPoint file.');
      }
      const zip = await JSZip.loadAsync(firstFile.buffer);
      const slideNames = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
        .sort((a, b) => {
          const na = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0);
          const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0);
          return na - nb;
        });
      if (slideNames.length === 0) {
        throw new Error('No slides found inside this .pptx archive.');
      }
      const doc = await PDFDocument.create();
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
      const fontReg = await doc.embedFont(StandardFonts.Helvetica);

      for (let i = 0; i < slideNames.length; i++) {
        const xml = await zip.files[slideNames[i]].async('string');
        const textMatches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
          m[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .trim()
        );
        const page = doc.addPage([960, 540]);
        page.drawRectangle({ x: 0, y: 0, width: 960, height: 540, color: rgb(0.98, 0.99, 1) });
        page.drawText(`Slide ${i + 1}`, {
          x: 48,
          y: 492,
          size: 11,
          font: fontBold,
          color: rgb(0.39, 0.4, 0.95),
        });
        let y = 450;
        for (const chunk of textMatches) {
          if (!chunk) continue;
          const wrapped = wrapTextLines(toWinAnsiSafe(chunk), 85);
          for (const line of wrapped) {
            if (y < 48) break;
            page.drawText(line, {
              x: 48,
              y,
              size: y === 450 ? 20 : 13,
              font: y === 450 ? fontBold : fontReg,
              color: rgb(0.08, 0.12, 0.2),
            });
            y -= y === 450 ? 30 : 20;
          }
          y -= 6;
        }
      }
      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Converted ${slideNames.length} PowerPoint slide(s) to PDF.`,
      };
    }

    case 'jpg-to-pdf':
    case 'png-to-pdf':
    case 'scan-to-pdf': {
      if (files.length === 0) {
        throw new Error('Please upload at least one JPG or PNG image.');
      }
      const doc = await PDFDocument.create();
      const margin = Number(options.margin ?? 24);
      for (const file of files) {
        const isPng = validateMagicBytes(file.buffer, 'png');
        const isJpg = validateMagicBytes(file.buffer, 'jpg');
        if (!isPng && !isJpg) {
          throw new Error(`"${file.originalname}" is not a valid PNG or JPG image.`);
        }
        const embedded = isPng
          ? await doc.embedPng(file.buffer)
          : await doc.embedJpg(file.buffer);
        const page = doc.addPage(PageSizes.A4);
        const { width, height } = page.getSize();
        const maxW = width - margin * 2;
        const maxH = height - margin * 2;
        const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        page.drawImage(embedded, {
          x: (width - drawW) / 2,
          y: (height - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }
      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_images.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Combined ${files.length} image(s) into a ${doc.getPageCount()}-page PDF.`,
      };
    }

    case 'html-to-pdf': {
      const htmlRaw =
        String(options.htmlContent || '').trim() ||
        (firstFile ? firstFile.buffer.toString('utf8') : '');
      if (!htmlRaw) {
        throw new Error('Provide HTML markup or upload an .html file.');
      }
      const stripped = htmlRaw
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<\/(h[1-6]|p|div|li|tr|br)>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/[ \t]+/g, ' ');
      const lines = stripped.split(/\r?\n/).map((l) => l.trim());
      const pdfBuf = await renderTextLinesToPdf('HTML Document Export', lines);
      const doc = await PDFDocument.load(pdfBuf);
      return {
        buffer: pdfBuf,
        fileName: `${baseName || 'html_export'}.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Rendered HTML content into a ${doc.getPageCount()}-page PDF.`,
      };
    }

    case 'url-to-pdf': {
      const rawUrl = String(options.url || '');
      const safeUrl = validatePublicHttpUrl(rawUrl);
      const response = await fetch(safeUrl.toString(), {
        headers: { 'User-Agent': 'PDFNova-Fetcher/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        throw new Error(`URL returned HTTP ${response.status}.`);
      }
      const html = await response.text();
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : safeUrl.hostname;
      const bodyText = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<\/(h[1-6]|p|div|li|tr|article|section)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+\n/g, '\n')
        .replace(/[ \t]+/g, ' ');
      const lines = [
        `Source: ${safeUrl.toString()}`,
        `Captured: ${new Date().toISOString()}`,
        '',
        ...bodyText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
      ];
      const pdfBuf = await renderTextLinesToPdf(title, lines);
      const doc = await PDFDocument.load(pdfBuf);
      return {
        buffer: pdfBuf,
        fileName: `${sanitizeFilename(safeUrl.hostname, 'webpage')}.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Captured ${safeUrl.hostname} into a ${doc.getPageCount()}-page PDF.`,
      };
    }

    case 'pdf-to-pdfa': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        const outPath = path.join(workDir, 'pdfa.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript([
          '-dPDFA=2',
          '-dPDFACompatibilityPolicy=1',
          '-sProcessColorModel=DeviceRGB',
          '-sDEVICE=pdfwrite',
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const outBuf = await fs.readFile(outPath);
        const doc = await PDFDocument.load(outBuf, { ignoreEncryption: true });
        return {
          buffer: outBuf,
          fileName: `${baseName}_PDFA.pdf`,
          mimeType: 'application/pdf',
          pageCount: doc.getPageCount(),
          summary: `Converted document to archival PDF/A-2 format (${doc.getPageCount()} pages).`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'pdf-to-markdown':
    case 'pdf-to-text':
    case 'extract-text': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const info = await extractPdfDetails(firstFile.buffer);
      const isMd = toolId === 'pdf-to-markdown';
      const content = isMd
        ? info.pages
            .map((p) => `## Page ${p.pageNumber}\n\n${p.text}`)
            .join('\n\n---\n\n')
        : info.fullText;
      return {
        buffer: Buffer.from(content, 'utf8'),
        fileName: `${baseName}.${isMd ? 'md' : 'txt'}`,
        mimeType: isMd ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8',
        pageCount: info.pageCount,
        extractedText: content,
        summary: `Extracted ${content.length.toLocaleString()} characters across ${info.pageCount} page(s).`,
      };
    }

    case 'extract-links': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const info = await extractPdfDetails(firstFile.buffer);
      const reportLines =
        info.links.length > 0
          ? info.links.map((l) => `[Page ${l.page}] ${l.url}`)
          : ['No external URLs or link annotations were detected in this PDF.'];
      const txt = reportLines.join('\n');
      return {
        buffer: Buffer.from(txt, 'utf8'),
        fileName: `${baseName}_links.txt`,
        mimeType: 'text/plain; charset=utf-8',
        pageCount: info.pageCount,
        extractedText: txt,
        summary: `Found ${info.links.length} link(s) across ${info.pageCount} page(s).`,
      };
    }

    case 'edit-pdf':
    case 'add-text':
    case 'add-images':
    case 'add-shapes':
    case 'highlight-text':
    case 'draw-annotations':
    case 'add-comments': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
      const annotations = (Array.isArray(options.annotations) ? options.annotations : []) as AnnotationItem[];

      if (annotations.length === 0) {
        throw new Error('Add at least one text block, highlight, shape, drawing, comment, or image before applying.');
      }

      const pages = doc.getPages();
      for (const item of annotations) {
        const page = pages[Math.max(0, Math.min(pages.length - 1, (item.page || 1) - 1))];
        const { width, height } = page.getSize();
        const [r, g, b] = hexToRgbTuple(item.color);
        const px = item.x * width;
        const pyTop = item.y * height;

        if (item.type === 'text') {
          const fSize = Math.min(72, Math.max(8, Number(item.fontSize || 16)));
          page.drawText(toWinAnsiSafe(item.text || ''), {
            x: px,
            y: height - pyTop - fSize,
            size: fSize,
            font,
            color: rgb(r, g, b),
          });
        } else if (item.type === 'highlight') {
          const bw = (item.w || 0.25) * width;
          const bh = (item.h || 0.04) * height;
          page.drawRectangle({
            x: px,
            y: height - pyTop - bh,
            width: bw,
            height: bh,
            color: rgb(r || 1, g || 0.92, b || 0.2),
            opacity: item.opacity ?? 0.35,
          });
        } else if (item.type === 'rect') {
          const bw = (item.w || 0.2) * width;
          const bh = (item.h || 0.12) * height;
          page.drawRectangle({
            x: px,
            y: height - pyTop - bh,
            width: bw,
            height: bh,
            borderColor: rgb(r, g, b),
            borderWidth: 2,
            opacity: item.opacity ?? 1,
          });
        } else if (item.type === 'circle') {
          const radius = Math.max(10, ((item.w || 0.1) * width) / 2);
          page.drawCircle({
            x: px + radius,
            y: height - pyTop - radius,
            size: radius,
            borderColor: rgb(r, g, b),
            borderWidth: 2,
          });
        } else if (item.type === 'line') {
          const x2 = (item.x2 ?? item.x + 0.2) * width;
          const y2 = (item.y2 ?? item.y) * height;
          page.drawLine({
            start: { x: px, y: height - pyTop },
            end: { x: x2, y: height - y2 },
            thickness: 2,
            color: rgb(r, g, b),
          });
        } else if (item.type === 'freehand' && Array.isArray(item.points) && item.points.length > 1) {
          for (let i = 1; i < item.points.length; i++) {
            const p0 = item.points[i - 1];
            const p1 = item.points[i];
            page.drawLine({
              start: { x: p0.x * width, y: height - p0.y * height },
              end: { x: p1.x * width, y: height - p1.y * height },
              thickness: 2.2,
              color: rgb(r, g, b),
            });
          }
        } else if (item.type === 'comment') {
          const boxW = 165;
          const boxH = 48;
          const bx = Math.min(width - boxW - 12, px);
          const by = Math.max(12, height - pyTop - boxH);
          page.drawRectangle({
            x: bx,
            y: by,
            width: boxW,
            height: boxH,
            color: rgb(0.99, 0.96, 0.78),
            borderColor: rgb(0.85, 0.65, 0.12),
            borderWidth: 1,
          });
          page.drawText('Note:', { x: bx + 8, y: by + boxH - 14, size: 8.5, font: fontBold, color: rgb(0.35, 0.25, 0.05) });
          page.drawText(toWinAnsiSafe(item.text || 'Comment').slice(0, 56), {
            x: bx + 8,
            y: by + boxH - 28,
            size: 8.5,
            font,
            color: rgb(0.15, 0.15, 0.15),
          });
        } else if (item.type === 'image' && item.imageDataUrl) {
          const match = item.imageDataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
          if (match) {
            const imgBytes = Buffer.from(match[2], 'base64');
            const embedded =
              match[1].toLowerCase() === 'png'
                ? await doc.embedPng(imgBytes)
                : await doc.embedJpg(imgBytes);
            const dw = (item.w || 0.25) * width;
            const dh = dw * (embedded.height / embedded.width);
            page.drawImage(embedded, {
              x: px,
              y: height - pyTop - dh,
              width: dw,
              height: dh,
            });
          }
        }
      }

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_edited.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Applied ${annotations.length} annotation(s) permanently to "${firstFile.originalname}".`,
      };
    }

    case 'add-watermark': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const text = toWinAnsiSafe(String(options.text || 'CONFIDENTIAL')).trim() || 'CONFIDENTIAL';
      const opacity = Math.min(0.9, Math.max(0.08, Number(options.opacity ?? 0.25)));
      const fontSize = Math.min(96, Math.max(16, Number(options.fontSize ?? 44)));
      const angle = Number(options.angle ?? 35);
      const [r, g, b] = hexToRgbTuple(String(options.color || '#4F46E5'));

      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(text, fontSize);
        page.drawText(text, {
          x: Math.max(24, (width - textWidth * Math.cos((angle * Math.PI) / 180)) / 2),
          y: height / 2,
          size: fontSize,
          font,
          color: rgb(r, g, b),
          opacity,
          rotate: degrees(angle),
        });
      }
      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_watermarked.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Stamped watermark "${text}" on all ${doc.getPageCount()} pages.`,
      };
    }

    case 'add-page-numbers': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const total = doc.getPageCount();
      const position = String(options.position || 'bottom-center');
      const format = String(options.format || 'Page {n} of {total}');
      const startAt = Number(options.startAt ?? 1);

      doc.getPages().forEach((page, idx) => {
        const { width, height } = page.getSize();
        const label = toWinAnsiSafe(
          format
            .replace('{n}', String(idx + startAt))
            .replace('{total}', String(total + startAt - 1))
        );
        const tw = font.widthOfTextAtSize(label, 10);
        const y = position.startsWith('top') ? height - 28 : 22;
        const x = position.endsWith('left')
          ? 36
          : position.endsWith('right')
          ? width - tw - 36
          : (width - tw) / 2;
        page.drawText(label, { x, y, size: 10, font, color: rgb(0.25, 0.3, 0.4) });
      });

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_numbered.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Added page numbers to ${total} page(s).`,
      };
    }

    case 'headers-footers': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const headerText = toWinAnsiSafe(String(options.headerText || ''));
      const footerText = toWinAnsiSafe(String(options.footerText || ''));
      const total = doc.getPageCount();

      doc.getPages().forEach((page, idx) => {
        const { width, height } = page.getSize();
        if (headerText) {
          const hLabel = headerText.replace('{n}', String(idx + 1)).replace('{total}', String(total));
          page.drawText(hLabel, { x: 40, y: height - 28, size: 9.5, font, color: rgb(0.3, 0.35, 0.45) });
        }
        if (footerText) {
          const fLabel = footerText.replace('{n}', String(idx + 1)).replace('{total}', String(total));
          page.drawText(fLabel, { x: 40, y: 20, size: 9.5, font, color: rgb(0.3, 0.35, 0.45) });
        }
      });

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_headers_footers.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Applied headers and footers across ${total} page(s).`,
      };
    }

    case 'crop-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const top = Math.max(0, Number(options.top ?? 24));
      const right = Math.max(0, Number(options.right ?? 24));
      const bottom = Math.max(0, Number(options.bottom ?? 24));
      const left = Math.max(0, Number(options.left ?? 24));

      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        const newW = Math.max(72, width - left - right);
        const newH = Math.max(72, height - top - bottom);
        page.setCropBox(left, bottom, newW, newH);
        page.setMediaBox(left, bottom, newW, newH);
      }

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_cropped.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Cropped margins (T:${top} R:${right} B:${bottom} L:${left} pt) on ${doc.getPageCount()} pages.`,
      };
    }

    case 'fill-forms': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const form = doc.getForm();
      const fieldValues = (options.formValues || {}) as Record<string, string>;
      let filledCount = 0;

      for (const field of form.getFields()) {
        const fname = field.getName();
        if (fname in fieldValues) {
          const val = String(fieldValues[fname] ?? '');
          if ('setText' in field && typeof (field as { setText: (v: string) => void }).setText === 'function') {
            (field as { setText: (v: string) => void }).setText(val);
            filledCount++;
          } else if (val === 'true' && 'check' in field && typeof (field as { check: () => void }).check === 'function') {
            (field as { check: () => void }).check();
            filledCount++;
          } else if (val === 'false' && 'uncheck' in field && typeof (field as { uncheck: () => void }).uncheck === 'function') {
            (field as { uncheck: () => void }).uncheck();
            filledCount++;
          }
        }
      }
      if (options.flatten) {
        form.flatten();
      }
      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_filled.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Updated ${filledCount} form field(s)${options.flatten ? ' and flattened form' : ''}.`,
      };
    }

    case 'sign-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const targetPageNum = Math.min(doc.getPageCount(), Math.max(1, Number(options.page || 1)));
      const page = doc.getPage(targetPageNum - 1);
      const { width, height } = page.getSize();
      const nx = Math.min(0.85, Math.max(0.05, Number(options.x ?? 0.62)));
      const ny = Math.min(0.9, Math.max(0.05, Number(options.y ?? 0.78)));

      const sigDataUrl = String(options.signatureDataUrl || '');
      const typedName = toWinAnsiSafe(String(options.typedSignature || '').trim());

      if (sigDataUrl.startsWith('data:image/png;base64,')) {
        const pngBytes = Buffer.from(sigDataUrl.replace('data:image/png;base64,', ''), 'base64');
        const img = await doc.embedPng(pngBytes);
        const drawW = 150;
        const drawH = drawW * (img.height / img.width);
        page.drawImage(img, {
          x: nx * width,
          y: height - ny * height - drawH,
          width: drawW,
          height: drawH,
        });
      } else if (typedName) {
        const italicFont = await doc.embedFont(StandardFonts.TimesRomanBoldItalic);
        page.drawText(typedName, {
          x: nx * width,
          y: height - ny * height - 24,
          size: 22,
          font: italicFont,
          color: rgb(0.08, 0.14, 0.35),
        });
      } else {
        throw new Error('Draw or type a signature before signing the PDF.');
      }

      const bytes = await doc.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_signed.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Placed signature on page ${targetPageNum}.`,
      };
    }

    case 'protect-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const password = String(options.password || '');
      if (password.length < 3) {
        throw new Error('Please enter a password of at least 3 characters.');
      }
      const ownerPass = String(options.ownerPassword || `${password}_owner`);
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        const outPath = path.join(workDir, 'protected.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript([
          '-sDEVICE=pdfwrite',
          `-sOwnerPassword=${ownerPass}`,
          `-sUserPassword=${password}`,
          '-dEncryptionR=3',
          '-dKeyLength=128',
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const outBuf = await fs.readFile(outPath);
        const info = await PDFDocument.load(outBuf, { ignoreEncryption: true });
        return {
          buffer: outBuf,
          fileName: `${baseName}_protected.pdf`,
          mimeType: 'application/pdf',
          pageCount: info.getPageCount(),
          summary: `Encrypted PDF with 128-bit password protection.`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'unlock-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const password = String(options.password || '');
      if (!password) {
        throw new Error('Enter the authorized document password to unlock this PDF.');
      }
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'input.pdf');
        const outPath = path.join(workDir, 'unlocked.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript([
          '-sDEVICE=pdfwrite',
          `-sPDFPassword=${password}`,
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const outBuf = await fs.readFile(outPath);
        const doc = await PDFDocument.load(outBuf);
        return {
          buffer: outBuf,
          fileName: `${baseName}_unlocked.pdf`,
          mimeType: 'application/pdf',
          pageCount: doc.getPageCount(),
          summary: `Unlocked PDF cleanly (${doc.getPageCount()} pages).`,
        };
      } catch {
        throw new Error('Unable to unlock PDF. Verify that the provided password is correct.');
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'redact-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const boxes = (Array.isArray(options.redactions) ? options.redactions : []) as {
        page: number;
        x: number;
        y: number;
        w: number;
        h: number;
      }[];
      if (boxes.length === 0) {
        throw new Error('Draw at least one redaction box on the page preview before applying permanent redaction.');
      }

      // Draw black redaction boxes, then rasterize affected document via Ghostscript so text cannot be recovered
      const tempDoc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const pages = tempDoc.getPages();
      for (const box of boxes) {
        const page = pages[Math.max(0, Math.min(pages.length - 1, (box.page || 1) - 1))];
        const { width, height } = page.getSize();
        page.drawRectangle({
          x: box.x * width,
          y: height - box.y * height - box.h * height,
          width: box.w * width,
          height: box.h * height,
          color: rgb(0, 0, 0),
        });
      }
      const markedBytes = await tempDoc.save({ useObjectStreams: false });

      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'marked.pdf');
        await fs.writeFile(inPath, markedBytes);
        await runGhostscript([
          '-sDEVICE=png16m',
          '-r160',
          `-sOutputFile=${path.join(workDir, 'redacted_%03d.png')}`,
          inPath,
        ]);
        const pngFiles = (await fs.readdir(workDir)).filter((f) => f.endsWith('.png')).sort();
        const finalDoc = await PDFDocument.create();
        for (let i = 0; i < pngFiles.length; i++) {
          const imgBuf = await fs.readFile(path.join(workDir, pngFiles[i]));
          const img = await finalDoc.embedPng(imgBuf);
          const origSz = pages[i]?.getSize() || { width: 595, height: 842 };
          const p = finalDoc.addPage([origSz.width, origSz.height]);
          p.drawImage(img, { x: 0, y: 0, width: origSz.width, height: origSz.height });
        }
        const finalBytes = await finalDoc.save({ useObjectStreams: false });
        return {
          buffer: Buffer.from(finalBytes),
          fileName: `${baseName}_redacted.pdf`,
          mimeType: 'application/pdf',
          pageCount: finalDoc.getPageCount(),
          summary: `Permanently redacted ${boxes.length} region(s) and flattened text layers.`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'remove-metadata': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const clean = await PDFDocument.create();
      const copied = await clean.copyPages(src, src.getPageIndices());
      copied.forEach((p) => clean.addPage(p));
      clean.setTitle('');
      clean.setAuthor('');
      clean.setSubject('');
      clean.setKeywords([]);
      clean.setCreator('');
      clean.setProducer('');
      clean.catalog.delete(PDFName.of('Metadata'));
      const bytes = await clean.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_clean_metadata.pdf`,
        mimeType: 'application/pdf',
        pageCount: clean.getPageCount(),
        summary: `Stripped author, title, timestamps, and XMP metadata from ${clean.getPageCount()} pages.`,
      };
    }

    case 'compare-pdf': {
      if (files.length < 2) {
        throw new Error('Please upload 2 PDF files to compare.');
      }
      if (!validateMagicBytes(files[0].buffer, 'pdf') || !validateMagicBytes(files[1].buffer, 'pdf')) {
        throw new Error('Both uploaded files must be valid PDFs.');
      }
      const a = await extractPdfDetails(files[0].buffer);
      const b = await extractPdfDetails(files[1].buffer);
      const linesA = new Set(a.fullText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
      const linesB = new Set(b.fullText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
      const added = [...linesB].filter((l) => !linesA.has(l));
      const removed = [...linesA].filter((l) => !linesB.has(l));

      const reportLines = [
        `Document A: ${files[0].originalname} (${a.pageCount} pages)`,
        `Document B: ${files[1].originalname} (${b.pageCount} pages)`,
        `Summary: ${added.length} added line(s), ${removed.length} removed line(s).`,
        '',
        '--- ADDED IN DOCUMENT B ---',
        ...(added.length > 0 ? added.slice(0, 120).map((l) => `+ ${l}`) : ['(None)']),
        '',
        '--- REMOVED FROM DOCUMENT A ---',
        ...(removed.length > 0 ? removed.slice(0, 120).map((l) => `- ${l}`) : ['(None)']),
      ];

      const pdfBuf = await renderTextLinesToPdf('PDF Comparison Diff Report', reportLines);
      const doc = await PDFDocument.load(pdfBuf);
      return {
        buffer: pdfBuf,
        fileName: `comparison_report.pdf`,
        mimeType: 'application/pdf',
        pageCount: doc.getPageCount(),
        summary: `Compared ${files[0].originalname} vs ${files[1].originalname}: +${added.length} / -${removed.length} lines.`,
        metadata: {
          docAPages: a.pageCount,
          docBPages: b.pageCount,
          addedLines: added.slice(0, 40),
          removedLines: removed.slice(0, 40),
        },
      };
    }

    case 'repair-pdf': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a PDF file to repair.');
      }
      const workDir = await createTempWorkDir();
      try {
        const inPath = path.join(workDir, 'damaged.pdf');
        const outPath = path.join(workDir, 'repaired.pdf');
        await fs.writeFile(inPath, firstFile.buffer);
        await runGhostscript(['-sDEVICE=pdfwrite', `-sOutputFile=${outPath}`, inPath]);
        const repairedBuf = await fs.readFile(outPath);
        const doc = await PDFDocument.load(repairedBuf, { ignoreEncryption: true });
        return {
          buffer: repairedBuf,
          fileName: `${baseName}_repaired.pdf`,
          mimeType: 'application/pdf',
          pageCount: doc.getPageCount(),
          summary: `Rebuilt cross-reference tables and verified ${doc.getPageCount()} recoverable pages.`,
        };
      } catch {
        // Fallback repair via pdf-lib stream rebuild
        const doc = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
        const clean = await PDFDocument.create();
        const copied = await clean.copyPages(doc, doc.getPageIndices());
        copied.forEach((p) => clean.addPage(p));
        const bytes = await clean.save({ useObjectStreams: false });
        return {
          buffer: Buffer.from(bytes),
          fileName: `${baseName}_repaired.pdf`,
          mimeType: 'application/pdf',
          pageCount: clean.getPageCount(),
          summary: `Rebuilt PDF structure across ${clean.getPageCount()} pages.`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'ocr-pdf': {
      if (!firstFile) {
        throw new Error('Please upload a PDF or scanned image for OCR.');
      }
      const lang = String(options.language || 'eng');
      const useAiVision = Boolean(options.useAiVision) || lang.includes('mal');
      const workDir = await createTempWorkDir();
      try {
        let imagePaths: string[] = [];
        let origPdf: PDFDocument | null = null;

        if (validateMagicBytes(firstFile.buffer, 'pdf')) {
          origPdf = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
          const inPath = path.join(workDir, 'scan.pdf');
          await fs.writeFile(inPath, firstFile.buffer);
          await runGhostscript([
            '-sDEVICE=png16m',
            '-r150',
            `-sOutputFile=${path.join(workDir, 'ocr_%03d.png')}`,
            inPath,
          ]);
          imagePaths = (await fs.readdir(workDir))
            .filter((f) => f.endsWith('.png'))
            .sort()
            .map((f) => path.join(workDir, f));
        } else if (validateMagicBytes(firstFile.buffer, 'png') || validateMagicBytes(firstFile.buffer, 'jpg')) {
          const ext = validateMagicBytes(firstFile.buffer, 'png') ? 'png' : 'jpg';
          const p = path.join(workDir, `scan_001.${ext}`);
          await fs.writeFile(p, firstFile.buffer);
          imagePaths = [p];
        } else {
          throw new Error('Upload a PDF, PNG, or JPG scan for OCR.');
        }

        const extractedPages: string[] = [];
        const maxPages = Math.min(imagePaths.length, 6);

        if (useAiVision) {
          for (let i = 0; i < maxPages; i++) {
            const imgBuf = await fs.readFile(imagePaths[i]);
            const mime = imagePaths[i].endsWith('.jpg') ? 'image/jpeg' : 'image/png';
            const res = await runMultimodalOcr({
              imageBase64: imgBuf.toString('base64'),
              mimeType: mime,
              languageHint: lang === 'mal' ? 'Malayalam and English' : lang,
            });
            extractedPages.push(res.text);
          }
        } else {
          const worker = await createWorker(lang);
          try {
            for (let i = 0; i < maxPages; i++) {
              const { data } = await worker.recognize(imagePaths[i]);
              extractedPages.push(data.text || '');
            }
          } finally {
            await worker.terminate();
          }
        }

        // Build searchable PDF by overlaying invisible selectable text layer on original pages (or rasterized pages)
        const outDoc = origPdf ? await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true }) : await PDFDocument.create();
        const font = await outDoc.embedFont(StandardFonts.Helvetica);

        if (!origPdf) {
          for (const imgPath of imagePaths) {
            const imgBuf = await fs.readFile(imgPath);
            const embedded = imgPath.endsWith('.png') ? await outDoc.embedPng(imgBuf) : await outDoc.embedJpg(imgBuf);
            const p = outDoc.addPage([embedded.width, embedded.height]);
            p.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
          }
        }

        const outPages = outDoc.getPages();
        for (let i = 0; i < Math.min(outPages.length, extractedPages.length); i++) {
          const page = outPages[i];
          const { height } = page.getSize();
          const lines = wrapTextLines(toWinAnsiSafe(extractedPages[i]), 90).slice(0, 60);
          let y = height - 30;
          for (const line of lines) {
            if (line.trim()) {
              page.drawText(line, { x: 24, y, size: 8, font, opacity: 0.01 });
            }
            y -= 11;
          }
        }

        const combinedText = extractedPages
          .map((t, idx) => `[Page ${idx + 1}]\n${t}`)
          .join('\n\n');
        const bytes = await outDoc.save({ useObjectStreams: false });
        return {
          buffer: Buffer.from(bytes),
          fileName: `${baseName}_searchable_ocr.pdf`,
          mimeType: 'application/pdf',
          pageCount: outDoc.getPageCount(),
          extractedText: combinedText,
          summary: `OCR completed across ${maxPages} page(s) (${lang}${useAiVision ? ' · Vision OCR' : ''}).`,
        };
      } finally {
        await fs.rm(workDir, { recursive: true, force: true });
      }
    }

    case 'resize-pages':
    case 'change-dimensions': {
      if (!firstFile || !validateMagicBytes(firstFile.buffer, 'pdf')) {
        throw new Error('Please upload a valid PDF file.');
      }
      const preset = String(options.preset || 'A4');
      const presetMap: Record<string, [number, number]> = {
        A4: PageSizes.A4,
        Letter: PageSizes.Letter,
        Legal: PageSizes.Legal,
        A3: PageSizes.A3,
        A5: PageSizes.A5,
      };
      let targetW = 595.28;
      let targetH = 841.89;
      if (preset === 'Custom') {
        const mmW = Math.max(50, Math.min(2000, Number(options.widthMm || 210)));
        const mmH = Math.max(50, Math.min(2000, Number(options.heightMm || 297)));
        targetW = (mmW / 25.4) * 72;
        targetH = (mmH / 25.4) * 72;
      } else if (presetMap[preset]) {
        [targetW, targetH] = presetMap[preset];
      }
      if (options.orientation === 'landscape' && targetW < targetH) {
        [targetW, targetH] = [targetH, targetW];
      }

      const src = await PDFDocument.load(firstFile.buffer, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const embeddedPages = await out.embedPdf(src, src.getPageIndices());
      for (const emb of embeddedPages) {
        const page = out.addPage([targetW, targetH]);
        const scale = Math.min(targetW / emb.width, targetH / emb.height);
        const dw = emb.width * scale;
        const dh = emb.height * scale;
        page.drawPage(emb, {
          x: (targetW - dw) / 2,
          y: (targetH - dh) / 2,
          width: dw,
          height: dh,
        });
      }
      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `${baseName}_${preset}.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Resized ${out.getPageCount()} page(s) to ${preset} (${Math.round(targetW)}x${Math.round(targetH)} pt).`,
      };
    }

    case 'create-portfolio': {
      if (files.length === 0) {
        throw new Error('Upload at least one PDF, image, or text file to bundle into a portfolio.');
      }
      const portfolioTitle = toWinAnsiSafe(String(options.title || 'PDFNova Document Portfolio'));
      const out = await PDFDocument.create();
      out.setTitle(portfolioTitle);
      const fontBold = await out.embedFont(StandardFonts.HelveticaBold);
      const fontReg = await out.embedFont(StandardFonts.Helvetica);

      const tocPage = out.addPage(PageSizes.A4);
      const { height } = tocPage.getSize();
      tocPage.drawText(portfolioTitle, { x: 54, y: height - 72, size: 20, font: fontBold, color: rgb(0.06, 0.09, 0.16) });
      tocPage.drawText(`Portfolio Index — ${files.length} Included Document(s)`, {
        x: 54,
        y: height - 98,
        size: 11,
        font: fontReg,
        color: rgb(0.39, 0.4, 0.95),
      });

      let tocY = height - 138;
      let idx = 1;
      for (const file of files) {
        tocPage.drawText(`${idx}. ${toWinAnsiSafe(file.originalname)} (${Math.round(file.buffer.length / 1024)} KB)`, {
          x: 54,
          y: tocY,
          size: 11,
          font: fontReg,
          color: rgb(0.18, 0.22, 0.3),
        });
        tocY -= 20;
        idx++;

        if (validateMagicBytes(file.buffer, 'pdf')) {
          const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
          const copied = await out.copyPages(src, src.getPageIndices());
          copied.forEach((p) => out.addPage(p));
        } else if (validateMagicBytes(file.buffer, 'png') || validateMagicBytes(file.buffer, 'jpg')) {
          const emb = validateMagicBytes(file.buffer, 'png')
            ? await out.embedPng(file.buffer)
            : await out.embedJpg(file.buffer);
          const p = out.addPage(PageSizes.A4);
          const sz = p.getSize();
          const scale = Math.min((sz.width - 72) / emb.width, (sz.height - 72) / emb.height, 1);
          p.drawImage(emb, {
            x: (sz.width - emb.width * scale) / 2,
            y: (sz.height - emb.height * scale) / 2,
            width: emb.width * scale,
            height: emb.height * scale,
          });
        } else {
          const txtBuf = await renderTextLinesToPdf(file.originalname, file.buffer.toString('utf8').split(/\r?\n/));
          const txtDoc = await PDFDocument.load(txtBuf);
          const copied = await out.copyPages(txtDoc, txtDoc.getPageIndices());
          copied.forEach((p) => out.addPage(p));
        }
      }

      const bytes = await out.save({ useObjectStreams: false });
      return {
        buffer: Buffer.from(bytes),
        fileName: `pdfnova_portfolio.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Built PDF Portfolio with cover index and ${out.getPageCount()} total pages.`,
      };
    }

    default:
      throw new Error(`Unsupported tool ID: ${toolId}`);
  }
}

export async function generateStudentDocumentPdf(input: {
  template: 'notes' | 'assignment' | 'cover';
  title: string;
  subtitle?: string;
  authorName?: string;
  institution?: string;
  courseCode?: string;
  dateStr?: string;
  bodyText?: string;
}): Promise<{ buffer: Buffer; fileName: string; pageCount: number }> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const safeTitle = toWinAnsiSafe(input.title || 'Academic Document');
  const safeSub = toWinAnsiSafe(input.subtitle || '');
  const safeAuthor = toWinAnsiSafe(input.authorName || 'Student');
  const safeInst = toWinAnsiSafe(input.institution || 'University Department');
  const safeCourse = toWinAnsiSafe(input.courseCode || '');
  const safeDate = toWinAnsiSafe(input.dateStr || new Date().toISOString().slice(0, 10));

  if (input.template === 'cover') {
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    page.drawRectangle({ x: 48, y: height - 110, width: width - 96, height: 6, color: rgb(0.31, 0.27, 0.9) });
    if (safeInst) {
      page.drawText(safeInst.toUpperCase(), { x: 48, y: height - 92, size: 11, font: fontBold, color: rgb(0.35, 0.4, 0.5) });
    }
    if (safeCourse) {
      page.drawText(safeCourse, { x: 48, y: height - 220, size: 13, font: fontBold, color: rgb(0.31, 0.27, 0.9) });
    }
    const titleLines = wrapTextLines(safeTitle, 38);
    let ty = height - 260;
    for (const tl of titleLines) {
      page.drawText(tl, { x: 48, y: ty, size: 26, font: fontBold, color: rgb(0.06, 0.09, 0.16) });
      ty -= 34;
    }
    if (safeSub) {
      const subLines = wrapTextLines(safeSub, 60);
      ty -= 12;
      for (const sl of subLines) {
        page.drawText(sl, { x: 48, y: ty, size: 13, font: fontRegular, color: rgb(0.3, 0.36, 0.45) });
        ty -= 20;
      }
    }
    page.drawLine({ start: { x: 48, y: 150 }, end: { x: width - 48, y: 150 }, thickness: 1, color: rgb(0.85, 0.87, 0.91) });
    page.drawText(`Prepared by: ${safeAuthor}`, { x: 48, y: 120, size: 12, font: fontBold, color: rgb(0.12, 0.16, 0.24) });
    page.drawText(`Date: ${safeDate}`, { x: 48, y: 98, size: 11, font: fontRegular, color: rgb(0.4, 0.45, 0.54) });

    const bytes = await doc.save({ useObjectStreams: false });
    return {
      buffer: Buffer.from(bytes),
      fileName: `${sanitizeFilename(safeTitle, 'cover_page')}_cover.pdf`,
      pageCount: 1,
    };
  }

  // Notes or Assignment PDF
  const bodyLines = (input.bodyText || '').split(/\r?\n/);
  const headerLines = [
    safeSub ? safeSub : `${input.template === 'assignment' ? 'Assignment' : 'Study Notes'} · ${safeCourse || 'General'}`,
    `Author: ${safeAuthor}   |   Date: ${safeDate}`,
    '--------------------------------------------------------------------------------',
    '',
    ...bodyLines,
  ];
  const pdfBuf = await renderTextLinesToPdf(safeTitle, headerLines);
  const loaded = await PDFDocument.load(pdfBuf);
  return {
    buffer: pdfBuf,
    fileName: `${sanitizeFilename(safeTitle, input.template)}.pdf`,
    pageCount: loaded.getPageCount(),
  };
}
