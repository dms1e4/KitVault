import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeEuro, Boxes, Package, Shirt, TrendingUp, Users, Wallet } from 'lucide-react';
import type { StatDimension } from '@kitvault/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { Badge } from '@/components/ui/Badge';
import { ChartCard, BarList, DonutChart, GrowthChart, OccupancyBars, SpendBars } from '@/components/charts/Charts';
import { useDashboard, useDocumentTitle, useStats } from '@/lib/queries';
import { formatMoney, formatMonthLong, formatNumber, scoreTeam } from '@/lib/utils';
import { t } from '@/i18n/it';

const DIMENSIONS: { value: StatDimension; label: string }[] = [
  { value: 'team', label: 'Squadra' },
  { value: 'league', label: 'Campionato' },
  { value: 'country', label: 'Nazione' },
  { value: 'brand', label: 'Brand' },
  { value: 'season', label: 'Stagione' },
  { value: 'size', label: 'Taglia' },
  { value: 'personal_fit', label: 'Vestibilità' },
  { value: 'authenticity', label: 'Autenticità' },
  { value: 'kit_type', label: 'Tipologia' },
  { value: 'status', label: 'Stato' },
  { value: 'category', label: 'Categoria' },
  { value: 'version', label: 'Versione' },
  { value: 'condition', label: 'Condizioni' },
  { value: 'usage', label: 'Utilizzo' },
  { value: 'model_fit', label: 'Fit modello' },
];

const LABEL_TO_VALUE: Partial<Record<StatDimension, Record<string, string>>> = {
  authenticity: {
    Originale: 'original',
    'Riproduzione non ufficiale': 'unofficial_replica',
    'Da verificare': 'to_verify',
  },
  kit_type: {
    Home: 'home',
    Away: 'away',
    Third: 'third',
    Fourth: 'fourth',
    Goalkeeper: 'goalkeeper',
    Training: 'training',
    'Special Edition': 'special',
    Altro: 'other',
  },
  size: {
    XS: 'XS',
    S: 'S',
    M: 'M',
    L: 'L',
    XL: 'XL',
    XXL: 'XXL',
    XXXL: 'XXXL',
    Personalizzata: 'custom',
    'Non indicata': '',
  },
  personal_fit: { Stretta: 'tight', Giusta: 'correct', Larga: 'loose', 'Non provata': 'untried' },
  version: {
    'Stadium/Fan': 'stadium_fan',
    'Authentic/Player': 'authentic_player',
    'Match Issue': 'match_issue',
    'Match Worn': 'match_worn',
    Retro: 'retro',
    Sconosciuta: 'unknown',
  },
  condition: {
    'Nuova con cartellino': 'new_with_tags',
    'Nuova senza cartellino': 'new_without_tags',
    Ottime: 'excellent',
    Buone: 'good',
    Discrete: 'fair',
    Danneggiata: 'damaged',
  },
  usage: { 'Mai indossata': 'never', Occasionale: 'occasional', Frequente: 'frequent' },
  status: {
    'In collezione': 'in_collection',
    'Da vendere': 'for_sale',
    'Da regalare': 'to_gift',
    Venduta: 'sold',
    Regalata: 'gifted',
  },
  category: { Club: 'club', Nazionale: 'national', Altro: 'other' },
  model_fit: { Slim: 'slim', Regular: 'regular', Oversize: 'oversize', Sconosciuta: 'unknown' },
};

const QUERY_KEY: Partial<Record<StatDimension, string>> = {
  size: 'size',
  personal_fit: 'personalFit',
  authenticity: 'authenticity',
  kit_type: 'kitType',
  status: 'status',
  category: 'category',
  version: 'version',
  condition: 'condition',
  usage: 'usage',
  model_fit: 'modelFit',
};

