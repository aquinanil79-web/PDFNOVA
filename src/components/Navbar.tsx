import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Sun,
  Moon,
  Menu,
  X,
  User as UserIcon,
  LogOut,
  ShieldCheck,
  FolderOpen,
} from 'lucide-react';
import { PDF_TOOLS, TOOL_CATEGORIES } from '../utils/pdfToolCatalog';
import { useAuth } from '../context/AuthContext';

export type AppView =
  | { type: 'home' }
  | { type: 'tool'; toolId: string }
  | { type: 'ai'; initialTab?: string }
  | { type: 'student' }
  | { type: 'workspace' }
  | { type: 'pricing' }
  | { type: 'account' }
  | { type: 'admin' };

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

export function Navbar({ currentView, onNavigate }: NavbarProps) {
  const { firebaseUser, userRecord, darkMode, toggleDarkMode, openAuthModal, logout } = useAuth();
  const [openMenu, setOpenMenu] = useState<'tools' | 'ai' | 'user' | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const aiQuickItems = [
    { label: 'Chat with PDF', tab: 'chat', desc: 'Ask questions grounded in document pages' },
    { label: 'Summarize & Key Points', tab: 'summarize', desc: 'Full document or selected page summaries' },
    { label: 'Flashcards & Quizzes', tab: 'quiz', desc: 'Generate study decks and practice MCQs' },
    { label: 'Translate & Rewrite', tab: 'translate', desc: 'Multilingual translation and tone editing' },
    { label: 'Compare & Extract', tab: 'compare', desc: 'Diff two PDFs or extract dates and names' },
    { label: 'Student Studio', tab: '__student__', desc: 'Study notes, assignments, covers, Malayalam OCR' },
  ];

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element wordmark */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onNavigate({ type: 'home' });
          }}
          className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 rounded-md"
        >
          PDFNova
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300" aria-label="Primary navigation">
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === 'tools'}
              onClick={() => setOpenMenu((prev) => (prev === 'tools' ? null : 'tools'))}
              className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1"
            >
              <span>Tools</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {openMenu === 'tools' && (
              <div className="absolute left-0 top-full mt-3 w-[680px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 grid grid-cols-3 gap-5 z-50">
                {TOOL_CATEGORIES.map((cat) => (
                  <div key={cat.id}>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                      {cat.label}
                    </div>
                    <ul className="space-y-1">
                      {PDF_TOOLS.filter((t) => t.category === cat.id)
                        .slice(0, 6)
                        .map((t) => (
                          <li key={t.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(null);
                                onNavigate({ type: 'tool', toolId: t.id });
                              }}
                              className="w-full text-left text-xs text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 py-1 transition-colors truncate"
                            >
                              {t.name}
                            </button>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === 'ai'}
              onClick={() => setOpenMenu((prev) => (prev === 'ai' ? null : 'ai'))}
              className={`flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
                currentView.type === 'ai' || currentView.type === 'student'
                  ? 'text-violet-600 dark:text-violet-400 font-semibold'
                  : ''
              }`}
            >
              <span>AI Tools</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {openMenu === 'ai' && (
              <div className="absolute left-0 top-full mt-3 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-3 z-50">
                {aiQuickItems.map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      if (item.tab === '__student__') {
                        onNavigate({ type: 'student' });
                      } else {
                        onNavigate({ type: 'ai', initialTab: item.tab });
                      }
                    }}
                    className="w-full text-left rounded-xl p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onNavigate({ type: 'student' });
            }}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              currentView.type === 'student' ? 'text-violet-600 dark:text-violet-400 font-semibold' : ''
            }`}
          >
            Student
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onNavigate({ type: 'workspace' });
            }}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              currentView.type === 'workspace' ? 'text-violet-600 dark:text-violet-400 font-semibold' : ''
            }`}
          >
            Files
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onNavigate({ type: 'pricing' });
            }}
            className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              currentView.type === 'pricing' ? 'text-violet-600 dark:text-violet-400 font-semibold' : ''
            }`}
          >
            Pricing
          </button>
        </nav>

        {/* Zone 3: Theme switcher + Auth primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {firebaseUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'user' ? null : 'user'))}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <UserIcon className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                <span className="max-w-[120px] truncate">
                  {userRecord?.displayName || firebaseUser.email?.split('@')[0] || 'Account'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {openMenu === 'user' && (
                <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {firebaseUser.email}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                      {userRecord?.plan || 'free'} plan · {userRecord?.role || 'user'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate({ type: 'workspace' });
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl mt-1"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>File Workspace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate({ type: 'account' });
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl"
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>Account & Billing</span>
                  </button>
                  {userRecord?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNavigate({ type: 'admin' });
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 rounded-xl"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Admin Console</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setOpenMenu(null);
                      await logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl mt-1"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="rounded-xl bg-slate-900 dark:bg-violet-600 hover:bg-slate-800 dark:hover:bg-violet-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle mobile menu"
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ type: 'home' });
            }}
            className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            All PDF Tools
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ type: 'ai' });
            }}
            className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            AI PDF Workspace
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ type: 'student' });
            }}
            className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            Student Studio
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ type: 'workspace' });
            }}
            className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            File Workspace
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ type: 'pricing' });
            }}
            className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            Pricing
          </button>
          {!firebaseUser && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openAuthModal('signup');
              }}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-violet-600 dark:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              Sign up free
            </button>
          )}
        </div>
      )}
    </header>
  );
}
