import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  hint,
  icon,
  to,
  tone = 'default',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  to?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger';
  className?: string;
}) {
  const content = (
    <div
      className={cn(
        'group flex h-full flex-col justify-between rounded-2xl border border-line bg-card p-4 shadow-soft transition sm:p-5',
        to && 'hover:-translate-y-0.5 hover:shadow-lift',
        tone === 'accent' && 'border-accent/20 bg-gradient-to-br from-accent-soft/70 to-card',
        tone === 'warning' && 'border-warning/20',
        tone === 'danger' && 'border-danger/20',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{label}</span>
        {icon ? (
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-muted',
              tone === 'accent' && 'bg-accent-soft text-accent',
              tone === 'warning' && 'bg-warning/10 text-warning',
              tone === 'danger' && 'bg-danger/10 text-danger',
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="mt-3">
        <div className="font-display text-[26px] font-semibold leading-none tracking-tight tabular-nums text-ink sm:text-[30px]">
          {value}
        </div>
        {hint ? <div className="mt-1.5 text-[11px] leading-4 text-muted">{hint}</div> : null}
      </div>
    </div>
  );
  return to ? (
    <Link to={to} className="block h-full rounded-2xl">
      {content}
    </Link>
  ) : (
    content
  );
}
