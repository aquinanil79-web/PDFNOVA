import React, { useState } from 'react';
import {
  Send,
  Upload,
  Sparkles,
  FileDown,
  Loader2,
  AlertCircle,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SafeMarkdown } from './SafeMarkdown';

interface AiWorkspaceProps {
  initialTab?: string;
  preloadedFile?: File | null;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface FlashcardItem {
  front: string;
  back: string;
  topic: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface EntitiesResult {
  dates: string[];
  people: string[];
  organizations: string[];
  keyFigures: string[];
  actionItems: string[];
}

const AI_ACTIONS = [
  { id: 'chat', label: 'Chat with PDF' },
  { id: 'summarize', label: 'Summarize' },
  { id: 'key_points', label: 'Key Points' },
  { id: 'explain', label: 'Explain Passage' },
  { id: 'notes', label: 'Study Notes' },
  { id: 'faqs', label: 'Generate FAQs' },
  { id: 'quiz', label: 'MCQ Quiz' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'translate', label: 'Translate' },
  { id: 'rewrite', label: 'Rewrite' },
  { id: 'report', label: 'Structured Report' },
  { id: 'entities', label: 'Extract Dates & Names' },
  { id: 'compare', label: 'Compare 2 PDFs' },
] as const;

export function AiWorkspace({ initialTab = 'chat', preloadedFile = null }: AiWorkspaceProps) {
  const { getToken } = useAuth();
  const [activeAction, setActiveAction] = useState<string>(initialTab);
  const [file, setFile] = useState<File | null>(preloadedFile);
  const [secondaryFile, setSecondaryFile] = useState<File | null>(null);
  const [pageRange, setPageRange] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Malayalam');
  const [tone, setTone] = useState('Executive & Concise');
  const [promptInput, setPromptInput] = useState('');

  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model'; text: string }[]>([]);
  const [outputText, setOutputText] = useState('');
  const [quizData, setQuizData] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [flippedCard, setFlippedCard] = useState<Record<number, boolean>>({});
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [entities, setEntities] = useState<EntitiesResult | null>(null);
  const [extractedPreview, setExtractedPreview] = useState('');

  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [error, setError] = useState('');
  const [exportedUrl, setExportedUrl] = useState<{ url: string; name: string } | null>(null);

  const handleLoadSample = async () => {
    setError('');
    try {
      const resp = await fetch('/api/sample-pdf');
      const blob = await resp.blob();
      setFile(new File([blob], 'PDFNova_Sample_Report.pdf', { type: 'application/pdf' }));
    } catch {
      setError('Failed to load sample PDF.');
    }
  };

  const runAnalysis = async (overridePrompt?: string) => {
    setError('');
    setExportedUrl(null);
    if (!file && !extractedPreview) {
      setError('Upload a PDF document (or click Load Sample PDF) to analyze.');
      return;
    }

    const activePrompt = overridePrompt ?? promptInput;
    if (activeAction === 'chat' && !activePrompt.trim()) {
      setError('Type a question about your uploaded document.');
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      if (secondaryFile && activeAction === 'compare') {
        fd.append('secondaryFile', secondaryFile);
      }
      if (!file && extractedPreview) {
        fd.append('documentText', extractedPreview);
      }
      fd.append('action', activeAction);
      if (pageRange.trim()) fd.append('pageRange', pageRange.trim());
      if (activePrompt.trim()) fd.append('prompt', activePrompt.trim());
      fd.append('targetLanguage', targetLanguage);
      fd.append('tone', tone);
      if (activeAction === 'chat') {
        fd.append('history', JSON.stringify(chatHistory));
      }

      const token = await getToken();
      const resp = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI request failed.');

      if (data.extractedTextPreview) setExtractedPreview(data.extractedTextPreview);

      if (activeAction === 'chat') {
        setChatHistory((prev) => [
          ...prev,
          { role: 'user', text: activePrompt.trim() },
          { role: 'model', text: data.text || '' },
        ]);
        setPromptInput('');
      } else if (activeAction === 'quiz') {
        setQuizData(Array.isArray(data.structured) ? data.structured : []);
        setQuizAnswers({});
      } else if (activeAction === 'flashcards') {
        setFlashcards(Array.isArray(data.structured) ? data.structured : []);
        setFlippedCard({});
      } else if (activeAction === 'faqs') {
        setFaqs(Array.isArray(data.structured) ? data.structured : []);
      } else if (activeAction === 'entities') {
        setEntities((data.structured as EntitiesResult) || null);
      } else {
        setOutputText(data.text || '');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    const content =
      outputText ||
      chatHistory.map((m) => `${m.role === 'user' ? 'Q:' : 'A:'} ${m.text}`).join('\n\n') ||
      faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n');
    if (!content.trim()) return;
    setExportBusy(true);
    try {
      const token = await getToken();
      const resp = await fetch('/api/student/generate-pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          template: 'notes',
          title: `${file?.name.replace(/\.pdf$/i, '') || 'Document'} — AI ${activeAction}`,
          bodyText: content,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Export failed.');
      setExportedUrl({ url: data.downloadUrl, name: data.fileName });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400">
            <Sparkles className="w-4 h-4" />
            <span>AI Document Intelligence</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            AI PDF Workspace
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Analyze actual uploaded PDF text across full documents or selected page ranges.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSample}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Load Sample PDF
          </button>
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 px-4 py-2 text-xs font-semibold text-white">
            <Upload className="w-3.5 h-3.5" />
            <span>{file ? 'Replace PDF' : 'Upload PDF'}</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) {
                  setFile(picked);
                  setChatHistory([]);
                  setOutputText('');
                }
              }}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Action tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-6">
        {AI_ACTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveAction(item.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              activeAction === item.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Document & Scope Settings */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active Document</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                {file ? file.name : 'No PDF loaded yet'}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Page selection (leave blank for entire PDF)
              </label>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3, 5"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            {activeAction === 'compare' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Second PDF for Comparison
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => setSecondaryFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-violet-50 file:text-violet-700 file:font-semibold"
                />
              </div>
            )}

            {activeAction === 'translate' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target Language
                </label>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="Malayalam">Malayalam</option>
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Arabic">Arabic</option>
                  <option value="Japanese">Japanese</option>
                  <option value="English">English</option>
                </select>
              </div>
            )}

            {activeAction === 'rewrite' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Rewrite Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="Executive & Concise">Executive & Concise</option>
                  <option value="Academic & Formal">Academic & Formal</option>
                  <option value="Simple Plain Language">Simple Plain Language</option>
                  <option value="Technical Specification">Technical Specification</option>
                </select>
              </div>
            )}

            {activeAction !== 'chat' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAnalysis()}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{busy ? 'Analyzing PDF...' : 'Run AI Analysis'}</span>
              </button>
            )}

            {extractedPreview && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Extracted Document Text
                </div>
                <pre className="max-h-44 overflow-auto text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                  {extractedPreview.slice(0, 1500)}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Right: Results / Chat / Interactive Decks */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 min-h-[480px] flex flex-col justify-between">
          <div>
            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Chat Mode */}
            {activeAction === 'chat' && (
              <div className="space-y-4">
                {chatHistory.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Ask any question about your PDF
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Answers are grounded strictly in the uploaded document text.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {[
                        'What are the key figures in this document?',
                        'Summarize the main takeaways in 3 bullets.',
                        'Are there any deadlines or action items?',
                      ].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => runAnalysis(q)}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:border-violet-500"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-auto pr-1">
                    {chatHistory.map((msg, i) => (
                      <div
                        key={i}
                        className={`rounded-2xl p-4 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-violet-600 text-white ml-8 whitespace-pre-wrap'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-8 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {msg.role === 'user' ? msg.text : <SafeMarkdown content={msg.text} />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quiz Mode */}
            {activeAction === 'quiz' && quizData.length > 0 && (
              <div className="space-y-5">
                {quizData.map((q, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  return (
                    <div
                      key={qIdx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                    >
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.question}
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = q.correctIndex === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setQuizAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                              className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                                chosen !== undefined
                                  ? isCorrect
                                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 font-semibold'
                                    : isSelected
                                    ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                                    : 'border-slate-200 dark:border-slate-700 opacity-60'
                                  : 'border-slate-200 dark:border-slate-700 hover:border-violet-500'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {chosen !== undefined && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Flashcards Mode */}
            {activeAction === 'flashcards' && flashcards.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-4">
                {flashcards.map((card, idx) => {
                  const flipped = Boolean(flippedCard[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFlippedCard((p) => ({ ...p, [idx]: !p[idx] }))}
                      className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-5 min-h-[140px] flex flex-col justify-between hover:border-violet-500 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs text-violet-600 dark:text-violet-400">
                        <span>{card.topic}</span>
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <RotateCcw className="w-3 h-3" /> {flipped ? 'Answer' : 'Prompt'}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-3">
                        {flipped ? card.back : card.front}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* FAQs Mode */}
            {activeAction === 'faqs' && faqs.length > 0 && (
              <div className="space-y-4">
                {faqs.map((f, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{f.question}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">{f.answer}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Entities Mode */}
            {activeAction === 'entities' && entities && (
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  { title: 'Dates & Timeframes', items: entities.dates },
                  { title: 'People & Names', items: entities.people },
                  { title: 'Organizations', items: entities.organizations },
                  { title: 'Key Figures', items: entities.keyFigures },
                  { title: 'Action Items', items: entities.actionItems },
                ].map((group) => (
                  <div key={group.title} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                    <div className="text-xs font-bold text-slate-900 dark:text-white mb-2">{group.title}</div>
                    {group.items.length === 0 ? (
                      <div className="text-xs text-slate-400">None detected</div>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                        {group.items.map((it, idx) => (
                          <li key={idx}>{it}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Prose Output Mode */}
            {!['chat', 'quiz', 'flashcards', 'faqs', 'entities'].includes(activeAction) && (
              <div>
                {outputText ? (
                  <SafeMarkdown content={outputText} />
                ) : (
                  <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                    Click &ldquo;Run AI Analysis&rdquo; on the left to generate output from your PDF.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Bar: Chat input or PDF Export */}
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            {(activeAction === 'chat' || activeAction === 'explain' || activeAction === 'rewrite') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAnalysis();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder={
                    activeAction === 'explain'
                      ? 'Paste a difficult paragraph or concept to explain...'
                      : activeAction === 'rewrite'
                      ? 'Optional rewrite instructions...'
                      : 'Ask a question about the uploaded PDF...'
                  }
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Send</span>
                </button>
              </form>
            )}

            {(outputText || chatHistory.length > 0 || faqs.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportBusy ? 'Generating PDF...' : 'Export AI Output as PDF'}</span>
                </button>

                {exportedUrl && (
                  <a
                    href={exportedUrl.url}
                    download={exportedUrl.name}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Download {exportedUrl.name}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
