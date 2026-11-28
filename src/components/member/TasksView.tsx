import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileUp, Lock, Search, X } from 'lucide-react';
import { api, DEFAULT_PLANS, getTodayPktDateString } from '../../lib/api';
import { fileToDataUrl, formatDateOnly, formatPKR } from '../../lib/format';
import type { MarketplaceTask, MembershipPlan, PlanId, TaskCategory, TaskSubmission, User } from '../../types';
import { StatusText } from './StatusText';

interface TasksViewProps {
  user: User;
  plans: MembershipPlan[];
  tasks: MarketplaceTask[];
  submissions: TaskSubmission[];
  onRefresh: () => Promise<void>;
  onGoToPlans: () => void;
}

const CATEGORIES: Array<'All' | TaskCategory> = [
  'All',
  'Data Entry',
  'Typing Jobs',
  'Excel Tasks',
  'Research Tasks',
  'Content Writing',
  'Document Formatting',
];

const PLAN_ACCENT: Record<
  PlanId,
  { border: string; headerBg: string; badge: string; boxTitle: string }
> = {
  starter: {
    border: 'border-slate-200',
    headerBg: 'bg-slate-50',
    badge: 'bg-slate-900 text-white',
    boxTitle: 'Rs. 300 Plan Box',
  },
  silver: {
    border: 'border-sky-200',
    headerBg: 'bg-sky-50/70',
    badge: 'bg-sky-700 text-white',
    boxTitle: 'Rs. 700 Plan Box',
  },
  gold: {
    border: 'border-amber-200',
    headerBg: 'bg-amber-50/70',
    badge: 'bg-amber-600 text-white',
    boxTitle: 'Rs. 1,400 Plan Box',
  },
  premium: {
    border: 'border-[#0B1F3A]',
    headerBg: 'bg-[#0B1F3A] text-white',
    badge: 'bg-[#16A34A] text-white',
    boxTitle: 'Rs. 2,200 Plan Box',
  },
};

