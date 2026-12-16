import type { DashboardStats, ShirtSummary } from '@kitvault/shared';
import type { Db } from '../db/index.js';
import { listShirts } from './shirts.js';

function scalar(db: Db, sql: string, ...params: unknown[]): number {
  const row = db.prepare(sql).get(...params) as { n: number | null } | undefined;
  return row?.n ?? 0;
}

function nowMonthStart(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export function getDashboard(db: Db): DashboardStats {
  const active = 'deleted_at IS NULL';
  const totalShirts = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active}`);
  const totalTeams = scalar(
    db,
    `SELECT COUNT(DISTINCT team_id) AS n FROM shirts WHERE ${active} AND team_id IS NOT NULL`,
  );
  const totalNationalTeams = scalar(
    db,
    `SELECT COUNT(DISTINCT team_id) AS n FROM shirts WHERE ${active} AND category = 'national' AND team_id IS NOT NULL`,
  );
  const totalCountries = scalar(
    db,
    `SELECT COUNT(DISTINCT country_id) AS n FROM shirts WHERE ${active} AND country_id IS NOT NULL`,
  );
  const original = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND authenticity = 'original'`);
  const unofficialReplicas = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND authenticity = 'unofficial_replica'`,
  );
  const toVerify = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND authenticity = 'to_verify'`);
  const neverWorn = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND usage_level = 'never'`);
  const favorites = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND favorite = 1`);
  const forSale = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND status = 'for_sale'`);
  const toGift = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND status = 'to_gift'`);
  const sold = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND status = 'sold'`);
  const gifted = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND status = 'gifted'`);
  const totalSpendCents = scalar(
    db,
    `SELECT SUM(purchase_price_cents) AS n FROM shirts WHERE ${active} AND purchase_price_cents IS NOT NULL`,
  );
  const spendKnownCount = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND purchase_price_cents IS NOT NULL`,
  );
  const totalEstimatedValueCents = scalar(
    db,
    `SELECT SUM(estimated_value_cents) AS n FROM shirts WHERE ${active} AND estimated_value_cents IS NOT NULL`,
  );
  const valueKnownCount = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND estimated_value_cents IS NOT NULL`,
  );
  const withoutPhotos = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts s WHERE ${active} AND NOT EXISTS (SELECT 1 FROM photos p WHERE p.shirt_id = s.id)`,
  );
  const withoutLocation = scalar(db, `SELECT COUNT(*) AS n FROM shirts s WHERE ${active} AND s.location_id IS NULL`);
  const withTags = scalar(db, `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND tags_present = 1`);
  const addedThisMonth = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts WHERE ${active} AND created_at >= ?`,
    nowMonthStart(),
  );
  const trashCount = scalar(db, 'SELECT COUNT(*) AS n FROM shirts WHERE deleted_at IS NOT NULL');
  const locationCount = scalar(db, 'SELECT COUNT(*) AS n FROM locations');
  const taggedShirts = scalar(
    db,
    `SELECT COUNT(*) AS n FROM shirts s WHERE ${active} AND EXISTS (SELECT 1 FROM shirt_tags st WHERE st.shirt_id = s.id)`,
  );

  const recent = listShirts(db, {
    page: 1,
    pageSize: 8,
    sort: 'created_at',
    dir: 'desc',
    view: 'active',
    archives: 'include',
  }).items as ShirtSummary[];

  return {
    totalShirts,
    totalTeams,
    totalNationalTeams,
    totalCountries,
    original,
    unofficialReplicas,
    toVerify,
    neverWorn,
    favorites,
    forSale,
    toGift,
    sold,
    gifted,
    totalSpendCents,
    spendKnownCount,
    totalEstimatedValueCents,
    valueKnownCount,
    withoutPhotos,
    withoutLocation,
    withTags,
    addedThisMonth,
    recent,
    trashCount,
    locationCount,
    taggedShirts,
  };
}
