import { useState } from 'react';
import { Check, Info } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateOnly, formatPKR } from '../../lib/format';
import type { MembershipPlan, PlanId, User } from '../../types';
import { StatusText } from './StatusText';

interface PlansViewProps {
  user: User;
  plans: MembershipPlan[];
  onUpdated: () => Promise<void>;
  onGoToDeposits: () => void;
}

export function PlansView({ user, plans, onUpdated, onGoToDeposits }: PlansViewProps) {
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubscribe(planId: PlanId) {
    setError(null);
    setMessage(null);
    setBusyPlan(planId);
    try {
      const res = await api.subscribePlan(planId);
      setMessage(res.message);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subscription failed.');
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleCancel() {
    setError(null);
    setMessage(null);
    setBusyPlan('cancel');
    try {
      const res = await api.cancelPlan();
      setMessage(res.message);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel subscription.');
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Membership Plans</h1>
          <p className="mt-1 text-sm text-slate-600">
            Transparent service subscriptions to access curated tasks and platform tools.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-right">
          <p className="text-[11px] font-medium text-slate-500">Approved Deposit Balance</p>
          <p className="font-mono text-base font-bold text-[#0B1F3A] tabular-nums">
            {formatPKR(user.wallet_deposit_balance)}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
        <div>
          <strong className="font-semibold text-[#0B1F3A]">Subscription Disclosure:</strong> Membership plans are paid service subscriptions, not financial investments. Ali Earns never promises guaranteed profits or passive returns. You earn PKR solely by completing tasks that pass quality verification.
        </div>
      </div>

      {error && (
        <div className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={onGoToDeposits}
            className="rounded-md bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#122c50] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go to Deposits
          </button>
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {user.plan_status !== 'active' && user.wallet_deposit_balance >= 300 && !message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <strong className="font-semibold">Deposit Approved ({formatPKR(user.wallet_deposit_balance)}):</strong>{' '}
          Click the <strong className="font-semibold">Activate</strong> button on your chosen plan card below to unlock tasks immediately.
        </div>
      )}

      {/* Current Subscription Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <p className="text-xs font-medium text-slate-500">Current Subscription</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-display text-lg font-bold text-[#0B1F3A]">
              {plans.find((p) => p.id === user.plan_id)?.name || 'No Active Plan'}
            </span>
            <StatusText status={user.plan_status === 'none' ? 'inactive' : user.plan_status} />
          </div>
          {user.plan_subscribed_at && (
            <p className="mt-1 text-xs text-slate-500">Activated on {formatDateOnly(user.plan_subscribed_at)}</p>
          )}
        </div>

        {user.plan_status === 'active' && (
          <button
            type="button"
            disabled={busyPlan === 'cancel'}
            onClick={handleCancel}
            className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
          >
            {busyPlan === 'cancel' ? 'Cancelling...' : 'Cancel Renewal'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {plans.map((plan) => {
          const isCurrent = user.plan_status === 'active' && user.plan_id === plan.id;
          const isPremium = plan.id === 'premium';
          const canAfford = user.wallet_deposit_balance >= plan.price_pkr;
          const dailyLimit = plan.daily_task_limit || 1;
          const rewardPerTask = plan.task_reward_pkr || 50;

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-xl border p-6 ${
                isPremium ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white' : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold">{plan.name}</h2>
                    <p className={`mt-1 text-sm ${isPremium ? 'text-slate-300' : 'text-slate-600'}`}>{plan.tagline}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-2xl font-bold tabular-nums">{formatPKR(plan.price_pkr)}</p>
                    <p className={`text-xs ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>{plan.billing_cycle}</p>
                  </div>
                </div>

                <div className={`mt-4 grid grid-cols-3 gap-2 rounded-lg p-3 text-center ${isPremium ? 'bg-white/10' : 'bg-emerald-50/80 border border-emerald-200'}`}>
                  <div>
                    <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Daily Tasks</p>
                    <p className={`font-mono text-sm font-bold ${isPremium ? 'text-white' : 'text-[#0B1F3A]'}`}>{dailyLimit}/day</p>
                  </div>
                  <div>
                    <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Per Task</p>
                    <p className={`font-mono text-sm font-bold ${isPremium ? 'text-[#22C55E]' : 'text-[#16A34A]'}`}>{formatPKR(rewardPerTask)}</p>
                  </div>
                  <div>
                    <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Daily Total</p>
                    <p className={`font-mono text-sm font-bold ${isPremium ? 'text-white' : 'text-[#0B1F3A]'}`}>{formatPKR(dailyLimit * rewardPerTask)}</p>
                  </div>
                </div>

                <ul className={`mt-5 space-y-2.5 border-t pt-5 text-sm ${isPremium ? 'border-white/15' : 'border-slate-200'}`}>
                  {plan.benefits.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${isPremium ? 'text-[#22C55E]' : 'text-[#16A34A]'}`} />
                      <span className={isPremium ? 'text-slate-100' : 'text-slate-700'}>{b}</span>
                    </li>
                  ))}
                </ul>

                <p className={`mt-5 rounded-lg p-3 text-xs leading-relaxed ${isPremium ? 'bg-white/10 text-slate-200' : 'bg-slate-50 text-slate-600'}`}>
                  <strong className="font-semibold">Fees &amp; Cancellation Terms:</strong> {plan.cancellation_terms}
                </p>
              </div>

              <div className="mt-6 space-y-2">
                {isCurrent ? (
                  <div className="w-full rounded-lg border border-[#22C55E]/40 bg-[#16A34A]/15 px-4 py-2.5 text-center text-sm font-semibold text-[#22C55E]">
                    Active Subscription
                  </div>
                ) : canAfford ? (
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => handleSubscribe(plan.id)}
                    className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                      isPremium
                        ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                        : 'bg-[#0B1F3A] text-white hover:bg-[#122c50]'
                    }`}
                  >
                    {busyPlan === plan.id
                      ? 'Activating...'
                      : `Activate ${plan.name} (${formatPKR(plan.price_pkr)})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToDeposits}
                    className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      isPremium
                        ? 'bg-white text-[#0B1F3A] hover:bg-slate-100'
                        : 'border border-slate-300 text-[#0B1F3A] hover:bg-slate-50'
                    }`}
                  >
                    Deposit {formatPKR(plan.price_pkr)} to Activate
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
