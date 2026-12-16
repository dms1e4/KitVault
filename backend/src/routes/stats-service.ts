import type { GrowthPoint, OccupancyItem, StatsResponse, StatValue } from '@kitvault/shared';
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
import type { Db } from '../db/index.js';
import { flattenLocations, listLocations } from '../services/locations.js';

export const STAT_DIMENSIONS = [
  'team',
  'league',
  'country',
  'brand',
  'season',
  'size',
  'personal_fit',
  'authenticity',
  'kit_type',
  'status',
  'category',
  'version',
  'condition',
  'usage',
  'model_fit',
] as const;
export type StatDimension = (typeof STAT_DIMENSIONS)[number];

interface Definition {
  label: string;
  sql: string;
  labels?: Record<string, string>;
  limit: number;
}

const DIMENSIONS: Record<StatDimension, Definition> = {
  team: {
    label: 'Squadra',
    sql: `SELECT COALESCE(t.name, 'Senza squadra') AS label, COUNT(*) AS value
          FROM shirts s LEFT JOIN teams t ON t.id = s.team_id
          WHERE s.deleted_at IS NULL GROUP BY COALESCE(t.name, 'Senza squadra') ORDER BY value DESC LIMIT 25`,
    limit: 25,
  },
  league: {
    label: 'Campionato',
    sql: `SELECT COALESCE(l.name, 'Non indicato') AS label, COUNT(*) AS value
          FROM shirts s LEFT JOIN leagues l ON l.id = s.league_id
          WHERE s.deleted_at IS NULL GROUP BY COALESCE(l.name, 'Non indicato') ORDER BY value DESC LIMIT 20`,
    limit: 20,
  },
  country: {
    label: 'Nazione',
    sql: `SELECT COALESCE(c.name, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s LEFT JOIN countries c ON c.id = s.country_id
          WHERE s.deleted_at IS NULL GROUP BY COALESCE(c.name, 'Non indicata') ORDER BY value DESC LIMIT 20`,
    limit: 20,
  },
  brand: {
    label: 'Brand',
    sql: `SELECT COALESCE(b.name, 'Non indicato') AS label, COUNT(*) AS value
          FROM shirts s LEFT JOIN brands b ON b.id = s.brand_id
          WHERE s.deleted_at IS NULL GROUP BY COALESCE(b.name, 'Non indicato') ORDER BY value DESC LIMIT 20`,
    limit: 20,
  },
  season: {
    label: 'Stagione',
    sql: `SELECT COALESCE(s.season, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.season, 'Non indicata') ORDER BY label DESC LIMIT 30`,
    limit: 30,
  },
  size: {
    label: 'Taglia',
    sql: `SELECT COALESCE(s.size, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.size, 'Non indicata') ORDER BY value DESC LIMIT 12`,
    labels: SIZE_LABELS as unknown as Record<string, string>,
    limit: 12,
  },
  personal_fit: {
    label: 'Vestibilità personale',
    sql: `SELECT COALESCE(s.personal_fit, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.personal_fit, 'Non indicata') ORDER BY value DESC`,
    labels: PERSONAL_FIT_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  authenticity: {
    label: 'Autenticità',
    sql: `SELECT COALESCE(s.authenticity, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.authenticity, 'Non indicata') ORDER BY value DESC`,
    labels: AUTHENTICITY_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  kit_type: {
    label: 'Tipologia',
    sql: `SELECT COALESCE(s.kit_type, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.kit_type, 'Non indicata') ORDER BY value DESC`,
    labels: KIT_TYPE_LABELS as unknown as Record<string, string>,
    limit: 12,
  },
  status: {
    label: 'Stato',
    sql: `SELECT s.status AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL GROUP BY s.status ORDER BY value DESC`,
    labels: STATUS_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  category: {
    label: 'Categoria',
    sql: `SELECT COALESCE(s.category, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.category, 'Non indicata') ORDER BY value DESC`,
    labels: CATEGORY_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  version: {
    label: 'Versione',
    sql: `SELECT COALESCE(s.version, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.version, 'Non indicata') ORDER BY value DESC`,
    labels: VERSION_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  condition: {
    label: 'Condizioni',
    sql: `SELECT COALESCE(s.condition, 'Non indicate') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.condition, 'Non indicate') ORDER BY value DESC`,
    labels: CONDITION_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  usage: {
    label: 'Utilizzo',
    sql: `SELECT COALESCE(s.usage_level, 'Non indicato') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.usage_level, 'Non indicato') ORDER BY value DESC`,
    labels: USAGE_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
  model_fit: {
    label: 'Vestibilità modello',
    sql: `SELECT COALESCE(s.model_fit, 'Non indicata') AS label, COUNT(*) AS value
          FROM shirts s WHERE s.deleted_at IS NULL
          GROUP BY COALESCE(s.model_fit, 'Non indicata') ORDER BY value DESC`,
    labels: MODEL_FIT_LABELS as unknown as Record<string, string>,
    limit: 10,
  },
};

export function getStats(db: Db, dimension: StatDimension): StatsResponse {
  const definition = DIMENSIONS[dimension];
  const rows = db.prepare(definition.sql).all() as { label: string; value: number }[];
  const total = (db.prepare('SELECT COUNT(*) AS n FROM shirts WHERE deleted_at IS NULL').get() as { n: number }).n;

  const values: StatValue[] = rows.map((row) => ({
    label: definition.labels?.[row.label] ?? row.label,
    value: row.value,
  }));
  const sum = values.reduce((acc, row) => acc + row.value, 0);
  if (sum < total) {
    values.push({ label: 'Altre / non mostrate', value: total - sum });
  }

  const growthRows = db
    .prepare(
      `SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS count
       FROM shirts WHERE deleted_at IS NULL GROUP BY month ORDER BY month ASC`,
    )
    .all() as { month: string; count: number }[];
  let cumulative = 0;
  const monthly = new Map(growthRows.map((row) => [row.month, row.count]));
  const growth: GrowthPoint[] = [];
  if (growthRows.length > 0) {
    const first = growthRows[0]?.month;
    if (first) {
      const [year, month] = first.split('-').map(Number);
      const cursor = new Date(Date.UTC(year ?? 2020, (month ?? 1) - 1, 1));
      cursor.setUTCMonth(cursor.getUTCMonth() - 1);
      const now = new Date();
      const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const spendRows = db
        .prepare(
          `SELECT substr(created_at, 1, 7) AS month, SUM(COALESCE(purchase_price_cents, 0)) AS spend
           FROM shirts WHERE deleted_at IS NULL GROUP BY month`,
        )
        .all() as { month: string; spend: number }[];
      const spendMap = new Map(spendRows.map((row) => [row.month, row.spend ?? 0]));
      let firstPoint = true;
      while (cursor <= last) {
        const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
        const count = monthly.get(key) ?? 0;
        if (firstPoint) {
          growth.push({ month: key, count: 0, cumulative: 0, spendCents: 0 });
          firstPoint = false;
        } else {
          cumulative += count;
          growth.push({ month: key, count, cumulative, spendCents: spendMap.get(key) ?? 0 });
        }
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }
  }

  const occupancy: OccupancyItem[] = flattenLocations(listLocations(db)).map((location) => ({
    id: location.id,
    code: location.code,
    name: location.name,
    type: location.type,
    depth: location.depth,
    shirtCount: location.shirtCount,
    capacity: location.capacity,
    occupancy: location.occupancy,
  }));

  const spendByYear = db
    .prepare(
      `SELECT CAST(substr(purchase_date, 1, 4) AS INTEGER) AS year,
              SUM(COALESCE(purchase_price_cents, 0)) AS spendCents,
              COUNT(*) AS count
       FROM shirts
       WHERE deleted_at IS NULL AND purchase_date IS NOT NULL AND purchase_price_cents IS NOT NULL
       GROUP BY year ORDER BY year ASC`,
    )
    .all() as { year: number; spendCents: number; count: number }[];

  return { total, dimension, values, growth, occupancy, spendByYear };
}
