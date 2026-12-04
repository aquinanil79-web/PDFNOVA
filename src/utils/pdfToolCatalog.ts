export type ToolCategoryId =
  | 'organize'
  | 'compress'
  | 'convert'
  | 'edit'
  | 'security'
  | 'advanced';

export interface PdfToolDef {
  id: string;
  name: string;
  shortDesc: string;
  category: ToolCategoryId;
  accept: string;
  multiple: boolean;
  popular?: boolean;
  browserLocalCapable?: boolean;
  outputExtension: string;
  mode:
    | 'merge'
    | 'split'
    | 'organize'
    | 'reorder'
    | 'extract-pages'
    | 'delete-pages'
    | 'duplicate-pages'
    | 'rotate'
    | 'insert-blank'
    | 'compress'
    | 'pdf-to-word'
    | 'pdf-to-excel'
    | 'pdf-to-ppt'
    | 'pdf-to-jpg'
    | 'pdf-to-png'
    | 'word-to-pdf'
    | 'excel-to-pdf'
    | 'ppt-to-pdf'
    | 'image-to-pdf'
    | 'html-to-pdf'
    | 'pdf-to-pdfa'
    | 'pdf-to-markdown'
    | 'pdf-to-text'
    | 'editor'
    | 'watermark'
    | 'page-numbers'
    | 'crop'
    | 'fill-forms'
    | 'sign'
    | 'protect'
    | 'unlock'
    | 'redact'
    | 'remove-metadata'
    | 'compare'
    | 'repair'
    | 'ocr'
    | 'extract-images'
    | 'extract-tables'
    | 'extract-links'
    | 'extract-text'
    | 'scan-to-pdf'
    | 'headers-footers'
    | 'resize'
    | 'url-to-pdf'
    | 'portfolio';
}

export const TOOL_CATEGORIES: { id: ToolCategoryId; label: string; description: string }[] = [
  { id: 'organize', label: 'Organize', description: 'Merge, split, reorder, extract, rotate, and structure pages' },
  { id: 'compress', label: 'Compress', description: 'Reduce file size with selectable quality presets' },
  { id: 'convert', label: 'Convert', description: 'Bidirectional Office, image, HTML, Markdown, and PDF/A' },
  { id: 'edit', label: 'Edit & Sign', description: 'Annotate, draw, watermark, crop, fill forms, and sign' },
  { id: 'security', label: 'Security', description: 'Encrypt, unlock, redact permanently, strip metadata, compare, repair' },
  { id: 'advanced', label: 'Advanced & OCR', description: 'Multi-language OCR, table/link/image extraction, page geometry' },
];

