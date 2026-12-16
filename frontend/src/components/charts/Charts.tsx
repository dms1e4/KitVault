import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, TrendingUp } from 'lucide-react';
import type { GrowthPoint, OccupancyItem, StatValue } from '@kitvault/shared';
import { cn, formatMonth, formatMonthLong, formatMoney, formatNumber, formatPercent } from '@/lib/utils';

export const CHART_COLORS = [
  '#0b6b45',
  '#4f9e7c',
  '#9cbf48',
  '#d4a84b',
  '#b8754f',
  '#5b7fa6',
  '#8b72a8',
  '#b65d73',
  '#7d8b84',
  '#c5b08d',
];

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('card p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">{title}</h2>
          {subtitle ? <p className="mt-1 text-xs leading-5 text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function BarList({
  values,
  maxItems = 12,
  onSelect,
  colorFor,
  valueFormatter,
}: {
  values: StatValue[];
  maxItems?: number;
  onSelect?: (label: string) => void;
  colorFor?: (item: StatValue, index: number) => string;
  valueFormatter?: (item: StatValue) => string;
}) {
  const items = values.slice(0, maxItems);
  const max = Math.max(1, ...items.map((item) => item.value));
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Nessun dato disponibile.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {items.map((item, index) => {
        const percentage = (item.value / max) * 100;
        const Wrapper = onSelect ? 'button' : 'div';
        return (
          <li key={`${item.label}-${index}`}>
            <Wrapper
              {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(item.label) } : {})}
              className={cn(
                'group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg text-left',
                onSelect && 'cursor-pointer rounded-lg p-1 -m-1 hover:bg-surface',
              )}
            >
              <span className="truncate text-xs font-medium text-ink">{item.label}</span>
              <span className="text-[11px] font-semibold tabular-nums text-muted">
                {valueFormatter ? valueFormatter(item) : formatNumber(item.value)}
              </span>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-line/60">
                <span
                  className="block h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.max(percentage, 1.5)}%`,
                    backgroundColor: colorFor?.(item, index) ?? CHART_COLORS[index % CHART_COLORS.length],
                  }}
                />
              </span>
            </Wrapper>
          </li>
        );
      })}
    </ul>
  );
}

