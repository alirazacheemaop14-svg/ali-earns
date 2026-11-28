import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck, UserCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { User } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthViewProps {
  initialTab: 'login' | 'signup' | 'reset' | 'admin';
  onBack: () => void;
  onAuthenticated: (user: User, preferredPortal?: 'admin' | 'member') => void;
}

export function AuthView({ initialTab, onBack, onAuthenticated }: AuthViewProps) {
  const [tab, setTab] = useState<'member' | 'admin'>(initialTab === 'admin' ? 'admin' : 'member');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Onboarding state when a new Google user signs in
  const [onboarding, setOnboarding] = useState<{
    googleEmail: string;
    isAdminEmail: boolean;
  } | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    setTab(initialTab === 'admin' ? 'admin' : 'member');
    setError(null);
  }, [initialTab]);

  async function handleGoogleSignIn(requireAdmin: boolean) {
    setError(null);
    setLoading(true);
    try {
      const result = await api.signInWithGoogle(requireAdmin);
      if (result.status === 'authenticated') {
        onAuthenticated(result.user, requireAdmin ? 'admin' : result.user.role === 'admin' ? 'admin' : 'member');
      } else {
        setFullName(result.googleName);
        setOnboarding({
          googleEmail: result.googleEmail,
          isAdminEmail: result.isAdminEmail,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.completeOnboarding({ name: fullName, phone });
      onAuthenticated(res.user, tab === 'admin' && res.user.role === 'admin' ? 'admin' : res.user.role === 'admin' ? 'admin' : 'member');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete registration.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <BrandLogo variant="dark" size="md" />
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          {!onboarding && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setTab('member');
                  setError(null);
                }}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'member' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                Member Sign In / Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('admin');
                  setError(null);
                }}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'admin' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                Admin Console
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {onboarding ? (
            <form onSubmit={handleCompleteOnboarding} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Complete Your Ali Earns Profile</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Signed in as <span className="font-semibold text-[#0B1F3A]">{onboarding.googleEmail}</span>. Add your Pakistani mobile number to receive your Unique AE Member ID.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Hamza Tariq"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pakistani Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                {loading ? 'Creating Profile...' : 'Save & Enter Portal'}
              </button>
            </form>
          ) : tab === 'member' ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Member Access</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Sign in or create your Ali Earns member account with your verified Google Account.
                </p>
              </div>

              <ul className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  Automatic Unique Member ID (AE-XXXXX)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  Persistent cloud sync for tasks, deposits &amp; withdrawals
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  Protected EasyPaisa &amp; JazzCash PKR wallet ledger
                </li>
              </ul>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleGoogleSignIn(false)}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-[#16A34A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                {loading ? 'Connecting Google Account...' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Administrator Console</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Sign in with your authorized Ali Earns administrator Google account to manage tasks, EasyPaisa/JazzCash numbers, deposits, and withdrawals.
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleGoogleSignIn(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                {loading ? 'Verifying Administrator...' : 'Sign In with Google as Admin'}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
