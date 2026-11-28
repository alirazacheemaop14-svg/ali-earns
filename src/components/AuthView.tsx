import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  api,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_STORAGE_KEY,
} from '../lib/api';
import type { User } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthViewProps {
  initialTab: 'login' | 'signup' | 'reset' | 'admin';
  initialReferralCode?: string;
  onBack: () => void;
  onAuthenticated: (user: User, preferredPortal?: 'admin' | 'member') => void;
}

function getInitialReferralCode(propCode?: string): string {
  const cleanProp = normalizeReferralCode(propCode);
  if (isValidReferralCode(cleanProp)) return cleanProp;
  if (typeof window !== 'undefined') {
    try {
      const saved = normalizeReferralCode(window.localStorage.getItem(REFERRAL_STORAGE_KEY));
      if (isValidReferralCode(saved)) return saved;
    } catch {
      // Ignore storage error
    }
  }
  return '';
}

export function AuthView({ initialTab, initialReferralCode, onBack, onAuthenticated }: AuthViewProps) {
  const [tab, setTab] = useState<'login' | 'signup' | 'reset' | 'admin'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Member Sign In / Reset / Admin fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Member Sign Up extra fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState(() => getInitialReferralCode(initialReferralCode));

  // Pending Email Verification state
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  // Onboarding fallback (if verified Firebase user lacks Firestore profile)
  const [onboarding, setOnboarding] = useState<{
    email: string;
    isAdminEmail: boolean;
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setNotice(null);
    setPendingVerificationEmail(null);
    setOnboarding(null);
  }, [initialTab]);

  function switchTab(next: 'login' | 'signup' | 'reset' | 'admin') {
    setTab(next);
    setError(null);
    setNotice(null);
    setPendingVerificationEmail(null);
    setOnboarding(null);
  }

  async function handleMemberSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.signUpWithEmail({
        name: fullName,
        email,
        phone,
        password,
        referralCode,
      });
      setPendingVerificationEmail(res.email);
      setNotice('Verification link sent! Please check your email inbox (and Spam folder).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSignIn(e: React.FormEvent, requireAdmin: boolean) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await api.signInWithEmail({
        email,
        password,
        requireAdminRole: requireAdmin,
      });
      if (result.status === 'authenticated') {
        onAuthenticated(
          result.user,
          requireAdmin ? 'admin' : result.user.role === 'admin' ? 'admin' : 'member'
        );
      } else if (result.status === 'needs_verification') {
        setPendingVerificationEmail(result.email);
        setNotice('Please verify your email address before entering your account.');
      } else {
        setFullName(result.googleName);
        setOnboarding({
          email: result.googleEmail,
          isAdminEmail: result.isAdminEmail,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckVerification() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await api.checkEmailVerificationAndComplete();
      if (result.status === 'authenticated') {
        onAuthenticated(result.user, result.user.role === 'admin' ? 'admin' : 'member');
      } else {
        setFullName(result.googleName);
        setOnboarding({
          email: result.googleEmail,
          isAdminEmail: result.isAdminEmail,
        });
        setPendingVerificationEmail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await api.resendVerificationEmail();
      setNotice('A new verification link has been sent to your email. Please check Inbox & Spam.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUseDifferentEmail() {
    await api.signOutSession().catch(() => undefined);
    setPendingVerificationEmail(null);
    setError(null);
    setNotice(null);
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await api.sendPasswordReset(email);
      setNotice('Password reset link sent! Check your email inbox (or Spam) to choose a new password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminGoogleSignIn() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await api.signInWithGoogle(true);
      if (result.status === 'authenticated') {
        onAuthenticated(result.user, 'admin');
      } else {
        setFullName(result.googleName);
        setOnboarding({
          email: result.googleEmail,
          isAdminEmail: result.isAdminEmail,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Admin Sign-In failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.completeOnboarding({ name: fullName, phone, referralCode });
      onAuthenticated(
        res.user,
        tab === 'admin' && res.user.role === 'admin' ? 'admin' : res.user.role === 'admin' ? 'admin' : 'member'
      );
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
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          {!onboarding && !pendingVerificationEmail && tab !== 'admin' && (
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'login' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'signup' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => switchTab('reset')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'reset' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                Reset Password
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          {pendingVerificationEmail ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-emerald-50 p-2.5 text-[#16A34A]">
                  <MailCheck className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Verify Your Email</h1>
                  <p className="mt-1 text-sm text-slate-600">
                    We sent a verification link to{' '}
                    <span className="font-semibold text-[#0B1F3A]">{pendingVerificationEmail}</span>.
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-2">
                <p className="font-semibold text-[#0B1F3A]">2 Quick Steps:</p>
                <p>1. Open your Gmail / email inbox (also check Spam/Junk) and tap the verification link.</p>
                <p>2. Come back here and tap the green button below to enter your Ali Earns portal.</p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCheckVerification}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {loading ? 'Checking Verification...' : 'I Have Verified My Email'}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Resend Verification Email
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleUseDifferentEmail}
                  className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#0B1F3A] py-1.5 cursor-pointer"
                >
                  Back / Use Different Email
                </button>
              </div>
            </div>
          ) : onboarding ? (
            <form onSubmit={handleCompleteOnboarding} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Complete Your Ali Earns Profile</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Signed in as <span className="font-semibold text-[#0B1F3A]">{onboarding.email}</span>. Add your Pakistani mobile number to receive your Unique AE Member ID.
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
          ) : tab === 'signup' ? (
            <form onSubmit={handleMemberSignUp} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Create Member Account</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Register with your name, email, Pakistani mobile number, and password to get your AE Member ID.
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
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (Min. 8 Characters)</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#0B1F3A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Referral Code <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="e.g. AE-12345"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase focus:border-[#0B1F3A] focus:outline-none"
                />
                {referralCode && (
                  <p className="mt-1 text-[11px] text-[#16A34A]">
                    Invited by <span className="font-mono font-semibold">{referralCode}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>

              <p className="text-center text-xs text-slate-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="font-semibold text-[#16A34A] hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            </form>
          ) : tab === 'login' ? (
            <form onSubmit={(e) => handleEmailSignIn(e, false)} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Member Sign In</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your registered email and password to access tasks, plans, and your PKR wallet.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => switchTab('reset')}
                    className="text-xs font-medium text-[#16A34A] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#0B1F3A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                {loading ? 'Signing In...' : 'Sign In'}
              </button>

              <p className="text-center text-xs text-slate-500">
                New to Ali Earns?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className="font-semibold text-[#16A34A] hover:underline cursor-pointer"
                >
                  Create Member Account
                </button>
              </p>
            </form>
          ) : tab === 'reset' ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Reset Password</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your account email address and we will send you a password reset link.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <KeyRound className="h-4 w-4" />
                {loading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-bold text-[#0B1F3A]">Administrator Sign In</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Authorized administrators only. Regular members should use Member Sign In.
                </p>
              </div>

              <form onSubmit={(e) => handleEmailSignIn(e, true)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#0B1F3A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                  {loading ? 'Verifying Administrator...' : 'Sign In as Admin'}
                </button>
              </form>

              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleAdminGoogleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  Admin Google Sign-In (AI Studio Domain Only)
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
                >
                  Back to Member Sign In
                </button>
              </div>
            </div>
          )}

          {!onboarding && !pendingVerificationEmail && tab !== 'admin' && (
            <div className="mt-6 border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-slate-400">
              <span>Protected by Email Verification</span>
              <button
                type="button"
                onClick={() => switchTab('admin')}
                className="font-medium text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
              >
                Admin Login
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
