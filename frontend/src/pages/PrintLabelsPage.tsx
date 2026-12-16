import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Printer, QrCode, Shirt as ShirtIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type { QrTarget } from '@kitvault/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, SearchInput, Select } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { useDocumentTitle, useSettings } from '@/lib/queries';
import { api } from '@/lib/api';
import { cn, formatNumber } from '@/lib/utils';
import { t } from '@/i18n/it';

type TargetType = 'locations' | 'shirts';
type Preset = '2x4' | '3x8' | '2x6' | '4x10';

const PRESETS: Record<Preset, { columns: number; rows: number; label: string; heightMm: number }> = {
  '2x4': { columns: 2, rows: 4, label: t('print.format2x4'), heightMm: 62 },
  '3x8': { columns: 3, rows: 8, label: t('print.format3x8'), heightMm: 30 },
  '2x6': { columns: 2, rows: 6, label: t('print.format2x6'), heightMm: 42 },
  '4x10': { columns: 4, rows: 10, label: t('print.format4x10'), heightMm: 24 },
};

interface TargetResponse {
  targets: QrTarget[];
  baseUrl: string;
}

export default function PrintLabelsPage() {
  useDocumentTitle(t('print.title'));
  const [searchParams] = useSearchParams();
  const initialType: TargetType = searchParams.get('type') === 'locations' ? 'locations' : 'shirts';
  const initialIds = (searchParams.get('ids') ?? '')
    .split(',')
    .map(Number)
    .filter((value) => Number.isInteger(value) && value > 0);
  const [type, setType] = useState<TargetType>(initialType);
  const [preset, setPreset] = useState<Preset>('3x8');
  const [selected, setSelected] = useState<Set<number>>(new Set(initialIds));
  const [search, setSearch] = useState('');
  const [showQr, setShowQr] = useState(true);
  const [showName, setShowName] = useState(true);
  const [showCode, setShowCode] = useState(true);
  const [initialized, setInitialized] = useState(initialIds.length > 0);
  const settings = useSettings();

  useEffect(() => {
    if (settings.data && !initialized) {
      setPreset(settings.data.settings.labelPreset);
    }
  }, [settings.data, initialized]);

  useEffect(() => {
    setSelected(new Set(initialIds));
    setType(initialType);
    setInitialized(initialIds.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const targetsQuery = useQuery({
    queryKey: ['qr-targets-print', type],
    queryFn: () => {
      const params = new URLSearchParams();
      if (type === 'shirts') params.set('mode', 'shirts');
      else params.set('mode', 'locations');
      return api<TargetResponse>(`/qr/targets?${params.toString()}`);
    },
    staleTime: 2 * 60_000,
  });

  useEffect(() => {
    if (!targetsQuery.data) return;
    setSelected((current) => {
      if (current.size === 0 && !initialized) {
        return new Set(targetsQuery.data.targets.map((target) => target.id));
      }
      return current;
    });
    if (!initialized) {
      setSelected(new Set(targetsQuery.data.targets.map((target) => target.id)));
      setInitialized(true);
    }
  }, [targetsQuery.data, initialized]);

  const targets = useMemo(() => targetsQuery.data?.targets ?? [], [targetsQuery.data]);
  const filtered = targets.filter((target) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return `${target.name} ${target.code} ${target.subtitle ?? ''}`.toLowerCase().includes(query);
  });
  const selectedTargets = useMemo(() => targets.filter((target) => selected.has(target.id)), [targets, selected]);
  const config = PRESETS[preset];
  const perPage = config.columns * config.rows;
  const pages = useMemo(() => {
    const chunks: QrTarget[][] = [];
    for (let index = 0; index < selectedTargets.length; index += perPage) {
      chunks.push(selectedTargets.slice(index, index + perPage));
    }
    return chunks;
  }, [selectedTargets, perPage]);

  const toggle = (id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current);
      const allSelected = filtered.every((target) => next.has(target.id));
      if (allSelected) {
        for (const target of filtered) next.delete(target.id);
      } else {
        for (const target of filtered) next.add(target.id);
      }
      return next;
    });
  };

  if (targetsQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <PageSkeleton />
      </div>
    );
  }
  if (targetsQuery.isError) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <ErrorState message={(targetsQuery.error as Error).message} onRetry={() => void targetsQuery.refetch()} />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <style>{`
        @page { size: A4; margin: 8mm; }
        @media print {
          body { background: #fff !important; }
          .print-no-print { display: none !important; }
          .print-area { display: block !important; }
          .print-shell-content { padding-left: 0 !important; }
          .print-shell-main { max-width: none !important; margin: 0 !important; padding: 0 !important; }
          .print-layout { display: block !important; max-width: none !important; margin: 0 !important; padding: 0 !important; }
          .print-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; width: auto !important; min-height: 0 !important; page-break-after: always; }
          .print-sheet:last-child { page-break-after: auto; }
          .print-label { break-inside: avoid; }
        }
      `}</style>
      <PageHeader
        className="print-no-print"
        title={t('print.title')}
        subtitle={t('print.subtitle')}
        backTo={type === 'shirts' ? '/collezione' : '/posizioni'}
        backLabel={type === 'shirts' ? t('nav.collection') : t('print.locations')}
        actions={
          <Button
            onClick={() => window.print()}
            disabled={selectedTargets.length === 0}
            icon={<Printer className="h-4 w-4" />}
          >
            {t('print.print')}
          </Button>
        }
      />

      <div className="print-layout mx-auto grid max-w-7xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="print-no-print space-y-4">
          <section className="card p-4">
            <h1 className="font-display text-lg font-semibold tracking-tight text-ink">{t('print.source')}</h1>
            <div className="mt-3">
              <SegmentedControl
                ariaLabel={t('print.source')}
                value={type}
                onChange={(next) => {
                  setType(next);
                  setSelected(new Set());
                  setInitialized(false);
                }}
                options={[
                  { value: 'locations', label: t('print.locations') },
                  { value: 'shirts', label: t('print.shirts'), icon: <ShirtIcon className="h-3.5 w-3.5" /> },
                ]}
              />
            </div>
            <div className="mt-4 space-y-3">
              <Field label={t('print.format')} htmlFor="print-format">
                <Select id="print-format" value={preset} onChange={(event) => setPreset(event.target.value as Preset)}>
                  {(Object.entries(PRESETS) as [Preset, (typeof PRESETS)[Preset]][]).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Checkbox label={t('print.showQr')} checked={showQr} onChange={setShowQr} />
                <Checkbox label={t('print.showCode')} checked={showCode} onChange={setShowCode} />
                <Checkbox label={t('print.showName')} checked={showName} onChange={setShowName} />
              </div>
              <p className="text-[10px] leading-5 text-muted">
                {t('print.baseUrlHint')}{' '}
                {settings.data?.settings.publicBaseUrl ? (
                  <span className="break-all font-mono">{settings.data.settings.publicBaseUrl}</span>
                ) : null}
              </p>
            </div>
          </section>

          <section className="card flex min-h-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-ink">{t('print.selectTargets')}</h2>
              <button type="button" onClick={selectAllVisible} className="text-[10px] font-medium text-accent">
                {filtered.every((target) => selected.has(target.id)) ? t('common.deselectAll') : t('common.selectAll')}
              </button>
            </div>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('print.filterPlaceholder')}
              className="mt-2"
            />
            <ul className="mt-2 max-h-[45vh] space-y-1 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <li className="py-6 text-center text-xs text-muted">{t('common.noResults')}</li>
              ) : (
                filtered.slice(0, 400).map((target) => (
                  <li key={`${target.type}-${target.id}`}>
                    <button
                      type="button"
                      onClick={() => toggle(target.id)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition',
                        selected.has(target.id)
                          ? 'border-accent/40 bg-accent-soft/50'
                          : 'border-transparent hover:bg-surface',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          selected.has(target.id) ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-card',
                        )}
                      >
                        {selected.has(target.id) ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-medium text-ink">{target.name}</span>
                        <span className="block truncate font-mono text-[9px] text-muted">
                          {target.code}
                          {target.subtitle ? ` · ${target.subtitle}` : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-[10px] text-muted">
              <span>
                {selectedTargets.length === 1
                  ? '1 etichetta pronta'
                  : t('print.selectedCount', { count: selectedTargets.length })}
              </span>
              <span>{formatNumber(targets.length)} disponibili</span>
            </div>
          </section>
        </aside>

        <section>
          <div className="print-no-print mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">{t('print.sheet')}</h2>
              <p className="text-[10px] text-muted">
                A4 · {config.columns} × {config.rows} · {pages.length} {pages.length === 1 ? 'pagina' : 'pagine'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] text-muted">
              <QrCode className="h-3.5 w-3.5" /> {t('print.previewHint')}
            </span>
          </div>
          {selectedTargets.length === 0 ? (
            <EmptyState
              icon={<QrCode className="h-6 w-6" />}
              title={t('print.emptySelection')}
              description={t('print.subtitle')}
            />
          ) : (
            <div className="print-area space-y-5 overflow-x-auto pb-8">
              {pages.map((page, pageIndex) => (
                <div
                  key={pageIndex}
                  className="print-sheet mx-auto box-border bg-white p-[8mm] shadow-lift ring-1 ring-black/10"
                  style={{ width: '210mm', minHeight: '297mm' }}
                >
                  <div
                    className="grid gap-[3mm]"
                    style={{ gridTemplateColumns: `repeat(${config.columns}, minmax(0, 1fr))` }}
                  >
                    {page.map((target) => (
                      <div
                        key={`${target.type}-${target.id}`}
                        className="print-label flex flex-col items-center justify-center overflow-hidden rounded-[2mm] border border-neutral-300 bg-white p-[3mm] text-center"
                        style={{ height: `${config.heightMm}mm` }}
                      >
                        {showQr ? (
                          <img
                            src={`/api/qr.svg?text=${encodeURIComponent(target.url)}&size=240`}
                            alt={`QR ${target.code}`}
                            className="min-h-0 object-contain"
                            style={{
                              width: config.columns >= 4 ? '15mm' : config.columns === 3 ? '21mm' : '30mm',
                              height: config.columns >= 4 ? '15mm' : config.columns === 3 ? '21mm' : '30mm',
                            }}
                          />
                        ) : null}
                        {showName ? (
                          <p className="mt-[1.5mm] line-clamp-2 text-[9px] font-semibold leading-tight text-neutral-900">
                            {target.name}
                          </p>
                        ) : null}
                        {showCode ? (
                          <p className="mt-[0.5mm] font-mono text-[7px] text-neutral-500">{target.code}</p>
                        ) : null}
                        <p className="mt-[1mm] flex items-center gap-0.5 text-[6px] uppercase tracking-wider text-neutral-400">
                          <QrCode className="h-2 w-2" /> KitVault
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