export const PDF_TOOLS: PdfToolDef[] = [
  // ORGANIZE
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    shortDesc: 'Combine multiple PDF documents into a single ordered file.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: true,
    popular: true,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'merge',
  },
  {
    id: 'split-pdf',
    name: 'Split PDF',
    shortDesc: 'Separate a document into individual pages or custom page ranges.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    browserLocalCapable: true,
    outputExtension: 'zip',
    mode: 'split',
  },
  {
    id: 'organize-pdf',
    name: 'Organize PDF',
    shortDesc: 'Visually reorder, rotate, duplicate, or remove pages in one view.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'organize',
  },
  {
    id: 'reorder-pages',
    name: 'Reorder PDF Pages',
    shortDesc: 'Rearrange page sequence precisely by drag or page index list.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'reorder',
  },
  {
    id: 'extract-pages',
    name: 'Extract PDF Pages',
    shortDesc: 'Pull selected pages out into a clean standalone PDF document.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'extract-pages',
  },
  {
    id: 'delete-pages',
    name: 'Delete PDF Pages',
    shortDesc: 'Remove unwanted pages from any PDF document instantly.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'delete-pages',
  },
  {
    id: 'duplicate-pages',
    name: 'Duplicate PDF Pages',
    shortDesc: 'Clone specific pages within your document with exact fidelity.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'duplicate-pages',
  },
  {
    id: 'rotate-pdf',
    name: 'Rotate PDF',
    shortDesc: 'Turn all pages or chosen pages by 90, 180, or 270 degrees.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'rotate',
  },
  {
    id: 'insert-blank-pages',
    name: 'Insert Blank Pages',
    shortDesc: 'Add blank sheets at the start, end, or after specific pages.',
    category: 'organize',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'insert-blank',
  },

  // COMPRESS
  {
    id: 'compress-pdf',
    name: 'Compress PDF',
    shortDesc: 'Shrink PDF size with high-quality, balanced, or maximum presets.',
    category: 'compress',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'compress',
  },

  // CONVERT
  {
    id: 'pdf-to-word',
    name: 'PDF to Word',
    shortDesc: 'Convert PDF documents into editable Microsoft Word (.docx) files.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'docx',
    mode: 'pdf-to-word',
  },
  {
    id: 'pdf-to-excel',
    name: 'PDF to Excel',
    shortDesc: 'Extract structured rows and tables into an Excel (.xlsx) workbook.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'xlsx',
    mode: 'pdf-to-excel',
  },
  {
    id: 'pdf-to-powerpoint',
    name: 'PDF to PowerPoint',
    shortDesc: 'Turn each PDF page into crisp slides in a .pptx presentation.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pptx',
    mode: 'pdf-to-ppt',
  },
  {
    id: 'pdf-to-jpg',
    name: 'PDF to JPG',
    shortDesc: 'Render PDF pages as high-resolution JPG images.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'zip',
    mode: 'pdf-to-jpg',
  },
  {
    id: 'pdf-to-png',
    name: 'PDF to PNG',
    shortDesc: 'Export lossless PNG raster images for every page.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'zip',
    mode: 'pdf-to-png',
  },
  {
    id: 'word-to-pdf',
    name: 'Word to PDF',
    shortDesc: 'Convert .docx Word documents into polished, print-ready PDFs.',
    category: 'convert',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'word-to-pdf',
  },
  {
    id: 'excel-to-pdf',
    name: 'Excel to PDF',
    shortDesc: 'Transform .xlsx and .csv spreadsheets into formatted PDF tables.',
    category: 'convert',
    accept: '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'excel-to-pdf',
  },
  {
    id: 'powerpoint-to-pdf',
    name: 'PowerPoint to PDF',
    shortDesc: 'Convert .pptx presentations into clean 16:9 landscape PDFs.',
    category: 'convert',
    accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'ppt-to-pdf',
  },
  {
    id: 'jpg-to-pdf',
    name: 'JPG to PDF',
    shortDesc: 'Combine one or more JPG photos into a single PDF document.',
    category: 'convert',
    accept: '.jpg,.jpeg,image/jpeg',
    multiple: true,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'image-to-pdf',
  },
  {
    id: 'png-to-pdf',
    name: 'PNG to PDF',
    shortDesc: 'Convert PNG graphics and screenshots into clean PDF pages.',
    category: 'convert',
    accept: '.png,image/png',
    multiple: true,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'image-to-pdf',
  },
  {
    id: 'html-to-pdf',
    name: 'HTML to PDF',
    shortDesc: 'Render raw HTML markup or uploaded .html files into a PDF.',
    category: 'convert',
    accept: '.html,.htm,text/html',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'html-to-pdf',
  },
  {
    id: 'pdf-to-pdfa',
    name: 'PDF to PDF/A',
    shortDesc: 'Convert documents into ISO-compliant PDF/A for long-term archiving.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'pdf-to-pdfa',
  },
  {
    id: 'pdf-to-markdown',
    name: 'PDF to Markdown',
    shortDesc: 'Extract structured headings and body text as clean Markdown (.md).',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'md',
    mode: 'pdf-to-markdown',
  },
  {
    id: 'pdf-to-text',
    name: 'PDF to Text',
    shortDesc: 'Extract plain UTF-8 text from every page into a .txt file.',
    category: 'convert',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'txt',
    mode: 'pdf-to-text',
  },

  // EDIT
  {
    id: 'edit-pdf',
    name: 'Edit PDF',
    shortDesc: 'Full visual canvas to add text, images, shapes, highlights, drawings, and comments.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'add-text',
    name: 'Add Text',
    shortDesc: 'Place custom typography and text blocks anywhere on your PDF.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'add-images',
    name: 'Add Images',
    shortDesc: 'Overlay PNG or JPG graphics onto any page at exact coordinates.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'add-shapes',
    name: 'Add Shapes',
    shortDesc: 'Insert rectangles, circles, lines, and callout boxes on pages.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'highlight-text',
    name: 'Highlight Text',
    shortDesc: 'Apply translucent yellow, violet, or cyan highlights over key passages.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'draw-annotations',
    name: 'Draw Annotations',
    shortDesc: 'Sketch freehand ink strokes and markups directly over pages.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'add-comments',
    name: 'Add Comments',
    shortDesc: 'Attach reviewer callouts and margin notes onto specific pages.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'editor',
  },
  {
    id: 'add-watermark',
    name: 'Add Watermark',
    shortDesc: 'Stamp custom text watermarks with controllable angle and opacity.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'watermark',
  },
  {
    id: 'add-page-numbers',
    name: 'Add Page Numbers',
    shortDesc: 'Insert clean page numbering at any corner or center margin.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'page-numbers',
  },
  {
    id: 'crop-pdf',
    name: 'Crop PDF',
    shortDesc: 'Trim margins or adjust visible crop boxes across selected pages.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'crop',
  },
  {
    id: 'fill-forms',
    name: 'Fill PDF Forms',
    shortDesc: 'Inspect interactive AcroForm fields, enter values, and flatten.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'fill-forms',
  },
  {
    id: 'sign-pdf',
    name: 'Sign PDF',
    shortDesc: 'Draw, type, or upload your signature and place it on the document.',
    category: 'edit',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'sign',
  },

  // SECURITY
  {
    id: 'protect-pdf',
    name: 'Protect PDF',
    shortDesc: 'Encrypt PDFs with strong 128-bit password protection.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'protect',
  },
  {
    id: 'unlock-pdf',
    name: 'Unlock PDF',
    shortDesc: 'Decrypt authorized password-protected PDFs for editing.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'unlock',
  },
  {
    id: 'redact-pdf',
    name: 'Redact Content',
    shortDesc: 'Permanently burn black redaction bars into rasterized pages.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'redact',
  },
  {
    id: 'remove-metadata',
    name: 'Remove Metadata',
    shortDesc: 'Strip author, creator, timestamps, and hidden XMP properties.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: false,
    browserLocalCapable: true,
    outputExtension: 'pdf',
    mode: 'remove-metadata',
  },
  {
    id: 'compare-pdf',
    name: 'Compare PDFs',
    shortDesc: 'Compare two PDF revisions and export a structured diff report.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: true,
    outputExtension: 'pdf',
    mode: 'compare',
  },
  {
    id: 'repair-pdf',
    name: 'Repair PDF',
    shortDesc: 'Rebuild broken cross-reference tables and recover damaged PDFs.',
    category: 'security',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'repair',
  },

  // ADVANCED
  {
    id: 'ocr-pdf',
    name: 'OCR PDF',
    shortDesc: 'Recognize scanned text in English, Malayalam, and 10+ languages.',
    category: 'advanced',
    accept: '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg',
    multiple: false,
    popular: true,
    outputExtension: 'pdf',
    mode: 'ocr',
  },
  {
    id: 'extract-images',
    name: 'Extract Images',
    shortDesc: 'Render and extract visual page assets into a clean ZIP archive.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'zip',
    mode: 'extract-images',
  },
  {
    id: 'extract-tables',
    name: 'Extract Tables',
    shortDesc: 'Detect tabular data rows and export structured CSV / Excel sheets.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'xlsx',
    mode: 'extract-tables',
  },
  {
    id: 'extract-links',
    name: 'Extract Links',
    shortDesc: 'Collect every embedded hyperlink and URL annotation into a report.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'txt',
    mode: 'extract-links',
  },
  {
    id: 'extract-text',
    name: 'Extract Text',
    shortDesc: 'Dump page-indexed text from any PDF document accurately.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'txt',
    mode: 'extract-text',
  },
  {
    id: 'scan-to-pdf',
    name: 'Scan Images to PDF',
    shortDesc: 'Convert mobile or flatbed scans into clean normalized PDF pages.',
    category: 'advanced',
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    multiple: true,
    outputExtension: 'pdf',
    mode: 'scan-to-pdf',
  },
  {
    id: 'headers-footers',
    name: 'Headers & Footers',
    shortDesc: 'Apply running headers, document titles, and footers across pages.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'headers-footers',
  },
  {
    id: 'resize-pages',
    name: 'Resize PDF Pages',
    shortDesc: 'Standardize page dimensions to A4, Letter, Legal, A3, or A5.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'resize',
  },
  {
    id: 'change-dimensions',
    name: 'Change Page Dimensions',
    shortDesc: 'Set custom millimeter width/height and content scaling.',
    category: 'advanced',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'resize',
  },
  {
    id: 'url-to-pdf',
    name: 'Create PDF from URL',
    shortDesc: 'Capture a public web page article into a clean readable PDF.',
    category: 'advanced',
    accept: '',
    multiple: false,
    outputExtension: 'pdf',
    mode: 'url-to-pdf',
  },
  {
    id: 'create-portfolio',
    name: 'Create PDF Portfolio',
    shortDesc: 'Bundle multiple PDFs and assets with an indexed cover sheet.',
    category: 'advanced',
    accept: '.pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/*',
    multiple: true,
    outputExtension: 'pdf',
    mode: 'portfolio',
  },
];

