import { Link } from 'react-router-dom';
import {
  BadgeEuro,
  CameraOff,
  Flag,
  Images,
  MapPin,
  MapPinOff,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Shirt,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { ShirtSummary } from '@kitvault/shared';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { ChartCard, DonutChart, GrowthChart, OccupancyBars } from '@/components/charts/Charts';
import { ShirtCard } from '@/components/shirts/ShirtCard';
import { useDashboard, useDocumentTitle, useSettings, useStats } from '@/lib/queries';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { formatMoney, formatNumber } from '@/lib/utils';
import { t } from '@/i18n/it';
import { useNavigate } from 'react-router-dom';

export default function DashboardPage() {
  useDocumentTitle(t('dashboard.title'));
  const navigate = useNavigate();
  const dashboard = useDashboard();
  const teamStats = useStats('team');
  const settings = useSettings();
  const toast = useToast();
  const queryClient = useQueryClient();

  if (dashboard.isLoading) return <PageSkeleton />;
  if (dashboard.isError || !dashboard.data) {
    return <ErrorState message={(dashboard.error as Error | null)?.message} onRetry={() => void dashboard.refetch()} />;
  }

  const data = dashboard.data;
  const toggleFavorite = async (shirt: ShirtSummary) => {
    try {
      await api(`/shirts/${shirt.id}/favorite`, { method: 'POST', body: { favorite: !shirt.favorite } });
      toast.success(shirt.favorite ? t('collection.favoriteRemoved') : t('collection.favoriteAdded'));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const archived = data.sold + data.gifted;
  const knownSpend = data.spendKnownCount > 0;
  const knownValue = data.valueKnownCount > 0;
  const completeness =
    data.totalShirts > 0 ? Math.round(((data.totalShirts - data.withoutPhotos) / data.totalShirts) * 100) : 0;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
        eyebrow="La tua collezione"
        actions={
          <Button onClick={() => navigate('/aggiungi')} icon={<Plus className="h-4 w-4" />}>
            {t('dashboard.addShirt')}
          </Button>
        }
      />

      <section className="mb-6 overflow-hidden rounded-2xl border border-accent/15 bg-gradient-to-br from-[#0b3d2b] via-[#0d4a33] to-[#112f24] p-5 text-white shadow-lift sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/60">
              {settings.data?.settings.collectionTitle ?? 'Archivio personale'}
            </p>
            <p className="mt-2 font-display text-[44px] font-semibold leading-none tracking-[-0.05em] sm:text-[60px]">
              {formatNumber(data.totalShirts)}
            </p>
            <p className="mt-2 text-sm text-emerald-50/70">
              {formatNumber(data.totalShirts)} {data.totalShirts === 1 ? 'maglietta' : 'magliette'} in{' '}
              {formatNumber(data.totalTeams)} {data.totalTeams === 1 ? 'squadra' : 'squadre'} ·{' '}
              {formatNumber(data.totalNationalTeams)} nazionali
              {archived > 0 ? ` · ${formatNumber(archived)} archiviate` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/collezione"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-xs font-medium text-white ring-1 ring-white/15 transition hover:bg-white/15"
            >
              <Shirt className="h-4 w-4" />
              {t('nav.collection')}
            </Link>
            <Link
              to="/stampa-etichette"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-xs font-medium text-white ring-1 ring-white/15 transition hover:bg-white/15"
            >
              <Sparkles className="h-4 w-4" />
              {t('nav.labels')}
            </Link>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-5 sm:grid-cols-4">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/45">Completamento foto</p>
            <p className="mt-1 font-display text-lg font-semibold">{completeness}%</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/45">Preferite</p>
            <p className="mt-1 font-display text-lg font-semibold">{formatNumber(data.favorites)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/45">Da vendere</p>
            <p className="mt-1 font-display text-lg font-semibold">{formatNumber(data.forSale)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/45">Aggiunte questo mese</p>
            <p className="mt-1 font-display text-lg font-semibold">{formatNumber(data.addedThisMonth)}</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('dashboard.totalShirts')}
          value={formatNumber(data.totalShirts)}
          icon={<Shirt className="h-4 w-4" />}
          tone="accent"
          to="/collezione"
          hint={`${formatNumber(data.withoutPhotos)} senza fotografie`}
        />
        <StatCard
          label={t('dashboard.teams')}
          value={formatNumber(data.totalTeams)}
          icon={<Users className="h-4 w-4" />}
          to="/squadre"
          hint={`${formatNumber(data.totalNationalTeams)} nazionali · ${formatNumber(data.totalCountries)} nazioni`}
        />
        <StatCard
          label={t('dashboard.original')}
          value={formatNumber(data.original)}
          icon={<ShieldCheck className="h-4 w-4" />}
          to="/collezione?authenticity=original"
          hint={`${formatNumber(data.unofficialReplicas)} riproduzioni · ${formatNumber(data.toVerify)} da verificare`}
        />
        <StatCard
          label={t('dashboard.totalValue')}
          value={knownValue ? formatMoney(data.totalEstimatedValueCents, { compact: true }) : '—'}
          icon={<Wallet className="h-4 w-4" />}
          to="/statistiche"
          hint={
            knownValue
              ? `${formatNumber(data.valueKnownCount)} ${data.valueKnownCount === 1 ? 'scheda' : 'schede'} con dato`
              : t('common.noValue')
          }
        />
        <StatCard
          label={t('dashboard.favorites')}
          value={formatNumber(data.favorites)}
          icon={<Star className="h-4 w-4" />}
          to="/preferiti"
        />
        <StatCard
          label={t('dashboard.forSale')}
          value={formatNumber(data.forSale)}
          icon={<BadgeEuro className="h-4 w-4" />}
          to="/da-vendere"
          hint={`${formatNumber(data.toGift)} da regalare`}
        />
        <StatCard
          label={t('dashboard.neverWorn')}
          value={formatNumber(data.neverWorn)}
          icon={<Flag className="h-4 w-4" />}
          to="/collezione?usage=never"
        />
        <StatCard
          label={t('dashboard.totalSpend')}
          value={knownSpend ? formatMoney(data.totalSpendCents, { compact: true }) : '—'}
          icon={<TrendingUp className="h-4 w-4" />}
          hint={
            knownSpend
              ? `${formatNumber(data.spendKnownCount)} ${data.spendKnownCount === 1 ? 'scheda' : 'schede'} con dato`
              : t('common.noValue')
          }
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <ChartCard
          title={t('dashboard.distribution')}
          subtitle={`${formatNumber(data.totalTeams)} ${data.totalTeams === 1 ? 'squadra rappresentata' : 'squadre rappresentate'}`}
          action={
            <Link to="/statistiche" className="text-[11px] font-medium text-accent">
              {t('nav.stats')}
            </Link>
          }
        >
          {teamStats.isLoading ? (
            <div className="space-y-3">
              <div className="mx-auto h-[150px] w-[150px] rounded-full skeleton" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-2/3" />
            </div>
          ) : (
            <DonutChart
              values={teamStats.data?.values ?? []}
              totalLabel="Magliette"
              onSelect={(label) => navigate(`/collezione?q=${encodeURIComponent(label)}`)}
            />
          )}
        </ChartCard>

        <ChartCard
          title={t('dashboard.growth')}
          subtitle="Cumulativa per mese di inserimento"
          className="lg:col-span-2"
          action={
            <Link to="/statistiche" className="text-[11px] font-medium text-accent">
              {t('nav.stats')}
            </Link>
          }
        >
          {teamStats.isLoading ? (
            <div className="skeleton h-[220px] w-full rounded-xl" />
          ) : (
            <GrowthChart points={teamStats.data?.growth ?? []} />
          )}
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <ChartCard title={t('dashboard.occupancy')} subtitle="Magliette presenti rispetto alla capienza">
          <OccupancyBars
            items={teamStats.data?.occupancy ?? []}
            onSelect={(item) => navigate(`/posizioni/${item.id}`)}
          />
        </ChartCard>

        <section className="card p-5">
          <h2 className="section-title">Salute della collezione</h2>
          <p className="mt-1 text-xs text-muted">Cosa manca e cosa richiede attenzione.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[
              { icon: CameraOff, label: 'Senza foto', value: data.withoutPhotos, to: '/collezione?hasPhotos=0' },
              {
                icon: MapPinOff,
                label: 'Senza posizione',
                value: data.withoutLocation,
                to: '/collezione?hasLocation=0',
              },
              {
                icon: ShieldAlert,
                label: 'Riproduzioni',
                value: data.unofficialReplicas,
                to: '/collezione?authenticity=unofficial_replica',
              },
              {
                icon: ShieldQuestion,
                label: 'Da verificare',
                value: data.toVerify,
                to: '/collezione?authenticity=to_verify',
              },
              { icon: Images, label: 'Con tag', value: data.taggedShirts, to: '/collezione' },
              { icon: MapPin, label: 'Posizioni', value: data.locationCount, to: '/posizioni' },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="rounded-xl border border-line bg-surface/60 p-3 transition hover:border-accent/30 hover:bg-surface"
              >
                <item.icon className="h-3.5 w-3.5 text-muted" />
                <p className="mt-2 font-display text-lg font-semibold tabular-nums text-ink">
                  {formatNumber(item.value)}
                </p>
                <p className="text-[10px] text-muted">{item.label}</p>
              </Link>
            ))}
          </div>
          <Link
            to="/cestino"
            className="mt-3 flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-xs text-muted transition hover:text-ink"
          >
            <span>{t('nav.trash')}</span>
            <span className="font-semibold text-ink">{formatNumber(data.trashCount)}</span>
          </Link>
        </section>

        <section className="card p-5">
          <h2 className="section-title">Valori economici</h2>
          <p className="mt-1 text-xs text-muted">La distinzione tra dato assente e zero è mantenuta.</p>
          <div className="mt-4 space-y-3">
            <div className="rounded-xl bg-surface p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted">{t('dashboard.totalSpend')}</p>
              <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
                {knownSpend ? formatMoney(data.totalSpendCents) : '—'}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {knownSpend
                  ? `${formatNumber(data.spendKnownCount)} ${data.spendKnownCount === 1 ? 'scheda' : 'schede'} con prezzo registrato`
                  : 'Nessun prezzo registrato'}
              </p>
            </div>
            <div className="rounded-xl bg-surface p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted">{t('dashboard.totalValue')}</p>
              <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
                {knownValue ? formatMoney(data.totalEstimatedValueCents) : '—'}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {knownValue
                  ? `${formatNumber(data.valueKnownCount)} ${data.valueKnownCount === 1 ? 'scheda' : 'schede'} con valore stimato`
                  : 'Nessun valore stimato'}
              </p>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Vendute o regalate</span>
              <Link
                to="/collezione?status=sold%2Cgifted&archives=only"
                className="font-semibold text-ink hover:text-accent"
              >
                {formatNumber(archived)}
              </Link>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Con cartellino</span>
              <span className="font-semibold text-ink">{formatNumber(data.withTags)}</span>
            </div>
          </div>
        </section>
      </div>

      <section className="mt-8">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">{t('dashboard.recent')}</h2>
            <p className="mt-0.5 text-xs text-muted">{t('dashboard.recentSubtitle')}</p>
          </div>
          <Link to="/collezione?sort=created_at&dir=desc" className="text-[11px] font-medium text-accent">
            {t('common.viewAll')}
          </Link>
        </div>
        {data.recent.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-card/60 px-6 py-10 text-center">
            <p className="text-sm text-muted">{t('collection.emptyTitle')}</p>
            <Button
              className="mt-4"
              size="sm"
              onClick={() => navigate('/aggiungi')}
              icon={<Plus className="h-4 w-4" />}
            >
              {t('nav.add')}
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {data.recent.slice(0, 4).map((shirt) => (
              <ShirtCard key={shirt.id} shirt={shirt} onFavorite={(item) => void toggleFavorite(item)} />
            ))}
          </div>
        )}
      </section>

      {dashboard.isFetching ? <span className="sr-only">Aggiornamento dati…</span> : null}
    </div>
  );
}
