import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileUp, Search, X } from 'lucide-react';
import { api } from '../../lib/api';
import { fileToDataUrl, formatDateOnly, formatPKR } from '../../lib/format';
import type { MarketplaceTask, TaskCategory, User } from '../../types';
import { StatusText } from './StatusText';

interface TasksViewProps {
  user: User;
  tasks: MarketplaceTask[];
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

export function TasksView({ user, tasks, onRefresh, onGoToPlans }: TasksViewProps) {
  const [category, setCategory] = useState<'All' | TaskCategory>('All');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<MarketplaceTask | null>(null);
  const [proofText, setProofText] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, category, search]);

  const canAccessTask = (task: MarketplaceTask) => {
    if (user.plan_status !== 'active' || !user.plan_id) return false;
    if (task.required_plan === 'premium' && user.plan_id !== 'premium') return false;
    return true;
  };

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
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Task Marketplace</h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete verified digital tasks to earn PKR rewards. Rewards are credited after work approval.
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

      {user.plan_status !== 'active' && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-amber-900">
            <strong className="font-semibold">Membership Required:</strong> Activate the Starter Plan (Rs. 300) or Premium Plan (Rs. 2,000) to unlock task proof submissions.
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#122c50] whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Plans
          </button>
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

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No tasks match your current filter.</p>
          <p className="mt-1 text-xs text-slate-500">Try selecting All categories or clearing your search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((task) => {
            const unlocked = canAccessTask(task);
            const sub = task.mySubmission;

            return (
              <div key={task.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {task.category} · {task.required_plan === 'premium' ? 'Premium Tier' : 'Starter Tier'} · Due {formatDateOnly(task.deadline)}
                      </p>
                      <h2 className="mt-1 font-display text-base font-bold text-[#0B1F3A]">{task.title}</h2>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-base font-bold text-[#16A34A] tabular-nums">
                        {formatPKR(task.reward_pkr)}
                      </p>
                      <p className="text-[11px] text-slate-400">Task Reward</p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{task.description}</p>

                  {sub && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <StatusText status={sub.status} />
                      <span className="text-xs text-slate-500">
                        Submitted {formatDateOnly(sub.submitted_at)}
                        {sub.admin_note ? ` · Note: ${sub.admin_note}` : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTask(task);
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#0B1F3A] hover:text-[#16A34A] cursor-pointer"
                  >
                    View Step-by-Step Instructions
                  </button>

                  {sub?.status === 'approved' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                      <CheckCircle2 className="h-4 w-4" />
                      Reward Credited
                    </span>
                  ) : sub?.status === 'pending' ? (
                    <span className="text-xs font-medium text-amber-700">Awaiting Review</span>
                  ) : !unlocked ? (
                    <button
                      type="button"
                      onClick={onGoToPlans}
                      className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Requires {task.required_plan === 'premium' ? 'Premium' : 'Starter'} Plan
                    </button>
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
                      Submit Proof
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Details & Proof Submission Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedTask.category} · {selectedTask.required_plan === 'premium' ? 'Premium Plan' : 'Starter Plan'} · Deadline {formatDateOnly(selectedTask.deadline)}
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

            <div className="mt-4 space-y-5">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3.5">
                <span className="text-xs font-medium text-slate-600">Verified Completion Reward</span>
                <span className="font-mono text-lg font-bold text-[#16A34A] tabular-nums">
                  {formatPKR(selectedTask.reward_pkr)}
                </span>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#0B1F3A] uppercase tracking-wide">Step-by-Step Instructions</h4>
                <ol className="mt-2.5 space-y-2 text-sm text-slate-700">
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
                    <span className="text-xs font-semibold text-[#0B1F3A]">Your Submission</span>
                    <StatusText status={selectedTask.mySubmission.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{selectedTask.mySubmission.proof_text}</p>
                </div>
              ) : !canAccessTask(selectedTask) ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Upgrade or activate the {selectedTask.required_plan === 'premium' ? 'Premium Plan' : 'Starter Plan'} to submit proof for this task.
                </div>
              ) : selectedTask.status !== 'open' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  This task is closed for new submissions.
                </div>
              ) : (
                <form onSubmit={handleSubmitProof} className="space-y-4 border-t border-slate-200 pt-4">
                  <h4 className="text-sm font-semibold text-[#0B1F3A]">Submit Completed Work Proof</h4>
                  {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {error}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Work Summary / Output Details (min 15 characters)
                    </label>
                    <textarea
                      required
                      minLength={15}
                      rows={4}
                      value={proofText}
                      onChange={(e) => setProofText(e.target.value)}
                      placeholder="Paste your completed entries, spreadsheet formula summary, document link, or work notes..."
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1F3A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Optional Screenshot or PDF Proof (PNG, JPG, WEBP, PDF up to 1.8 MB)
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                      <span className="inline-flex items-center gap-2 truncate">
                        <FileUp className="h-4 w-4 shrink-0 text-[#0B1F3A]" />
                        {attachmentName ? attachmentName : 'Choose proof screenshot or PDF...'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-end gap-3 pt-2">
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
                      {submitting ? 'Submitting...' : 'Submit Proof for Review'}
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
