import { useState } from 'react';
import { ArrowRight, Check, FileSpreadsheet, FileText, Keyboard, Search, ShieldCheck, Table2, Wallet } from 'lucide-react';
import type { MarketplaceTask, MembershipPlan, PaymentMethodSetting } from '../types';
import { getPlanDefaultMeta } from '../lib/api';
import { formatDateOnly, formatPKR } from '../lib/format';
import { BrandLogo } from './BrandLogo';

interface LandingPageProps {
  plans: MembershipPlan[];
  publicTasks: MarketplaceTask[];
  paymentMethods: PaymentMethodSetting[];
  onNavigateAuth: (
    tab: 'login' | 'signup' | 'reset' | 'admin',
    nextMemberTab?: 'overview' | 'tasks' | 'plans' | 'deposits' | 'withdrawals' | 'referrals' | 'profile'
  ) => void;
}

const CATEGORIES = [
  {
    name: 'Data Entry',
    detail: 'Structured vendor directories, catalog cleaning, and verified contact formatting.',
    icon: Table2,
  },
  {
    name: 'Typing Jobs',
    detail: 'Receipt digitization, handwritten note transcription, and Urdu-English typing.',
    icon: Keyboard,
  },
  {
    name: 'Excel Tasks',
    detail: 'Reconciliation sheets, SUMIFS/COUNTIF reporting, and PKR ledger summaries.',
    icon: FileSpreadsheet,
  },
  {
    name: 'Research Tasks',
    detail: 'Market benchmarking, local competitor tables, and verified source summaries.',
    icon: Search,
  },
  {
    name: 'Content Writing',
    detail: 'Practical business guides, product documentation, and original editorial articles.',
    icon: FileText,
  },
  {
    name: 'Document Formatting',
    detail: 'Policy memos, A4 layout alignment, heading hierarchy, and clean PDF preparation.',
    icon: ShieldCheck,
  },
];

