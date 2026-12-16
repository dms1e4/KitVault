import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, History, Pencil, Plus, Printer, QrCode, Trash2, Users } from 'lucide-react';
import type { LocationDto } from '@kitvault/shared';
import { LOCATION_TYPE_LABELS } from '@kitvault/shared';
import { useDocumentTitle, useLocation, useShirts } from '@/lib/queries';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DetailSkeleton, ErrorState } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { ConfirmDialog } from '@/components/ui/Modal';
import { LocationFormModal } from '@/components/locations/LocationFormModal';
import { ShirtCard } from '@/components/shirts/ShirtCard';
import { Breadcrumb } from '@/components/layout/AppShell';
import { cn, formatDateTime, formatNumber, formatPercent } from '@/lib/utils';
import { t } from '@/i18n/it';

function PhotoBlock({ location, onChanged }: { location: LocationDto; onChanged: () => void }) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api(`/locations/${location.id}/photo`, { method: 'POST', formData });
      await onChanged();
      toast.success('Fotografia aggiornata.');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async () => {
    try {
      await api(`/locations/${location.id}/photo`, { method: 'DELETE' });
      await onChanged();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-[#0d3d2b] to-[#1d5a42]">
      {location.photoUrl ? (
        <img src={location.photoUrl} alt={location.name} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-white/70">
          <span
            className="absolute inset-0 opacity-10"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
          <Camera className="relative h-6 w-6" />
          <p className="relative text-xs">Nessuna foto della posizione</p>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-2 pt-8">
        <Button
          size="xs"
          variant="ghost"
          className="text-white hover:bg-white/15"
          onClick={() => input.current?.click()}
          loading={uploading}
        >
          <Camera className="h-3.5 w-3.5" /> {location.photoUrl ? 'Cambia' : t('locations.uploadPhoto')}
        </Button>
        {location.photoUrl ? (
          <Button size="xs" variant="ghost" className="text-red-200 hover:bg-red-500/20" onClick={() => void remove()}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </div>
    </div>
  );
}

export default function LocationDetailPage() {
  const params = useParams();
  const id = params.id;
  const location = useLocation(id);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [childOpen, setChildOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);

  const shirts = useShirts({ locationId: id, page, pageSize: 24, sort: 'updated_at', dir: 'desc' }, Boolean(id));

  useDocumentTitle(location.data?.location.name ?? t('locations.title'));

  const qr = useQuery({
    queryKey: ['qr-target-location', id],
    queryFn: () => api<{ url: string; code: string }>(`/qr/targets/location/${id}`),
    enabled: Boolean(id) && Boolean(location.data),
    staleTime: 5 * 60_000,
  });

  if (location.isLoading) return <DetailSkeleton />;
  if (location.isError || !location.data) {
    return <ErrorState message={(location.error as Error | null)?.message} onRetry={() => void location.refetch()} />;
  }

  const data = location.data.location;
  const history = location.data.history;
  const flat = queryClient.getQueryData<{ flat: LocationDto[] }>(['locations'])?.flat ?? [];
  const ancestors: LocationDto[] = [];
  let parentId = data.parentId;
  const seen = new Set<number>();
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = flat.find((item) => item.id === parentId);
    if (!parent) break;
    ancestors.unshift(parent);
    parentId = parent.parentId;
  }

  const invalidate = async () => {
    await queryClient.invalidateQueries();
    setPhotoVersion((value) => value + 1);
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await api(`/locations/${data.id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries();
      toast.success(t('locations.deleted'));
      navigate('/posizioni');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <Breadcrumb
        items={[
          { label: t('locations.title'), to: '/posizioni' },
          ...ancestors.map((item) => ({ label: item.name, to: `/posizioni/${item.id}` })),
          { label: data.name },
        ]}
      />

      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-ink px-2 py-1 font-mono text-[10px] font-medium text-canvas dark:bg-accent dark:text-accent-ink">
              {data.code}
            </span>
            <Badge>{LOCATION_TYPE_LABELS[data.type]}</Badge>
            {data.occupancy !== null ? (
              <Badge tone={data.occupancy > 100 ? 'danger' : data.occupancy > 85 ? 'warning' : 'accent'}>
                {formatPercent(data.occupancy)} occupata
              </Badge>
            ) : null}
          </div>
          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[38px]">
            {data.name}
          </h1>
          <p className="mt-1 text-xs text-muted">{data.path}</p>
          {data.description ? <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{data.description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/stampa-etichette?type=locations&ids=${data.id}`)}
            icon={<Printer className="h-3.5 w-3.5" />}
          >
            {t('locations.printLabel')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setChildOpen(true)}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            {t('locations.addChild')}
          </Button>
          <Button size="sm" onClick={() => setEditOpen(true)} icon={<Pencil className="h-3.5 w-3.5" />}>
            {t('common.edit')}
          </Button>
          <IconButton
            label={t('locations.deleteTitle')}
            variant="ghost"
            className="text-muted hover:text-danger"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <PhotoBlock location={data} onChanged={() => void invalidate()} />
            <div className="card grid grid-cols-2 gap-4 p-5">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Dirette</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">
                  {formatNumber(data.directShirtCount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Totali</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">{formatNumber(data.shirtCount)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Capienza</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">
                  {data.capacity ? formatNumber(data.capacity) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Occupazione</p>
                <p
                  className={cn(
                    'mt-1 font-display text-2xl font-semibold',
                    data.occupancy !== null && data.occupancy > 100 ? 'text-danger' : 'text-ink',
                  )}
                >
                  {data.occupancy !== null ? formatPercent(data.occupancy) : '—'}
                </p>
              </div>
              <div className="col-span-2">
                <div className="h-2 overflow-hidden rounded-full bg-line/60">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(Math.max(data.occupancy ?? 0, 1.5), 100)}%`,
                      backgroundColor:
                        data.occupancy !== null && data.occupancy > 100
                          ? 'rgb(var(--c-danger))'
                          : data.occupancy !== null && data.occupancy > 85
                            ? 'rgb(var(--c-warning))'
                            : 'rgb(var(--c-accent))',
                    }}
                  />
                </div>
                <p className="mt-2 text-[10px] text-muted">
                  {data.capacity ? t('locations.includingChildren') : t('locations.capacityMissing')}
                </p>
              </div>
              <div className="col-span-2 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => navigate(`/collezione?locationId=${data.id}`)}
                >
                  {t('locations.openCollection')}
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => navigate(`/collezione?locationId=${data.id}`)}
                  icon={<Users className="h-3.5 w-3.5" />}
                >
                  {t('common.viewAll')}
                </Button>
              </div>
            </div>
          </div>

          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="section-title">{t('locations.children')}</h2>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setChildOpen(true)}
                icon={<Plus className="h-3 w-3" />}
              >
                {t('common.add')}
              </Button>
            </div>
            {data.children.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs text-muted">
                {t('locations.noChildren')}
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.children.map((child) => (
                  <Link
                    key={child.id}
                    to={`/posizioni/${child.id}`}
                    className="rounded-xl border border-line bg-surface/60 p-3 transition hover:border-accent/30 hover:bg-surface"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-ink">{child.name}</span>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted">
                        {child.shirtCount}
                        {child.capacity ? ` / ${child.capacity}` : ''}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/60">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${Math.min(Math.max(child.occupancy ?? 0, 1.5), 100)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[9px] text-muted">{child.code}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="section-title">{t('locations.shirtsInside')}</h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  {t('locations.includingChildren')} · {formatNumber(shirts.data?.total ?? data.shirtCount)}
                </p>
              </div>
              <Link to={`/collezione?locationId=${data.id}`} className="text-[11px] font-medium text-accent">
                {t('common.viewAll')}
              </Link>
            </div>
            {shirts.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="skeleton h-20 rounded-xl" />
                ))}
              </div>
            ) : (shirts.data?.items.length ?? 0) === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">
                {t('locations.noShirts')}
              </div>
            ) : (
              <div className="space-y-2">
                {shirts.data?.items.map((shirt) => (
                  <ShirtCard
                    key={shirt.id}
                    shirt={shirt}
                    view="compact"
                    onEdit={(item) => navigate(`/modifica/${item.id}`)}
                  />
                ))}
              </div>
            )}
            {shirts.data && shirts.data.totalPages > 1 ? (
              <Pagination page={page} totalPages={shirts.data.totalPages} onChange={setPage} className="mt-4" />
            ) : null}
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-5" key={photoVersion}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 section-title">
                <History className="h-4 w-4 text-accent" /> {t('locations.history')}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryOpen((value) => !value)}
                className="text-[10px] text-muted hover:text-ink"
              >
                {historyOpen ? t('common.showLess') : t('common.showMore')}
              </button>
            </div>
            {historyOpen ? (
              history.items.length === 0 ? (
                <p className="text-xs text-muted">{t('locations.noHistory')}</p>
              ) : (
                <ol className="space-y-3">
                  {history.items.slice(0, 10).map((item) => (
                    <li key={item.id} className="flex gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-ink">
                          {item.shirtCode}: {item.fromLabel ?? '—'} → {item.toLabel ?? '—'}
                        </p>
                        <p className="text-[10px] text-muted">{formatDateTime(item.movedAt)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )
            ) : null}
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 section-title">
              <QrCode className="h-4 w-4 text-accent" /> {t('locations.qr')}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Scansiona il QR per aprire questa posizione e vedere le magliette contenute.
            </p>
            {qr.data ? (
              <div className="mt-3 flex flex-col items-center rounded-xl border border-line bg-white p-3">
                <img
                  src={`/api/qr.svg?text=${encodeURIComponent(qr.data.url)}&size=200`}
                  alt={`QR ${data.code}`}
                  className="h-36 w-36"
                  width={144}
                  height={144}
                />
                <p className="mt-2 font-mono text-[11px] text-neutral-700">{data.code}</p>
                <p className="mt-1 max-w-full truncate text-[9px] text-neutral-500">{qr.data.url}</p>
              </div>
            ) : (
              <div className="mt-3 skeleton h-40 rounded-xl" />
            )}
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 w-full"
              onClick={() => navigate(`/stampa-etichette?type=locations&ids=${data.id}`)}
              icon={<Printer className="h-3.5 w-3.5" />}
            >
              {t('locations.printLabel')}
            </Button>
          </section>

          <div className="rounded-2xl border border-line bg-card p-4 text-[11px] leading-5 text-muted">
            <p className="font-medium text-ink">Suggerimento</p>
            <p className="mt-1">
              Per spostare più magliette, apri la collezione filtrata per questa posizione, selezionale e usa “Sposta in
              posizione”.
            </p>
            <Link
              to={`/collezione?locationId=${data.id}`}
              className="mt-2 inline-flex items-center gap-1 font-medium text-accent"
            >
              <ArrowLeft className="h-3 w-3 rotate-180" /> {t('nav.collection')}
            </Link>
          </div>
        </div>
      </div>

      <LocationFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        flat={flat}
        editing={data}
        onSaved={() => void invalidate()}
      />
      <LocationFormModal
        open={childOpen}
        onClose={() => setChildOpen(false)}
        flat={flat}
        defaultParentId={data.id}
        onSaved={() => void invalidate()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void doDelete()}
        title={t('locations.deleteTitle')}
        description={t('locations.deleteText')}
        confirmLabel={t('common.delete')}
        danger
        loading={deleting}
      />
    </div>
  );
}