export function TasksView({ user, plans, tasks, submissions, onRefresh, onGoToPlans }: TasksViewProps) {
  const [category, setCategory] = useState<'All' | TaskCategory>('All');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<MarketplaceTask | null>(null);
  const [proofText, setProofText] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const activePlansList = plans.length > 0 ? plans : DEFAULT_PLANS;

  // Put user's currently active plan box at the top so they immediately see their daily work box
  const orderedPlans = useMemo(() => {
    const sorted = [...activePlansList].sort((a, b) => a.price_pkr - b.price_pkr);
    if (user.plan_status === 'active' && user.plan_id) {
      const idx = sorted.findIndex((p) => p.id === user.plan_id);
      if (idx > 0) {
        const [activePlan] = sorted.splice(idx, 1);
        sorted.unshift(activePlan);
      }
    }
    return sorted;
  }, [activePlansList, user.plan_id, user.plan_status]);

  const todayPkt = getTodayPktDateString();
  const todayUsedCount = useMemo(() => {
    return submissions.filter(
      (s) => getTodayPktDateString(s.submitted_at) === todayPkt && s.status !== 'rejected'
    ).length;
  }, [submissions, todayPkt]);

  const activePlanObj = useMemo(
    () => activePlansList.find((p) => p.id === user.plan_id) || null,
    [activePlansList, user.plan_id]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, category, search]);

  const isPlanBoxUnlocked = (planId: PlanId) =>
    user.plan_status === 'active' && user.plan_id === planId;

  const canAccessTask = (task: MarketplaceTask) => isPlanBoxUnlocked(task.required_plan);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setAttachmentName(file.name);
      setAttachmentData(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach file.');
    }
  }

  async function handleSubmitProof(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.submitTaskProof(selectedTask.id, {
        proofText,
        attachmentName,
        attachmentData,
      });
      setSuccess(res.message);
      setProofText('');
      setAttachmentName(null);
      setAttachmentData(null);
      await onRefresh();
      setSelectedTask(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Daily Task Boxes</h1>
          <p className="mt-1 text-sm text-slate-600">
            Each membership plan has its own dedicated daily task box. Tasks reset automatically every day.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
          />
        </div>
      </div>

      {user.plan_status !== 'active' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-amber-900">
            <strong className="font-semibold">Membership Required:</strong> Activate a plan (Rs. 300, Rs. 700, Rs. 1,400, or Rs. 2,200) to unlock your daily task box.
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#122c50] whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Plans
          </button>
        </div>
      ) : activePlanObj && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4">
          <div className="text-sm text-emerald-950">
            <strong className="font-semibold">Active Plan: {activePlanObj.name} ({formatPKR(activePlanObj.price_pkr)})</strong>
            <p className="text-xs text-emerald-800 mt-0.5">
              Daily Allowance: {activePlanObj.daily_task_limit} task{activePlanObj.daily_task_limit > 1 ? 's' : ''}/day ·{' '}
              {formatPKR(activePlanObj.task_reward_pkr)} per task · Daily Potential:{' '}
              {formatPKR(activePlanObj.daily_task_limit * activePlanObj.task_reward_pkr)}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-right">
            <p className="text-[11px] font-medium text-slate-500">Completed Today</p>
            <p className="font-mono text-base font-bold text-[#16A34A] tabular-nums">
              {todayUsedCount} / {activePlanObj.daily_task_limit}
            </p>
          </div>
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {/* Segmented Category Filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 4 Separate Plan Task Boxes */}
      <div className="space-y-6">
        {orderedPlans.map((plan) => {
          const boxTasks = filtered.filter((t) => t.required_plan === plan.id);
          const unlocked = isPlanBoxUnlocked(plan.id);
          const accent = PLAN_ACCENT[plan.id] || PLAN_ACCENT.starter;
          const isPremiumHeader = plan.id === 'premium';
          const dailyLimit = plan.daily_task_limit || 1;
          const dailyTotalPotential = dailyLimit * (plan.task_reward_pkr || 50);
          const limitReached = unlocked && todayUsedCount >= dailyLimit;

          return (
            <section
              key={plan.id}
              className={`overflow-hidden rounded-2xl border bg-white ${
                unlocked ? 'border-[#16A34A] ring-1 ring-[#16A34A]/20' : accent.border
              }`}
            >
              {/* Separate Box Header */}
              <div className={`flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${accent.headerBg} ${isPremiumHeader ? 'border-white/15' : 'border-slate-200'}`}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold ${accent.badge}`}>
                      {accent.boxTitle}
                    </span>
                    <h2 className={`font-display text-lg font-bold ${isPremiumHeader ? 'text-white' : 'text-[#0B1F3A]'}`}>
                      {plan.name} Tasks
                    </h2>
                    {unlocked ? (
                      <span className="rounded-md bg-[#16A34A] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Your Active Box
                      </span>
                    ) : (
                      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${isPremiumHeader ? 'bg-white/15 text-slate-200' : 'bg-slate-200/80 text-slate-700'}`}>
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </div>
                  <p className={`mt-1 text-xs ${isPremiumHeader ? 'text-slate-300' : 'text-slate-600'}`}>
                    {dailyLimit} task{dailyLimit > 1 ? 's' : ''} per day · {formatPKR(plan.task_reward_pkr)} per task · Up to {formatPKR(dailyTotalPotential)}/day
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {unlocked ? (
                    <div className={`rounded-lg px-3 py-1.5 text-right ${isPremiumHeader ? 'bg-white/10' : 'bg-white border border-emerald-200'}`}>
                      <p className={`text-[10px] font-medium ${isPremiumHeader ? 'text-slate-300' : 'text-slate-500'}`}>
                        Today&apos;s Progress
                      </p>
                      <p className={`font-mono text-sm font-bold tabular-nums ${isPremiumHeader ? 'text-[#22C55E]' : 'text-[#16A34A]'}`}>
                        {todayUsedCount} / {dailyLimit} Done
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToPlans}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        isPremiumHeader
                          ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                          : 'bg-[#0B1F3A] text-white hover:bg-[#122c50]'
                      }`}
                    >
                      Activate {formatPKR(plan.price_pkr)} Plan
                    </button>
                  )}
                </div>
              </div>

              {/* Tasks Inside This Plan Box */}
              <div className="p-5">
                {boxTasks.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No tasks match your search/category filter inside {plan.name}.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {boxTasks.map((task) => {
                      const sub = task.mySubmission;
                      return (
                        <div
                          key={task.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="text-[11px] text-slate-500">
                                  {task.category} · Due {formatDateOnly(task.deadline)}
                                </p>
                                <h3 className="mt-1 font-display text-sm font-bold text-[#0B1F3A]">{task.title}</h3>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-base font-bold text-[#16A34A] tabular-nums">
                                  {formatPKR(task.reward_pkr)}
                                </p>
                                <p className="text-[10px] text-slate-400">Per Task</p>
                              </div>
                            </div>

                            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{task.description}</p>

                            {sub && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                                <StatusText status={sub.status} />
                                <span className="text-[11px] text-slate-500">
                                  Today ({formatDateOnly(sub.submitted_at)})
                                  {sub.admin_note ? ` · Note: ${sub.admin_note}` : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTask(task);
                                setError(null);
                              }}
                              className="text-xs font-semibold text-[#0B1F3A] hover:text-[#16A34A] cursor-pointer"
                            >
                              View Task Details
                            </button>

                            {sub?.status === 'approved' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                                <CheckCircle2 className="h-4 w-4" />
                                Completed Today
                              </span>
                            ) : sub?.status === 'pending' ? (
                              <span className="text-xs font-medium text-amber-700">Awaiting Review</span>
                            ) : !unlocked ? (
                              <button
                                type="button"
                                onClick={onGoToPlans}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Requires {formatPKR(plan.price_pkr)} Plan
                              </button>
                            ) : limitReached ? (
                              <span className="text-xs font-medium text-slate-500">
                                Daily Limit Reached ({todayUsedCount}/{dailyLimit})
                              </span>
                            ) : task.status === 'closed' ? (
                              <span className="text-xs font-medium text-slate-500">Task Closed</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTask(task);
                                  setError(null);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Complete Task ({formatPKR(task.reward_pkr)})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Task Details & Quick Submission Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedTask.category} · {activePlansList.find((p) => p.id === selectedTask.required_plan)?.name || selectedTask.required_plan}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#0B1F3A]">{selectedTask.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3.5">
                <span className="text-xs font-medium text-slate-600">Reward Upon Approval</span>
                <span className="font-mono text-lg font-bold text-[#16A34A] tabular-nums">
                  {formatPKR(selectedTask.reward_pkr)}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{selectedTask.description}</p>

              <div>
                <h4 className="text-xs font-semibold text-[#0B1F3A] uppercase tracking-wide">Quick Steps</h4>
                <ol className="mt-2 space-y-1.5 text-sm text-slate-700">
                  {selectedTask.instructions.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono text-xs font-semibold text-[#16A34A] mt-0.5 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {selectedTask.mySubmission && selectedTask.mySubmission.status !== 'rejected' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0B1F3A]">Today&apos;s Submitted Answer</span>
                    <StatusText status={selectedTask.mySubmission.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{selectedTask.mySubmission.proof_text}</p>
                </div>
              ) : !canAccessTask(selectedTask) ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Activate the{' '}
                  {activePlansList.find((p) => p.id === selectedTask.required_plan)?.name || selectedTask.required_plan}{' '}
                  ({formatPKR(activePlansList.find((p) => p.id === selectedTask.required_plan)?.price_pkr || 300)}) to unlock this task box.
                </div>
              ) : selectedTask.status !== 'open' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  This task is closed for new submissions.
                </div>
              ) : (
                <form onSubmit={handleSubmitProof} className="space-y-4 border-t border-slate-200 pt-4">
                  {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {error}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Your Quick Answer (minimum 15 characters)
                    </label>
                    <textarea
                      required
                      minLength={15}
                      rows={3}
                      value={proofText}
                      onChange={(e) => setProofText(e.target.value)}
                      placeholder="Write your short answer here..."
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                    />
                  </div>

                  <details className="text-xs text-slate-600">
                    <summary className="cursor-pointer font-semibold text-[#0B1F3A] select-none">
                      Optional: Attach Screenshot or File
                    </summary>
                    <label className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                      <span className="inline-flex items-center gap-2 truncate">
                        <FileUp className="h-4 w-4 shrink-0 text-[#0B1F3A]" />
                        {attachmentName ? attachmentName : 'Choose screenshot or PDF (optional)...'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  </details>

                  <div className="flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedTask(null)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Submitting...' : `Submit & Earn ${formatPKR(selectedTask.reward_pkr)}`}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