export function getToolById(toolId: string): PdfToolDef | undefined {
  return PDF_TOOLS.find((t) => t.id === toolId);
}

export function getToolsByCategory(category: ToolCategoryId): PdfToolDef[] {
  return PDF_TOOLS.filter((t) => t.category === category);
}

export function searchTools(query: string): PdfToolDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return PDF_TOOLS;
  return PDF_TOOLS.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.shortDesc.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q)
  );
}

/**
 * Parses a human page range specification (e.g. "1, 3-5, 8") into sorted or ordered
 * 1-based page numbers constrained to [1, maxPages].
 */
export function parsePageRangeSpec(
  spec: string,
  maxPages: number,
  options: { preserveOrder?: boolean; deduplicate?: boolean } = {}
): number[] {
  const { preserveOrder = true, deduplicate = false } = options;
  if (!spec || !spec.trim() || maxPages <= 0) return [];
  const tokens = spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const result: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= maxPages) {
        result.push(n);
      }
    } else {
      const match = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (match) {
        const start = Number(match[1]);
        const end = Number(match[2]);
        if (start <= end) {
          for (let p = start; p <= end; p++) {
            if (p >= 1 && p <= maxPages) result.push(p);
          }
        } else {
          for (let p = start; p >= end; p--) {
            if (p >= 1 && p <= maxPages) result.push(p);
          }
        }
      }
    }
  }

  let output = result;
  if (deduplicate) {
    const seen = new Set<number>();
    output = output.filter((n) => {
      if (seen.has(n)) return false;
      seen.add(n);
      return true;
    });
  }
  if (!preserveOrder) {
    output = [...output].sort((a, b) => a - b);
  }
  return output;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
