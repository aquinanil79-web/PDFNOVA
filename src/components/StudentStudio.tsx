import React, { useState } from 'react';
import {
  GraduationCap,
  Upload,
  BookOpen,
  FileCheck2,
  ScanText,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SafeMarkdown } from './SafeMarkdown';

export function StudentStudio() {
  const { getToken } = useAuth();
  const [activeTab, setActiveTab] = useState<'study' | 'builder' | 'cover' | 'ocr'>('study');

  // Study AI state
  const [studyFile, setStudyFile] = useState<File | null>(null);
  const [studyMode, setStudyMode] = useState<
    'notes' | 'flashcards' | 'quiz' | 'revision_summary' | 'important_questions'
  >('notes');
  const [studyText, setStudyText] = useState('');
  const [flashcards, setFlashcards] = useState<{ front: string; back: string; topic: string }[]>([]);
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [mcqs, setMcqs] = useState<
    { question: string; options: string[]; correctIndex: number; explanation: string }[]
  >([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, number>>({});

  // Notes & Assignment Builder state
  const [docType, setDocType] = useState<'notes' | 'assignment'>('notes');
  const [docTitle, setDocTitle] = useState('Operating Systems — Process Scheduling Notes');
  const [docCourse, setDocCourse] = useState('CS302 · Systems Architecture');
  const [docAuthor, setDocAuthor] = useState('');
  const [docBody, setDocBody] = useState(
    '1. CPU Scheduling Overview\nPreemptive vs non-preemptive scheduling policies determine turnaround time and response latency.\n\n2. Key Algorithms\n- First-Come First-Served (FCFS)\n- Shortest Job Next (SJN)\n- Round Robin with quantum q'
  );

  // Academic Cover Page state
  const [coverInstitution, setCoverInstitution] = useState('Department of Computer Science');
  const [coverCourse, setCoverCourse] = useState('CS410 — Distributed Systems');
  const [coverTitle, setCoverTitle] = useState('Fault-Tolerant Consensus in Edge Clusters');
  const [coverSubtitle, setCoverSubtitle] = useState('Term Research Assignment & Empirical Evaluation');
  const [coverAuthor, setCoverAuthor] = useState('');
  const [coverDate, setCoverDate] = useState(new Date().toISOString().slice(0, 10));

  // Textbook Scan OCR state
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrLang, setOcrLang] = useState('mal');
  const [ocrResult, setOcrResult] = useState<{
    text: string;
    downloadUrl: string;
    fileName: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [generatedPdf, setGeneratedPdf] = useState<{ url: string; fileName: string; pageCount: number } | null>(null);

  const loadSample = async () => {
    const resp = await fetch('/api/sample-pdf');
    const blob = await resp.blob();
    setStudyFile(new File([blob], 'Lecture_Sample.pdf', { type: 'application/pdf' }));
  };

  const runStudyGenerator = async () => {
    setError('');
    setGeneratedPdf(null);
    if (!studyFile) {
      setError('Upload a lecture PDF or textbook chapter (or click Load Sample PDF).');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', studyFile);
      fd.append('action', studyMode);
      const token = await getToken();
      const resp = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Study generation failed.');
      if (studyMode === 'flashcards') {
        setFlashcards(Array.isArray(data.structured) ? data.structured : []);
        setFlipped({});
      } else if (studyMode === 'quiz') {
        setMcqs(Array.isArray(data.structured) ? data.structured : []);
        setMcqAnswers({});
      } else {
        setStudyText(data.text || '');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate study materials.');
    } finally {
      setBusy(false);
    }
  };

  const generatePdfFromForm = async (template: 'notes' | 'assignment' | 'cover', overrideText?: string) => {
    setError('');
    setGeneratedPdf(null);
    setBusy(true);
    try {
      const token = await getToken();
      const payload =
        template === 'cover'
          ? {
              template: 'cover',
              title: coverTitle,
              subtitle: coverSubtitle,
              authorName: coverAuthor || 'Student',
              institution: coverInstitution,
              courseCode: coverCourse,
              dateStr: coverDate,
            }
          : {
              template,
              title: overrideText ? `${studyFile?.name.replace(/\.pdf$/i, '') || 'Study'} Notes` : docTitle,
              courseCode: docCourse,
              authorName: docAuthor || 'Student',
              bodyText: overrideText ?? docBody,
            };
      const resp = await fetch('/api/student/generate-pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'PDF generation failed.');
      setGeneratedPdf({ url: data.downloadUrl, fileName: data.fileName, pageCount: data.pageCount });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF.');
    } finally {
      setBusy(false);
    }
  };

  const runTextbookOcr = async () => {
    setError('');
    setOcrResult(null);
    if (!ocrFile) {
      setError('Upload a scanned textbook PDF or page image.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('files', ocrFile);
      fd.append(
        'options',
        JSON.stringify({ language: ocrLang, useAiVision: ocrLang === 'mal' || ocrLang === 'hin' })
      );
      const token = await getToken();
      const resp = await fetch('/api/pdf/process/ocr-pdf', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'OCR conversion failed.');
      setOcrResult({
        text: data.extractedText || data.summary,
        downloadUrl: data.downloadUrl,
        fileName: data.fileName,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to run textbook OCR.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          <GraduationCap className="w-4 h-4" />
          <span>Academic & Exam Toolkit</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
          Student Productivity Studio
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Create study notes, flashcards, practice MCQs, formatted assignments, cover pages, and searchable Malayalam/English textbook scans.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-6 w-fit">
        {[
          { id: 'study', label: 'AI Study Materials', icon: BookOpen },
          { id: 'builder', label: 'Notes & Assignment PDF', icon: FileCheck2 },
          { id: 'cover', label: 'Cover Page Generator', icon: GraduationCap },
          { id: 'ocr', label: 'Textbook Scan OCR', icon: ScanText },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as typeof activeTab);
                setError('');
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === 'study' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Course PDF</span>
              <button type="button" onClick={loadSample} className="text-xs font-semibold text-violet-600 hover:underline">
                Load Sample PDF
              </button>
            </div>
            <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 text-center hover:border-violet-500">
              <Upload className="w-5 h-5 mx-auto text-slate-400 mb-1" />
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                {studyFile ? studyFile.name : 'Choose lecture or chapter PDF'}
              </div>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setStudyFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Study Output Mode
              </label>
              <div className="space-y-1.5">
                {[
                  ['notes', 'Structured Study Notes'],
                  ['revision_summary', 'Exam Revision Summary'],
                  ['important_questions', 'Important Questions & Model Answers'],
                  ['flashcards', 'Interactive Flip Flashcards'],
                  ['quiz', 'Practice MCQ Quiz'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStudyMode(id as typeof studyMode)}
                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-semibold ${
                      studyMode === id
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={runStudyGenerator}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 py-2.5 text-sm font-semibold text-white"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
              <span>{busy ? 'Generating...' : 'Generate Study Pack'}</span>
            </button>
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 min-h-[420px]">
            {studyMode === 'flashcards' && flashcards.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-4">
                {flashcards.map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFlipped((p) => ({ ...p, [idx]: !p[idx] }))}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 min-h-[130px] flex flex-col justify-between"
                  >
                    <div className="flex justify-between text-xs text-violet-600">
                      <span>{c.topic}</span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <RotateCcw className="w-3 h-3" /> {flipped[idx] ? 'Back' : 'Front'}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-2">
                      {flipped[idx] ? c.back : c.front}
                    </div>
                  </button>
                ))}
              </div>
            ) : studyMode === 'quiz' && mcqs.length > 0 ? (
              <div className="space-y-4">
                {mcqs.map((q, qIdx) => (
                  <div key={qIdx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.question}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {q.options.map((o, oIdx) => (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => setMcqAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                          className={`text-left px-3 py-2 rounded-lg border text-xs ${
                            mcqAnswers[qIdx] !== undefined
                              ? q.correctIndex === oIdx
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 font-semibold'
                                : mcqAnswers[qIdx] === oIdx
                                ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                                : 'border-slate-200 dark:border-slate-700 opacity-60'
                              : 'border-slate-200 dark:border-slate-700 hover:border-violet-500'
                          }`}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                    {mcqAnswers[qIdx] !== undefined && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">{q.explanation}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : studyText ? (
              <div>
                <div className="flex justify-end mb-4">
                  <button
                    type="button"
                    onClick={() => generatePdfFromForm('notes', studyText)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save as Study PDF</span>
                  </button>
                </div>
                <SafeMarkdown content={studyText} />
              </div>
            ) : (
              <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
                Upload a course PDF and select a study mode to generate study notes, flashcards, or practice quizzes.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'builder' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 max-w-3xl space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDocType('notes')}
              className={`px-4 py-2 rounded-xl border text-xs font-semibold ${
                docType === 'notes' ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Study Notes PDF
            </button>
            <button
              type="button"
              onClick={() => setDocType('assignment')}
              className={`px-4 py-2 rounded-xl border text-xs font-semibold ${
                docType === 'assignment' ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Assignment Submission PDF
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Document Title</label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Course / Subject</label>
              <input
                type="text"
                value={docCourse}
                onChange={(e) => setDocCourse(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Author Name</label>
            <input
              type="text"
              value={docAuthor}
              onChange={(e) => setDocAuthor(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Content</label>
            <textarea
              rows={8}
              value={docBody}
              onChange={(e) => setDocBody(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => generatePdfFromForm(docType)}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
            <span>Create Formatted PDF</span>
          </button>
        </div>
      )}

      {activeTab === 'cover' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 max-w-3xl space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Institution / Department</label>
              <input
                type="text"
                value={coverInstitution}
                onChange={(e) => setCoverInstitution(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Course Code</label>
              <input
                type="text"
                value={coverCourse}
                onChange={(e) => setCoverCourse(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Paper / Assignment Title</label>
            <input
              type="text"
              value={coverTitle}
              onChange={(e) => setCoverTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Subtitle</label>
            <input
              type="text"
              value={coverSubtitle}
              onChange={(e) => setCoverSubtitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Prepared By</label>
              <input
                type="text"
                value={coverAuthor}
                onChange={(e) => setCoverAuthor(e.target.value)}
                placeholder="Student Name / Roll No."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Submission Date</label>
              <input
                type="date"
                value={coverDate}
                onChange={(e) => setCoverDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => generatePdfFromForm('cover')}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GraduationCap className="w-4 h-4" />}
            <span>Generate Cover Page PDF</span>
          </button>
        </div>
      )}

      {activeTab === 'ocr' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 max-w-3xl space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Scanned Textbook PDF or Image</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-violet-50 file:text-violet-700 file:font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">OCR Language</label>
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="mal">Malayalam + English</option>
                <option value="eng">English</option>
                <option value="hin">Hindi</option>
                <option value="spa">Spanish</option>
                <option value="fra">French</option>
                <option value="ara">Arabic</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={runTextbookOcr}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
            <span>Convert Scan to Searchable PDF</span>
          </button>

          {ocrResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <a
                href={ocrResult.downloadUrl}
                download={ocrResult.fileName}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="w-4 h-4" />
                <span>Download {ocrResult.fileName}</span>
              </a>
              <pre className="max-h-60 overflow-auto rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-xs whitespace-pre-wrap">
                {ocrResult.text}
              </pre>
            </div>
          )}
        </div>
      )}

      {generatedPdf && (
        <div className="mt-6 max-w-3xl rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/20 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>
              {generatedPdf.fileName} ({generatedPdf.pageCount} page{generatedPdf.pageCount > 1 ? 's' : ''})
            </span>
          </div>
          <a
            href={generatedPdf.url}
            download={generatedPdf.fileName}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </a>
        </div>
      )}
    </div>
  );
}
