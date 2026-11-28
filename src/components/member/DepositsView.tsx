import { useEffect, useState } from 'react';
import { FileUp, ShieldAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { fileToDataUrl, formatDateTime, formatPKR } from '../../lib/format';
import type { DepositRequest, PaymentMethodSetting, User } from '../../types';
import { StatusText } from './StatusText';

interface DepositsViewProps {
  user: User;
  deposits: DepositRequest[];
  onRefresh: () => Promise<void>;
}

export function DepositsView({ user, deposits, onRefresh }: DepositsViewProps) {
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSetting[]>([]);
  const [amountPkr, setAmountPkr] = useState('300');
  const [method, setMethod] = useState<'EasyPaisa' | 'JazzCash'>('EasyPaisa');
  const [transactionId, setTransactionId] = useState('');
  const [purpose, setPurpose] = useState('plan_starter');
  const [proofName, setProofName] = useState<string | null>(null);
  const [proofData, setProofData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api.getPaymentMethods()
      .then((res) => {
        setPaymentMethods(res.paymentMethods);
        const firstEnabled = res.paymentMethods.find((p) => p.deposit_enabled === 1);
        if (firstEnabled) setMethod(firstEnabled.method_name);
      })
      .catch(() => undefined);
  }, []);

  const getSetting = (m: 'EasyPaisa' | 'JazzCash') =>
    paymentMethods.find((p) => p.method_name === m);

  const activeSetting = getSetting(method);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setProofName(file.name);
      setProofData(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payment proof.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.createDeposit({
        amountPkr: Number(amountPkr),
        method,
        transactionId,
        proofName,
        proofData,
        purpose,
      });
      setSuccess(res.message);
      setTransactionId('');
      setProofName(null);
      setProofData(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Deposit Funds (PKR)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit EasyPaisa or JazzCash deposit requests to fund your Starter or Premium membership subscription.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-right">
          <p className="text-[11px] font-medium text-slate-500">Approved Subscription Balance</p>
          <p className="font-mono text-base font-bold text-[#0B1F3A] tabular-nums">
            {formatPKR(user.wallet_deposit_balance)}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
        <div>
          <strong className="font-semibold text-[#0B1F3A]">Manual Verification Process:</strong> Transfer your PKR subscription amount to the EasyPaisa or JazzCash mobile wallet below, then enter your Transaction ID and upload your receipt screenshot for administrator verification.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(['EasyPaisa', 'JazzCash'] as const).map((m) => {
          const cfg = getSetting(m);
          const selected = method === m;
          const enabled = !cfg || cfg.deposit_enabled === 1;
          const displayPhone = cfg?.mobile_number || (m === 'EasyPaisa' ? '03450000000' : '03000000000');
          const displayTitle = cfg?.account_title || 'Ali Earns Official Account';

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
                  {m}
                </p>
                <p className="mt-0.5 text-xs text-slate-700">
                  Account: <span className="font-semibold">{displayTitle}</span>
                </p>
                <p className="text-xs text-slate-600">
                  Mobile No: <span className="font-mono font-semibold">{displayPhone}</span>
                </p>
                <p className="text-[11px] text-slate-500">Min Rs. 100 · Max Rs. 50,000 PKR</p>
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
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">New Deposit Request ({method})</h2>
          <p className="mt-1 text-xs text-slate-500">
            Account: {activeSetting?.account_title || 'Ali Earns Official Account'} ·{' '}
            <span className="font-mono font-semibold text-[#0B1F3A]">
              {activeSetting?.mobile_number || (method === 'EasyPaisa' ? '03450000000' : '03000000000')}
            </span>
          </p>
          {activeSetting?.instructions && (
            <p className="mt-1.5 text-[11px] text-slate-500">{activeSetting.instructions}</p>
          )}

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
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payment Method</label>
              <div className="grid grid-cols-2 gap-2">
                {(['EasyPaisa', 'JazzCash'] as const).map((m) => {
                  const cfg = getSetting(m);
                  const enabled = !cfg || cfg.deposit_enabled === 1;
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
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Intended Plan / Purpose</label>
              <select
                value={purpose}
                onChange={(e) => {
                  const val = e.target.value;
                  setPurpose(val);
                  if (val === 'plan_starter') setAmountPkr('300');
                  if (val === 'plan_silver') setAmountPkr('700');
                  if (val === 'plan_gold') setAmountPkr('1400');
                  if (val === 'plan_premium') setAmountPkr('2200');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
              >
                <option value="plan_starter">Starter Plan (Rs. 300 — 1 Task/Day @ Rs. 50)</option>
                <option value="plan_silver">Silver Plan (Rs. 700 — 3 Tasks/Day @ Rs. 75)</option>
                <option value="plan_gold">Gold Plan (Rs. 1,400 — 5 Tasks/Day @ Rs. 100)</option>
                <option value="plan_premium">Premium Plan (Rs. 2,200 — 7 Tasks/Day @ Rs. 150)</option>
                <option value="wallet_topup">Subscription Balance Top-Up</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Amount (PKR)</label>
              <input
                type="number"
                min={100}
                max={50000}
                required
                value={amountPkr}
                onChange={(e) => setAmountPkr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Transaction ID (TID / Reference)
              </label>
              <input
                type="text"
                required
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. TID-84920134"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Upload Payment Proof Screenshot (PNG, JPG, PDF)
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                <span className="inline-flex items-center gap-2 truncate">
                  <FileUp className="h-4 w-4 shrink-0 text-[#0B1F3A]" />
                  {proofName ? proofName : 'Select PNG, JPG, or PDF receipt...'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={handleFile}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Deposit Request'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">Deposit Request History</h2>
          <p className="mt-1 text-xs text-slate-500">All requests start Pending until reviewed by an administrator.</p>

          {deposits.length === 0 ? (
            <div className="mt-6 rounded-lg border border-slate-100 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No deposit requests submitted yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-3">Method &amp; Ref</th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deposits.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#0B1F3A]">{d.method}</p>
                        <p className="font-mono text-[11px] text-slate-500">{d.transaction_id}</p>
                        {d.admin_note && <p className="mt-0.5 text-[11px] text-slate-500">Note: {d.admin_note}</p>}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(d.created_at)}</td>
                      <td className="py-3 pr-3">
                        <StatusText status={d.status} />
                      </td>
                      <td className="py-3 text-right font-mono font-semibold text-[#0B1F3A] tabular-nums">
                        {formatPKR(d.amount_pkr)}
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
