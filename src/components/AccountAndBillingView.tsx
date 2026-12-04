import React, { useState } from 'react';
import { User, Activity, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/pdfToolCatalog';

export function AccountAndBillingView() {
  const { firebaseUser, userRecord, getToken, refreshProfile, openAuthModal } = useAuth();
  const [displayName, setDisplayName] = useState(userRecord?.displayName || '');
  const [teamName, setTeamName] = useState(userRecord?.teamName || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const token = await getToken();
      const resp = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName, teamName }),
      });
      if (!resp.ok) throw new Error('Unable to update profile.');
      await refreshProfile();
      setNotice('Profile saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Account & Usage Dashboard
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your profile, workspace name, and document processing usage.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-4 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!firebaseUser ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
            Sign in to view your profile, saved documents, and usage metrics.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign in
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-4">
              <User className="w-4 h-4 text-violet-600" />
              <span>Profile Settings</span>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Email</label>
                <input
                  type="text"
                  disabled
                  value={firebaseUser.email || ''}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Workspace / Group Name
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Research Group"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              {notice && (
                <div className="flex items-center gap-2 text-xs text-emerald-600">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{notice}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-violet-600 hover:bg-violet-700 px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-4">
              <Activity className="w-4 h-4 text-violet-600" />
              <span>Usage Statistics</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">Account Role</div>
                <div className="font-display text-xl font-bold text-slate-900 dark:text-white capitalize mt-1">
                  {userRecord?.role || 'user'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">PDF Jobs Processed</div>
                <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {userRecord?.jobsProcessed ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">AI Requests Used</div>
                <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {userRecord?.aiRequestsUsed ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">Storage Used</div>
                <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {formatBytes(userRecord?.storageBytesUsed ?? 0)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
