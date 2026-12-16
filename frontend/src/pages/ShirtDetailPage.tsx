import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Camera,
  Copy,
  History,
  MapPin,
  Pencil,
  Printer,
  QrCode,
  RotateCcw,
  Ruler,
  ShieldAlert,
  Shirt,
  Star,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { ShirtDetail } from '@kitvault/shared';
import {
  AUTHENTICITY_LABELS,
  CATEGORY_LABELS,
  CONDITION_LABELS,
  KIT_TYPE_LABELS,
  MODEL_FIT_LABELS,
  PERSONAL_FIT_LABELS,
  SIZE_LABELS,
  STATUS_LABELS,
  USAGE_LABELS,
  VERSION_LABELS,
} from '@kitvault/shared';
import { useDocumentTitle, useSettings, useShirt, useShirtDuplicates, useShirtHistory } from '@/lib/queries';
import { api } from '@/lib/api';
import { cn, formatDate, formatDateTime, formatMeasure, formatMoneyOrMissing, scoreTeam } from '@/lib/utils';
import { t } from '@/i18n/it';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, authenticityTone, statusTone } from '@/components/ui/Badge';
import { DetailSkeleton, ErrorState } from '@/components/ui/Feedback';
import { SmartImage } from '@/components/ui/SmartImage';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { PhotoLightbox, PhotoManager } from '@/components/shirts/PhotoManager';
import { MoveShirtDialog } from '@/components/shirts/MoveShirtDialog';
import { Breadcrumb } from '@/components/layout/AppShell';

function InfoRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="shrink-0 text-[11px] text-muted">{label}</dt>
      <dd className={cn('min-w-0 text-right text-[12px] font-medium text-ink', mono && 'font-mono text-[11px]')}>
        {value}
      </dd>
    </div>
  );
}

