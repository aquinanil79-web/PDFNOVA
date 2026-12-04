import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

export interface UserProfileRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  plan: string;
  aiRequestsUsed: number;
  jobsProcessed: number;
  storageBytesUsed: number;
  teamName: string | null;
}

export interface GuestJobItem {
  id: string;
  toolId: string;
  toolName: string;
  fileName: string;
  mimeType: string;
  inputBytes: number;
  outputBytes: number;
  pageCount: number;
  summary: string;
  downloadUrl: string;
  createdAt: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  userRecord: UserProfileRecord | null;
  loading: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  getToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, name: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  authModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  openAuthModal: (mode?: 'signin' | 'signup') => void;
  closeAuthModal: () => void;
  sessionJobs: GuestJobItem[];
  addSessionJob: (job: GuestJobItem) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userRecord, setUserRecord] = useState<UserProfileRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [sessionJobs, setSessionJobs] = useState<GuestJobItem[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('pdfnova_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('pdfnova_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const syncProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setUserRecord(null);
      return;
    }
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/account/profile', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setUserRecord(data.user || null);
      }
    } catch {
      // Ignore profile sync error when offline
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await syncProfile(user);
      setLoading(false);
    });
    return () => unsub();
  }, [syncProfile]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    await syncProfile(auth.currentUser);
  }, [syncProfile]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    await syncProfile(cred.user);
    setAuthModalOpen(false);
  }, [syncProfile]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await syncProfile(cred.user);
      setAuthModalOpen(false);
    },
    [syncProfile]
  );

  const signUpEmail = useCallback(
    async (email: string, password: string, name: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      await syncProfile(cred.user);
      setAuthModalOpen(false);
    },
    [syncProfile]
  );

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUserRecord(null);
  }, []);

  const openAuthModal = useCallback((mode: 'signin' | 'signup' = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const addSessionJob = useCallback((job: GuestJobItem) => {
    setSessionJobs((prev) => [job, ...prev].slice(0, 30));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userRecord,
        loading,
        darkMode,
        toggleDarkMode,
        getToken,
        refreshProfile,
        signInWithGoogle,
        signInEmail,
        signUpEmail,
        resetPassword,
        logout,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        sessionJobs,
        addSessionJob,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
