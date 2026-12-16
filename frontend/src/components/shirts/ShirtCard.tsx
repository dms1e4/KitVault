import { Link } from 'react-router-dom';
import { Copy, MapPin, MoreHorizontal, Pencil, RotateCcw, Star, Trash2 } from 'lucide-react';
import type { ShirtSummary } from '@kitvault/shared';
import { STATUS_LABELS, KIT_TYPE_LABELS, SIZE_LABELS } from '@kitvault/shared';
import { cn, formatMoney, scoreTeam } from '@/lib/utils';
import { SmartImage } from '@/components/ui/SmartImage';
import { Badge, statusTone } from '@/components/ui/Badge';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { t } from '@/i18n/it';

export function ShirtCard({
  shirt,
  selectable,
  selected,
  onSelect,
  onFavorite,
  onEdit,
  onDuplicate,
  onMove,
  onDelete,
  onRestore,
  deleteLabel,
  eager,
  view = 'gallery',
}: {
  shirt: ShirtSummary;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: (checked: boolean) => void;
  onFavorite?: (shirt: ShirtSummary) => void;
  onEdit?: (shirt: ShirtSummary) => void;
  onDuplicate?: (shirt: ShirtSummary) => void;
  onMove?: (shirt: ShirtSummary) => void;
  onDelete?: (shirt: ShirtSummary) => void;
  onRestore?: (shirt: ShirtSummary) => void;
  deleteLabel?: string;
  eager?: boolean;
  view?: 'gallery' | 'compact';
}) {
  const sizeLabel =
    shirt.size === 'custom' ? shirt.sizeCustom || SIZE_LABELS.custom : shirt.size ? SIZE_LABELS[shirt.size] : null;
  const menuItems = [
    ...(onEdit
      ? [{ label: t('common.edit'), icon: <Pencil className="h-3.5 w-3.5" />, onSelect: () => onEdit(shirt) }]
      : []),
    ...(onDuplicate
      ? [{ label: t('common.duplicate'), icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => onDuplicate(shirt) }]
      : []),
    ...(onMove
      ? [{ label: t('common.move'), icon: <MapPin className="h-3.5 w-3.5" />, onSelect: () => onMove(shirt) }]
      : []),
    ...(onRestore
      ? [{ label: t('common.restore'), icon: <RotateCcw className="h-3.5 w-3.5" />, onSelect: () => onRestore(shirt) }]
      : []),
    ...(onDelete
      ? [
          {
            label: deleteLabel ?? t('detail.delete'),
            icon: <Trash2 className="h-3.5 w-3.5" />,
            onSelect: () => onDelete(shirt),
            danger: true,
          },
        ]
      : []),
  ];
  const linkTarget = shirt.deletedAt ? `/cestino/${shirt.id}` : `/collezione/${shirt.id}`;

  if (view === 'compact') {
    return (
      <div
        className={cn(
          'group flex items-center gap-3 rounded-xl border border-line bg-card p-2.5 transition hover:border-accent/25 hover:shadow-soft',
          selected && 'border-accent/50 bg-accent-soft/20',
        )}
      >
        {selectable ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={(event) => onSelect?.(event.target.checked)}
            aria-label={t('collection.selectItem', { code: shirt.code })}
            className="h-4 w-4 shrink-0 rounded border-line accent-[rgb(var(--c-accent))]"
          />
        ) : null}
        <Link to={linkTarget} className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg">
          <SmartImage
            src={shirt.primaryPhoto?.thumbUrl}
            alt={shirt.team ?? shirt.code}
            className="h-full w-full"
            eager={eager}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link to={linkTarget} className="truncate text-sm font-semibold text-ink hover:text-accent">
              {scoreTeam(shirt.team)}
            </Link>
            {shirt.favorite ? <Star className="h-3 w-3 shrink-0 fill-warning text-warning" /> : null}
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {[
              shirt.season,
              shirt.kitType ? KIT_TYPE_LABELS[shirt.kitType] : null,
              shirt.playerName,
              shirt.number ? `#${shirt.number}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
          <p className="mt-1 flex items-center gap-2 truncate text-[10px] text-muted">
            <span className="font-mono text-ink/60">{shirt.code}</span>
            {sizeLabel ? <span>· {sizeLabel}</span> : null}
            {shirt.location ? (
              <span className="inline-flex items-center gap-0.5 truncate">
                · <MapPin className="h-2.5 w-2.5" /> {shirt.location.name}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Badge tone={statusTone(shirt.status)}>{STATUS_LABELS[shirt.status]}</Badge>
          <button
            type="button"
            onClick={() => onFavorite?.(shirt)}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-line/40 hover:text-warning',
              shirt.favorite && 'text-warning',
            )}
            aria-label={shirt.favorite ? t('collection.favoriteRemoved') : t('collection.favoriteAdded')}
          >
            <Star className={cn('h-4 w-4', shirt.favorite && 'fill-warning')} />
          </button>
          {menuItems.length > 0 ? <ActionMenu items={menuItems} /> : null}
        </div>
      </div>
    );
  }

  return (
    <article
      className={cn(
        'group relative rounded-2xl border border-line bg-card shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift',
        selected && 'border-accent/60 ring-2 ring-accent/20',
      )}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-t-2xl bg-line/30">
        <Link
          to={linkTarget}
          className="absolute inset-0 block"
          aria-label={`${shirt.code} — ${scoreTeam(shirt.team)}`}
        >
          <SmartImage
            src={shirt.primaryPhoto?.thumbUrl}
            alt={`${scoreTeam(shirt.team)} ${shirt.season ?? ''} ${shirt.code}`}
            className="h-full w-full"
            imgClassName="transition duration-500 group-hover:scale-[1.03]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1536px) 25vw, 20vw"
            eager={eager}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/10 to-transparent opacity-70" />
        </Link>
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span className="rounded-lg bg-black/45 px-1.5 py-1 font-mono text-[10px] font-medium text-white backdrop-blur-sm">
            {shirt.code}
          </span>
          {shirt.status !== 'in_collection' ? (
            <span className="rounded-lg bg-black/45 px-1.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
              {STATUS_LABELS[shirt.status]}
            </span>
          ) : null}
        </div>
        {sizeLabel ? (
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-lg bg-white/90 px-1.5 py-1 text-[10px] font-bold text-[#16221b] shadow-sm backdrop-blur">
            {sizeLabel}
          </span>
        ) : null}
        {shirt.photoCount > 1 ? (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-black/40 px-1.5 py-1 text-[10px] font-medium text-white/90 backdrop-blur-sm">
            {shirt.photoCount} foto
          </span>
        ) : null}
      </div>

      <div className="absolute right-2 top-2 z-10 flex flex-col items-end gap-1">
        {selectable ? (
          <label className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-black/35 backdrop-blur-sm">
            <input
              type="checkbox"
              checked={selected}
              onChange={(event) => onSelect?.(event.target.checked)}
              aria-label={t('collection.selectItem', { code: shirt.code })}
              className="h-4 w-4 rounded border-white/50 accent-[rgb(var(--c-accent))]"
            />
          </label>
        ) : null}
        <button
          type="button"
          onClick={() => onFavorite?.(shirt)}
          aria-label={shirt.favorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-lg bg-black/35 text-white/80 backdrop-blur-sm transition hover:bg-black/50 hover:text-white',
            shirt.favorite && 'text-amber-300',
          )}
        >
          <Star className={cn('h-4 w-4', shirt.favorite && 'fill-amber-300 text-amber-300')} />
        </button>
        {menuItems.length > 0 ? (
          <div className="rounded-lg bg-black/35 p-0.5 backdrop-blur-sm [&>button]:text-white/85 [&>button:hover]:bg-white/15">
            <ActionMenu items={menuItems} trigger={<MoreHorizontal className="h-4 w-4" />} />
          </div>
        ) : null}
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={linkTarget}
              className="block truncate font-display text-[14px] font-semibold tracking-tight text-ink hover:text-accent"
            >
              {scoreTeam(shirt.team)}
            </Link>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {[shirt.season, shirt.kitType ? KIT_TYPE_LABELS[shirt.kitType] : null].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
          {shirt.playerName || shirt.number ? (
            <span className="shrink-0 rounded-md bg-surface px-1.5 py-1 text-[10px] font-semibold text-ink/80">
              {[shirt.playerName, shirt.number ? `#${shirt.number}` : null].filter(Boolean).join(' ')}
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex min-h-[18px] flex-wrap items-center gap-1.5">
          {shirt.location ? (
            <span className="inline-flex max-w-full items-center gap-1 truncate text-[10px] text-muted">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{shirt.location.name}</span>
            </span>
          ) : (
            <span className="text-[10px] text-muted/70">{t('collection.locationMissing')}</span>
          )}
          {shirt.purchasePriceCents !== null ? (
            <span className="ml-auto shrink-0 text-[10px] tabular-nums text-muted">
              {formatMoney(shirt.purchasePriceCents)}
            </span>
          ) : null}
        </div>
        {shirt.tags.length > 0 ? (
          <div className="mt-2 flex gap-1 overflow-hidden">
            {shirt.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="truncate rounded bg-surface px-1.5 py-0.5 text-[9px] text-muted">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
