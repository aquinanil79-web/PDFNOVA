import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  Upload,
  ArrowRight,
  Lock,
  ShieldCheck,
  Sparkles,
  GraduationCap,
  ChevronDown,
  FileText,
  Layers,
  Minimize2,
  RefreshCw,
  PenTool,
  ScanText,
  Check,
} from 'lucide-react';
import {
  PDF_TOOLS,
  TOOL_CATEGORIES,
  ToolCategoryId,
  searchTools,
  PdfToolDef,
} from '../utils/pdfToolCatalog';
import type { AppView } from './Navbar';

interface HomePageProps {
  onNavigate: (view: AppView) => void;
  onQuickUploadFile: (files: File[], targetToolId?: string) => void;
  pricingConfig: {
    freePrice: number;
    proPriceMonthly: number;
    teamPriceMonthly: number;
  };
  retentionHours: number;
}

const FAQS = [
  {
    q: 'Are my uploaded PDFs deleted automatically after processing?',
    a: 'Yes. Temporary processing files automatically expire according to our server retention window and are purged from disk. For sensitive documents, you can also switch compatible tools to Local Browser Processing so files never leave your device.',
  },
  {
    q: 'Does PDFNova support Malayalam and other non-English OCR?',
    a: 'Yes. Both the OCR PDF tool and Student Textbook Scanner support Malayalam, English, Hindi, Spanish, French, German, and Arabic, with optional multimodal vision recognition for complex layouts.',
  },
  {
    q: 'Are PDF conversions and edits genuinely processed on real files?',
    a: 'Every tool executes real document transformations using pdf-lib, PDF.js, Ghostscript, Office parsers, and Tesseract/Gemini engines, returning validated output files with real before-and-after byte sizes.',
  },
  {
    q: 'Can I chat with specific pages instead of an entire 100-page report?',
    a: 'Yes. In the AI PDF Workspace you can enter a page range (such as 3-8) to summarize, quiz, translate, or ask questions scoped specifically to those pages.',
  },
];