export function DonutChart({
  values,
  totalLabel = 'Totale',
  onSelect,
  height = 185,
}: {
  values: StatValue[];
  totalLabel?: string;
  onSelect?: (label: string) => void;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const items = values.slice(0, 7);
  const total = values.reduce((sum, item) => sum + item.value, 0);
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  if (items.length === 0) return <p className="py-8 text-center text-sm text-muted">Nessun dato disponibile.</p>;
  const activeItem = active !== null ? items[active] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label="Grafico a ciambella">
          <circle cx="90" cy="90" r={radius} fill="none" stroke="rgb(var(--c-line) / 0.5)" strokeWidth="24" />
          {items.map((item, index) => {
            const fraction = total > 0 ? item.value / total : 0;
            const dash = fraction * circumference;
            const segmentOffset = offset;
            offset += dash;
            return (
              <circle
                key={`${item.label}-${index}`}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={CHART_COLORS[index % CHART_COLORS.length]}
                strokeWidth={active === index ? 29 : 24}
                strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference}`}
                strokeDashoffset={-segmentOffset}
                strokeLinecap="butt"
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                onClick={() => onSelect?.(item.label)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl font-semibold tabular-nums tracking-tight text-ink">
            {formatNumber(activeItem ? activeItem.value : total)}
          </span>
          <span className="mt-0.5 max-w-[100px] truncate text-[10px] font-medium uppercase tracking-wider text-muted">
            {activeItem ? activeItem.label : totalLabel}
          </span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-1.5 sm:grid-cols-1">
        {items.map((item, index) => (
          <li key={`${item.label}-legend-${index}`}>
            <button
              type="button"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onClick={() => onSelect?.(item.label)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition',
                active === index && 'bg-surface',
                onSelect && 'hover:bg-surface',
              )}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
              />
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink">{item.label}</span>
              <span className="text-[11px] tabular-nums text-muted">{formatNumber(item.value)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GrowthChart({ points }: { points: GrowthPoint[] }) {
  const gradientId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const width = 720;
    const height = 230;
    const padX = 10;
    const padTop = 20;
    const padBottom = 30;
    const max = Math.max(1, ...points.map((point) => point.cumulative));
    const innerWidth = width - padX * 2;
    const innerHeight = height - padTop - padBottom;
    const step = points.length > 1 ? innerWidth / (points.length - 1) : 0;
    const coords = points.map((point, index) => ({
      x: padX + index * step,
      y: padTop + innerHeight - (point.cumulative / max) * innerHeight,
    }));
    const line = coords
      .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L${(padX + innerWidth).toFixed(1)},${(padTop + innerHeight).toFixed(1)} L${padX},${(padTop + innerHeight).toFixed(1)} Z`;
    return { width, height, padX, padTop, padBottom, max, coords, line, area, step };
  }, [points]);

  if (!geometry) return <p className="py-8 text-center text-sm text-muted">Nessun dato disponibile.</p>;

  const activeIndex = hover !== null ? Math.min(Math.max(hover, 0), points.length - 1) : null;
  const activePoint = activeIndex !== null ? points[activeIndex] : null;
  const activeCoord = activeIndex !== null ? geometry.coords[activeIndex] : null;

  return (
    <div ref={containerRef} className="relative">
      <svg
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        className="h-[220px] w-full touch-none"
        role="img"
        aria-label="Crescita cumulativa della collezione"
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const relative = ((event.clientX - rect.left) / rect.width) * geometry.width;
          const index = Math.round((relative - geometry.padX) / (geometry.step || 1));
          setHover(Math.min(Math.max(index, 0), points.length - 1));
        }}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (!touch) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const relative = ((touch.clientX - rect.left) / rect.width) * geometry.width;
          const index = Math.round((relative - geometry.padX) / (geometry.step || 1));
          setHover(Math.min(Math.max(index, 0), points.length - 1));
        }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--c-accent))" stopOpacity="0.28" />
            <stop offset="100%" stopColor="rgb(var(--c-accent))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((fraction) => (
          <line
            key={fraction}
            x1={geometry.padX}
            x2={geometry.width - geometry.padX}
            y1={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) * (1 - fraction)}
            y2={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) * (1 - fraction)}
            stroke="rgb(var(--c-line) / 0.55)"
            strokeDasharray="3 6"
          />
        ))}
        <path d={geometry.area} fill={`url(#${gradientId})`} />
        <path d={geometry.line} fill="none" stroke="rgb(var(--c-accent))" strokeWidth="2.5" strokeLinejoin="round" />
        {activeCoord ? (
          <>
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={geometry.padTop}
              y2={geometry.height - geometry.padBottom}
              stroke="rgb(var(--c-accent) / 0.4)"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r="4.5"
              fill="rgb(var(--c-accent))"
              stroke="rgb(var(--c-card))"
              strokeWidth="2"
            />
          </>
        ) : null}
        <text x={geometry.padX} y={geometry.height - 6} className="fill-[rgb(var(--c-muted))] text-[10px]">
          {formatMonth(points[0]?.month ?? '')}
        </text>
        <text
          x={geometry.width - geometry.padX}
          y={geometry.height - 6}
          textAnchor="end"
          className="fill-[rgb(var(--c-muted))] text-[10px]"
        >
          {formatMonth(points[points.length - 1]?.month ?? '')}
        </text>
      </svg>
      {activePoint ? (
        <div
          className="pointer-events-none absolute top-1 rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-lift"
          style={{
            left: `${Math.min(Math.max(((activeCoord?.x ?? 0) / geometry.width) * 100, 8), 78)}%`,
          }}
        >
          <p className="font-medium text-ink">{formatMonthLong(activePoint.month)}</p>
          <p className="mt-1 text-muted">
            {activePoint.count} nuove · totale {activePoint.cumulative}
          </p>
          {activePoint.spendCents > 0 ? (
            <p className="text-muted">Spesa {formatMoney(activePoint.spendCents, { compact: true })}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function OccupancyBars({
  items,
  onSelect,
}: {
  items: OccupancyItem[];
  onSelect?: (item: OccupancyItem) => void;
}) {
  const withCapacity = items.filter((item) => item.capacity !== null);
  const visible = withCapacity.length > 0 ? withCapacity : items;
  if (visible.length === 0) {
    return (
      <div className="flex flex-col items-center py-8 text-center">
        <TrendingUp className="h-6 w-6 text-muted/50" />
        <p className="mt-2 text-sm text-muted">Nessuna posizione configurata.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {visible.slice(0, 10).map((item) => {
        const percent = item.occupancy;
        const color =
          percent === null
            ? 'rgb(var(--c-muted))'
            : percent > 100
              ? 'rgb(var(--c-danger))'
              : percent > 85
                ? 'rgb(var(--c-warning))'
                : 'rgb(var(--c-accent))';
        const Wrapper = onSelect ? 'button' : 'div';
        return (
          <li key={item.id}>
            <Wrapper
              {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(item) } : {})}
              className={cn('w-full text-left', onSelect && 'rounded-lg p-1 -m-1 hover:bg-surface')}
            >
              <div className="mb-1 flex items-center justify-between gap-3">
                <span
                  className="truncate text-xs font-medium text-ink"
                  style={{ paddingLeft: `${Math.min(item.depth, 3) * 8}px` }}
                >
                  {item.name}
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted">
                  {item.shirtCount}
                  {item.capacity ? ` / ${item.capacity}` : ''} {percent !== null ? ` · ${formatPercent(percent)}` : ''}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line/60">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${Math.min(Math.max(percent ?? 0, 1.5), 100)}%`, backgroundColor: color }}
                />
              </div>
            </Wrapper>
          </li>
        );
      })}
    </ul>
  );
}

export function SpendBars({ data }: { data: { year: number; spendCents: number; count: number }[] }) {
  const max = Math.max(1, ...data.map((item) => item.spendCents));
  if (data.length === 0)
    return <p className="py-8 text-center text-sm text-muted">Nessun prezzo d'acquisto registrato.</p>;
  return (
    <ul className="space-y-2.5">
      {data.map((item) => (
        <li key={item.year}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium tabular-nums text-ink">{item.year}</span>
            <span className="tabular-nums text-muted">
              {formatMoney(item.spendCents, { compact: true })} · {item.count}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line/60">
            <div
              className="h-full rounded-full bg-accent/80 transition-[width] duration-500"
              style={{ width: `${(item.spendCents / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function MiniLink({ label, to, children }: { label: string; to?: string; children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
      {children}
      {label}
      {to ? <ArrowUpRight className="h-3 w-3" /> : null}
    </span>
  );
}
