import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  Box,
  ChevronRight,
  Home,
  Layers,
  MapPin,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { LocationDto, LocationType } from '@kitvault/shared';
import { LOCATION_TYPE_LABELS } from '@kitvault/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { Badge } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/Modal';
import { LocationFormModal } from '@/components/locations/LocationFormModal';
import { useDocumentTitle, useLocations } from '@/lib/queries';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { useQueryClient } from '@tanstack/react-query';
import { formatNumber, formatPercent } from '@/lib/utils';
import { t } from '@/i18n/it';

const ICONS: Record<LocationType, typeof Home> = {
  room: Home,
  wardrobe: Archive,
  shelf: Layers,
  drawer: Archive,
  box: Box,
  other: Package,
};

function occupancyColor(occupancy: number | null): string {
  if (occupancy === null) return 'rgb(var(--c-muted) / 0.4)';
  if (occupancy > 100) return 'rgb(var(--c-danger))';
  if (occupancy > 85) return 'rgb(var(--c-warning))';
  return 'rgb(var(--c-accent))';
}

function OccupancyBar({ location }: { location: LocationDto }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] text-muted">
        <span>
          {formatNumber(location.shirtCount)} {location.shirtCount === 1 ? 'maglietta' : 'magliette'}
          {location.capacity ? ` / ${formatNumber(location.capacity)}` : ''}
        </span>
        <span>{location.occupancy !== null ? formatPercent(location.occupancy) : t('locations.unknownCapacity')}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/60">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${Math.min(Math.max(location.occupancy ?? 0, 1.5), 100)}%`,
            backgroundColor: occupancyColor(location.occupancy),
          }}
        />
      </div>
    </div>
  );
}

function ChildRows({ children }: { children: LocationDto[] }) {
  if (children.length === 0) return null;
  return (
    <div className="mt-3 space-y-1">
      {children.map((child) => {
        const Icon = ICONS[child.type];
        return (
          <Link
            key={child.id}
            to={`/posizioni/${child.id}`}
            className="flex items-center gap-2 rounded-lg border border-line/70 bg-surface/60 px-2.5 py-2 transition hover:border-accent/30 hover:bg-surface"
          >
            <Icon className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">{child.name}</span>
            <span className="shrink-0 text-[10px] tabular-nums text-muted">
              {child.shirtCount}
              {child.capacity ? `/${child.capacity}` : ''}
            </span>
            <ChevronRight className="h-3 w-3 shrink-0 text-muted/60" />
          </Link>
        );
      })}
    </div>
  );
}

