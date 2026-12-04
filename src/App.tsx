import React, { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { Navbar, AppView } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { HomePage } from './components/HomePage';
import { ToolWorkbench } from './components/ToolWorkbench';
import { AiWorkspace } from './components/AiWorkspace';
import { StudentStudio } from './components/StudentStudio';
import { FileWorkspace } from './components/FileWorkspace';
import { AccountAndBillingView } from './components/AccountAndBillingView';
import { AdminDashboard } from './components/AdminDashboard';

function PdfNovaShell() {
  const [view, setView] = useState<AppView>({ type: 'home' });
  const [preloadedFiles, setPreloadedFiles] = useState<File[]>([]);
  const [publicConfig, setPublicConfig] = useState({
    retentionHours: 24,
  });

  useEffect(() => {
    fetch('/api/config/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setPublicConfig({
            retentionHours: data.retentionHours ?? 24,
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickUploadFile = (files: File[], targetToolId?: string) => {
    setPreloadedFiles(files);
    if (targetToolId) {
      handleNavigate({ type: 'tool', toolId: targetToolId });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar currentView={view} onNavigate={handleNavigate} />
      <main className="flex-1">
        {view.type === 'home' && (
          <HomePage
            onNavigate={handleNavigate}
            onQuickUploadFile={handleQuickUploadFile}
            retentionHours={publicConfig.retentionHours}
          />
        )}
        {view.type === 'tool' && (
          <ToolWorkbench
            toolId={view.toolId}
            preloadedFiles={preloadedFiles}
            onClearPreloaded={() => setPreloadedFiles([])}
            onNavigate={handleNavigate}
          />
        )}
        {view.type === 'ai' && (
          <AiWorkspace
            initialTab={view.initialTab}
            preloadedFile={preloadedFiles[0] || null}
          />
        )}
        {view.type === 'student' && <StudentStudio />}
        {view.type === 'workspace' && <FileWorkspace />}
        {view.type === 'account' && <AccountAndBillingView />}
        {view.type === 'admin' && <AdminDashboard />}
      </main>
      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PdfNovaShell />
    </AuthProvider>
  );
}