export default function StatsPage() {
  useDocumentTitle(t('stats.title'));
  const [dimension, setDimension] = useState<StatDimension>('team');
  const stats = useStats(dimension);
  const dashboard = useDashboard();
  const navigate = useNavigate();

  const averageSpend = useMemo(() => {
    if (!dashboard.data || dashboard.data.spendKnownCount === 0) return null;
    return Math.round(dashboard.data.totalSpendCents / dashboard.data.spendKnownCount);
  }, [dashboard.data]);
  const averageValue = useMemo(() => {
    if (!dashboard.data || dashboard.data.valueKnownCount === 0) return null;
    return Math.round(dashboard.data.totalEstimatedValueCents / dashboard.data.valueKnownCount);
  }, [dashboard.data]);

  if (stats.isLoading && !stats.data) return <PageSkeleton />;
  if (stats.isError || !stats.data) {
    return <ErrorState message={(stats.error as Error | null)?.message} onRetry={() => void stats.refetch()} />;
  }

  const dimLabel = DIMENSIONS.find((item) => item.value === dimension)?.label ?? t('stats.dimension');
  const topValue = stats.data.values[0];
  const goToFilter = (label: string) => {
    if (label === 'Altre / non mostrate') return;
    const key = QUERY_KEY[dimension];
    if (key) {
      const raw = LABEL_TO_VALUE[dimension]?.[label];
      if (raw === '') return;
      if (raw) {
        navigate(`/collezione?${key}=${encodeURIComponent(raw)}`);
        return;
      }
    }
    navigate(`/collezione?q=${encodeURIComponent(label)}`);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('stats.title')} subtitle={t('stats.subtitle')} eyebrow="Dati reali" />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('stats.totalShirts')}
          value={formatNumber(stats.data.total)}
          icon={<Shirt className="h-4 w-4" />}
          tone="accent"
        />
        <StatCard
          label={t('stats.averageSpend')}
          value={averageSpend !== null ? formatMoney(averageSpend, { compact: true }) : '—'}
          hint={
            dashboard.data
              ? `${formatNumber(dashboard.data.spendKnownCount)} ${dashboard.data.spendKnownCount === 1 ? 'scheda' : 'schede'} con prezzo registrato`
              : undefined
          }
          icon={<BadgeEuro className="h-4 w-4" />}
        />
        <StatCard
          label={t('stats.averageValue')}
          value={averageValue !== null ? formatMoney(averageValue, { compact: true }) : '—'}
          hint={
            dashboard.data
              ? `${formatNumber(dashboard.data.valueKnownCount)} ${dashboard.data.valueKnownCount === 1 ? 'scheda' : 'schede'} con valore stimato`
              : undefined
          }
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label={t('stats.mostRepresented')}
          value={<span className="text-[22px] leading-tight">{topValue ? scoreTeam(topValue.label) : '—'}</span>}
          hint={topValue ? `${formatNumber(topValue.value)} magliette` : undefined}
          icon={<Users className="h-4 w-4" />}
        />
      </div>

      <div className="card mb-5 p-2">
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar">
          {DIMENSIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setDimension(item.value)}
              className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-medium transition ${
                dimension === item.value ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title={`${t('stats.distribution')}: ${dimLabel}`}
          subtitle={t('stats.interactiveHint')}
          action={<Badge>{formatNumber(stats.data.total)} schede</Badge>}
        >
          <DonutChart values={stats.data.values} totalLabel={dimLabel} onSelect={goToFilter} />
        </ChartCard>

        <ChartCard
          title={`${dimLabel} — dettaglio`}
          subtitle="Clicca una voce per filtrare la collezione."
          className="lg:col-span-2"
        >
          <BarList values={stats.data.values} maxItems={18} onSelect={goToFilter} />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <ChartCard
          title={t('stats.growth')}
          subtitle={`Da ${stats.data.growth[0] ? formatMonthLong(stats.data.growth[0].month) : '—'}`}
          className="lg:col-span-2"
        >
          <GrowthChart points={stats.data.growth} />
        </ChartCard>
        <ChartCard title={t('stats.spendByYear')} subtitle="Solo schede con prezzo d'acquisto registrato.">
          <SpendBars data={stats.data.spendByYear} />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('stats.occupancy')}
          subtitle={t('stats.occupancyHint')}
          action={<Boxes className="h-4 w-4 text-muted" />}
        >
          <OccupancyBars items={stats.data.occupancy} onSelect={(item) => navigate(`/posizioni/${item.id}`)} />
        </ChartCard>
        <ChartCard title="Valori complessivi" subtitle={t('stats.missingData')}>
          <div className="grid gap-3">
            <div className="rounded-xl bg-surface p-4">
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <TrendingUp className="h-3.5 w-3.5" /> {t('stats.totalSpend')}
              </div>
              <p className="mt-1 font-display text-2xl font-semibold text-ink">
                {dashboard.data && dashboard.data.spendKnownCount > 0
                  ? formatMoney(dashboard.data.totalSpendCents)
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {dashboard.data
                  ? `${formatNumber(dashboard.data.spendKnownCount)} ${dashboard.data.spendKnownCount === 1 ? 'scheda' : 'schede'} con prezzo registrato`
                  : ''}
              </p>
            </div>
            <div className="rounded-xl bg-surface p-4">
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <Package className="h-3.5 w-3.5" /> {t('stats.totalValue')}
              </div>
              <p className="mt-1 font-display text-2xl font-semibold text-ink">
                {dashboard.data && dashboard.data.valueKnownCount > 0
                  ? formatMoney(dashboard.data.totalEstimatedValueCents)
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {dashboard.data
                  ? `${formatNumber(dashboard.data.valueKnownCount)} ${dashboard.data.valueKnownCount === 1 ? 'scheda' : 'schede'} con valore stimato`
                  : ''}
              </p>
            </div>
            <div className="rounded-xl border border-line p-4 text-[11px] leading-5 text-muted">
              Le statistiche includono tutte le schede non eliminate, comprese quelle vendute o regalate. Usa i filtri
              della collezione per analisi più specifiche.
            </div>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
