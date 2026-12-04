import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Upload,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RotateCw,
  FilePlus2,
  Shield,
  Laptop,
  Server,
} from 'lucide-react';
import {
  PDF_TOOLS,
  getToolById,
  formatBytes,
} from '../utils/pdfToolCatalog';
import { processPdfLocally } from '../utils/localPdfProcessor';
import { PdfCanvasPreview, RedactionBox } from './PdfCanvasPreview';
import type { AnnotationItem } from '../services/pdfEngine';
import { useAuth } from '../context/AuthContext';
import type { AppView } from './Navbar';

interface ToolWorkbenchProps {
  toolId: string;
  preloadedFiles?: File[];
  onClearPreloaded?: () => void;
  onNavigate: (view: AppView) => void;
}

interface InspectInfo {
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  pages: { pageNumber: number; width: number; height: number; rotation: number; previewText: string }[];
  linksCount: number;
  formFields: { name: string; type: string; value: string }[];
  metadata: Record<string, string>;
}

export function ToolWorkbench({
  toolId,
  preloadedFiles = [],
  onClearPreloaded,
  onNavigate,
}: ToolWorkbenchProps) {
  const { getToken, addSessionJob } = useAuth();
  const tool = getToolById(toolId) || PDF_TOOLS[0];

  const [files, setFiles] = useState<File[]>(preloadedFiles);
  const [inspect, setInspect] = useState<InspectInfo | null>(null);
  const [activePage, setActivePage] = useState(1);
  const [localMode, setLocalMode] = useState(false);

  // Tool options state
  const [ranges, setRanges] = useState('1-2');
  const [splitMode, setSplitMode] = useState<'all' | 'ranges'>('all');
  const [everyN, setEveryN] = useState(1);
  const [angle, setAngle] = useState(90);
  const [afterPage, setAfterPage] = useState(1);
  const [blankCount, setBlankCount] = useState(1);
  const [dupCopies, setDupCopies] = useState(1);
  const [compressLevel, setCompressLevel] = useState<'high' | 'balanced' | 'maximum'>('balanced');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.25);
  const [watermarkAngle, setWatermarkAngle] = useState(35);
  const [pageNumPos, setPageNumPos] = useState('bottom-center');
  const [pageNumFormat, setPageNumFormat] = useState('Page {n} of {total}');
  const [headerText, setHeaderText] = useState('PDFNova Document');
  const [footerText, setFooterText] = useState('Page {n} of {total}');
  const [cropMargins, setCropMargins] = useState({ top: 24, right: 24, bottom: 24, left: 24 });
  const [password, setPassword] = useState('');
  const [ocrLang, setOcrLang] = useState('eng');
  const [ocrAiVision, setOcrAiVision] = useState(false);
  const [resizePreset, setResizePreset] = useState('A4');
  const [customMm, setCustomMm] = useState({ widthMm: 210, heightMm: 297 });
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [urlInput, setUrlInput] = useState('');
  const [htmlInput, setHtmlInput] = useState('<h1>PDFNova Export</h1>\n<p>Enter your HTML document content here.</p>');
  const [portfolioTitle, setPortfolioTitle] = useState('Project Documentation Portfolio');
  const [dpi, setDpi] = useState(150);

  // Organize sequence state
  const [pageSequence, setPageSequence] = useState<{ page: number; rotate: number }[]>([]);

  // Editor annotations & redactions & forms & signature
  const [annotTool, setAnnotTool] = useState<AnnotationItem['type']>('text');
  const [annotColor, setAnnotColor] = useState('#4f46e5');
  const [annotText, setAnnotText] = useState('Approved');
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [redactions, setRedactions] = useState<RedactionBox[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [flattenForm, setFlattenForm] = useState(false);

  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawingSig, setIsDrawingSig] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [typedSignature, setTypedSignature] = useState('');
  const [signPoint, setSignPoint] = useState<{ x: number; y: number; page: number }>({
    x: 0.62,
    y: 0.78,
    page: 1,
  });

  // Processing state
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    fileName: string;
    mimeType: string;
    inputBytes: number;
    outputBytes: number;
    pageCount: number;
    summary: string;
    downloadUrl: string;
    extractedText?: string;
    metadata?: Record<string, unknown>;
  } | null>(null);

  useEffect(() => {
    if (preloadedFiles.length > 0) {
      setFiles(preloadedFiles);
      onClearPreloaded?.();
    }
  }, [preloadedFiles]);

  // Reset transient results when switching tools
  useEffect(() => {
    setResult(null);
    setError('');
    setProgress(0);
    if (!tool.browserLocalCapable) setLocalMode(false);
    if (tool.id === 'highlight-text') setAnnotTool('highlight');
    else if (tool.id === 'add-shapes') setAnnotTool('rect');
    else if (tool.id === 'draw-annotations') setAnnotTool('freehand');
    else if (tool.id === 'add-comments') setAnnotTool('comment');
    else setAnnotTool('text');
  }, [tool.id]);

  // Inspect first PDF automatically when files change
  useEffect(() => {
    const first = files[0];
    if (!first || (!first.name.toLowerCase().endsWith('.pdf') && first.type !== 'application/pdf')) {
      setInspect(null);
      setPageSequence([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const fd = new FormData();
        fd.append('file', first);
        const resp = await fetch('/api/pdf/inspect', { method: 'POST', body: fd });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as InspectInfo;
        if (cancelled) return;
        setInspect(data);
        setActivePage(1);
        setPageSequence(
          Array.from({ length: data.pageCount }, (_, i) => ({ page: i + 1, rotate: 0 }))
        );
        const initialForms: Record<string, string> = {};
        for (const f of data.formFields || []) {
          initialForms[f.name] = f.value;
        }
        setFormValues(initialForms);
      } catch {
        // ignore inspection failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  const handleLoadSamplePdf = async () => {
    setError('');
    try {
      const resp = await fetch('/api/sample-pdf');
      if (!resp.ok) throw new Error('Unable to load sample PDF.');
      const blob = await resp.blob();
      const sampleFile = new File([blob], 'PDFNova_Sample_Report.pdf', { type: 'application/pdf' });
      if (tool.multiple) {
        setFiles((prev) => [...prev, sampleFile]);
      } else {
        setFiles([sampleFile]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load sample PDF.');
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    setResult(null);
    setError('');
    if (tool.multiple) {
      setFiles((prev) => [...prev, ...picked]);
    } else {
      setFiles([picked[0]]);
    }
  };

  const handleAddEditorImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    if (!imgFile) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl === 'string') {
        setAnnotations((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            type: 'image',
            page: activePage,
            x: 0.2,
            y: 0.2,
            w: 0.28,
            imageDataUrl: dataUrl,
          },
        ]);
      }
    };
    reader.readAsDataURL(imgFile);
  };

  // Signature pad helpers
  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    setIsDrawingSig(true);
  };
  const moveSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingSig) return;
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };
  const endSigDraw = () => {
    if (!isDrawingSig) return;
    setIsDrawingSig(false);
    const canvas = sigCanvasRef.current;
    if (canvas) {
      setSignatureDataUrl(canvas.toDataURL('image/png'));
    }
  };
  const clearSigPad = () => {
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureDataUrl('');
  };

  const handleProcess = async () => {
    setError('');
    setResult(null);
    setBusy(true);
    setProgress(20);

    try {
      const optionsPayload: Record<string, unknown> = {
        ranges,
        splitMode,
        everyN,
        pages: ranges,
        angle,
        afterPage,
        count: blankCount,
        copies: dupCopies,
        level: compressLevel,
        text: watermarkText,
        opacity: watermarkOpacity,
        fontSize: 44,
        position: pageNumPos,
        format: pageNumFormat,
        headerText,
        footerText,
        ...cropMargins,
        password,
        language: ocrLang,
        useAiVision: ocrAiVision,
        preset: resizePreset,
        ...customMm,
        orientation,
        url: urlInput,
        htmlContent: htmlInput,
        title: portfolioTitle,
        dpi,
        pageSequence,
        annotations,
        redactions,
        formValues,
        flatten: flattenForm,
        signatureDataUrl,
        typedSignature,
        x: signPoint.x,
        y: signPoint.y,
        page: signPoint.page,
      };

      // Local Browser Mode
      if (localMode && tool.browserLocalCapable) {
        setProgress(55);
        const localOut = await processPdfLocally(tool.id, files, optionsPayload);
        const objectUrl = URL.createObjectURL(localOut.blob);
        const inputBytes = files.reduce((s, f) => s + f.size, 0);
        setProgress(100);
        const resObj = {
          fileName: localOut.fileName,
          mimeType: 'application/pdf',
          inputBytes,
          outputBytes: localOut.blob.size,
          pageCount: localOut.pageCount,
          summary: localOut.summary,
          downloadUrl: objectUrl,
        };
        setResult(resObj);
        addSessionJob({
          id: String(Date.now()),
          toolId: tool.id,
          toolName: tool.name,
          ...resObj,
          createdAt: new Date().toISOString(),
        });
        return;
      }

      // Special URL-to-PDF JSON route
      if (tool.id === 'url-to-pdf') {
        const token = await getToken();
        setProgress(50);
        const resp = await fetch('/api/pdf/url-to-pdf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ url: urlInput }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'URL conversion failed.');
        setProgress(100);
        setResult({
          fileName: data.fileName,
          mimeType: 'application/pdf',
          inputBytes: 0,
          outputBytes: data.outputBytes,
          pageCount: data.pageCount,
          summary: data.summary,
          downloadUrl: data.downloadUrl,
        });
        return;
      }

      if (files.length === 0 && tool.id !== 'html-to-pdf') {
        throw new Error('Please upload at least one file (or load the sample PDF).');
      }

      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      fd.append('options', JSON.stringify(optionsPayload));

      const token = await getToken();
      setProgress(48);
      const resp = await fetch(`/api/pdf/process/${encodeURIComponent(tool.id)}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      setProgress(85);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Processing failed.');
      }

      setProgress(100);
      const resObj = {
        fileName: data.fileName,
        mimeType: data.mimeType,
        inputBytes: data.inputBytes,
        outputBytes: data.outputBytes,
        pageCount: data.pageCount,
        summary: data.summary,
        downloadUrl: data.downloadUrl,
        extractedText: data.extractedText,
        metadata: data.metadata,
      };
      setResult(resObj);
      addSessionJob({
        id: String(Date.now()),
        toolId: tool.id,
        toolName: tool.name,
        ...resObj,
        createdAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process document.');
      setProgress(0);
    } finally {
      setBusy(false);
    }
  };

  const firstPdfFile =
    files[0] && (files[0].name.toLowerCase().endsWith('.pdf') || files[0].type === 'application/pdf')
      ? files[0]
      : null;

  const previewInteractiveMode: 'none' | 'annotate' | 'redact' | 'sign' =
    tool.mode === 'editor'
      ? 'annotate'
      : tool.mode === 'redact'
      ? 'redact'
      : tool.mode === 'sign'
      ? 'sign'
      : 'none';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'home' })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Tools</span>
          </button>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
              {tool.category} · Output .{tool.outputExtension}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {tool.name}
            </h1>
          </div>
        </div>

        {tool.browserLocalCapable && (
          <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setLocalMode(false)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                !localMode
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Server Engine</span>
            </button>
            <button
              type="button"
              onClick={() => setLocalMode(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                localMode
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Local Browser (Zero Upload)</span>
            </button>
          </div>
        )}
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">{tool.shortDesc}</p>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Upload & Preview */}
        <div className="lg:col-span-7 space-y-5">
          {tool.id !== 'url-to-pdf' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {tool.multiple ? 'Upload input files' : 'Upload input file'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tool.accept ? `Accepted: ${tool.accept.split(',')[0]}` : 'Any supported document'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {(!tool.accept || tool.accept.includes('.pdf')) && (
                    <button
                      type="button"
                      onClick={handleLoadSamplePdf}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Load Sample PDF
                    </button>
                  )}
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{files.length > 0 && tool.multiple ? 'Add more' : 'Choose file'}</span>
                    <input
                      type="file"
                      multiple={tool.multiple}
                      accept={tool.accept || undefined}
                      onChange={handleFilePick}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {files.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No file selected yet. Choose a file above or click &ldquo;Load Sample PDF&rdquo;.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {files.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {idx + 1}. {f.name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatBytes(f.size)}
                          {idx === 0 && inspect ? ` · ${inspect.pageCount} pages` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Visual Organize/Reorder Page Grid */}
          {(tool.mode === 'organize' || tool.mode === 'reorder') && pageSequence.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Page Sequence ({pageSequence.length} pages)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {pageSequence.map((item, idx) => (
                  <div
                    key={`${item.page}-${idx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        P.{item.page}
                      </span>
                      <span className="text-slate-400">{item.rotate}°</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setPageSequence((prev) => {
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={idx === pageSequence.length - 1}
                        onClick={() =>
                          setPageSequence((prev) => {
                            const next = [...prev];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            return next;
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        aria-label={`Rotate page ${item.page}`}
                        onClick={() =>
                          setPageSequence((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, rotate: (p.rotate + 90) % 360 } : p
                            )
                          )
                        }
                        className="p-1 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove page ${item.page}`}
                        onClick={() =>
                          setPageSequence((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                          )
                        }
                        className="p-1 rounded border border-slate-200 dark:border-slate-700 text-red-500 ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live PDF.js Preview & Interactive Overlay */}
          {firstPdfFile && (
            <PdfCanvasPreview
              file={firstPdfFile}
              activePage={activePage}
              onPageChange={setActivePage}
              interactiveMode={previewInteractiveMode}
              activeAnnotTool={annotTool}
              activeColor={annotColor}
              textInput={annotText}
              annotations={annotations}
              onAddAnnotation={(item) => setAnnotations((prev) => [...prev, item])}
              redactions={redactions}
              onAddRedaction={(box) => setRedactions((prev) => [...prev, box])}
              signPoint={signPoint}
              onSelectSignPoint={(x, y, page) => setSignPoint({ x, y, page })}
            />
          )}
        </div>

        {/* Right column: Tool Controls, Action Button, & Result */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Configuration
            </h2>

            {tool.mode === 'split' && (
              <div className="space-y-3 text-sm">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSplitMode('all')}
                    className={`flex-1 py-2 rounded-xl border text-xs font-semibold ${
                      splitMode === 'all'
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Fixed Interval
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitMode('ranges')}
                    className={`flex-1 py-2 rounded-xl border text-xs font-semibold ${
                      splitMode === 'ranges'
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Custom Ranges
                  </button>
                </div>
                {splitMode === 'all' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Pages per split file
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={everyN}
                      onChange={(e) => setEveryN(Math.max(1, Number(e.target.value)))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Range groups (separate groups with ;)
                    </label>
                    <input
                      type="text"
                      value={ranges}
                      onChange={(e) => setRanges(e.target.value)}
                      placeholder="e.g. 1-2; 3-4"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {(tool.mode === 'extract-pages' ||
              tool.mode === 'delete-pages' ||
              tool.mode === 'duplicate-pages') && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Page numbers or ranges
                  </label>
                  <input
                    type="text"
                    value={ranges}
                    onChange={(e) => setRanges(e.target.value)}
                    placeholder="e.g. 1, 3-5"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                {tool.mode === 'duplicate-pages' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Copies to insert
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={dupCopies}
                      onChange={(e) => setDupCopies(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {tool.mode === 'rotate' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Rotation angle
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[90, 180, 270].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setAngle(deg)}
                        className={`py-2 rounded-xl border text-xs font-semibold ${
                          angle === deg
                            ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {deg}° CW
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Specific pages (leave blank for all)
                  </label>
                  <input
                    type="text"
                    value={ranges}
                    onChange={(e) => setRanges(e.target.value)}
                    placeholder="All pages"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {tool.mode === 'insert-blank' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Insert after page (0 = start)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={afterPage}
                    onChange={(e) => setAfterPage(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Blank pages count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={blankCount}
                    onChange={(e) => setBlankCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {tool.mode === 'compress' && (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Compression preset
                </label>
                {[
                  { id: 'high', title: 'High Quality', desc: 'Crisp 300 DPI print clarity with light optimization' },
                  { id: 'balanced', title: 'Balanced', desc: 'Recommended 150 DPI balance of quality and size' },
                  { id: 'maximum', title: 'Maximum Compression', desc: 'Smallest 72 DPI screen output' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCompressLevel(opt.id as 'high' | 'balanced' | 'maximum')}
                    className={`w-full text-left rounded-xl border p-3 transition-colors ${
                      compressLevel === opt.id
                        ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{opt.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            )}

            {(tool.mode === 'pdf-to-jpg' || tool.mode === 'pdf-to-png') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Output Resolution (DPI)
                </label>
                <select
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value={96}>96 DPI (Web)</option>
                  <option value={150}>150 DPI (Standard)</option>
                  <option value={300}>300 DPI (High Resolution)</option>
                </select>
              </div>
            )}

            {tool.mode === 'html-to-pdf' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  HTML Markup (or upload an .html file)
                </label>
                <textarea
                  rows={6}
                  value={htmlInput}
                  onChange={(e) => setHtmlInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 font-mono text-xs"
                />
              </div>
            )}

            {tool.mode === 'url-to-pdf' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Public Web Page URL
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/article"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            )}

            {tool.mode === 'editor' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Click or drag directly on the PDF preview canvas to place annotations.
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['text', 'Text'],
                      ['highlight', 'Highlight'],
                      ['rect', 'Rectangle'],
                      ['circle', 'Circle'],
                      ['line', 'Line'],
                      ['freehand', 'Draw'],
                      ['comment', 'Comment'],
                    ] as [AnnotationItem['type'], string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAnnotTool(id)}
                      className={`py-1.5 px-2 rounded-lg border text-xs font-semibold ${
                        annotTool === id
                          ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(annotTool === 'text' || annotTool === 'comment') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Annotation Text
                    </label>
                    <input
                      type="text"
                      value={annotText}
                      onChange={(e) => setAnnotText(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <span>Color</span>
                    <input
                      type="color"
                      value={annotColor}
                      onChange={(e) => setAnnotColor(e.target.value)}
                      className="w-7 h-7 rounded cursor-pointer"
                    />
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline">
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Embed Image</span>
                    <input type="file" accept="image/png,image/jpeg" onChange={handleAddEditorImage} className="sr-only" />
                  </label>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>{annotations.length} annotation(s) placed</span>
                  {annotations.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAnnotations([])}
                      className="text-red-500 hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>
              </div>
            )}

            {tool.mode === 'watermark' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Watermark Text
                  </label>
                  <input
                    type="text"
                    value={watermarkText}
                    onChange={(e) => setWatermarkText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Opacity ({Math.round(watermarkOpacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={0.8}
                      step={0.05}
                      value={watermarkOpacity}
                      onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Angle ({watermarkAngle}°)
                    </label>
                    <input
                      type="number"
                      value={watermarkAngle}
                      onChange={(e) => setWatermarkAngle(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {tool.mode === 'page-numbers' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Position
                  </label>
                  <select
                    value={pageNumPos}
                    onChange={(e) => setPageNumPos(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Format template
                  </label>
                  <input
                    type="text"
                    value={pageNumFormat}
                    onChange={(e) => setPageNumFormat(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {tool.mode === 'headers-footers' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Header Text
                  </label>
                  <input
                    type="text"
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Footer Text (supports {'{n}'} and {'{total}'})
                  </label>
                  <input
                    type="text"
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {tool.mode === 'crop' && (
              <div className="grid grid-cols-2 gap-3">
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                  <div key={side}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 capitalize">
                      {side} trim (pt)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cropMargins[side]}
                      onChange={(e) =>
                        setCropMargins((prev) => ({ ...prev, [side]: Number(e.target.value) }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>
            )}

            {tool.mode === 'fill-forms' && (
              <div className="space-y-3">
                {inspect && inspect.formFields.length > 0 ? (
                  <>
                    {inspect.formFields.map((field) => (
                      <div key={field.name}>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {field.name} ({field.type})
                        </label>
                        <input
                          type="text"
                          value={formValues[field.name] ?? ''}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                        />
                      </div>
                    ))}
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={flattenForm}
                        onChange={(e) => setFlattenForm(e.target.checked)}
                      />
                      <span>Flatten form fields after filling</span>
                    </label>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a PDF containing interactive AcroForm fields to inspect and fill them.
                  </p>
                )}
              </div>
            )}

            {tool.mode === 'sign' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Draw your signature below or type it, then click on the PDF preview to position it (currently page {signPoint.page}).
                </div>
                <canvas
                  ref={sigCanvasRef}
                  width={320}
                  height={110}
                  onPointerDown={startSigDraw}
                  onPointerMove={moveSigDraw}
                  onPointerUp={endSigDraw}
                  onPointerLeave={endSigDraw}
                  className="w-full h-28 rounded-xl border border-slate-300 dark:border-slate-700 bg-white touch-none cursor-crosshair"
                />
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Draw signature above</span>
                  <button type="button" onClick={clearSigPad} className="text-violet-600 hover:underline">
                    Clear pad
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Or typed signature
                  </label>
                  <input
                    type="text"
                    value={typedSignature}
                    onChange={(e) => setTypedSignature(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm italic"
                  />
                </div>
              </div>
            )}

            {(tool.mode === 'protect' || tool.mode === 'unlock') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tool.mode === 'protect' ? 'Set Document Password' : 'Authorized Document Password'}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            )}

            {tool.mode === 'redact' && (
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  Drag rectangles on the PDF preview canvas to mark sensitive text or areas. Applying redaction rasterizes and permanently destroys underlying text.
                </p>
                <div className="flex items-center justify-between pt-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {redactions.length} redaction box(es) marked
                  </span>
                  {redactions.length > 0 && (
                    <button type="button" onClick={() => setRedactions([])} className="text-red-500 hover:underline">
                      Clear boxes
                    </button>
                  )}
                </div>
              </div>
            )}

            {tool.mode === 'ocr' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    OCR Recognition Language
                  </label>
                  <select
                    value={ocrLang}
                    onChange={(e) => setOcrLang(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="eng">English (eng)</option>
                    <option value="mal">Malayalam (mal)</option>
                    <option value="hin">Hindi (hin)</option>
                    <option value="spa">Spanish (spa)</option>
                    <option value="fra">French (fra)</option>
                    <option value="deu">German (deu)</option>
                    <option value="ara">Arabic (ara)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={ocrAiVision}
                    onChange={(e) => setOcrAiVision(e.target.checked)}
                  />
                  <span>Use Gemini Vision OCR (recommended for Malayalam & handwritten scans)</span>
                </label>
              </div>
            )}

            {tool.mode === 'resize' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Target Page Size
                  </label>
                  <select
                    value={resizePreset}
                    onChange={(e) => setResizePreset(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="Letter">US Letter (216 × 279 mm)</option>
                    <option value="Legal">US Legal (216 × 356 mm)</option>
                    <option value="A3">A3 (297 × 420 mm)</option>
                    <option value="A5">A5 (148 × 210 mm)</option>
                    <option value="Custom">Custom Millimeters</option>
                  </select>
                </div>
                {resizePreset === 'Custom' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs mb-1">Width (mm)</label>
                      <input
                        type="number"
                        value={customMm.widthMm}
                        onChange={(e) => setCustomMm((p) => ({ ...p, widthMm: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">Height (mm)</label>
                      <input
                        type="number"
                        value={customMm.heightMm}
                        onChange={(e) => setCustomMm((p) => ({ ...p, heightMm: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Orientation
                  </label>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              </div>
            )}

            {tool.mode === 'portfolio' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Portfolio Cover Title
                </label>
                <input
                  type="text"
                  value={portfolioTitle}
                  onChange={(e) => setPortfolioTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            )}

            {/* Progress bar */}
            {busy && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Processing document...</span>
                  <span className="font-mono tabular-nums">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-violet-600 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleProcess}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-3 text-sm font-semibold text-white transition-colors"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              <span>{busy ? 'Processing...' : `Run ${tool.name}`}</span>
            </button>
          </div>

          {/* Validated Result Card */}
          {result && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-6 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {result.fileName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{result.summary}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 py-3 border-y border-emerald-200/70 dark:border-emerald-900/50 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Before</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                    {formatBytes(result.inputBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">After</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                    {formatBytes(result.outputBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Pages</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                    {result.pageCount}
                  </div>
                </div>
              </div>

              {result.extractedText && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Extracted Text Preview
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {result.extractedText.slice(0, 2000)}
                  </pre>
                </div>
              )}

              <a
                href={result.downloadUrl}
                download={result.fileName}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download {result.fileName}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
