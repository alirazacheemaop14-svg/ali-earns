import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Briefcase,
  Check,
  Copy,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Share2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, buildReferralLink, getPlanDefaultMeta } from '../lib/api';
import { formatDateTime, formatPKR } from '../lib/format';
import type {
  AppNotification,
  DashboardPayload,
  MarketplaceTask,
  MembershipPlan,
  TaskSubmission,
  User,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { EarningsChart } from './EarningsChart';
import { DepositsView } from './member/DepositsView';
import { PlansView } from './member/PlansView';
import { ProfileView } from './member/ProfileView';
import { ReferralsView } from './member/ReferralsView';
import { StatusText } from './member/StatusText';
import { TasksView } from './member/TasksView';
import { WithdrawalsView } from './member/WithdrawalsView';

export type MemberTab = 'overview' | 'tasks' | 'plans' | 'deposits' | 'withdrawals' | 'referrals' | 'profile';

interface MemberPortalProps {
  user: User;
  initialTab?: MemberTab;
  onUserUpdated: (user: User) => void;
  onSwitchToAdmin?: () => void;
  onLogout: () => void;
}

export function MemberPortal({ user, initialTab = 'overview', onUserUpdated, onSwitchToAdmin, onLogout }: MemberPortalProps) {
  const [activeTab, setActiveTab] = useState<MemberTab>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [tasks, setTasks] = useState<MarketplaceTask[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activatingStarter, setActivatingStarter] = useState(false);
  const [copiedQuickRef, setCopiedQuickRef] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [dashRes, taskRes, planRes, notifRes] = await Promise.all([
        api.getDashboard(),
        api.getTasks(),
        api.getPlans(),
        api.getNotifications(),
      ]);
      setDashboard(dashRes);
      onUserUpdated(dashRes.user);
      setTasks(taskRes.tasks);
      setSubmissions(taskRes.submissions);
      setPlans(planRes.plans);
      setNotifications(notifRes.notifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onUserUpdated]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadAll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [loadAll]);

  async function handleManualRefresh() {
    setRefreshing(true);
    await loadAll();
  }

  async function handleQuickActivateStarter() {
    setError(null);
    setActivatingStarter(true);
    try {
      await api.subscribePlan('starter');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate Starter Plan.');
    } finally {
      setActivatingStarter(false);
    }
  }

  const unreadCount = notifications.filter((n) => n.is_read === 0 && n.user_id !== 'all').length;

  async function handleOpenNotifications() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && unreadCount > 0) {
      await api.markAllNotificationsRead().catch(() => undefined);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    }
  }

  const navItems: Array<{ id: MemberTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'tasks', label: 'Daily Task Boxes', icon: Briefcase },
    { id: 'plans', label: 'Membership Plans', icon: CreditCard },
    { id: 'deposits', label: 'Deposits', icon: ArrowDownToLine },
    { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpFromLine },
    { id: 'referrals', label: 'Refer & Earn (Rs. 200)', icon: Share2 },
    { id: 'profile', label: 'Profile & Reports', icon: UserIcon },
  ];

  const selectTab = (tab: MemberTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B1F3A] text-white">
        <div className="flex h-16 items-center px-5 border-b border-white/10">
          <BrandLogo variant="light" size="sm" />
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <p className="text-xs text-slate-400">Member ID</p>
          <p className="font-mono text-sm font-semibold text-white">{user.unique_id}</p>
          <p className="mt-0.5 text-xs text-slate-300 truncate">{user.name}</p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#16A34A] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-1">
          {onSwitchToAdmin && (
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#22C55E] hover:bg-white/10 cursor-pointer"
            >
              Back to Admin Console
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
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative flex w-72 max-w-full flex-col bg-[#0B1F3A] text-white">
            <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
              <BrandLogo variant="light" size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-[#16A34A] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              Ali Earns <span className="mx-1.5 text-slate-300">/</span>
              <span className="font-semibold text-[#0B1F3A]">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              aria-label="Refresh portal"
              title="Refresh balance & plan status"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={handleOpenNotifications}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#16A34A] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-4 shadow-lg z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-bold text-[#0B1F3A]">Notifications</h3>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-80 space-y-2.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#0B1F3A]">{n.title}</p>
                            <span className="text-[10px] text-slate-400 whitespace-nowrap">
                              {formatDateTime(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => selectTab('tasks')}
              className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse Tasks
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading || !dashboard ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
                        Welcome back, {dashboard.user.name}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        Member ID <span className="font-mono font-semibold text-[#0B1F3A]">{dashboard.user.unique_id}</span> · Verified PKR Marketplace
                      </p>
                    </div>
                    <div className="text-sm text-slate-600">
                      Plan:{' '}
                      <span className="font-semibold text-[#0B1F3A]">
                        {dashboard.user.plan_id
                          ? `${plans.find((p) => p.id === dashboard.user.plan_id)?.name || getPlanDefaultMeta(dashboard.user.plan_id).name} (${dashboard.user.plan_status})`
                          : 'No Active Plan'}
                      </span>
                    </div>
                  </div>

                  {dashboard.user.plan_status !== 'active' && dashboard.stats.walletDepositBalance >= 300 && (() => {
                    const affordablePlans = [...plans]
                      .filter((p) => p.price_pkr <= dashboard.stats.walletDepositBalance)
                      .sort((a, b) => b.price_pkr - a.price_pkr);
                    const topPlan = affordablePlans[0];
                    return (
                      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-sm text-emerald-900">
                          <strong className="font-semibold">Deposit Approved ({formatPKR(dashboard.stats.walletDepositBalance)}):</strong>{' '}
                          {topPlan
                            ? `Tap to activate ${topPlan.name} (${topPlan.daily_task_limit} daily tasks × ${formatPKR(topPlan.task_reward_pkr)}) or pick any plan.`
                            : 'Tap Activate Starter Plan to unlock tasks now, or open Membership Plans.'}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {topPlan ? (
                            <button
                              type="button"
                              disabled={activatingStarter}
                              onClick={async () => {
                                setError(null);
                                setActivatingStarter(true);
                                try {
                                  await api.subscribePlan(topPlan.id);
                                  await loadAll();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Could not activate plan.');
                                } finally {
                                  setActivatingStarter(false);
                                }
                              }}
                              className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
                            >
                              {activatingStarter
                                ? 'Activating...'
                                : `Activate ${topPlan.name} (${formatPKR(topPlan.price_pkr)})`}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={activatingStarter}
                              onClick={handleQuickActivateStarter}
                              className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
                            >
                              {activatingStarter ? 'Activating...' : 'Activate Starter Plan (Rs. 300)'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => selectTab('plans')}
                            className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                          >
                            All 4 Plans
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Quick Payment Methods Bar */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                      <div>
                        <p className="text-xs font-semibold text-[#16A34A]">Deposit Methods</p>
                        <p className="mt-0.5 text-sm font-bold text-[#0B1F3A]">EasyPaisa &amp; JazzCash</p>
                        <p className="text-xs text-slate-500">Top up for Rs. 300, 700, 1,400 or 2,200 plan</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('deposits')}
                        className="rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#122c50] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Deposit Now
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                      <div>
                        <p className="text-xs font-semibold text-[#16A34A]">Withdrawal Methods</p>
                        <p className="mt-0.5 text-sm font-bold text-[#0B1F3A]">EasyPaisa &amp; JazzCash</p>
                        <p className="text-xs text-slate-500">Withdraw verified earned PKR</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('withdrawals')}
                        className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Withdraw
                      </button>
                    </div>
                  </div>

                  {/* Quick Referral Link Banner */}
                  <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#16A34A]">Refer &amp; Earn Rs. 200 Per Active Friend</p>
                      <p className="mt-0.5 text-sm font-bold text-[#0B1F3A]">
                        Share your referral link ({dashboard.user.unique_id})
                      </p>
                      <p className="text-xs text-slate-500">
                        Get Rs. 200 PKR straight into your withdrawable balance when a friend joins via your link and activates a plan.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const link = buildReferralLink(dashboard.user.unique_id, dashboard.referralBaseUrl);
                            await navigator.clipboard.writeText(link);
                            setCopiedQuickRef(true);
                            window.setTimeout(() => setCopiedQuickRef(false), 2500);
                          } catch {
                            // Ignore clipboard failures
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap cursor-pointer"
                      >
                        {copiedQuickRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedQuickRef ? 'Copied!' : 'Copy Link'}
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('referrals')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        My Referrals ({dashboard.stats.referralCount})
                      </button>
                    </div>
                  </div>

                  {/* KPI Grid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Total Approved Earnings</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
                        {formatPKR(dashboard.stats.totalApprovedEarnings)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Verified task rewards</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Available Withdrawal Balance</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {formatPKR(dashboard.stats.availableWithdrawalBalance)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Eligible for EasyPaisa / JazzCash</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Completed Tasks</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {dashboard.stats.completedTasks}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Approved submissions</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Pending Tasks</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                        {dashboard.stats.pendingTasks}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Awaiting review</p>
                    </div>
                  </div>

                  {/* Chart + Plan Summary */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
                      <EarningsChart data={dashboard.earningsSeries} />
                    </div>

                    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0B1F3A] p-6 text-white lg:col-span-4">
                      <div>
                        <p className="text-xs font-medium text-slate-300">Membership &amp; Wallet</p>
                        <h2 className="mt-1 font-display text-xl font-bold">
                          {dashboard.user.plan_id
                            ? plans.find((p) => p.id === dashboard.user.plan_id)?.name || getPlanDefaultMeta(dashboard.user.plan_id).name
                            : 'No Plan Active'}
                        </h2>
                        <p className="mt-1 text-xs text-slate-300">
                          Subscription status: <span className="font-semibold text-[#22C55E] capitalize">{dashboard.user.plan_status}</span>
                        </p>

                        <div className="mt-5 border-t border-white/15 pt-4">
                          <p className="text-xs text-slate-300">Approved Subscription Deposit Balance</p>
                          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                            {formatPKR(dashboard.stats.walletDepositBalance)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 space-y-2">
                        <button
                          type="button"
                          onClick={() => selectTab('plans')}
                          className="w-full rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                        >
                          Manage Membership Plan
                        </button>
                        <button
                          type="button"
                          onClick={() => selectTab('deposits')}
                          className="w-full rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                        >
                          Submit Deposit Request
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Recent Transactions */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-display text-base font-bold text-[#0B1F3A]">Recent Transactions</h2>
                      <button
                        type="button"
                        onClick={() => selectTab('profile')}
                        className="text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
                      >
                        Export CSV Report
                      </button>
                    </div>
                    {dashboard.transactions.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No transactions recorded yet. Complete a task or submit a deposit request to begin.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="py-2.5 pr-3">Description</th>
                              <th className="py-2.5 pr-3">Reference</th>
                              <th className="py-2.5 pr-3">Date</th>
                              <th className="py-2.5 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dashboard.transactions.slice(0, 8).map((tr) => (
                              <tr key={tr.id} className="hover:bg-slate-50/70">
                                <td className="py-3 pr-3 font-medium text-[#0B1F3A]">{tr.description}</td>
                                <td className="py-3 pr-3 font-mono text-slate-500">{tr.reference}</td>
                                <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(tr.created_at)}</td>
                                <td className="py-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A]">
                                  {formatPKR(tr.amount_pkr)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Deposit & Withdrawal History Snapshots */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-bold text-[#0B1F3A]">Deposit History</h3>
                        <button
                          type="button"
                          onClick={() => selectTab('deposits')}
                          className="text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
                        >
                          New Deposit
                        </button>
                      </div>
                      {dashboard.deposits.length === 0 ? (
                        <p className="py-5 text-center text-xs text-slate-500">No deposits submitted yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.deposits.slice(0, 4).map((d) => (
                            <div key={d.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-b-0">
                              <div>
                                <p className="text-xs font-semibold text-[#0B1F3A]">{d.method} · {d.transaction_id}</p>
                                <p className="text-[11px] text-slate-500">{formatDateTime(d.created_at)}</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">{formatPKR(d.amount_pkr)}</p>
                                <StatusText status={d.status} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-display text-base font-bold text-[#0B1F3A]">Withdrawal History</h3>
                        <button
                          type="button"
                          onClick={() => selectTab('withdrawals')}
                          className="text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
                        >
                          Request Payout
                        </button>
                      </div>
                      {dashboard.withdrawals.length === 0 ? (
                        <p className="py-5 text-center text-xs text-slate-500">No withdrawals requested yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {dashboard.withdrawals.slice(0, 4).map((w) => (
                            <div key={w.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-b-0">
                              <div>
                                <p className="text-xs font-semibold text-[#0B1F3A]">{w.method} · {w.wallet_number}</p>
                                <p className="text-[11px] text-slate-500">{formatDateTime(w.created_at)}</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">{formatPKR(w.amount_pkr)}</p>
                                <StatusText status={w.status} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'tasks' && (
                <TasksView
                  user={dashboard.user}
                  plans={plans}
                  tasks={tasks}
                  submissions={submissions}
                  onRefresh={loadAll}
                  onGoToPlans={() => selectTab('plans')}
                />
              )}

              {activeTab === 'plans' && (
                <PlansView
                  user={dashboard.user}
                  plans={plans}
                  onUpdated={loadAll}
                  onGoToDeposits={() => selectTab('deposits')}
                />
              )}

              {activeTab === 'deposits' && (
                <DepositsView
                  user={dashboard.user}
                  deposits={dashboard.deposits}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'withdrawals' && (
                <WithdrawalsView
                  user={dashboard.user}
                  withdrawals={dashboard.withdrawals}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'referrals' && (
                <ReferralsView
                  user={dashboard.user}
                  referrals={dashboard.referrals}
                  totalReferralBonus={dashboard.stats.totalReferralBonus}
                  referralBaseUrl={dashboard.referralBaseUrl}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  user={dashboard.user}
                  transactions={dashboard.transactions}
                  onRefresh={loadAll}
                />
              )}
            </>
          )}
        </main>

        {/* Compact Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="sticky bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white lg:hidden"
        >
          {(
            [
              { id: 'overview', label: 'Home', icon: LayoutDashboard },
              { id: 'tasks', label: 'Tasks', icon: Briefcase },
              { id: 'deposits', label: 'Deposits', icon: ArrowDownToLine },
              { id: 'withdrawals', label: 'Withdraw', icon: ArrowUpFromLine },
              { id: 'plans', label: 'Plans', icon: CreditCard },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active ? 'text-[#16A34A]' : 'text-slate-500'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
