import { useState } from 'react';
import { Check, Copy, Gift, MessageCircle, Users } from 'lucide-react';
import { buildReferralLink, REFERRAL_BONUS_PKR } from '../../lib/api';
import { formatDateTime, formatPKR } from '../../lib/format';
import type { ReferralRecord, User } from '../../types';

interface ReferralsViewProps {
  user: User;
  referrals: ReferralRecord[];
  totalReferralBonus: number;
  referralBaseUrl?: string;
}

export function ReferralsView({ user, referrals, totalReferralBonus, referralBaseUrl }: ReferralsViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const referralLink = buildReferralLink(user.unique_id, referralBaseUrl);
  const whatsappText = encodeURIComponent(
    `Join Ali Earns Pakistan using my referral link (${user.unique_id}) and activate a membership plan to start completing daily tasks:\n${referralLink}`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  const rewardedCount = referrals.filter((r) => r.status === 'rewarded').length;
  const pendingCount = referrals.filter((r) => r.status === 'registered').length;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(user.unique_id);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Refer &amp; Earn ({formatPKR(REFERRAL_BONUS_PKR)})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Share your personal link. Earn <strong className="font-semibold text-[#16A34A]">{formatPKR(REFERRAL_BONUS_PKR)}</strong> straight into your withdrawable balance each time an invited friend creates an account and activates a plan.
          </p>
        </div>
      </div>

      {/* Share Link & Code Card */}
      <div className="rounded-xl border border-slate-200 bg-[#0B1F3A] p-6 text-white">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#22C55E]">
              Your Personal Referral Link
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                readOnly
                value={referralLink}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                aria-label="Personal referral link"
                className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2.5 font-mono text-xs text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedLink ? 'Link Copied!' : 'Copy Referral Link'}
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-4 w-4 text-[#22C55E]" />
                Share on WhatsApp
              </a>
            </div>
            <p className="text-xs text-slate-300">
              When someone opens this link, registers an account, and activates Starter (Rs. 300) or Premium (Rs. 2,000), Rs. {REFERRAL_BONUS_PKR} PKR is added automatically to your withdrawable balance.
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-white/15 bg-white/5 p-4">
            <div>
              <p className="text-xs text-slate-300">Your Referral Code</p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-white">{user.unique_id}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCode ? 'Code Copied!' : 'Copy Code'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Invited Friends</p>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">{referrals.length}</p>
          <p className="mt-1 text-xs text-slate-500">{pendingCount} awaiting plan activation</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Plan Activated Referrals</p>
            <Check className="h-4 w-4 text-[#16A34A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">{rewardedCount}</p>
          <p className="mt-1 text-xs text-slate-500">Rs. {REFERRAL_BONUS_PKR} earned per referral</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Referral Bonus</p>
            <Gift className="h-4 w-4 text-[#16A34A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
            {formatPKR(totalReferralBonus)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Credited directly to withdrawable balance</p>
        </div>
      </div>

      {/* 3-Step Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-[#16A34A]">Step 1</p>
          <p className="mt-1 text-sm font-semibold text-[#0B1F3A]">Send Your Link</p>
          <p className="mt-1 text-xs text-slate-600">Copy your referral link or tap Share on WhatsApp to invite a friend.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-[#16A34A]">Step 2</p>
          <p className="mt-1 text-sm font-semibold text-[#0B1F3A]">Friend Joins &amp; Activates Plan</p>
          <p className="mt-1 text-xs text-slate-600">Your friend registers via your link and activates Starter (Rs. 300) or Premium (Rs. 2,000).</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-[#16A34A]">Step 3</p>
          <p className="mt-1 text-sm font-semibold text-[#0B1F3A]">Get Rs. {REFERRAL_BONUS_PKR} Bonus</p>
          <p className="mt-1 text-xs text-slate-600">Rs. {REFERRAL_BONUS_PKR} PKR is added automatically to your withdrawable balance for EasyPaisa/JazzCash.</p>
        </div>
      </div>

      {/* Referral History Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Invited Friends History</h2>
        {referrals.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No friends joined through your link yet. Share your link above to earn {formatPKR(REFERRAL_BONUS_PKR)} per active referral!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">Friend</th>
                  <th className="py-2.5 pr-3">Member ID</th>
                  <th className="py-2.5 pr-3">Joined</th>
                  <th className="py-2.5 pr-3">Plan</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Bonus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 font-medium text-[#0B1F3A]">{r.referred_name}</td>
                    <td className="py-3 pr-3 font-mono text-slate-600">{r.referred_unique_id}</td>
                    <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                    <td className="py-3 pr-3 capitalize text-slate-600">{r.plan_id || 'Not active yet'}</td>
                    <td className="py-3 pr-3">
                      {r.status === 'rewarded' ? (
                        <span className="font-semibold text-[#16A34A]">Rs. {r.bonus_pkr} Credited</span>
                      ) : (
                        <span className="font-semibold text-amber-700">Pending Plan Activation</span>
                      )}
                    </td>
                    <td className="py-3 text-right font-mono font-bold tabular-nums text-[#0B1F3A]">
                      {r.status === 'rewarded' ? formatPKR(r.bonus_pkr) : 'Rs. 0'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
