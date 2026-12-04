import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import type { AnnotationItem } from '../services/pdfEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RedactionBox {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PdfCanvasPreviewProps {
  file: File | Blob;
  activePage: number;
  onPageChange: (page: number) => void;
  onNumPagesLoaded?: (count: number) => void;
  interactiveMode?: 'none' | 'annotate' | 'redact' | 'sign';
  activeAnnotTool?: AnnotationItem['type'];
  activeColor?: string;
  textInput?: string;
  annotations?: AnnotationItem[];
  onAddAnnotation?: (item: AnnotationItem) => void;
  redactions?: RedactionBox[];
  onAddRedaction?: (box: RedactionBox) => void;
  onSelectSignPoint?: (x: number, y: number, page: number) => void;
  signPoint?: { x: number; y: number; page: number } | null;
}

export function PdfCanvasPreview({
  file,
  activePage,
  onPageChange,
  onNumPagesLoaded,
  interactiveMode = 'none',
  activeAnnotTool = 'text',
  activeColor = '#4f46e5',
  textInput = 'Note',
  annotations = [],
  onAddAnnotation,
  redactions = [],
  onAddRedaction,
  onSelectSignPoint,
  signPoint,
}: PdfCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [freehandPts, setFreehandPts] = useState<{ x: number; y: number }[]>([]);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const buf = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
        loadingTaskRef.current = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        onNumPagesLoaded?.(doc.numPages);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError('Unable to render preview for this file.');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      loadingTaskRef.current?.destroy().catch(() => {});
      loadingTaskRef.current = null;
      pdfDocRef.current = null;
    };
  }, [file]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || numPages === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const safePage = Math.max(1, Math.min(numPages, activePage));
        const page = await doc.getPage(safePage);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch {
        // Ignore render cancellation
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activePage, scale, numPages]);

  const getNormalizedCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0.5, y: 0.5 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveMode === 'none') return;
    const pt = getNormalizedCoords(e);
    if (interactiveMode === 'sign') {
      onSelectSignPoint?.(pt.x, pt.y, activePage);
      return;
    }
    if (interactiveMode === 'annotate' && (activeAnnotTool === 'text' || activeAnnotTool === 'comment')) {
      onAddAnnotation?.({
        id: String(Date.now()),
        type: activeAnnotTool,
        page: activePage,
        x: pt.x,
        y: pt.y,
        text: textInput || 'Annotation',
        fontSize: 15,
        color: activeColor,
      });
      return;
    }
    if (interactiveMode === 'annotate' && activeAnnotTool === 'freehand') {
      setFreehandPts([pt]);
      return;
    }
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveMode === 'annotate' && activeAnnotTool === 'freehand' && freehandPts.length > 0) {
      const pt = getNormalizedCoords(e);
      setFreehandPts((prev) => [...prev, pt]);
      return;
    }
    if (dragStart) {
      setDragCurrent(getNormalizedCoords(e));
    }
  };

  const handlePointerUp = () => {
    if (interactiveMode === 'annotate' && activeAnnotTool === 'freehand' && freehandPts.length > 1) {
      onAddAnnotation?.({
        id: String(Date.now()),
        type: 'freehand',
        page: activePage,
        x: freehandPts[0].x,
        y: freehandPts[0].y,
        points: freehandPts,
        color: activeColor,
      });
      setFreehandPts([]);
      return;
    }

    if (dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.max(0.03, Math.abs(dragCurrent.x - dragStart.x));
      const h = Math.max(0.025, Math.abs(dragCurrent.y - dragStart.y));

      if (interactiveMode === 'redact') {
        onAddRedaction?.({ page: activePage, x, y, w, h });
      } else if (interactiveMode === 'annotate') {
        if (activeAnnotTool === 'line') {
          onAddAnnotation?.({
            id: String(Date.now()),
            type: 'line',
            page: activePage,
            x: dragStart.x,
            y: dragStart.y,
            x2: dragCurrent.x,
            y2: dragCurrent.y,
            color: activeColor,
          });
        } else {
          onAddAnnotation?.({
            id: String(Date.now()),
            type: activeAnnotTool,
            page: activePage,
            x,
            y,
            w,
            h,
            color: activeAnnotTool === 'highlight' ? '#facc15' : activeColor,
            opacity: activeAnnotTool === 'highlight' ? 0.35 : 1,
          });
        }
      }
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const pageAnnotations = annotations.filter((a) => a.page === activePage);
  const pageRedactions = redactions.filter((r) => r.page === activePage);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activePage <= 1}
            onClick={() => onPageChange(activePage - 1)}
            aria-label="Previous page"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            Page {activePage} / {numPages || '—'}
          </span>
          <button
            type="button"
            disabled={activePage >= numPages}
            onClick={() => onPageChange(activePage + 1)}
            aria-label="Next page"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums w-12 text-center text-slate-600 dark:text-slate-300">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 overflow-auto max-h-[560px] flex justify-center">
        {loading ? (
          <div className="py-16 text-sm text-slate-500 dark:text-slate-400">Rendering PDF preview...</div>
        ) : error ? (
          <div className="py-16 text-sm text-slate-500 dark:text-slate-400">{error}</div>
        ) : (
          <div
            ref={overlayRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`relative inline-block shadow-lg bg-white select-none ${
              interactiveMode !== 'none' ? 'cursor-crosshair' : ''
            }`}
          >
            <canvas ref={canvasRef} className="block max-w-full h-auto" />

            {/* Overlay rendered annotations */}
            {pageAnnotations.map((a, idx) => {
              if (a.type === 'text') {
                return (
                  <div
                    key={a.id || idx}
                    style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, color: a.color || '#0f172a' }}
                    className="absolute text-xs font-semibold pointer-events-none whitespace-nowrap"
                  >
                    {a.text}
                  </div>
                );
              }
              if (a.type === 'comment') {
                return (
                  <div
                    key={a.id || idx}
                    style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}
                    className="absolute bg-amber-100 border border-amber-400 text-amber-950 text-[10px] px-2 py-1 rounded shadow pointer-events-none max-w-[140px]"
                  >
                    {a.text}
                  </div>
                );
              }
              if (a.type === 'highlight' || a.type === 'rect') {
                return (
                  <div
                    key={a.id || idx}
                    style={{
                      left: `${a.x * 100}%`,
                      top: `${a.y * 100}%`,
                      width: `${(a.w || 0.2) * 100}%`,
                      height: `${(a.h || 0.05) * 100}%`,
                      backgroundColor: a.type === 'highlight' ? 'rgba(250, 204, 21, 0.35)' : 'transparent',
                      border: a.type === 'rect' ? `2px solid ${a.color || '#4f46e5'}` : 'none',
                    }}
                    className="absolute pointer-events-none"
                  />
                );
              }
              if (a.type === 'circle') {
                return (
                  <div
                    key={a.id || idx}
                    style={{
                      left: `${a.x * 100}%`,
                      top: `${a.y * 100}%`,
                      width: `${(a.w || 0.1) * 100}%`,
                      height: `${(a.w || 0.1) * 100}%`,
                      border: `2px solid ${a.color || '#4f46e5'}`,
                    }}
                    className="absolute rounded-full pointer-events-none"
                  />
                );
              }
              return null;
            })}

            {/* Overlay redaction boxes */}
            {pageRedactions.map((r, idx) => (
              <div
                key={idx}
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                }}
                className="absolute bg-black/90 pointer-events-none"
              />
            ))}

            {/* Active drag preview */}
            {dragStart && dragCurrent && (
              <div
                style={{
                  left: `${Math.min(dragStart.x, dragCurrent.x) * 100}%`,
                  top: `${Math.min(dragStart.y, dragCurrent.y) * 100}%`,
                  width: `${Math.abs(dragCurrent.x - dragStart.x) * 100}%`,
                  height: `${Math.abs(dragCurrent.y - dragStart.y) * 100}%`,
                }}
                className={`absolute pointer-events-none ${
                  interactiveMode === 'redact'
                    ? 'bg-black/60 border border-red-500'
                    : 'bg-violet-500/20 border-2 border-violet-600'
                }`}
              />
            )}

            {/* Signature placement marker */}
            {interactiveMode === 'sign' && signPoint && signPoint.page === activePage && (
              <div
                style={{ left: `${signPoint.x * 100}%`, top: `${signPoint.y * 100}%` }}
                className="absolute px-2 py-1 border-2 border-dashed border-violet-600 bg-violet-50/80 text-[10px] font-semibold text-violet-800 rounded pointer-events-none"
              >
                Signature placed here
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
