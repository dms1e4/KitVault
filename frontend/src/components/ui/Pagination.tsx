import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';
import { t } from '@/i18n/it';

function pageNumbers(page: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  const output: (number | 'ellipsis')[] = [];
  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index];
    const previous = sorted[index - 1];
    if (current && previous && current - previous > 1) output.push('ellipsis');
    if (current) output.push(current);
  }
  return output;
}

export function Pagination({
  page,
  totalPages,
  onChange,
  className,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className={cn('flex flex-wrap items-center justify-center gap-1', className)} aria-label="Paginazione">
      <Button
        variant="ghost"
        size="sm"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label={t('common.previous')}
      >
        <ChevronLeft className="h-4 w-4" />
        <span className="hidden sm:inline">{t('common.previous')}</span>
      </Button>
      {pageNumbers(page, totalPages).map((entry, index) =>
        entry === 'ellipsis' ? (
          <span key={`ellipsis-${index}`} className="px-1 text-xs text-muted">
            …
          </span>
        ) : (
          <button
            key={entry}
            type="button"
            onClick={() => onChange(entry)}
            aria-current={entry === page ? 'page' : undefined}
            className={cn(
              'h-8 min-w-8 rounded-lg px-2 text-xs font-medium tabular-nums transition',
              entry === page ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-surface hover:text-ink',
            )}
          >
            {entry}
          </button>
        ),
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label={t('common.next')}
      >
        <span className="hidden sm:inline">{t('common.next')}</span>
        <ChevronRight className="h-4 w-4" />
      </Button>
      <span className="ml-2 hidden text-[11px] text-muted sm:inline">
        {t('common.page', { page, total: totalPages })}
      </span>
    </nav>
  );
}
