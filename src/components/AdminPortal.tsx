import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Briefcase,
  Check,
  ClipboardCheck,
  Copy,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, buildReferralLink, getPlanDefaultMeta } from '../lib/api';
import { formatDateOnly, formatDateTime, formatPKR } from '../lib/format';
import type {
  AdminOverviewPayload,
  MarketplaceTask,
  MembershipPlan,
  PaymentMethodSetting,
  PlanId,
  TaskCategory,
  User,
  WithdrawalRequest,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { StatusText } from './member/StatusText';

type AdminTab = 'overview' | 'submissions' | 'deposits' | 'withdrawals' | 'payments' | 'tasks' | 'members' | 'referrals' | 'plans';

const CATEGORIES: TaskCategory[] = [
  'Data Entry',
  'Typing Jobs',
  'Excel Tasks',
  'Research Tasks',
  'Content Writing',
  'Document Formatting',
];

export function AdminPortal({
  user,
  onSwitchToMember,
  onLogout,
}: {
  user: User;
  onSwitchToMember?: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Review note input map
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [previewImg, setPreviewImg] = useState<{ title: string; src: string } | null>(null);

  // Task Modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<MarketplaceTask | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('Data Entry');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskReward, setTaskReward] = useState('300');
  const [taskPlan, setTaskPlan] = useState<PlanId>('starter');
  const [taskDeadline, setTaskDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [taskStatus, setTaskStatus] = useState<'open' | 'closed'>('open');
  const [taskSteps, setTaskSteps] = useState('');

  // Plan editor state
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [planTagline, setPlanTagline] = useState('');
  const [planPrice, setPlanPrice] = useState('');
  const [planDailyLimit, setPlanDailyLimit] = useState('1');
  const [planTaskReward, setPlanTaskReward] = useState('50');
  const [planBenefits, setPlanBenefits] = useState('');
  const [planTerms, setPlanTerms] = useState('');

  // Payment method editor state
  const [pmForms, setPmForms] = useState<
    Record<
      'easypaisa' | 'jazzcash',
      {
        accountTitle: string;
        mobileNumber: string;
        depositEnabled: boolean;
        withdrawalEnabled: boolean;
        instructions: string;
      }
    >
  >({
    easypaisa: { accountTitle: '', mobileNumber: '', depositEnabled: true, withdrawalEnabled: true, instructions: '' },
    jazzcash: { accountTitle: '', mobileNumber: '', depositEnabled: true, withdrawalEnabled: true, instructions: '' },
  });
  const [savingPm, setSavingPm] = useState<'easypaisa' | 'jazzcash' | null>(null);

  // Pending withdrawal edit modal
  const [editingWithdrawal, setEditingWithdrawal] = useState<WithdrawalRequest | null>(null);
  const [editWdrMethod, setEditWdrMethod] = useState<'EasyPaisa' | 'JazzCash'>('EasyPaisa');
  const [editWdrHolder, setEditWdrHolder] = useState('');
  const [editWdrNumber, setEditWdrNumber] = useState('');

  // Custom Referral Website Link state
  const [customSiteUrl, setCustomSiteUrl] = useState('');
  const [savingSiteUrl, setSavingSiteUrl] = useState(false);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const [copiedAdminCode, setCopiedAdminCode] = useState(false);

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getAdminOverview();
      setData(res);
      setCustomSiteUrl(res.referralBaseUrl || '');
      if (res.paymentMethods) {
        const nextForms = { ...pmForms };
        for (const pm of res.paymentMethods) {
          nextForms[pm.id] = {
            accountTitle: pm.account_title,
            mobileNumber: pm.mobile_number,
            depositEnabled: pm.deposit_enabled === 1,
            withdrawalEnabled: pm.withdrawal_enabled === 1,
            instructions: pm.instructions,
          };
        }
        setPmForms(nextForms);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const setNoteVal = (key: string, val: string) => setNotes((prev) => ({ ...prev, [key]: val }));

  async function handleReviewSubmission(id: string, decision: 'approved' | 'rejected') {
    setError(null);
    setFeedback(null);
    try {
      await api.reviewSubmission(id, decision, notes[`sub-${id}`] || '');
      setFeedback(`Work submission ${decision}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function handleReviewDeposit(id: string, decision: 'approved' | 'rejected') {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.reviewDeposit(id, decision, notes[`dep-${id}`] || '');
      if (decision === 'approved' && res.autoActivatedPlan) {
        const meta = getPlanDefaultMeta(res.autoActivatedPlan);
        setFeedback(`Deposit approved & ${meta.name} activated for member.`);
      } else {
        setFeedback(`Deposit request ${decision}.`);
      }
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function handleReviewWithdrawal(id: string, decision: 'approved' | 'rejected') {
    setError(null);
    setFeedback(null);
    try {
      await api.reviewWithdrawal(id, decision, notes[`wdr-${id}`] || '');
      setFeedback(`Withdrawal request ${decision}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function handleToggleUserStatus(target: User) {
    setError(null);
    setFeedback(null);
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    try {
      await api.setUserStatus(target.id, nextStatus);
      setFeedback(`Member ${target.unique_id} marked ${nextStatus}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update member status.');
    }
  }

  async function handleActivateMemberPlan(target: User, planId: PlanId) {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.adminActivateMemberPlan(target.id, planId);
      setFeedback(`${target.name} (${target.unique_id}): ${res.message}`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate member plan.');
    }
  }

  function openCreateTask() {
    setEditingTask(null);
    setTaskTitle('');
    setTaskCategory('Data Entry');
    setTaskDesc('');
    setTaskReward('50');
    setTaskPlan('starter');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setTaskDeadline(d.toISOString().slice(0, 10));
    setTaskStatus('open');
    setTaskSteps('Read the short task question carefully.\nType your verified answer (minimum 15 characters) and submit.');
    setTaskModalOpen(true);
  }

  async function handleLoadSimpleDailyTasks() {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.replaceWithSimpleDailyTasks();
      setFeedback(`Loaded 4 Plans & ${res.count} Daily Box Tasks (1×Rs. 50, 3×Rs. 75, 5×Rs. 100, 7×Rs. 150).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load 4-plan daily tasks.');
    }
  }

  function openEditTask(t: MarketplaceTask) {
    setEditingTask(t);
    setTaskTitle(t.title);
    setTaskCategory(t.category);
    setTaskDesc(t.description);
    setTaskReward(String(t.reward_pkr));
    setTaskPlan(t.required_plan);
    setTaskDeadline(t.deadline);
    setTaskStatus(t.status);
    setTaskSteps(t.instructions.join('\n'));
    setTaskModalOpen(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const instructions = taskSteps.split('\n').map((s) => s.trim()).filter(Boolean);
    try {
      if (editingTask) {
        await api.updateTask(editingTask.id, {
          title: taskTitle,
          category: taskCategory,
          description: taskDesc,
          instructions,
          rewardPkr: Number(taskReward),
          requiredPlan: taskPlan,
          deadline: taskDeadline,
          status: taskStatus,
        });
        setFeedback('Task updated.');
      } else {
        await api.createTask({
          title: taskTitle,
          category: taskCategory,
          description: taskDesc,
          instructions,
          rewardPkr: Number(taskReward),
          requiredPlan: taskPlan,
          deadline: taskDeadline,
        });
        setFeedback('New task published and members notified.');
      }
      setTaskModalOpen(false);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    }
  }

  async function handleDeleteTask(taskId: string) {
    setError(null);
    setFeedback(null);
    try {
      await api.deleteTask(taskId);
      setFeedback('Task deleted.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  function openEditPlan(p: MembershipPlan) {
    setEditingPlan(p);
    setPlanName(p.name);
    setPlanTagline(p.tagline);
    setPlanPrice(String(p.price_pkr));
    setPlanDailyLimit(String(p.daily_task_limit || getPlanDefaultMeta(p.id).daily_task_limit));
    setPlanTaskReward(String(p.task_reward_pkr || getPlanDefaultMeta(p.id).task_reward_pkr));
    setPlanBenefits(p.benefits.join('\n'));
    setPlanTerms(p.cancellation_terms);
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan) return;
    setError(null);
    setFeedback(null);
    try {
      await api.updatePlan(editingPlan.id, {
        name: planName,
        tagline: planTagline,
        pricePkr: Number(planPrice),
        dailyTaskLimit: Number(planDailyLimit),
        taskRewardPkr: Number(planTaskReward),
        benefits: planBenefits.split('\n').map((s) => s.trim()).filter(Boolean),
        cancellationTerms: planTerms,
      });
      setEditingPlan(null);
      setFeedback(`${planName} updated.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plan.');
    }
  }

  async function handleSavePaymentMethod(id: 'easypaisa' | 'jazzcash', e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingPm(id);
    try {
      await api.updatePaymentMethod(id, pmForms[id]);
      setFeedback(`${id === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} mobile number & settings updated.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update payment method.');
    } finally {
      setSavingPm(null);
    }
  }

  function openEditWithdrawal(w: WithdrawalRequest) {
    setEditingWithdrawal(w);
    setEditWdrMethod(w.method);
    setEditWdrHolder(w.account_holder_name);
    setEditWdrNumber(w.wallet_number);
  }

  async function handleSaveWithdrawalEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingWithdrawal) return;
    setError(null);
    setFeedback(null);
    try {
      await api.updateWithdrawalDetails(editingWithdrawal.id, {
        method: editWdrMethod,
        accountHolderName: editWdrHolder,
        walletNumber: editWdrNumber,
      });
      setEditingWithdrawal(null);
      setFeedback(`Withdrawal #${editingWithdrawal.id} mobile wallet updated.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update withdrawal details.');
    }
  }

  async function handleSaveSiteUrl(e: React.FormEvent, overrideUrl?: string) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingSiteUrl(true);
    try {
      const targetUrl = overrideUrl !== undefined ? overrideUrl : customSiteUrl;
      const res = await api.updateReferralBaseUrl(targetUrl);
      setCustomSiteUrl(res.referralBaseUrl);
      setFeedback(
        res.referralBaseUrl
          ? `Referral website link saved (${res.referralBaseUrl}). All referral links now use this URL.`
          : 'Referral links reset to use the current active website domain automatically.'
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save referral website link.');
    } finally {
      setSavingSiteUrl(false);
    }
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'overview', label: 'Platform Stats', icon: LayoutDashboard },
    { id: 'submissions', label: 'Work Reviews', icon: ClipboardCheck, count: data?.stats.pendingWorkCount },
    { id: 'deposits', label: 'Deposit Requests', icon: ArrowDownToLine, count: data?.stats.pendingDepositsCount },
    { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpFromLine, count: data?.stats.pendingWithdrawalsCount },
    { id: 'payments', label: 'Payment Numbers', icon: Wallet },
    { id: 'tasks', label: 'Manage Tasks', icon: Briefcase },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'referrals', label: 'Referrals & Link', icon: Share2 },
    { id: 'plans', label: 'Plans & Ledger', icon: CreditCard },
  ];

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Admin Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#061326] text-white">
        <div className="flex h-16 items-center px-5 border-b border-white/10">
          <BrandLogo variant="light" size="sm" />
        </div>
        <div className="px-4 py-3.5 border-b border-white/10">
          <p className="text-[11px] font-medium text-[#22C55E]">Administrator Console</p>
          <p className="text-sm font-semibold text-white truncate">{user.name}</p>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#16A34A] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono text-xs font-bold rounded px-1.5 py-0.5 bg-white/15 tabular-nums">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4 space-y-1">
          {onSwitchToMember && (
            <button
              type="button"
              onClick={onSwitchToMember}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#22C55E] hover:bg-white/10 cursor-pointer"
            >
              Switch to Member View
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex w-72 flex-col bg-[#061326] text-white">
            <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
              <BrandLogo variant="light" size="sm" />
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-300">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      tab === item.id ? 'bg-[#16A34A] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono text-xs font-bold">{item.count}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500">
              Admin Console <span className="mx-1.5 text-slate-300">/</span>
              <span className="font-semibold text-[#0B1F3A]">{navItems.find((n) => n.id === tab)?.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Publish Task
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {feedback && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {feedback}
            </div>
          )}

          {loading || !data ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Platform Statistics</h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Real-time operational metrics across members, tasks, deposits, and reward payouts.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Registered Members</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">{data.stats.membersCount}</p>
                      <p className="mt-1 text-xs text-slate-500">{data.stats.activeSubsCount} active subscriptions</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Open Marketplace Tasks</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">{data.stats.openTasksCount}</p>
                      <p className="mt-1 text-xs text-slate-500">{data.stats.pendingWorkCount} pending work reviews</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Approved Task Rewards</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#16A34A] tabular-nums">{formatPKR(data.stats.totalRewardsPaid)}</p>
                      <p className="mt-1 text-xs text-slate-500">{data.stats.pendingWithdrawalsCount} pending withdrawals</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Approved Deposits</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">{formatPKR(data.stats.totalApprovedDeposits)}</p>
                      <p className="mt-1 text-xs text-slate-500">{data.stats.pendingDepositsCount} pending deposits</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => selectTab('submissions')}
                      className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-[#0B1F3A] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-slate-500">Work Verification Queue</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">{data.stats.pendingWorkCount} Pending</p>
                      <p className="mt-2 text-xs font-semibold text-[#16A34A]">Review Submissions →</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('deposits')}
                      className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-[#0B1F3A] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-slate-500">Deposit Verification Queue</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">{data.stats.pendingDepositsCount} Pending</p>
                      <p className="mt-2 text-xs font-semibold text-[#16A34A]">Review Deposits →</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('withdrawals')}
                      className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-[#0B1F3A] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-slate-500">Withdrawal Payout Queue</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">{data.stats.pendingWithdrawalsCount} Pending</p>
                      <p className="mt-2 text-xs font-semibold text-[#16A34A]">Review Withdrawals →</p>
                    </button>
                  </div>
                </div>
              )}

              {tab === 'submissions' && (
                <div className="space-y-4">
                  <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Submitted Work Reviews</h1>
                  {data.submissions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                      No task submissions yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {data.submissions.map((s) => (
                        <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                {s.user_name} ({s.user_unique_id}) · {s.task_category} · {formatDateTime(s.submitted_at)}
                              </p>
                              <h2 className="mt-1 font-display text-base font-bold text-[#0B1F3A]">{s.task_title}</h2>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-base font-bold text-[#16A34A] tabular-nums">
                                {formatPKR(s.reward_pkr || 0)}
                              </p>
                              <StatusText status={s.status} />
                            </div>
                          </div>

                          <div className="mt-3 rounded-lg bg-slate-50 p-3.5 text-sm text-slate-700 whitespace-pre-wrap">
                            {s.proof_text}
                          </div>

                          {s.proof_attachment_data && (
                            <div className="mt-3">
                              <button
                                type="button"
                                onClick={() => setPreviewImg({ title: s.proof_attachment_name || 'Work Proof', src: s.proof_attachment_data! })}
                                className="text-xs font-semibold text-[#0B1F3A] underline cursor-pointer"
                              >
                                Inspect Attached Proof ({s.proof_attachment_name || 'Attachment'})
                              </button>
                            </div>
                          )}

                          {s.status === 'pending' ? (
                            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                placeholder="Optional reviewer note..."
                                value={notes[`sub-${s.id}`] || ''}
                                onChange={(e) => setNoteVal(`sub-${s.id}`, e.target.value)}
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0B1F3A] focus:outline-none"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleReviewSubmission(s.id, 'approved')}
                                  className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                                >
                                  Approve &amp; Credit {formatPKR(s.reward_pkr || 0)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewSubmission(s.id, 'rejected')}
                                  className="rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ) : (
                            s.admin_note && <p className="mt-3 text-xs text-slate-500">Reviewer note: {s.admin_note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'deposits' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Deposit Requests</h1>
                    <button
                      type="button"
                      onClick={() => selectTab('payments')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit EasyPaisa / JazzCash Numbers
                    </button>
                  </div>
                  {data.deposits.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                      No deposit requests yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {data.deposits.map((d) => (
                        <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                {d.user_name} ({d.user_unique_id}) · {d.method} · {formatDateTime(d.created_at)}
                              </p>
                              <p className="mt-1 font-mono text-sm font-semibold text-[#0B1F3A]">
                                Ref: {d.transaction_id} · Purpose: {d.purpose}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">{formatPKR(d.amount_pkr)}</p>
                              <StatusText status={d.status} />
                            </div>
                          </div>

                          {d.proof_data && (
                            <div className="mt-3">
                              <button
                                type="button"
                                onClick={() => setPreviewImg({ title: d.proof_name || 'Payment Proof', src: d.proof_data! })}
                                className="text-xs font-semibold text-[#0B1F3A] underline cursor-pointer"
                              >
                                View Payment Receipt ({d.proof_name || 'Receipt'})
                              </button>
                            </div>
                          )}

                          {d.status === 'pending' && (
                            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                placeholder="Reviewer note..."
                                value={notes[`dep-${d.id}`] || ''}
                                onChange={(e) => setNoteVal(`dep-${d.id}`, e.target.value)}
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0B1F3A] focus:outline-none"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleReviewDeposit(d.id, 'approved')}
                                  className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                                >
                                  {d.purpose.startsWith('plan_')
                                    ? 'Approve & Activate Plan'
                                    : 'Approve Deposit'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewDeposit(d.id, 'rejected')}
                                  className="rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'withdrawals' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Withdrawal Requests</h1>
                    <button
                      type="button"
                      onClick={() => selectTab('payments')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit EasyPaisa / JazzCash Settings
                    </button>
                  </div>
                  {data.withdrawals.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                      No withdrawal requests yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {data.withdrawals.map((w) => (
                        <div key={w.id} className="rounded-xl border border-slate-200 bg-white p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                {w.user_name} ({w.user_unique_id}) · Lifetime Earned: {formatPKR(w.earned_approved_total || 0)}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-[#0B1F3A]">
                                {w.method} · {w.account_holder_name} · <span className="font-mono">{w.wallet_number}</span>
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(w.created_at)}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">{formatPKR(w.amount_pkr)}</p>
                              <StatusText status={w.status} />
                            </div>
                          </div>

                          {w.status === 'pending' && (
                            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                placeholder="Reviewer note..."
                                value={notes[`wdr-${w.id}`] || ''}
                                onChange={(e) => setNoteVal(`wdr-${w.id}`, e.target.value)}
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0B1F3A] focus:outline-none"
                              />
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditWithdrawal(w)}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                                >
                                  Edit Number
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewWithdrawal(w.id, 'approved')}
                                  className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                                >
                                  Approve Payout
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewWithdrawal(w.id, 'rejected')}
                                  className="rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Reject &amp; Refund
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'payments' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
                      Deposit &amp; Withdrawal Mobile Numbers
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Update the EasyPaisa and JazzCash account titles, Pakistani mobile wallet numbers, and availability shown to members.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    {(['easypaisa', 'jazzcash'] as const).map((pmId) => {
                      const form = pmForms[pmId];
                      const title = pmId === 'easypaisa' ? 'EasyPaisa' : 'JazzCash';
                      return (
                        <form
                          key={pmId}
                          onSubmit={(e) => handleSavePaymentMethod(pmId, e)}
                          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h2 className={`font-display text-lg font-bold ${pmId === 'easypaisa' ? 'text-[#16A34A]' : 'text-red-700'}`}>
                              {title} Wallet Settings
                            </h2>
                            <span className="font-mono text-xs text-slate-500">PKR Mobile Wallet</span>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              Account Holder / Title
                            </label>
                            <input
                              type="text"
                              required
                              value={form.accountTitle}
                              onChange={(e) =>
                                setPmForms((prev) => ({
                                  ...prev,
                                  [pmId]: { ...prev[pmId], accountTitle: e.target.value },
                                }))
                              }
                              placeholder="e.g. Ali Raza"
                              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              Mobile Number (03XXXXXXXXX or +923XXXXXXXXX)
                            </label>
                            <input
                              type="tel"
                              required
                              value={form.mobileNumber}
                              onChange={(e) =>
                                setPmForms((prev) => ({
                                  ...prev,
                                  [pmId]: { ...prev[pmId], mobileNumber: e.target.value },
                                }))
                              }
                              placeholder="03001234567"
                              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#0B1F3A] focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={form.depositEnabled}
                                onChange={(e) =>
                                  setPmForms((prev) => ({
                                    ...prev,
                                    [pmId]: { ...prev[pmId], depositEnabled: e.target.checked },
                                  }))
                                }
                                className="h-4 w-4 accent-[#16A34A]"
                              />
                              Enable Deposits
                            </label>
                            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={form.withdrawalEnabled}
                                onChange={(e) =>
                                  setPmForms((prev) => ({
                                    ...prev,
                                    [pmId]: { ...prev[pmId], withdrawalEnabled: e.target.checked },
                                  }))
                                }
                                className="h-4 w-4 accent-[#16A34A]"
                              />
                              Enable Withdrawals
                            </label>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              Member Deposit Instructions
                            </label>
                            <textarea
                              rows={2}
                              required
                              value={form.instructions}
                              onChange={(e) =>
                                setPmForms((prev) => ({
                                  ...prev,
                                  [pmId]: { ...prev[pmId], instructions: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-xs focus:border-[#0B1F3A] focus:outline-none"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={savingPm === pmId}
                            className="w-full rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 cursor-pointer"
                          >
                            {savingPm === pmId ? 'Saving...' : `Save ${title} Number & Settings`}
                          </button>
                        </form>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'tasks' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Manage Simple Daily Tasks</h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleLoadSimpleDailyTasks}
                        className="rounded-lg border border-[#16A34A] bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#16A34A] hover:bg-emerald-100 cursor-pointer"
                      >
                        Load 4-Plan Daily Tasks (1/3/5/7)
                      </button>
                      <button
                        type="button"
                        onClick={openCreateTask}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#122c50] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        Create Task
                      </button>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Task</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Plan Box</th>
                            <th className="px-4 py-3">Deadline</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Reward</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.tasks.map((t) => (
                            <tr key={t.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-semibold text-[#0B1F3A]">{t.title}</td>
                              <td className="px-4 py-3 text-slate-600">{t.category}</td>
                              <td className="px-4 py-3 text-slate-600">{getPlanDefaultMeta(t.required_plan).name}</td>
                              <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">{formatDateOnly(t.deadline)}</td>
                              <td className="px-4 py-3"><StatusText status={t.status} /></td>
                              <td className="px-4 py-3 text-right font-mono font-bold text-[#16A34A] tabular-nums">{formatPKR(t.reward_pkr)}</td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditTask(t)}
                                    aria-label="Edit task"
                                    className="rounded p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTask(t.id)}
                                    aria-label="Delete task"
                                    className="rounded p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'members' && (
                <div className="space-y-4">
                  <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Registered Members</h1>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Member</th>
                            <th className="px-4 py-3">Contact</th>
                            <th className="px-4 py-3">Plan</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Earned PKR</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.users.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#0B1F3A]">{u.name}</p>
                                <p className="font-mono text-[11px] text-slate-500">{u.unique_id} · {u.role}</p>
                              </td>
                              <td className="px-4 py-3 text-slate-600">
                                <p>{u.email}</p>
                                <p className="font-mono text-[11px] text-slate-500">{u.phone}</p>
                              </td>
                              <td className="px-4 py-3 text-slate-600">
                                <p className="capitalize">{u.plan_id ? `${u.plan_id} (${u.plan_status})` : 'None'}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  Deposit Bal: {formatPKR(u.wallet_deposit_balance)}
                                </p>
                              </td>
                              <td className="px-4 py-3"><StatusText status={u.status} /></td>
                              <td className="px-4 py-3 text-right font-mono font-semibold text-[#16A34A] tabular-nums">
                                {formatPKR(u.earned_approved_total)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {u.role !== 'admin' && (
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    {u.plan_status !== 'active' &&
                                      data.plans
                                        .filter((p) => u.wallet_deposit_balance >= p.price_pkr)
                                        .map((p) => (
                                          <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => handleActivateMemberPlan(u, p.id)}
                                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer ${
                                              p.id === 'premium'
                                                ? 'bg-[#0B1F3A] hover:bg-[#122c50]'
                                                : 'bg-[#16A34A] hover:bg-[#15803D]'
                                            }`}
                                          >
                                            Activate {p.name.replace(' Plan', '')}
                                          </button>
                                        ))}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleUserStatus(u)}
                                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        u.status === 'active'
                                          ? 'border border-red-200 text-red-700 hover:bg-red-50'
                                          : 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'referrals' && (() => {
                const adminLink = buildReferralLink(user.unique_id, data.referralBaseUrl);
                const myReferrals = data.referrals.filter((r) => r.referrer_uid === user.uid);
                const myRewarded = myReferrals.filter((r) => r.status === 'rewarded').length;
                const totalRewardedAll = data.referrals.filter((r) => r.status === 'rewarded').length;
                const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
                  `Join Ali Earns Pakistan using my referral link (${user.unique_id}) and activate a plan:\n${adminLink}`
                )}`;

                return (
                  <div className="space-y-6">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
                        Referrals &amp; Custom Referral Link
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        Copy your own admin referral link (Rs. 200 per active friend) and set your custom website domain for all referral links.
                      </p>
                    </div>

                    {/* Admin Personal Referral Link */}
                    <div className="rounded-xl border border-slate-200 bg-[#0B1F3A] p-6 text-white">
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="lg:col-span-8 space-y-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#22C55E]">
                            My Personal Admin Referral Link
                          </p>
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              readOnly
                              value={adminLink}
                              onClick={(e) => (e.target as HTMLInputElement).select()}
                              aria-label="Admin referral link"
                              className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2.5 font-mono text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(adminLink);
                                  setCopiedAdminLink(true);
                                  window.setTimeout(() => setCopiedAdminLink(false), 2500);
                                } catch {
                                  // Ignore clipboard errors
                                }
                              }}
                              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedAdminLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                              {copiedAdminLink ? 'Link Copied!' : 'Copy My Link'}
                            </button>
                            <a
                              href={whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap shrink-0"
                            >
                              <MessageCircle className="h-4 w-4 text-[#22C55E]" />
                              WhatsApp
                            </a>
                          </div>
                          <p className="text-xs text-slate-300">
                            Your active referrals: <strong className="text-white">{myRewarded}</strong> ({formatPKR(myRewarded * 200)} earned) · Total platform rewarded referrals: <strong className="text-white">{totalRewardedAll}</strong>
                          </p>
                        </div>

                        <div className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-white/15 bg-white/5 p-4">
                          <div>
                            <p className="text-xs text-slate-300">Your Referral Code</p>
                            <p className="mt-1 font-mono text-2xl font-bold text-white">{user.unique_id}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(user.unique_id);
                                setCopiedAdminCode(true);
                                window.setTimeout(() => setCopiedAdminCode(false), 2500);
                              } catch {
                                // Ignore clipboard errors
                              }
                            }}
                            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                          >
                            {copiedAdminCode ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedAdminCode ? 'Code Copied!' : 'Copy Code'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Custom Website Base Link Form */}
                    <form
                      onSubmit={(e) => handleSaveSiteUrl(e)}
                      className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="rounded-lg bg-emerald-50 p-2 text-[#16A34A]">
                          <Globe className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="font-display text-base font-bold text-[#0B1F3A]">
                            Custom Website Link for Referral URLs
                          </h2>
                          <p className="mt-1 text-xs text-slate-600">
                            Paste your Vercel or custom website URL (for example <span className="font-mono text-[#0B1F3A]">https://ali-earns.vercel.app</span>) so every referral link generated in the app uses your chosen website domain. Leave empty to use the active browser domain automatically.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="url"
                          value={customSiteUrl}
                          onChange={(e) => setCustomSiteUrl(e.target.value)}
                          placeholder="https://your-app.vercel.app"
                          className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs focus:border-[#0B1F3A] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingSiteUrl}
                          className="rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#122c50] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          {savingSiteUrl ? 'Saving...' : 'Save Website Link'}
                        </button>
                        {data.referralBaseUrl && (
                          <button
                            type="button"
                            disabled={savingSiteUrl}
                            onClick={(e) => handleSaveSiteUrl(e, '')}
                            className="rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                          >
                            Reset to Auto
                          </button>
                        )}
                      </div>
                    </form>

                    {/* All Platform Referrals */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">
                        All Platform Referrals ({data.referrals.length})
                      </h2>
                      {data.referrals.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-500">No referral signups recorded yet.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 text-slate-500">
                              <tr>
                                <th className="py-2.5 pr-3">New Member</th>
                                <th className="py-2.5 pr-3">Invited By Code</th>
                                <th className="py-2.5 pr-3">Joined</th>
                                <th className="py-2.5 pr-3">Plan</th>
                                <th className="py-2.5 pr-3">Status</th>
                                <th className="py-2.5 text-right">Bonus</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {data.referrals.map((r) => (
                                <tr key={r.id} className="hover:bg-slate-50/70">
                                  <td className="py-3 pr-3 font-medium text-[#0B1F3A]">
                                    {r.referred_name} ({r.referred_unique_id})
                                  </td>
                                  <td className="py-3 pr-3 font-mono text-slate-600">{r.referrer_code}</td>
                                  <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                                  <td className="py-3 pr-3 capitalize text-slate-600">{r.plan_id || 'Pending'}</td>
                                  <td className="py-3 pr-3">
                                    {r.status === 'rewarded' ? (
                                      <span className="font-semibold text-[#16A34A]">Rs. {r.bonus_pkr} Credited</span>
                                    ) : (
                                      <span className="font-semibold text-amber-700">Pending Plan</span>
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
              })()}

              {tab === 'plans' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Membership Plans &amp; Platform Ledger</h1>
                    <p className="mt-1 text-sm text-slate-600">Manage subscription pricing, benefits, terms, and inspect all transactions.</p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {data.plans.map((p) => {
                      const dailyLimit = p.daily_task_limit || getPlanDefaultMeta(p.id).daily_task_limit;
                      const taskReward = p.task_reward_pkr || getPlanDefaultMeta(p.id).task_reward_pkr;
                      return (
                        <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-5">
                          <div className="flex items-start justify-between">
                            <div>
                              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">{p.name}</h2>
                              <p className="text-xs text-slate-500">{p.tagline}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-lg font-bold text-[#16A34A] tabular-nums">{formatPKR(p.price_pkr)}</p>
                              <button
                                type="button"
                                onClick={() => openEditPlan(p)}
                                className="mt-1 text-xs font-semibold text-[#0B1F3A] underline cursor-pointer"
                              >
                                Edit Plan
                              </button>
                            </div>
                          </div>
                          <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center text-xs">
                            <div>
                              <p className="text-[11px] text-slate-500">Daily Tasks</p>
                              <p className="font-mono font-bold text-[#0B1F3A]">{dailyLimit} / day</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Per Task</p>
                              <p className="font-mono font-bold text-[#16A34A]">{formatPKR(taskReward)}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Daily Max</p>
                              <p className="font-mono font-bold text-[#0B1F3A]">{formatPKR(dailyLimit * taskReward)}</p>
                            </div>
                          </div>
                          <p className="mt-3 text-xs text-slate-600">{p.cancellation_terms}</p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Platform Transaction Ledger</h2>
                    {data.transactions.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">No transactions recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="py-2.5 pr-3">Member</th>
                              <th className="py-2.5 pr-3">Description</th>
                              <th className="py-2.5 pr-3">Reference</th>
                              <th className="py-2.5 pr-3">Date</th>
                              <th className="py-2.5 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.transactions.map((tr) => (
                              <tr key={tr.id}>
                                <td className="py-2.5 pr-3 font-medium text-[#0B1F3A]">
                                  {tr.user_name} ({tr.user_unique_id})
                                </td>
                                <td className="py-2.5 pr-3 text-slate-600">{tr.description}</td>
                                <td className="py-2.5 pr-3 font-mono text-slate-500">{tr.reference}</td>
                                <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(tr.created_at)}</td>
                                <td className="py-2.5 text-right font-mono font-semibold text-[#0B1F3A] tabular-nums">
                                  {formatPKR(tr.amount_pkr)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Task Create / Edit Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveTask} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                {editingTask ? 'Edit Marketplace Task' : 'Publish New Task'}
              </h2>
              <button type="button" onClick={() => setTaskModalOpen(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title</label>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reward (PKR)</label>
                <input
                  type="number"
                  min={20}
                  max={50000}
                  required
                  value={taskReward}
                  onChange={(e) => setTaskReward(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Required Plan Box</label>
                <select
                  value={taskPlan}
                  onChange={(e) => setTaskPlan(e.target.value as PlanId)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="starter">Starter (Rs. 300 · Rs. 50/task)</option>
                  <option value="silver">Silver (Rs. 700 · Rs. 75/task)</option>
                  <option value="gold">Gold (Rs. 1,400 · Rs. 100/task)</option>
                  <option value="premium">Premium (Rs. 2,200 · Rs. 150/task)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline</label>
                <input
                  type="date"
                  required
                  value={taskDeadline}
                  onChange={(e) => setTaskDeadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              {editingTask && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value as 'open' | 'closed')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                required
                rows={2}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Step-by-Step Instructions (one step per line)</label>
              <textarea
                required
                rows={4}
                value={taskSteps}
                onChange={(e) => setTaskSteps(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTaskModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer">
                {editingTask ? 'Save Changes' : 'Publish Task'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plan Editor Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSavePlan} className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Edit {editingPlan.name}</h2>
              <button type="button" onClick={() => setEditingPlan(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name</label>
                <input type="text" required value={planName} onChange={(e) => setPlanName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Price (PKR)</label>
                <input type="number" min={50} required value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Daily Task Limit</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={planDailyLimit}
                  onChange={(e) => setPlanDailyLimit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reward Per Task (PKR)</label>
                <input
                  type="number"
                  min={20}
                  max={50000}
                  required
                  value={planTaskReward}
                  onChange={(e) => setPlanTaskReward(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline</label>
              <input type="text" required value={planTagline} onChange={(e) => setPlanTagline(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Benefits (one per line)</label>
              <textarea rows={4} required value={planBenefits} onChange={(e) => setPlanBenefits(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cancellation &amp; Compliance Terms</label>
              <textarea rows={3} required value={planTerms} onChange={(e) => setPlanTerms(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPlan(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save Plan</button>
            </div>
          </form>
        </div>
      )}

      {/* Pending Withdrawal Edit Modal */}
      {editingWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveWithdrawalEdit} className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Edit Withdrawal Wallet (#{editingWithdrawal.id})
              </h2>
              <button type="button" onClick={() => setEditingWithdrawal(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payout Method</label>
              <select
                value={editWdrMethod}
                onChange={(e) => setEditWdrMethod(e.target.value as 'EasyPaisa' | 'JazzCash')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="EasyPaisa">EasyPaisa</option>
                <option value="JazzCash">JazzCash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name</label>
              <input
                type="text"
                required
                value={editWdrHolder}
                onChange={(e) => setEditWdrHolder(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Wallet Number</label>
              <input
                type="tel"
                required
                value={editWdrNumber}
                onChange={(e) => setEditWdrNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingWithdrawal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Save Wallet Number
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Proof Image/PDF Preview Modal */}
      {previewImg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-3">
              <p className="text-sm font-semibold text-[#0B1F3A]">{previewImg.title}</p>
              <button type="button" onClick={() => setPreviewImg(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            {previewImg.src.startsWith('data:application/pdf') ? (
              <iframe title={previewImg.title} src={previewImg.src} className="h-[65vh] w-full rounded border border-slate-200" />
            ) : (
              <img src={previewImg.src} alt={previewImg.title} className="max-h-[70vh] w-full object-contain rounded" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
