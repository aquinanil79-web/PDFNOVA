import { PDFDocument, StandardFonts, rgb, degrees, PDFName, PageSizes } from 'pdf-lib';
import { parsePageRangeSpec } from './pdfToolCatalog';

export interface LocalProcessOutput {
  blob: Blob;
  fileName: string;
  pageCount: number;
  summary: string;
}

/**
 * Processes supported PDF operations 100% locally in the user's browser
 * using pdf-lib so sensitive documents never leave the device.
 */
export async function processPdfLocally(
  toolId: string,
  files: File[],
  options: Record<string, unknown> = {}
): Promise<LocalProcessOutput> {
  if (files.length === 0) {
    throw new Error('Select at least one file.');
  }
  const baseName = files[0].name.replace(/\.[^.]+$/, '');

  if (toolId === 'merge-pdf') {
    if (files.length < 2) throw new Error('Select at least 2 PDF files to merge.');
    const merged = await PDFDocument.create();
    for (const f of files) {
      const buf = await f.arrayBuffer();
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_merged_local.pdf`,
      pageCount: merged.getPageCount(),
      summary: `Merged ${files.length} PDFs locally in browser (${merged.getPageCount()} pages).`,
    };
  }

  if (toolId === 'rotate-pdf') {
    const buf = await files[0].arrayBuffer();
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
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
    const bytes = await doc.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_rotated_local.pdf`,
      pageCount: total,
      summary: `Rotated pages locally in browser by ${angle}°.`,
    };
  }

  if (toolId === 'extract-pages' || toolId === 'delete-pages') {
    const buf = await files[0].arrayBuffer();
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const total = src.getPageCount();
    const spec = parsePageRangeSpec(String(options.pages || '1'), total, {
      preserveOrder: true,
      deduplicate: true,
    });
    const indices =
      toolId === 'extract-pages'
        ? spec.map((p) => p - 1)
        : Array.from({ length: total }, (_, i) => i).filter((i) => !spec.includes(i + 1));
    if (indices.length === 0) throw new Error('At least one page must remain.');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_${toolId === 'extract-pages' ? 'extracted' : 'trimmed'}_local.pdf`,
      pageCount: out.getPageCount(),
      summary: `Processed ${out.getPageCount()} pages locally in browser.`,
    };
  }

  if (toolId === 'remove-metadata') {
    const buf = await files[0].arrayBuffer();
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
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
    const bytes = await clean.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_clean_local.pdf`,
      pageCount: clean.getPageCount(),
      summary: `Stripped metadata locally on your device (${clean.getPageCount()} pages).`,
    };
  }

  if (toolId === 'add-watermark') {
    const buf = await files[0].arrayBuffer();
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const text = String(options.text || 'CONFIDENTIAL').trim() || 'CONFIDENTIAL';
    const opacity = Math.min(0.9, Math.max(0.08, Number(options.opacity ?? 0.25)));
    const fontSize = Math.min(96, Math.max(16, Number(options.fontSize ?? 44)));
    const angle = Number(options.angle ?? 35);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      page.drawText(text, {
        x: Math.max(30, width / 4),
        y: height / 2,
        size: fontSize,
        font,
        color: rgb(0.31, 0.27, 0.9),
        opacity,
        rotate: degrees(angle),
      });
    }
    const bytes = await doc.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_watermarked_local.pdf`,
      pageCount: doc.getPageCount(),
      summary: `Added watermark "${text}" locally in browser.`,
    };
  }

  if (toolId === 'add-page-numbers') {
    const buf = await files[0].arrayBuffer();
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const total = doc.getPageCount();
    const position = String(options.position || 'bottom-center');
    const format = String(options.format || 'Page {n} of {total}');
    const startAt = Number(options.startAt ?? 1);
    doc.getPages().forEach((page, idx) => {
      const { width, height } = page.getSize();
      const label = format
        .replace('{n}', String(idx + startAt))
        .replace('{total}', String(total + startAt - 1));
      const tw = font.widthOfTextAtSize(label, 10);
      const y = position.startsWith('top') ? height - 28 : 22;
      const x = position.endsWith('left')
        ? 36
        : position.endsWith('right')
        ? width - tw - 36
        : (width - tw) / 2;
      page.drawText(label, { x, y, size: 10, font, color: rgb(0.25, 0.3, 0.4) });
    });
    const bytes = await doc.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_numbered_local.pdf`,
      pageCount: total,
      summary: `Added page numbers locally in browser.`,
    };
  }

  if (toolId === 'jpg-to-pdf' || toolId === 'png-to-pdf') {
    const doc = await PDFDocument.create();
    for (const f of files) {
      const bytes = await f.arrayBuffer();
      const isPng = f.type === 'image/png' || f.name.toLowerCase().endsWith('.png');
      const emb = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const page = doc.addPage(PageSizes.A4);
      const { width, height } = page.getSize();
      const scale = Math.min((width - 48) / emb.width, (height - 48) / emb.height, 1);
      page.drawImage(emb, {
        x: (width - emb.width * scale) / 2,
        y: (height - emb.height * scale) / 2,
        width: emb.width * scale,
        height: emb.height * scale,
      });
    }
    const bytes = await doc.save();
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      fileName: `${baseName}_images_local.pdf`,
      pageCount: doc.getPageCount(),
      summary: `Converted ${files.length} image(s) to PDF locally on your device.`,
    };
  }

  throw new Error('This tool runs on the secure PDFNova server engine.');
}