export function HomePage({
  onNavigate,
  onQuickUploadFile,
  pricingConfig,
  retentionHours,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ToolCategoryId | 'all'>('all');
  const [dragActive, setDragActive] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const heroFileInputRef = useRef<HTMLInputElement>(null);

  const popularTools = useMemo(() => PDF_TOOLS.filter((t) => t.popular), []);
  const filteredTools = useMemo(() => {
    const byQuery = searchTools(searchQuery);
    if (activeCategory === 'all') return byQuery;
    return byQuery.filter((t) => t.category === activeCategory);
  }, [searchQuery, activeCategory]);

  const categoryIcon = (cat: ToolCategoryId) => {
    switch (cat) {
      case 'organize':
        return <Layers className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
      case 'compress':
        return <Minimize2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'convert':
        return <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case 'edit':
        return <PenTool className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
      case 'security':
        return <Lock className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
      case 'advanced':
        return <ScanText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const list = Array.from(e.dataTransfer.files || []);
    if (list.length > 0) {
      setDroppedFiles(list);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length > 0) {
      setDroppedFiles(list);
    }
  };

  const launchToolWithDropped = (tool: PdfToolDef) => {
    onQuickUploadFile(droppedFiles, tool.id);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-violet-600 dark:text-violet-400 mb-3">
              Every PDF Tool. One Powerful Workspace.
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08] text-balance max-w-2xl">
              Everything You Need to Work With PDFs
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Edit, convert, compress, organize and understand your documents with one powerful platform.
            </p>

            {/* Interactive Drag & Drop Upload Box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`mt-8 rounded-2xl border-2 border-dashed p-6 transition-colors ${
                dragActive
                  ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60'
              }`}
            >
              {droppedFiles.length === 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        Drop PDF, Office, or image files here
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Upload directly to route into Merge, Compress, Edit, OCR, or AI Chat
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <input
                      ref={heroFileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.html,.txt"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => heroFileInputRef.current?.click()}
                      className="rounded-xl bg-violet-600 hover:bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      Select Files
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'tool', toolId: 'merge-pdf' })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                    >
                      Open Toolkit
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {droppedFiles.length} file(s) ready — choose an action:
                    </div>
                    <button
                      type="button"
                      onClick={() => setDroppedFiles([])}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      PDF_TOOLS.find((t) => t.id === 'compress-pdf')!,
                      PDF_TOOLS.find((t) => t.id === 'edit-pdf')!,
                      PDF_TOOLS.find((t) => t.id === 'merge-pdf')!,
                      PDF_TOOLS.find((t) => t.id === 'pdf-to-word')!,
                      PDF_TOOLS.find((t) => t.id === 'ocr-pdf')!,
                    ].map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => launchToolWithDropped(tool)}
                        className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-violet-500 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                      >
                        {tool.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        onQuickUploadFile(droppedFiles);
                        onNavigate({ type: 'ai', initialTab: 'chat' });
                      }}
                      className="rounded-lg bg-violet-600 hover:bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                    >
                      Ask AI about PDF
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative">
              <img
                src="/src/assets/images/hero_pdf_workspace_1796393726208.jpg"
                alt="PDFNova workspace layered optical glass and archival paper"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Search & Popular Tools */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Popular PDF Tools
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Launch any workflow directly or search across all {PDF_TOOLS.length} tools.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools (e.g. OCR, Word, Redact)..."
              aria-label="Search PDF tools"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>
        </div>

        {!searchQuery.trim() && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-16">
            {popularTools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate({ type: 'tool', toolId: tool.id })}
                className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-violet-400 dark:hover:border-violet-600 transition-colors"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    {categoryIcon(tool.category)}
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors" />
                </div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {tool.name}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {tool.shortDesc}
                </p>
              </button>
            ))}
          </div>
        )}

        {/* Complete Categorized Toolkit */}
        <div id="all-tools">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Complete PDF Toolkit
            </h2>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  activeCategory === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All ({PDF_TOOLS.length})
              </button>
              {TOOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeCategory === cat.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTools.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No tools matched &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="mt-3 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
              >
                Reset tool filters
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onNavigate({ type: 'tool', toolId: tool.id })}
                  className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-violet-400 dark:hover:border-violet-600 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                      <span className="capitalize font-medium">{tool.category}</span>
                      {tool.browserLocalCapable && (
                        <span>Local mode available</span>
                      )}
                    </div>
                    <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {tool.name}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                      {tool.shortDesc}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-violet-600 dark:text-violet-400">
                    <span>Open tool</span>
                    <span className="font-mono uppercase text-slate-400">.{tool.outputExtension}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* AI PDF Workspace Promo Section */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400 mb-3">
              <Sparkles className="w-4 h-4" />
              <span>AI PDF Workspace</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white text-balance">
              Interrogate, summarize, translate, and compare real documents
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Upload dense reports, contracts, or research papers. Ask multi-turn questions grounded strictly in your uploaded pages, extract dates and names, or generate executive reports and quizzes.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-violet-600" /> Chat with PDF & page ranges</div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-violet-600" /> Key points & structured reports</div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-violet-600" /> Document comparison & rewrite</div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-violet-600" /> Multilingual translation</div>
            </div>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => onNavigate({ type: 'ai', initialTab: 'chat' })}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition-colors"
              >
                <span>Launch AI PDF Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <img
                src="/src/assets/images/ai_intelligence_visual_1796393726229.jpg"
                alt="Optical prism refracting violet light across archival paper"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Student Productivity Studio Promo */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 order-2 lg:order-1">
          <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <img
              src="/src/assets/images/student_study_desk_1796393726447.jpg"
              alt="Minimalist university study desk with printed lecture notes"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
        <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-3">
            <GraduationCap className="w-4 h-4" />
            <span>Student Productivity Studio</span>
          </div>
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white text-balance">
            Turn lecture slides and textbook scans into study materials
          </h2>
          <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Generate study notes, interactive flip flashcards, and MCQ practice tests directly from course PDFs. Format assignment submissions, design academic cover pages, and OCR textbook scans in Malayalam, English, and more.
          </p>
          <div className="mt-8">
            <button
              type="button"
              onClick={() => onNavigate({ type: 'student' })}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-900 dark:text-white transition-colors"
            >
              <span>Open Student Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Security & Privacy Section */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-300 mb-3">
              <ShieldCheck className="w-4 h-4" />
              <span>Security & Privacy Architecture</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white text-balance">
              Strict isolation, encrypted transport, and local browser mode
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed">
              Every uploaded file is validated by magic bytes, isolated per user session, never exposed via public directories, and automatically purged after {retentionHours} hours. For confidential documents, run Merge, Split, Rotate, Watermark, and Metadata Removal locally in your browser.
            </p>
            <div className="mt-6 grid sm:grid-cols-3 gap-4 border-t border-slate-800 pt-6 text-xs text-slate-300">
              <div>
                <div className="font-semibold text-white">Auto-expiring temp storage</div>
                <div className="mt-1 text-slate-400">Files purge after {retentionHours}h retention window</div>
              </div>
              <div>
                <div className="font-semibold text-white">Server-side AI keys</div>
                <div className="mt-1 text-slate-400">Credentials never reach client bundles</div>
              </div>
              <div>
                <div className="font-semibold text-white">Browser-local option</div>
                <div className="mt-1 text-slate-400">Zero-upload processing for core PDF edits</div>
              </div>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-full min-h-[240px] rounded-2xl overflow-hidden border border-slate-800">
              <img
                src="/src/assets/images/security_vault_visual_1796393727560.jpg"
                alt="Anodized aluminum and optical glass security plate"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Summary */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Transparent plans for individuals and teams
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Start with core PDF tools free, or scale batch processing, AI limits, and shared workspaces.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              name: 'Free',
              audience: 'For personal documents',
              price: pricingConfig.freePrice,
              features: ['Core PDF organize & edit tools', 'Up to 25 MB per file', '20 AI document requests/day', 'Browser-local privacy mode'],
              cta: 'Start using tools',
              action: () => onNavigate({ type: 'tool', toolId: 'merge-pdf' }),
            },
            {
              name: 'Pro',
              audience: 'For heavy workflows',
              price: pricingConfig.proPriceMonthly,
              highlight: true,
              features: ['Up to 200 MB file uploads', 'Batch processing & ZIP export', 'Full OCR & Office conversions', 'Expanded AI analysis quota'],
              cta: 'View Pro details',
              action: () => onNavigate({ type: 'pricing' }),
            },
            {
              name: 'Team',
              audience: 'For shared organizations',
              price: pricingConfig.teamPriceMonthly,
              features: ['Shared team workspaces', 'Team member access & admin controls', 'Audit & security logs', 'Highest concurrency limits'],
              cta: 'View Team details',
              action: () => onNavigate({ type: 'pricing' }),
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 border flex flex-col justify-between ${
                plan.highlight
                  ? 'border-violet-600 bg-white dark:bg-slate-900 shadow-lg'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                  {plan.audience}
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </h3>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                    ${plan.price}
                    <span className="text-xs font-sans font-normal text-slate-500">/mo</span>
                  </div>
                </div>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={plan.action}
                className={`mt-6 w-full rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  plan.highlight
                    ? 'bg-violet-600 hover:bg-violet-700 text-white'
                    : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                }`}
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 pb-16">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-center mb-8">
          Frequently asked questions
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="py-4">
              <button
                type="button"
                aria-expanded={openFaqIdx === idx}
                onClick={() => setOpenFaqIdx((prev) => (prev === idx ? null : idx))}
                className="w-full flex items-center justify-between gap-4 text-left font-semibold text-sm sm:text-base text-slate-900 dark:text-white py-1"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                    openFaqIdx === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaqIdx === idx && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              PDFNova
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Every PDF Tool. One Powerful Workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <button type="button" onClick={() => onNavigate({ type: 'tool', toolId: 'merge-pdf' })} className="hover:text-slate-900 dark:hover:text-white">
              PDF Toolkit
            </button>
            <button type="button" onClick={() => onNavigate({ type: 'ai' })} className="hover:text-slate-900 dark:hover:text-white">
              AI Workspace
            </button>
            <button type="button" onClick={() => onNavigate({ type: 'student' })} className="hover:text-slate-900 dark:hover:text-white">
              Student Studio
            </button>
            <button type="button" onClick={() => onNavigate({ type: 'workspace' })} className="hover:text-slate-900 dark:hover:text-white">
              File Manager
            </button>
            <button type="button" onClick={() => onNavigate({ type: 'pricing' })} className="hover:text-slate-900 dark:hover:text-white">
              Pricing
            </button>
          </div>
          <div className="text-xs text-slate-400">
            © {new Date().getFullYear()} PDFNova
          </div>
        </div>
      </footer>
    </div>
  );
}
