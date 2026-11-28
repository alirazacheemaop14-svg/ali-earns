import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateTime, formatPKR } from '../../lib/format';
import type { PaymentMethodSetting, User, WithdrawalRequest } from '../../types';
import { StatusText } from './StatusText';

interface WithdrawalsViewProps {
  user: User;
  withdrawals: WithdrawalRequest[];
  onRefresh: () => Promise<void>;
}

export function WithdrawalsView({ user, withdrawals, onRefresh }: WithdrawalsViewProps) {
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSetting[]>([]);
  const [amountPkr, setAmountPkr] = useState('');
  const [method, setMethod] = useState<'EasyPaisa' | 'JazzCash'>('EasyPaisa');
  const [accountHolderName, setAccountHolderName] = useState(user.name);
  const [walletNumber, setWalletNumber] = useState(user.phone);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api.getPaymentMethods()
      .then((res) => {
        setPaymentMethods(res.paymentMethods);
        const firstEnabled = res.paymentMethods.find((p) => p.withdrawal_enabled === 1);
        if (firstEnabled) setMethod(firstEnabled.method_name);
      })
      .catch(() => undefined);
  }, []);

  const getSetting = (m: 'EasyPaisa' | 'JazzCash') =>
    paymentMethods.find((p) => p.method_name === m);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.createWithdrawal({
        amountPkr: Number(amountPkr),
        method,
        accountHolderName,
        walletNumber,
      });
      setSuccess(res.message);
      setAmountPkr('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Withdraw Verified Earnings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Request EasyPaisa or JazzCash payouts strictly from your verified task rewards.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-right">
          <p className="text-[11px] font-medium text-slate-500">Available Earned Balance</p>
          <p className="font-mono text-base font-bold text-[#16A34A] tabular-nums">
            {formatPKR(user.withdrawable_balance)}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
        <div>
          <strong className="font-semibold text-[#0B1F3A]">Withdrawal Rules:</strong> Only verified rewards earned from approved tasks are eligible for withdrawal (minimum Rs. 200 PKR). Subscription deposit balances cannot be withdrawn directly. Payouts are verified and processed manually by administrators to your mobile wallet.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(['EasyPaisa', 'JazzCash'] as const).map((m) => {
          const cfg = getSetting(m);
          const selected = method === m;
          const enabled = !cfg || cfg.withdrawal_enabled === 1;
          return (
            <button
              key={m}
              type="button"
              disabled={!enabled}
              onClick={() => setMethod(m)}
              className={`flex items-center justify-between rounded-xl border p-4 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                selected
                  ? 'border-[#16A34A] bg-emerald-50/70'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <p className={`font-display text-base font-bold ${m === 'EasyPaisa' ? 'text-[#16A34A]' : 'text-red-700'}`}>
                  {m} Wallet
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Disbursement Desk: <span className="font-mono font-semibold">{cfg?.mobile_number || (m === 'EasyPaisa' ? '03450000000' : '03000000000')}</span>
                </p>
                <p className="text-[11px] text-slate-500">Min Rs. 200 PKR · Verified Earned Rewards Only</p>
              </div>
              <span className={`text-xs font-semibold ${selected ? 'text-[#16A34A]' : 'text-slate-500'}`}>
                {!enabled ? 'Disabled' : selected ? 'Selected' : 'Select'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">Request Withdrawal ({method})</h2>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payout Method</label>
              <div className="grid grid-cols-2 gap-2">
                {(['EasyPaisa', 'JazzCash'] as const).map((m) => {
                  const cfg = getSetting(m);
                  const enabled = !cfg || cfg.withdrawal_enabled === 1;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!enabled}
                      onClick={() => setMethod(m)}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        method === m
                          ? 'border-[#16A34A] bg-emerald-50 text-[#16A34A]'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Withdrawal Amount (Min Rs. 200 PKR)
              </label>
              <input
                type="number"
                min={200}
                max={Math.max(200, user.withdrawable_balance)}
                required
                value={amountPkr}
                onChange={(e) => setAmountPkr(e.target.value)}
                placeholder="e.g. 500"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Holder Name</label>
              <input
                type="text"
                required
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Wallet Number (03XXXXXXXXX)
              </label>
              <input
                type="tel"
                required
                value={walletNumber}
                onChange={(e) => setWalletNumber(e.target.value)}
                placeholder="03001234567"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || user.withdrawable_balance < 200}
              className="w-full rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Submitting...'
                : user.withdrawable_balance < 200
                  ? 'Minimum Rs. 200 Earned Balance Required'
                  : 'Submit Withdrawal Request'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">Withdrawal Request History</h2>
          <p className="mt-1 text-xs text-slate-500">
            Rejected withdrawals automatically return the reserved PKR back to your earned balance.
          </p>

          {withdrawals.length === 0 ? (
            <div className="mt-6 rounded-lg border border-slate-100 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No withdrawal requests yet. Complete tasks to build your earned balance.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-3">Wallet Details</th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {withdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#0B1F3A]">{w.method} · {w.account_holder_name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{w.wallet_number}</p>
                        {w.admin_note && <p className="mt-0.5 text-[11px] text-slate-500">Note: {w.admin_note}</p>}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(w.created_at)}</td>
                      <td className="py-3 pr-3">
                        <StatusText status={w.status} />
                      </td>
                      <td className="py-3 text-right font-mono font-semibold text-[#0B1F3A] tabular-nums">
                        {formatPKR(w.amount_pkr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