function TreeRow({
  location,
  onAddChild,
  onEdit,
  onDelete,
  level = 0,
}: {
  location: LocationDto;
  onAddChild: (location: LocationDto) => void;
  onEdit: (location: LocationDto) => void;
  onDelete: (location: LocationDto) => void;
  level?: number;
}) {
  const Icon = ICONS[location.type];
  return (
    <div>
      <div
        className="group flex items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-2 transition hover:border-accent/25"
        style={{ marginLeft: level * 14 }}
      >
        <Link to={`/posizioni/${location.id}`} className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-ink">{location.name}</span>
            <span className="block truncate font-mono text-[9px] text-muted">{location.code}</span>
          </span>
          <span className="hidden shrink-0 items-center gap-1.5 text-[10px] text-muted sm:flex">
            <span>{location.shirtCount} magl.</span>
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: occupancyColor(location.occupancy) }}
            />
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label={t('locations.addChild')}
            variant="ghost"
            className="h-7 w-7"
            onClick={() => onAddChild(location)}
          >
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
          <ActionMenu
            items={[
              { label: t('common.edit'), icon: <Pencil className="h-3.5 w-3.5" />, onSelect: () => onEdit(location) },
              {
                label: t('locations.addChild'),
                icon: <Plus className="h-3.5 w-3.5" />,
                onSelect: () => onAddChild(location),
              },
              {
                label: t('locations.deleteTitle'),
                icon: <Trash2 className="h-3.5 w-3.5" />,
                onSelect: () => onDelete(location),
                danger: true,
              },
            ]}
          />
        </div>
      </div>
      {location.children.length > 0 ? (
        <div className="mt-1.5 space-y-1.5">
          {location.children.map((child) => (
            <TreeRow
              key={child.id}
              location={child}
              onAddChild={onAddChild}
              onEdit={onEdit}
              onDelete={onDelete}
              level={level + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function LocationsPage() {
  useDocumentTitle(t('locations.title'));
  const locations = useLocations();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'overview' | 'tree'>('overview');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LocationDto | null>(null);
  const [defaultParent, setDefaultParent] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LocationDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (locations.isLoading) return <PageSkeleton />;
  if (locations.isError || !locations.data) {
    return <ErrorState message={(locations.error as Error | null)?.message} onRetry={() => void locations.refetch()} />;
  }

  const { items, flat, unpositioned } = locations.data;
  const capacityTotal = flat.reduce((sum, location) => sum + (location.capacity ?? 0), 0);
  const containedShirts = items.reduce((sum, location) => sum + location.shirtCount, 0);
  const withoutCapacity = flat.filter((location) => !location.capacity).length;

  const openAdd = (parent?: LocationDto) => {
    setEditing(null);
    setDefaultParent(parent?.id ?? null);
    setCreateOpen(true);
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/locations/${deleteTarget.id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries();
      toast.success(t('locations.deleted'));
      setDeleteTarget(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={t('locations.title')}
        subtitle={t('locations.subtitle')}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => navigate('/stampa-etichette?type=locations')}
              icon={<Printer className="h-4 w-4" />}
            >
              {t('nav.labels')}
            </Button>
            <Button onClick={() => openAdd()} icon={<Plus className="h-4 w-4" />}>
              {t('locations.add')}
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted">Posizioni</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">{formatNumber(flat.length)}</p>
          <p className="text-[10px] text-muted">{formatNumber(items.length)} radici</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted">Magliette collocate</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">{formatNumber(containedShirts)}</p>
          <p className="text-[10px] text-muted">{formatNumber(unpositioned)} senza posizione</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted">Capienza configurata</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">{formatNumber(capacityTotal)}</p>
          <p className="text-[10px] text-muted">{withoutCapacity} posizioni senza capienza</p>
        </div>
        <Link
          to="/collezione?hasLocation=0"
          className="card flex flex-col justify-between p-4 transition hover:border-accent/30"
        >
          <p className="text-[10px] uppercase tracking-wider text-muted">{t('locations.unpositioned')}</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">{formatNumber(unpositioned)}</p>
          <p className="text-[10px] text-accent">{t('locations.viewUnpositioned')}</p>
        </Link>
      </div>

      {unpositioned > 0 ? (
        <Link
          to="/collezione?hasLocation=0"
          className="mb-5 flex items-center gap-3 rounded-2xl border border-warning/25 bg-warning/5 px-4 py-3 transition hover:border-warning/40"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-warning/10 text-warning">
            <MapPin className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink">{t('locations.unpositioned')}</p>
            <p className="text-[11px] text-muted">{t('locations.unpositionedText', { count: unpositioned })}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-muted" />
        </Link>
      ) : null}

      <div className="mb-4 flex items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Vista posizioni"
          value={view}
          onChange={setView}
          options={[
            { value: 'overview', label: t('locations.schematic') },
            { value: 'tree', label: t('locations.tree') },
          ]}
        />
        <span className="text-[10px] text-muted">{formatNumber(flat.length)} posizioni</span>
      </div>

      {flat.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title={t('locations.emptyTitle')}
          description={t('locations.emptyText')}
          action={
            <Button onClick={() => openAdd()} icon={<Plus className="h-4 w-4" />}>
              {t('locations.add')}
            </Button>
          }
        />
      ) : view === 'overview' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((location) => {
            const Icon = ICONS[location.type];
            return (
              <section
                key={location.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="relative h-28 overflow-hidden bg-gradient-to-br from-[#0d3d2b] to-[#1d5a42]">
                  {location.photoUrl ? (
                    <img
                      src={location.photoUrl}
                      alt=""
                      className="h-full w-full object-cover opacity-80"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className="absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
                        backgroundSize: '28px 28px',
                      }}
                    />
                  )}
                  <div className="absolute inset-0 flex items-end justify-between bg-gradient-to-t from-black/50 to-transparent p-3">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
                      <Icon className="h-3 w-3" />
                      {LOCATION_TYPE_LABELS[location.type]}
                    </span>
                    <div className="flex items-center gap-1">
                      <IconButton
                        label={t('locations.addChild')}
                        variant="ghost"
                        className="h-7 w-7 text-white hover:bg-white/15"
                        onClick={() => openAdd(location)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </IconButton>
                      <div className="rounded-lg bg-black/25 text-white backdrop-blur [&_button]:text-white/80 [&_button:hover]:bg-white/15 [&_button:hover]:text-white">
                        <ActionMenu
                          items={[
                            {
                              label: t('locations.open'),
                              icon: <ChevronRight className="h-3.5 w-3.5" />,
                              onSelect: () => navigate(`/posizioni/${location.id}`),
                            },
                            {
                              label: t('common.edit'),
                              icon: <Pencil className="h-3.5 w-3.5" />,
                              onSelect: () => setEditing(location),
                            },
                            {
                              label: t('locations.addChild'),
                              icon: <Plus className="h-3.5 w-3.5" />,
                              onSelect: () => openAdd(location),
                            },
                            {
                              label: t('locations.printLabel'),
                              icon: <Printer className="h-3.5 w-3.5" />,
                              onSelect: () => navigate(`/stampa-etichette?type=locations&ids=${location.id}`),
                            },
                            {
                              label: t('locations.deleteTitle'),
                              icon: <Trash2 className="h-3.5 w-3.5" />,
                              onSelect: () => setDeleteTarget(location),
                              danger: true,
                            },
                          ]}
                          trigger={<MoreHorizontal className="h-4 w-4" />}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/posizioni/${location.id}`} className="min-w-0">
                      <h2 className="truncate font-display text-base font-semibold tracking-tight text-ink group-hover:text-accent">
                        {location.name}
                      </h2>
                      <p className="mt-0.5 truncate font-mono text-[9px] text-muted">{location.code}</p>
                    </Link>
                    {location.capacity === null ? <Badge tone="muted">Capienza n.d.</Badge> : null}
                  </div>
                  <div className="mt-3">
                    <OccupancyBar location={location} />
                  </div>
                  <ChildRows children={location.children} />
                  {location.description ? (
                    <p className="mt-2 line-clamp-2 text-[10px] leading-4 text-muted">{location.description}</p>
                  ) : null}
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <Link to={`/posizioni/${location.id}`} className="text-[11px] font-medium text-accent">
                      {t('locations.open')}
                    </Link>
                    <Link
                      to={`/collezione?locationId=${location.id}`}
                      className="text-[10px] text-muted hover:text-ink"
                    >
                      {formatNumber(location.shirtCount)} magliette
                    </Link>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card space-y-2 p-3">
          {items.map((location) => (
            <TreeRow
              key={location.id}
              location={location}
              onAddChild={openAdd}
              onEdit={(item) => setEditing(item)}
              onDelete={(item) => setDeleteTarget(item)}
            />
          ))}
        </div>
      )}

      <LocationFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        flat={flat}
        defaultParentId={defaultParent}
      />
      <LocationFormModal open={Boolean(editing)} onClose={() => setEditing(null)} flat={flat} editing={editing} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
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
