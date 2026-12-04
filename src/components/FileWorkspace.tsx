import React, { useEffect, useState, useMemo } from 'react';
import {
  FolderOpen,
  Upload,
  Search,
  Download,
  Trash2,
  Edit3,
  Eye,
  Archive,
  History,
  X,
  Check,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/pdfToolCatalog';
import { PdfCanvasPreview } from './PdfCanvasPreview';

interface WorkspaceDocument {
  id: number;
  fileKey: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  status: string;
  sourceTool: string;
  createdAt: string;
}

interface WorkspaceJob {
  id: number;
  toolId: string;
  toolName: string;
  inputFileNames: string;
  outputFileName: string;
  outputFileKey: string;
  inputBytes: number;
  outputBytes: number;
  durationMs: number;
  status: string;
  errorMessage: string;
  createdAt: string;
}

export function FileWorkspace() {
  const { firebaseUser, getToken, openAuthModal, sessionJobs } = useAuth();
  const [tab, setTab] = useState<'files' | 'history'>('files');
  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [jobs, setJobs] = useState<WorkspaceJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [previewBlob, setPreviewBlob] = useState<{ blob: Blob; name: string } | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [error, setError] = useState('');

  const loadWorkspace = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      const resp = await fetch('/api/workspace/files', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to load workspace.');
      setDocuments(data.documents || []);
      setJobs(data.jobs || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [firebaseUser]);

  const handleUpload = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    if (!firebaseUser) {
      openAuthModal('signin');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const fd = new FormData();
      Array.from(filesList).forEach((f) => fd.append('files', f));
      const token = await getToken();
      const resp = await fetch('/api/workspace/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Upload failed.');
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setLoading(false);
    }
  };

  const handleDownload = async (fileKey: string, fileName: string) => {
    const token = await getToken();
    const resp = await fetch(`/api/files/${encodeURIComponent(fileKey)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!resp.ok) {
      setError('File unavailable or expired.');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePreview = async (fileKey: string, fileName: string) => {
    setError('');
    const token = await getToken();
    const resp = await fetch(`/api/files/${encodeURIComponent(fileKey)}/download?inline=1`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!resp.ok) {
      setError('Unable to load preview for this file.');
      return;
    }
    const blob = await resp.blob();
    setPreviewPage(1);
    setPreviewBlob({ blob, name: fileName });
  };

  const handleRenameSubmit = async (fileKey: string) => {
    if (!renameText.trim()) return;
    const token = await getToken();
    const resp = await fetch(`/api/workspace/files/${encodeURIComponent(fileKey)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: renameText.trim() }),
    });
    if (resp.ok) {
      setRenamingKey(null);
      await loadWorkspace();
    }
  };

  const handleDelete = async (fileKey: string) => {
    const token = await getToken();
    const resp = await fetch(`/api/workspace/files/${encodeURIComponent(fileKey)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      setSelectedKeys((prev) => prev.filter((k) => k !== fileKey));
      await loadWorkspace();
    }
  };

  const handleBatchZip = async () => {
    if (selectedKeys.length === 0) return;
    setError('');
    const token = await getToken();
    const resp = await fetch('/api/workspace/batch-zip', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ fileKeys: selectedKeys }),
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      setError(data.error || 'Batch ZIP download failed.');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pdfnova_workspace_bundle.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      const matchesQ =
        !search.trim() ||
        d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.sourceTool.toLowerCase().includes(search.toLowerCase());
      const matchesType =
        typeFilter === 'all' ||
        (typeFilter === 'pdf' && d.mimeType.includes('pdf')) ||
        (typeFilter === 'office' &&
          (d.name.endsWith('.docx') || d.name.endsWith('.xlsx') || d.name.endsWith('.pptx'))) ||
        (typeFilter === 'other' && !d.mimeType.includes('pdf'));
      return matchesQ && matchesType;
    });
  }, [documents, search, typeFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400">
            <FolderOpen className="w-4 h-4" />
            <span>Document & Job Manager</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            File Workspace
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedKeys.length > 0 && (
            <button
              type="button"
              onClick={handleBatchZip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Download {selectedKeys.length} as ZIP</span>
            </button>
          )}
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 px-4 py-2 text-xs font-semibold text-white">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Files</span>
            <input
              type="file"
              multiple
              onChange={(e) => handleUpload(e.target.files)}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {!firebaseUser && (
        <div className="mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Sign in to save files across sessions
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Your current browser session outputs are listed below. Sign in to sync persistent workspace storage and batch ZIP exports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="rounded-xl bg-slate-900 dark:bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            Sign in to sync
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {firebaseUser ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
              <button
                type="button"
                onClick={() => setTab('files')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === 'files' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                Files ({documents.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === 'history' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Processing History ({jobs.length})</span>
              </button>
            </div>

            {tab === 'files' && (
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter files..."
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter file type"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <option value="all">All types</option>
                  <option value="pdf">PDF</option>
                  <option value="office">Office</option>
                  <option value="other">Images & Text</option>
                </select>
              </div>
            )}
          </div>

          {tab === 'files' ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              {loading ? (
                <div className="p-10 text-center text-sm text-slate-500">Loading workspace files...</div>
              ) : filteredDocs.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No saved files yet. Upload documents above or process a PDF with any tool.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all files"
                          checked={selectedKeys.length === filteredDocs.length && filteredDocs.length > 0}
                          onChange={(e) =>
                            setSelectedKeys(
                              e.target.checked ? filteredDocs.map((d) => d.fileKey) : []
                            )
                          }
                        />
                      </th>
                      <th className="py-3 px-4 font-semibold">Name</th>
                      <th className="py-3 px-4 font-semibold">Source</th>
                      <th className="py-3 px-4 font-semibold text-right">Size</th>
                      <th className="py-3 px-4 font-semibold text-right">Pages</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Created</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredDocs.map((doc) => (
                      <tr key={doc.fileKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            aria-label={`Select ${doc.name}`}
                            checked={selectedKeys.includes(doc.fileKey)}
                            onChange={(e) =>
                              setSelectedKeys((prev) =>
                                e.target.checked
                                  ? [...prev, doc.fileKey]
                                  : prev.filter((k) => k !== doc.fileKey)
                              )
                            }
                          />
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white max-w-[240px]">
                          {renamingKey === doc.fileKey ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                className="rounded border border-violet-500 px-2 py-1 text-xs w-full"
                              />
                              <button
                                type="button"
                                aria-label="Confirm rename"
                                onClick={() => handleRenameSubmit(doc.fileKey)}
                                className="p-1 text-emerald-600"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="truncate block">{doc.name}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{doc.sourceTool}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatBytes(doc.sizeBytes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {doc.pageCount || '—'}
                        </td>
                        <td className="py-3 px-4 capitalize text-emerald-700 dark:text-emerald-400 font-medium">
                          {doc.status}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                          {new Date(doc.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {doc.mimeType.includes('pdf') && (
                              <button
                                type="button"
                                aria-label={`Preview ${doc.name}`}
                                onClick={() => handlePreview(doc.fileKey, doc.name)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Rename ${doc.name}`}
                              onClick={() => {
                                setRenamingKey(doc.fileKey);
                                setRenameText(doc.name);
                              }}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Download ${doc.name}`}
                              onClick={() => handleDownload(doc.fileKey, doc.name)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-violet-600 dark:text-violet-400"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${doc.name}`}
                              onClick={() => handleDelete(doc.fileKey)}
                              className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              {jobs.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">No processing jobs recorded yet.</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Tool</th>
                      <th className="py-3 px-4 font-semibold">Output File</th>
                      <th className="py-3 px-4 font-semibold text-right">Output Size</th>
                      <th className="py-3 px-4 font-semibold text-right">Duration</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {jobs.map((j) => (
                      <tr key={j.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{j.toolName}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{j.outputFileName || '—'}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBytes(j.outputBytes)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{j.durationMs} ms</td>
                        <td className="py-3 px-4 capitalize">{j.status}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                          {new Date(j.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
            Recent Session Outputs ({sessionJobs.length})
          </h2>
          {sessionJobs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No files processed in this session yet. Run any PDF tool to see outputs here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessionJobs.map((job) => (
                <li key={job.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{job.fileName}</div>
                    <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                      {job.toolName} · {formatBytes(job.outputBytes)} · {job.pageCount} pages
                    </div>
                  </div>
                  <a
                    href={job.downloadUrl}
                    download={job.fileName}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewBlob && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{previewBlob.name}</div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewBlob(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <PdfCanvasPreview
              file={previewBlob.blob}
              activePage={previewPage}
              onPageChange={setPreviewPage}
            />
          </div>
        </div>
      )}
    </div>
  );
}
