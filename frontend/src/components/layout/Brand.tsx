import { Shirt } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';

export function Brand({ compact, to = '/', className }: { compact?: boolean; to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5', className)} aria-label="KitVault — Dashboard">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-accent text-accent-ink shadow-[inset_0_1px_0_rgba(255,255,255,.18)]">
        <Shirt className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
        <span className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-white/15" />
      </span>
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[17px] font-semibold tracking-[-0.03em] text-ink">KitVault</span>
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted">Collezione</span>
        </span>
      ) : null}
    </Link>
  );
}

export function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-ink">
        <Shirt className="h-6 w-6" />
      </span>
      <div>
        <p className="font-display text-2xl font-semibold tracking-[-0.04em] text-ink">KitVault</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">Archivio magliette</p>
      </div>
    </div>
  );
}
