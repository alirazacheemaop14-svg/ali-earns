import { useState } from 'react';
import { Download, ShieldCheck, User as UserIcon } from 'lucide-react';
import { api } from '../../lib/api';
import { downloadCsv, formatDateOnly, formatPKR } from '../../lib/format';
import type { User, WalletTransaction } from '../../types';

interface ProfileViewProps {
  user: User;
  transactions: WalletTransaction[];
  onRefresh: () => Promise<void>;
}

export function ProfileView({ user, transactions, onRefresh }: ProfileViewProps) {
  const [avatarError, setAvatarError] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetErr, setResetErr] = useState<string | null>(null);

  async function handleSendPasswordReset() {
    setResetMsg(null);
    setResetErr(null);
    setSendingReset(true);
    try {
      await api.sendPasswordReset(user.email);
      setResetMsg(`Password reset email sent to ${user.email}. Check your Inbox or Spam folder.`);
    } catch (err) {
      setResetErr(err instanceof Error ? err.message : 'Failed to send password reset email.');
    } finally {
      setSendingReset(false);
    }
  }

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      await api.updateProfile({ name, phone });
      setProfileMsg('Profile details updated.');
      await onRefresh();
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  function handleExportCsv() {
    if (transactions.length === 0) return;
    downloadCsv(
      `ali-earns-report-${user.unique_id}.csv`,
      transactions.map((t) => ({
        Date: t.created_at,
        Type: t.type,
        Reference: t.reference,
        Description: t.description,
        Amount_PKR: t.amount_pkr,
      }))
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Member Profile &amp; Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your contact information, account verification, and PKR earnings statement.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={transactions.length === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Export Earnings CSV
        </button>
      </div>

      {/* Identity Summary */}
      <div className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 overflow-hidden rounded-full border border-slate-200 bg-slate-100 shrink-0">
            {!avatarError ? (
              <img
                src="/src/assets/images/avatar_member_portrait_1795799119374.jpg"
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#0B1F3A] text-white">
                <UserIcon className="h-7 w-7" />
              </div>
            )}
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1F3A]">{user.name}</h2>
            <p className="text-xs text-slate-500">
              Unique ID: <span className="font-mono font-semibold text-[#0B1F3A]">{user.unique_id}</span> · Joined {formatDateOnly(user.created_at)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">{user.email} · {user.phone}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0 text-right">
          <div>
            <p className="text-[11px] text-slate-500">Membership Tier</p>
            <p className="font-display text-sm font-bold text-[#0B1F3A] capitalize">
              {user.plan_id ? `${user.plan_id} (${user.plan_status})` : 'No Plan'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Approved Earnings</p>
            <p className="font-mono text-sm font-bold text-[#16A34A] tabular-nums">
              {formatPKR(user.earned_approved_total)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleUpdateProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0B1F3A]">Personal Information</h3>
          {profileErr && <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{profileErr}</div>}
          {profileMsg && <div className="rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">{profileMsg}</div>}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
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
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Verified Email (Read-Only)</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">Account Security</h3>
            </div>
            <p className="text-sm leading-relaxed text-slate-600">
              Your Ali Earns account is protected by verified Email &amp; Password authentication. You can request a secure password reset link to your registered email anytime.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-[#0B1F3A]">Verified Email:</span> {user.email}
              </p>
              <p>
                <span className="font-semibold text-[#0B1F3A]">Account Status:</span>{' '}
                <span className="capitalize font-semibold text-[#16A34A]">{user.status}</span>
              </p>
            </div>
            {resetErr && <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{resetErr}</div>}
            {resetMsg && <div className="rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">{resetMsg}</div>}
          </div>
          <div>
            <button
              type="button"
              disabled={sendingReset}
              onClick={handleSendPasswordReset}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              {sendingReset ? 'Sending Reset Link...' : 'Send Password Reset Email'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
