import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'accent' | 'warning' | 'danger' | 'info' | 'muted';

const tones: Record<Tone, string> = {
  neutral: 'border-line bg-surface text-ink',
  accent: 'border-accent/20 bg-accent-soft text-accent',
  warning: 'border-warning/25 bg-warning/10 text-warning',
  danger: 'border-danger/25 bg-danger/10 text-danger',
  info: 'border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-300',
  muted: 'border-transparent bg-line/40 text-muted',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
  dot,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none',
        tones[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export function statusTone(status: string): Tone {
  switch (status) {
    case 'for_sale':
      return 'warning';
    case 'to_gift':
      return 'info';
    case 'sold':
    case 'gifted':
      return 'muted';
    default:
      return 'accent';
  }
}

export function authenticityTone(value: string | null | undefined): Tone {
  if (value === 'original') return 'accent';
  if (value === 'unofficial_replica') return 'danger';
  if (value === 'to_verify') return 'warning';
  return 'muted';
}