function Panel({
  title,
  icon,
  children,
  action,
  className,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('card p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 section-title">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function ShirtDetailPage({ trash = false }: { trash?: boolean }) {
  const params = useParams();
  const id = params.id;
  const shirt = useShirt(id);
  const duplicates = useShirtDuplicates(id);
  const history = useShirtHistory(id);
  const settings = useSettings();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [photoIndex, setPhotoIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useDocumentTitle(shirt.data ? `${shirt.data.code} · ${shirt.data.team ?? 'Maglietta'}` : 'Maglietta');

  useEffect(() => {
    setPhotoIndex(0);
  }, [id]);

  const qr = useQuery({
    queryKey: ['qr-target', id],
    queryFn: () => api<{ url: string; code: string }>(`/qr/targets/shirt/${id}`),
    enabled: Boolean(id) && Boolean(shirt.data) && !shirt.data?.deletedAt,
    staleTime: 5 * 60_000,
  });

  if (shirt.isLoading) return <DetailSkeleton />;
  if (shirt.isError || !shirt.data) {
    return <ErrorState message={(shirt.error as Error | null)?.message} onRetry={() => void shirt.refetch()} />;
  }

  const data = shirt.data;
  const deleted = Boolean(data.deletedAt);
  const readOnly = deleted;
  const photos = data.photos;
  const activePhoto = photos[Math.min(photoIndex, photos.length - 1)] ?? data.primaryPhoto ?? null;
  const sizeLabel =
    data.size === 'custom' ? data.sizeCustom || SIZE_LABELS.custom : data.size ? SIZE_LABELS[data.size] : null;
  const maxUpload = settings.data?.settings.maxUploadMb ?? 25;

  const invalidate = async () => {
    await queryClient.invalidateQueries();
  };

  const toggleFavorite = async () => {
    try {
      await api(`/shirts/${data.id}/favorite`, { method: 'POST', body: { favorite: !data.favorite } });
      await invalidate();
      toast.success(data.favorite ? t('collection.favoriteRemoved') : t('collection.favoriteAdded'));
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const duplicate = async () => {
    try {
      const copy = await api<ShirtDetail>(`/shirts/${data.id}/duplicate`, { method: 'POST' });
      await invalidate();
      toast.success(t('collection.duplicatedSuccess'));
      navigate(`/collezione/${copy.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const doTrash = async () => {
    setBusy(true);
    try {
      await api(`/shirts/${data.id}`, { method: 'DELETE' });
      await invalidate();
      toast.success(t('collection.trashSuccess'));
      navigate('/collezione');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await api(`/shirts/${data.id}/permanent`, { method: 'DELETE' });
      await invalidate();
      toast.success(t('collection.deletedSuccess'));
      navigate('/cestino');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    try {
      await api(`/shirts/${data.id}/restore`, { method: 'POST' });
      await invalidate();
      toast.success(t('collection.restoreSuccess'));
      navigate(`/collezione/${data.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const menuItems = deleted
    ? [
        { label: t('common.restore'), icon: <RotateCcw className="h-3.5 w-3.5" />, onSelect: () => void restore() },
        {
          label: t('detail.permanentDelete'),
          icon: <Trash2 className="h-3.5 w-3.5" />,
          onSelect: () => setDeleteOpen(true),
          danger: true,
        },
      ]
    : [
        { label: t('common.duplicate'), icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void duplicate() },
        { label: t('common.move'), icon: <MapPin className="h-3.5 w-3.5" />, onSelect: () => setMoveOpen(true) },
        {
          label: t('detail.printLabel'),
          icon: <Printer className="h-3.5 w-3.5" />,
          onSelect: () => navigate(`/stampa-etichette?type=shirts&ids=${data.id}`),
        },
        {
          label: t('detail.delete'),
          icon: <Trash2 className="h-3.5 w-3.5" />,
          onSelect: () => setTrashOpen(true),
          danger: true,
        },
      ];

  return (
    <div className="animate-fade-in">
      <Breadcrumb
        items={[
          { label: deleted ? t('nav.trash') : t('nav.collection'), to: deleted ? '/cestino' : '/collezione' },
          { label: data.code },
        ]}
      />

      {deleted ? (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-warning/25 bg-warning/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-sm font-semibold text-ink">Questa maglietta è nel cestino</p>
              <p className="mt-0.5 text-xs text-muted">
                Eliminata il {formatDateTime(data.deletedAt)}. Ripristinala per modificarla o caricare foto.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void restore()}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              {t('common.restore')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setDeleteOpen(true)}
              icon={<Trash2 className="h-3.5 w-3.5" />}
            >
              {t('detail.permanentDelete')}
            </Button>
          </div>
        </div>
      ) : data.status === 'sold' || data.status === 'gifted' ? (
        <div className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 text-xs text-muted">
          {t('detail.archivedNote', { status: STATUS_LABELS[data.status] })}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-ink px-2 py-1 font-mono text-[10px] font-medium text-canvas dark:bg-accent dark:text-accent-ink">
              {data.code}
            </span>
            <Badge tone={statusTone(data.status)} dot>
              {STATUS_LABELS[data.status]}
            </Badge>
            <Badge tone={authenticityTone(data.authenticity)}>
              {data.authenticity ? AUTHENTICITY_LABELS[data.authenticity] : 'Autenticità non indicata'}
            </Badge>
            {data.favorite ? (
              <Badge tone="warning">
                <Star className="h-2.5 w-2.5 fill-current" /> Preferita
              </Badge>
            ) : null}
          </div>
          <h1 className="font-display text-[30px] font-semibold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[40px]">
            {scoreTeam(data.team)}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {[data.season, data.kitType ? KIT_TYPE_LABELS[data.kitType] : null, data.brand, sizeLabel]
              .filter(Boolean)
              .join(' · ') || 'Dettagli non indicati'}
          </p>
          {data.playerName ? (
            <p className="mt-2 font-display text-lg font-medium text-ink/80">
              {data.playerName}
              {data.number ? <span className="ml-2 text-accent">#{data.number}</span> : null}
            </p>
          ) : data.number ? (
            <p className="mt-2 font-display text-lg font-medium text-accent">#{data.number}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {!deleted ? (
            <IconButton
              label={data.favorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
              variant="secondary"
              onClick={() => void toggleFavorite()}
              className={cn(data.favorite && 'text-warning')}
            >
              <Star className={cn('h-4 w-4', data.favorite && 'fill-warning')} />
            </IconButton>
          ) : null}
          {!deleted ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/modifica/${data.id}`)}
              icon={<Pencil className="h-3.5 w-3.5" />}
            >
              {t('detail.edit')}
            </Button>
          ) : null}
          <ActionMenu items={menuItems} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            {activePhoto ? (
              <>
                <button
                  type="button"
                  className="block w-full"
                  onClick={() => setLightbox(true)}
                  aria-label={t('photos.viewFull')}
                >
                  <div className="relative aspect-[4/5] max-h-[720px] w-full bg-line/30">
                    <SmartImage
                      src={activePhoto.displayUrl}
                      alt={`${scoreTeam(data.team)} ${data.season ?? ''}`}
                      className="h-full w-full"
                      imgClassName="object-contain"
                      eager
                    />
                    <span className="absolute bottom-3 right-3 rounded-lg bg-black/45 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
                      {photoIndex + 1} / {photos.length}
                    </span>
                  </div>
                </button>
                {photos.length > 1 ? (
                  <div className="flex gap-2 overflow-x-auto p-3 hide-scrollbar">
                    {photos.map((photo, index) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setPhotoIndex(index)}
                        className={cn(
                          'h-16 w-13 shrink-0 overflow-hidden rounded-lg border-2 transition',
                          index === photoIndex ? 'border-accent' : 'border-transparent opacity-70 hover:opacity-100',
                        )}
                        style={{ width: 52 }}
                        aria-label={`Foto ${index + 1}`}
                      >
                        <SmartImage src={photo.thumbUrl} alt="" className="h-full w-full" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex aspect-[4/5] max-h-[620px] flex-col items-center justify-center bg-gradient-to-br from-line/40 to-surface p-8 text-center">
                <Shirt className="h-10 w-10 text-muted/30" />
                <p className="mt-3 font-display text-lg font-medium text-ink">{t('detail.noPhotos')}</p>
                {!deleted ? (
                  <p className="mt-1 max-w-xs text-xs leading-5 text-muted">{t('detail.noPhotosText')}</p>
                ) : null}
                {!deleted ? (
                  <Button
                    className="mt-4"
                    size="sm"
                    variant="secondary"
                    onClick={() => document.getElementById('photos-section')?.scrollIntoView({ behavior: 'smooth' })}
                    icon={<Camera className="h-3.5 w-3.5" />}
                  >
                    {t('photos.upload')}
                  </Button>
                ) : null}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted">{t('form.purchasePrice')}</p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                {formatMoneyOrMissing(data.purchasePriceCents)}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted">{t('form.estimatedValue')}</p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                {formatMoneyOrMissing(data.estimatedValueCents)}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <Panel title={t('detail.sportInfo')} icon={<Shirt className="h-4 w-4" />}>
            <dl className="divide-y divide-line/60">
              <InfoRow label={t('filter.category')} value={data.category ? CATEGORY_LABELS[data.category] : '—'} />
              <InfoRow label={t('filter.country')} value={data.country ?? '—'} />
              <InfoRow label={t('filter.league')} value={data.league ?? '—'} />
              <InfoRow label={t('filter.season')} value={data.season ?? '—'} />
              <InfoRow label={t('filter.kitType')} value={data.kitType ? KIT_TYPE_LABELS[data.kitType] : '—'} />
              <InfoRow label={t('filter.brand')} value={data.brand ?? '—'} />
              <InfoRow label={t('form.playerName')} value={data.playerName ?? '—'} />
              <InfoRow label={t('form.number')} value={data.number ?? '—'} />
              <InfoRow label={t('form.sponsor')} value={data.sponsor ?? '—'} />
              <InfoRow label={t('form.productCode')} value={data.productCode ?? '—'} mono />
              {data.patches.length > 0 ? (
                <div className="py-2">
                  <dt className="mb-1.5 text-[11px] text-muted">{t('form.patches')}</dt>
                  <dd className="flex flex-wrap gap-1">
                    {data.patches.map((patch) => (
                      <Badge key={patch} tone="neutral">
                        {patch}
                      </Badge>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          <Panel title={t('detail.auth')} icon={<BadgeCheck className="h-4 w-4" />}>
            <dl className="divide-y divide-line/60">
              <InfoRow
                label={t('form.authenticity')}
                value={data.authenticity ? AUTHENTICITY_LABELS[data.authenticity] : '—'}
              />
              <InfoRow label={t('form.version')} value={data.version ? VERSION_LABELS[data.version] : '—'} />
              <InfoRow label={t('form.condition')} value={data.condition ? CONDITION_LABELS[data.condition] : '—'} />
              <InfoRow
                label={t('form.tagsPresent')}
                value={data.tagsPresent === null ? '—' : data.tagsPresent ? 'Sì' : 'No'}
              />
              <InfoRow
                label={t('form.customized')}
                value={data.customized === null ? '—' : data.customized ? 'Sì' : 'No'}
              />
            </dl>
            <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-[10px] leading-4 text-muted">
              {t('form.authenticityNote')}
            </p>
          </Panel>

          <Panel title={t('detail.fit')} icon={<Ruler className="h-4 w-4" />}>
            <dl className="divide-y divide-line/60">
              <InfoRow label={t('filter.size')} value={sizeLabel ?? '—'} />
              <InfoRow label={t('filter.modelFit')} value={data.modelFit ? MODEL_FIT_LABELS[data.modelFit] : '—'} />
              <InfoRow
                label={t('filter.personalFit')}
                value={data.personalFit ? PERSONAL_FIT_LABELS[data.personalFit] : '—'}
              />
              <InfoRow label={t('form.chestWidth')} value={formatMeasure(data.chestWidthCm)} />
              <InfoRow label={t('form.length')} value={formatMeasure(data.lengthCm)} />
            </dl>
          </Panel>

          <Panel title={t('detail.economics')} icon={<Wallet className="h-4 w-4" />}>
            <dl className="divide-y divide-line/60">
              <InfoRow label={t('form.purchasePrice')} value={formatMoneyOrMissing(data.purchasePriceCents)} />
              <InfoRow label={t('form.estimatedValue')} value={formatMoneyOrMissing(data.estimatedValueCents)} />
              <InfoRow label={t('form.purchaseDate')} value={formatDate(data.purchaseDate)} />
              <InfoRow label={t('form.source')} value={data.source ?? '—'} />
              <InfoRow label={t('form.usage')} value={data.usage ? USAGE_LABELS[data.usage] : '—'} />
            </dl>
          </Panel>

          <Panel title={t('detail.organization')} icon={<MapPin className="h-4 w-4" />}>
            {data.location ? (
              <Link
                to={`/posizioni/${data.location.id}`}
                className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition hover:border-accent/30"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <MapPin className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{data.location.name}</p>
                  <p className="truncate text-[10px] text-muted">{data.location.path}</p>
                </div>
              </Link>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-xs font-medium text-ink">{t('detail.noLocation')}</p>
                <p className="mt-1 text-[10px] leading-4 text-muted">{t('detail.noLocationText')}</p>
              </div>
            )}
            {!deleted ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-2 w-full"
                onClick={() => setMoveOpen(true)}
                icon={<MapPin className="h-3.5 w-3.5" />}
              >
                {data.location ? t('common.move') : t('detail.assignLocation')}
              </Button>
            ) : null}
            <dl className="mt-3 divide-y divide-line/60">
              <InfoRow label={t('form.status')} value={STATUS_LABELS[data.status]} />
              <InfoRow label={t('detail.addedLabel')} value={formatDate(data.createdAt)} />
              <InfoRow label={t('detail.updatedLabel')} value={formatDate(data.updatedAt)} />
            </dl>
          </Panel>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Panel title={t('detail.qr')} icon={<QrCode className="h-4 w-4" />}>
          <p className="text-xs leading-5 text-muted">{t('detail.qrText')}</p>
          {qr.data ? (
            <div className="mt-3 flex flex-col items-center rounded-xl border border-line bg-white p-3">
              <img
                src={`/api/qr.svg?text=${encodeURIComponent(qr.data.url)}&size=220`}
                alt={`QR ${data.code}`}
                width={160}
                height={160}
                className="h-40 w-40"
              />
              <p className="mt-2 font-mono text-[11px] text-neutral-700">{data.code}</p>
              <p className="mt-1 max-w-full truncate text-[9px] text-neutral-500">{qr.data.url}</p>
            </div>
          ) : (
            <div className="mt-3 skeleton h-44 w-full rounded-xl" />
          )}
          <Button
            variant="secondary"
            size="sm"
            className="mt-3 w-full"
            onClick={() => navigate(`/stampa-etichette?type=shirts&ids=${data.id}`)}
            icon={<Printer className="h-3.5 w-3.5" />}
          >
            {t('detail.printLabel')}
          </Button>
        </Panel>

        <Panel title={t('detail.history')} icon={<History className="h-4 w-4" />}>
          {history.isLoading ? (
            <div className="space-y-2">
              <div className="skeleton h-10" />
              <div className="skeleton h-10" />
            </div>
          ) : (history.data?.items.length ?? 0) === 0 ? (
            <p className="py-4 text-xs text-muted">{t('detail.noHistory')}</p>
          ) : (
            <ol className="space-y-3">
              {history.data?.items.slice(0, 8).map((item) => (
                <li key={item.id} className="flex gap-2.5">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-ink">
                      {item.fromLabel ?? 'Nessuna posizione'} → {item.toLabel ?? 'Nessuna posizione'}
                    </p>
                    <p className="text-[10px] text-muted">
                      {formatDateTime(item.movedAt)}
                      {item.note ? ` · ${item.note}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title={t('detail.notes')} icon={<Tag className="h-4 w-4" />}>
          {data.tags.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1">
              {data.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
          ) : (
            <p className="mb-3 text-[11px] text-muted">{t('detail.noTags')}</p>
          )}
          {data.notes ? (
            <p className="prose-note">{data.notes}</p>
          ) : (
            <p className="text-xs text-muted">Nessuna nota.</p>
          )}
        </Panel>
      </div>

      {(duplicates.data?.duplicates.length ?? 0) > 0 ? (
        <div className="mt-4 rounded-2xl border border-warning/25 bg-warning/5 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ShieldAlert className="h-4 w-4 text-warning" />
            {t('detail.duplicatesTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted">{t('detail.duplicatesText')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {duplicates.data?.duplicates.map((duplicate) => (
              <Link
                key={duplicate.shirt.id}
                to={`/collezione/${duplicate.shirt.id}`}
                className="flex items-center gap-2 rounded-xl border border-line bg-card p-2 hover:border-accent/30"
              >
                <SmartImage
                  src={duplicate.shirt.primaryPhoto?.thumbUrl}
                  alt=""
                  className="h-11 w-9 shrink-0 rounded-md"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink">
                    {duplicate.shirt.code} · {scoreTeam(duplicate.shirt.team)}
                  </p>
                  <p className="truncate text-[10px] text-muted">{duplicate.reasons.join(' · ')}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <section id="photos-section" className="card mt-5 p-5">
        <PhotoManager shirt={data} readOnly={readOnly} maxUploadMb={maxUpload} />
      </section>

      <div className="mt-5 flex justify-center">
        <Link
          to={deleted ? '/cestino' : '/collezione'}
          className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {deleted ? t('nav.trash') : t('nav.collection')}
        </Link>
      </div>

      {lightbox && activePhoto ? (
        <PhotoLightbox photos={photos} initialIndex={photoIndex} onClose={() => setLightbox(false)} />
      ) : null}

      <MoveShirtDialog
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        shirtIds={[data.id]}
        currentLocationId={data.location?.id ?? null}
        onMoved={() => {
          setMoveOpen(false);
          void invalidate();
        }}
      />

      <ConfirmDialog
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        onConfirm={() => void doTrash()}
        title={t('detail.delete')}
        description={t('detail.deleteConfirm')}
        confirmLabel={t('detail.delete')}
        danger
        loading={busy}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void doDelete()}
        title={t('detail.permanentDelete')}
        description={t('detail.permanentText')}
        confirmLabel={t('detail.permanentDelete')}
        danger
        loading={busy}
      />

      {trash ? null : <span className="hidden">{t('detail.breadcrumb')}</span>}
    </div>
  );
}