export function LandingPage({ plans, publicTasks, paymentMethods, onNavigateAuth }: LandingPageProps) {
  const [imgError, setImgError] = useState(false);
  const easyCfg = paymentMethods.find((p) => p.id === 'easypaisa');
  const jazzCfg = paymentMethods.find((p) => p.id === 'jazzcash');

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#top" className="shrink-0">
            <BrandLogo variant="dark" size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#categories" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Task Categories
            </a>
            <a href="#plans" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Membership Plans
            </a>
            <a href="#payment-methods" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Payment Methods
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="hidden sm:inline-flex px-3 py-2 text-sm font-medium text-[#0B1F3A] hover:text-[#16A34A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('signup')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Split Hero */}
      <section id="top" className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16 lg:px-8">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-[#16A34A] mb-3">
              Pakistan Task Marketplace · Settlements in PKR · EasyPaisa &amp; JazzCash
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-5xl leading-[1.12] [text-wrap:balance]">
              Work Online. Complete Tasks. Earn Rewards.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              Ali Earns connects Pakistani contributors with structured digital tasks across Data Entry, Typing, Excel, Research, Writing, and Document Formatting. Earn verified PKR rewards for approved submissions with EasyPaisa and JazzCash support.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateAuth('signup')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#122c50] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create Member Account
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAuth('admin')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-[#0B1F3A] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin Console
              </button>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-200 pt-6">
              <div>
                <p className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">6 Tracks</p>
                <p className="text-xs text-slate-500">Digital task categories</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#16A34A] tabular-nums">PKR</p>
                <p className="text-xs text-slate-500">EasyPaisa &amp; JazzCash</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">100%</p>
                <p className="text-xs text-slate-500">Work-verified rewards</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-[#0B1F3A]">
              {!imgError ? (
                <img
                  src="/src/assets/images/hero_workspace_pakistan_1795799119074.jpg"
                  alt="Pakistani digital workspace running spreadsheets and document tasks"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#0B1F3A] to-[#122c50] p-8 text-center text-white">
                  <Wallet className="h-10 w-10 text-[#22C55E] mb-3" />
                  <p className="font-display text-lg font-semibold">ALI EARNS Workspace</p>
                  <p className="mt-1 text-sm text-slate-300">Structured PKR digital tasks &amp; verification</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Workflow */}
      <section id="workflow" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A]">How Ali Earns Works</h2>
            <p className="mt-1 text-sm text-slate-600">
              A clear, audit-verified workflow from registration to reward withdrawal.
            </p>
          </div>
          <p className="text-xs text-slate-500">No automated returns · Work verification required</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01. Register Profile',
              desc: 'Sign up with your name, email, and Pakistani mobile number to receive a unique AE Member ID.',
            },
            {
              step: '02. Select Membership',
              desc: 'Choose Rs. 300 (1 task), Rs. 700 (3 tasks), Rs. 1,400 (5 tasks), or Rs. 2,200 (7 tasks) via EasyPaisa or JazzCash.',
            },
            {
              step: '03. Complete Your Daily Box',
              desc: 'Open your plan box every day (Rs. 50, Rs. 75, Rs. 100, or Rs. 150 per task) and submit your answers.',
            },
            {
              step: '04. Withdraw & Refer (Rs. 200)',
              desc: 'Withdraw approved rewards via EasyPaisa/JazzCash and earn Rs. 200 PKR for every invited friend who activates a plan.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#0B1F3A]">{item.step}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Categories & Live Open Tasks */}
      <section id="categories" className="border-y border-slate-200 bg-slate-50 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A]">Task Marketplace Categories</h2>
            <p className="mt-1 text-sm text-slate-600">
              Six specialized work tracks designed for clarity, fixed PKR rewards, and measurable output.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.name} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B1F3A] text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0B1F3A]">{cat.name}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{cat.detail}</p>
                </div>
              );
            })}
          </div>

          {publicTasks.length > 0 && (
            <div className="mt-10">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-[#0B1F3A]">Open Marketplace Preview</h3>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signup')}
                  className="text-sm font-semibold text-[#16A34A] hover:underline cursor-pointer"
                >
                  Sign up to view instructions
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Task Title</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Tier</th>
                        <th className="px-4 py-3">Deadline</th>
                        <th className="px-4 py-3 text-right">Reward</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {publicTasks.slice(0, 8).map((task) => (
                        <tr key={task.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-[#0B1F3A]">{task.title}</td>
                          <td className="px-4 py-3 text-slate-600">{task.category}</td>
                          <td className="px-4 py-3 text-slate-600">
                            {getPlanDefaultMeta(task.required_plan).name}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                            {formatDateOnly(task.deadline)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#16A34A] tabular-nums">
                            {formatPKR(task.reward_pkr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Transparent Membership Plans */}
      <section id="plans" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A]">Transparent Membership Subscriptions</h2>
          <p className="mt-1 text-sm text-slate-600">
            Subscriptions fund platform access, task curation, and manual quality verification. They are service plans—not financial investments—and carry no guaranteed earnings or passive returns.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isPremium = plan.id === 'premium';
            const meta = getPlanDefaultMeta(plan.id);
            const dailyLimit = plan.daily_task_limit || meta.daily_task_limit;
            const taskReward = plan.task_reward_pkr || meta.task_reward_pkr;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border p-6 ${
                  isPremium
                    ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold">{plan.name}</h3>
                      <p className={`mt-1 text-xs ${isPremium ? 'text-slate-300' : 'text-slate-600'}`}>
                        {plan.tagline}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xl font-bold tabular-nums">{formatPKR(plan.price_pkr)}</p>
                      <p className={`text-[11px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>
                        {plan.billing_cycle}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`mt-4 grid grid-cols-3 gap-2 rounded-lg p-2.5 text-center ${
                      isPremium ? 'bg-white/10' : 'bg-slate-50 border border-slate-200'
                    }`}
                  >
                    <div>
                      <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Daily Tasks</p>
                      <p className="font-mono text-xs font-bold">{dailyLimit}/day</p>
                    </div>
                    <div>
                      <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Per Task</p>
                      <p className={`font-mono text-xs font-bold ${isPremium ? 'text-[#22C55E]' : 'text-[#16A34A]'}`}>
                        {formatPKR(taskReward)}
                      </p>
                    </div>
                    <div>
                      <p className={`text-[10px] ${isPremium ? 'text-slate-300' : 'text-slate-500'}`}>Daily Total</p>
                      <p className="font-mono text-xs font-bold">{formatPKR(dailyLimit * taskReward)}</p>
                    </div>
                  </div>

                  <ul className={`mt-5 space-y-2 border-t pt-4 text-xs ${isPremium ? 'border-white/15' : 'border-slate-200'}`}>
                    {plan.benefits.map((benefit, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isPremium ? 'text-[#22C55E]' : 'text-[#16A34A]'}`} />
                        <span className={isPremium ? 'text-slate-100' : 'text-slate-700'}>{benefit}</span>
                      </li>
                    ))}
                  </ul>

                  <p className={`mt-4 rounded-lg p-2.5 text-[11px] leading-relaxed ${isPremium ? 'bg-white/10 text-slate-200' : 'bg-slate-50 text-slate-600'}`}>
                    <strong className="font-semibold">Terms:</strong> {plan.cancellation_terms}
                  </p>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('signup')}
                    className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      isPremium
                        ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                        : 'bg-[#0B1F3A] text-white hover:bg-[#122c50]'
                    }`}
                  >
                    Sign Up for {plan.name}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Deposit & Withdrawal Methods */}
      <section id="payment-methods" className="border-t border-slate-200 bg-slate-50 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A]">
              Pakistani Deposit &amp; Withdrawal Methods
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              EasyPaisa and JazzCash mobile wallet transfers are built directly into your member portal for subscription deposits and verified task reward payouts in PKR.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Deposit Methods Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#16A34A]">Deposit Methods</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#0B1F3A]">
                  EasyPaisa &amp; JazzCash Deposits
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Submit a deposit request in PKR to fund your Rs. 300, Rs. 700, Rs. 1,400, or Rs. 2,200 membership subscription.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <p className="font-display text-sm font-bold text-[#16A34A]">EasyPaisa</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#0B1F3A]">
                      {easyCfg?.mobile_number || '03450000000'}
                    </p>
                    <p className="text-[11px] text-slate-600">Rs. 100 – Rs. 50,000 PKR</p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50/50 p-3.5">
                    <p className="font-display text-sm font-bold text-red-700">JazzCash</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#0B1F3A]">
                      {jazzCfg?.mobile_number || '03000000000'}
                    </p>
                    <p className="text-[11px] text-slate-600">Rs. 100 – Rs. 50,000 PKR</p>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <li>· Enter Amount, Method, and Transaction ID</li>
                  <li>· Upload payment proof screenshot (PNG, JPG, PDF)</li>
                  <li>· Track Pending, Approved, and Rejected status in real time</li>
                </ul>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signup', 'deposits')}
                  className="w-full rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#122c50] transition-colors cursor-pointer"
                >
                  Open Deposit Request Page
                </button>
              </div>
            </div>

            {/* Withdrawal Methods Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#16A34A]">Withdrawal Methods</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#0B1F3A]">
                  EasyPaisa &amp; JazzCash Withdrawals
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Withdraw verified, genuinely earned task rewards (minimum Rs. 200 PKR) directly to your mobile wallet.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <p className="font-display text-sm font-bold text-[#16A34A]">EasyPaisa</p>
                    <p className="mt-0.5 text-xs text-slate-600">Verified Task Rewards · Min Rs. 200</p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50/50 p-3.5">
                    <p className="font-display text-sm font-bold text-red-700">JazzCash</p>
                    <p className="mt-0.5 text-xs text-slate-600">Verified Task Rewards · Min Rs. 200</p>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <li>· Provide Account Holder Name &amp; 03XX Wallet Number</li>
                  <li>· Only verified earned task rewards are withdrawable</li>
                  <li>· Rejected requests automatically restore your earned balance</li>
                </ul>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signup', 'withdrawals')}
                  className="w-full rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] transition-colors cursor-pointer"
                >
                  Open Withdrawal Page
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compliance & Payment Verification */}
      <section id="compliance" className="border-t border-slate-200 bg-[#0B1F3A] text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-xl font-bold">Payment Verification &amp; Platform Terms</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Ali Earns verifies EasyPaisa and JazzCash deposits and task reward withdrawals manually through administrator review of Transaction IDs and payment receipts. Members must satisfy applicable Pakistani age and legal eligibility requirements. Rewards are paid strictly for completed tasks that pass quality verification.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-3 lg:col-span-5 lg:items-end">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signup')}
                  className="rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] transition-colors cursor-pointer"
                >
                  Open Member Account
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('admin')}
                  className="rounded-lg border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Admin Access
                </button>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <BrandLogo variant="light" size="sm" />
            <p>Ali Earns Pakistan · Work Online. Complete Tasks. Earn Rewards. · All amounts in PKR</p>
          </div>
        </div>
      </section>
    </div>
  );
}
