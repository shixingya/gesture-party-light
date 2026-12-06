import { STATUS_LABELS } from './copy';

export interface StatusBadgeProps {
  status: 'idle' | 'loading' | 'active' | 'error';
  message?: string;
}

const TONE: Record<StatusBadgeProps['status'], string> = {
  idle: 'border-white/20 bg-white/5 text-white/60',
  loading: 'border-amber-300/40 bg-amber-400/10 text-amber-200',
  active: 'border-emerald-300/40 bg-emerald-400/10 text-emerald-200',
  error: 'border-rose-400/40 bg-rose-500/10 text-rose-200',
};

export function StatusBadge({ status, message }: StatusBadgeProps) {
  return (
    <div
      className={[
        'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs',
        TONE[status],
      ].join(' ')}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{STATUS_LABELS[status]}</span>
      {message ? <span className="opacity-70">· {message}</span> : null}
    </div>
  );
}