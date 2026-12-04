import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/pdfToolCatalog';

interface AdminOverviewData {
  analytics: {
    totalUsers: number;
    activeUsers: number;
    totalJobs: number;
    failedJobsCount: number;
    totalStorageBytes: number;
    totalAiRequests: number;
    users: {
      uid: string;
      email: string;
      displayName: string;
      role: string;
      plan: string;
      jobsProcessed: number;
      aiRequestsUsed: number;
    }[];
    failedJobs: {
      id: number;
      toolName: string;
      errorMessage: string;
      createdAt: string;
    }[];
    toolUsage: { toolId: string; toolName: string; count: number }[];
    auditLogs: {
      id: number;
      level: string;
      event: string;
      actorUid: string;
      details: string;
      createdAt: string;
    }[];
  };
  settings: {
    aiModel: string;
    retentionHours: number;
    maxUploadMbFree: number;
    maxUploadMbPro: number;
    dailyJobsFree: number;
    dailyAiFree: number;
    pricing: {
      freePrice: number;
      proPriceMonthly: number;
      teamPriceMonthly: number;
    };
  };
}

export function AdminDashboard() {
  const { getToken, userRecord } = useAuth();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [settingsForm, setSettingsForm] = useState<AdminOverviewData['settings'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      const resp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Access denied.');
      setData(json);
      setSettingsForm(json.settings);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleUpdateUser = async (uid: string, updates: { plan?: string; role?: string }) => {
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });
      if (!resp.ok) throw new Error('Failed to update user.');
      setNotice('User account updated.');
      await fetchOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settingsForm),
      });
      if (!resp.ok) throw new Error('Failed to save system settings.');
      setNotice('System settings saved to PostgreSQL.');
      await fetchOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (userRecord?.role !== 'admin') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <ShieldCheck className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Administrator access required
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Only authorized administrator accounts can view system analytics and settings.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400">
          <ShieldCheck className="w-4 h-4" />
          <span>System Governance</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
          Admin Console
        </h1>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading || !data ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading admin metrics...</div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Users', value: data.analytics.totalUsers },
              { label: 'Active (24h)', value: data.analytics.activeUsers },
              { label: 'Jobs Processed', value: data.analytics.totalJobs },
              { label: 'Failed Jobs', value: data.analytics.failedJobsCount },
              { label: 'AI Requests', value: data.analytics.totalAiRequests },
              { label: 'Storage Used', value: formatBytes(data.analytics.totalStorageBytes) },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="text-xs text-slate-500">{kpi.label}</div>
                <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Tool Usage Analytics */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
                Tool Usage Analytics
              </h2>
              {data.analytics.toolUsage.length === 0 ? (
                <p className="text-xs text-slate-500">No jobs recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.analytics.toolUsage.slice(0, 8).map((item) => {
                    const max = data.analytics.toolUsage[0]?.count || 1;
                    return (
                      <div key={item.toolId} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-slate-700 dark:text-slate-300">{item.toolName}</span>
                          <span className="font-mono tabular-nums text-slate-500">{item.count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-violet-600 rounded-full"
                            style={{ width: `${Math.max(8, (item.count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* AI Provider, Limits & Pricing Config */}
            {settingsForm && (
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    AI Provider, Usage Limits & Pricing
                  </h2>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Settings'}</span>
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Default AI Model
                    </label>
                    <select
                      value={settingsForm.aiModel}
                      onChange={(e) => setSettingsForm({ ...settingsForm, aiModel: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Retention Window (hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={settingsForm.retentionHours}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, retentionHours: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Free AI Daily Cap
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={settingsForm.dailyAiFree}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, dailyAiFree: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Free Upload Limit (MB)
                    </label>
                    <input
                      type="number"
                      min={5}
                      value={settingsForm.maxUploadMbFree}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, maxUploadMbFree: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Pro Price ($/mo)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={settingsForm.pricing.proPriceMonthly}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          pricing: {
                            ...settingsForm.pricing,
                            proPriceMonthly: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Team Price ($/mo)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={settingsForm.pricing.teamPriceMonthly}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          pricing: {
                            ...settingsForm.pricing,
                            teamPriceMonthly: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* User & Subscription Management */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                User & Subscription Management
              </h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">Plan</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold text-right">Jobs</th>
                  <th className="py-3 px-4 font-semibold text-right">AI Calls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.analytics.users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{u.email}</td>
                    <td className="py-3 px-4">
                      <select
                        value={u.plan}
                        aria-label={`Plan for ${u.email}`}
                        onChange={(e) => handleUpdateUser(u.uid, { plan: e.target.value })}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                      >
                        <option value="free">free</option>
                        <option value="pro">pro</option>
                        <option value="team">team</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        aria-label={`Role for ${u.email}`}
                        onChange={(e) => handleUpdateUser(u.uid, { role: e.target.value })}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.jobsProcessed}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.aiRequestsUsed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Failed Jobs & Security / Audit Logs */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
                Failed Jobs & Error Logs
              </h2>
              {data.analytics.failedJobs.length === 0 ? (
                <p className="text-xs text-slate-500">No failed jobs recorded.</p>
              ) : (
                <ul className="space-y-3 text-xs">
                  {data.analytics.failedJobs.slice(0, 12).map((fj) => (
                    <li key={fj.id} className="border-b border-slate-100 dark:border-slate-800 pb-2">
                      <div className="font-semibold text-red-600 dark:text-red-400">{fj.toolName}</div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{fj.errorMessage}</div>
                      <div className="text-slate-400 font-mono mt-0.5">
                        {new Date(fj.createdAt).toLocaleString()}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
                Security & Audit Logs
              </h2>
              {data.analytics.auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No security or audit events logged.</p>
              ) : (
                <ul className="space-y-2.5 text-xs max-h-72 overflow-auto">
                  {data.analytics.auditLogs.map((log) => (
                    <li key={log.id} className="border-b border-slate-100 dark:border-slate-800 pb-2">
                      <div className="flex justify-between">
                        <span className="font-semibold uppercase text-slate-700 dark:text-slate-200">
                          {log.level} · {log.event}
                        </span>
                        <span className="font-mono text-slate-400">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 mt-0.5">{log.details}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
