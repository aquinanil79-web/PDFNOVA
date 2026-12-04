import React, { useState } from 'react';
import { Check, User, CreditCard, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/pdfToolCatalog';

interface AccountAndBillingViewProps {
  mode: 'pricing' | 'account';
  pricingConfig: {
    freePrice: number;
    proPriceMonthly: number;
    teamPriceMonthly: number;
  };
  billingConfigured: boolean;
}

export function AccountAndBillingView({
  mode,
  pricingConfig,
  billingConfigured,
}: AccountAndBillingViewProps) {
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

  const handleCheckout = async (plan: 'pro' | 'team') => {
    setError('');
    setNotice('');
    if (!firebaseUser) {
      openAuthModal('signin');
      return;
    }
    try {
      const token = await getToken();
      const resp = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Checkout unavailable.');
      }
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Checkout unavailable.');
    }
  };

  const plans = [
    {
      id: 'free',
      name: 'Free',
      audience: 'For personal documents',
      price: pricingConfig.freePrice,
      limits: [
        'All core PDF organize, compress & edit tools',
        '25 MB max file upload',
        '20 AI document requests / day',
        'Browser-local zero-upload mode',
      ],
    },
    {
      id: 'pro',
      name: 'Pro',
      audience: 'For professionals & students',
      price: pricingConfig.proPriceMonthly,
      limits: [
        '200 MB max file upload',
        'Batch processing & ZIP export',
        'Priority OCR (Malayalam, English & 10+ languages)',
        'Expanded AI workspace & Office conversion limits',
      ],
    },
    {
      id: 'team',
      name: 'Team',
      audience: 'For organizations & departments',
      price: pricingConfig.teamPriceMonthly,
      limits: [
        'Shared team workspaces',
        'Team member management & admin controls',
        'Audit & security event logs',
        'Highest concurrent processing throughput',
      ],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      {mode === 'account' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Account & Usage Dashboard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Manage your profile, subscription tier, and document processing usage.
            </p>
          </div>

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
                      Workspace / Team Name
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
                  <CreditCard className="w-4 h-4 text-violet-600" />
                  <span>Usage Statistics</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                    <div className="text-xs text-slate-500">Active Plan</div>
                    <div className="font-display text-xl font-bold text-slate-900 dark:text-white capitalize mt-1">
                      {userRecord?.plan || 'free'}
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
      )}

      <div>
        <div className="mb-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Plans & Subscriptions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {billingConfigured
              ? 'Upgrade securely through Stripe billing checkout.'
              : 'Configurable subscription plans. Live payment checkout activates automatically once Stripe credentials are configured in server secrets.'}
          </p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-4 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((p) => {
            const isCurrent = (userRecord?.plan || 'free') === p.id;
            return (
              <div
                key={p.id}
                className={`rounded-2xl border p-6 flex flex-col justify-between bg-white dark:bg-slate-900 ${
                  p.id === 'pro'
                    ? 'border-violet-600 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                    {p.audience}
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {p.name}
                    </h3>
                    <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                      ${p.price}
                      <span className="text-xs font-sans font-normal text-slate-500">/mo</span>
                    </div>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                    {p.limits.map((lim) => (
                      <li key={lim} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                        <span>{lim}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {p.id === 'free' ? (
                  <div className="mt-6 text-center py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500">
                    {isCurrent ? 'Current Plan' : 'Included Free Tier'}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => handleCheckout(p.id as 'pro' | 'team')}
                    className={`mt-6 w-full rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : p.id === 'pro'
                        ? 'bg-violet-600 hover:bg-violet-700 text-white'
                        : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                    }`}
                  >
                    {isCurrent ? 'Current Plan' : `Select ${p.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
