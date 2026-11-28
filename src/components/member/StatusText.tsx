import { CheckCircle2, Clock, XCircle } from 'lucide-react';

export function StatusText({ status }: { status: string }) {
  if (status === 'approved' || status === 'active' || status === 'open') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] capitalize">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  if (status === 'rejected' || status === 'suspended' || status === 'closed' || status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 capitalize">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 capitalize">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      {status}
    </span>
  );
}
