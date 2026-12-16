import {
  AUTHENTICITY_LABELS,
  CONDITION_LABELS,
  KIT_TYPE_LABELS,
  MODEL_FIT_LABELS,
  PERSONAL_FIT_LABELS,
  VERSION_LABELS,
  USAGE_LABELS,
  SIZE_LABELS,
} from '@kitvault/shared';
import type { Db } from './index.js';

interface FtsRow {
  id: number;
  code: string;
  team: string | null;
  country: string | null;
  league: string | null;
  season: string | null;
  brand: string | null;
  kit_type: string | null;
  size: string | null;
  size_custom: string | null;
  player_name: string | null;
  shirt_number: string | null;
  sponsor: string | null;
  product_code: string | null;
  source: string | null;
  notes: string | null;
  model_fit: string | null;
  personal_fit: string | null;
  authenticity: string | null;
  version: string | null;
  condition: string | null;
  usage_level: string | null;
  tags: string | null;
  patches: string | null;
}

const selectRow = `
SELECT s.id, s.code, t.name AS team, c.name AS country, l.name AS league, s.season, b.name AS brand,
       s.kit_type, s.size, s.size_custom, s.player_name, s.shirt_number, s.sponsor, s.product_code,
       s.source, s.notes, s.model_fit, s.personal_fit, s.authenticity, s.version, s.condition, s.usage_level,
       (SELECT group_concat(tg.name, ' ') FROM shirt_tags st JOIN tags tg ON tg.id = st.tag_id WHERE st.shirt_id = s.id) AS tags,
       (SELECT group_concat(pp.name, ' ') FROM shirt_patches sp JOIN patches pp ON pp.id = sp.patch_id WHERE sp.shirt_id = s.id) AS patches
FROM shirts s
LEFT JOIN teams t ON t.id = s.team_id
LEFT JOIN countries c ON c.id = s.country_id
LEFT JOIN leagues l ON l.id = s.league_id
LEFT JOIN brands b ON b.id = s.brand_id
WHERE s.id = ?`;

function labelValue(map: Record<string, string>, value: string | null): string {
  if (!value) return '';
  return map[value] ?? value;
}

function buildBody(row: FtsRow): string {
  return [
    row.code,
    row.team,
    row.country,
    row.league,
    row.season,
    row.brand,
    labelValue(KIT_TYPE_LABELS as Record<string, string>, row.kit_type),
    row.size,
    row.size === 'custom' ? row.size_custom : '',
    labelValue(SIZE_LABELS as Record<string, string>, row.size),
    row.player_name,
    row.shirt_number,
    row.sponsor,
    row.product_code,
    row.source,
    row.notes,
    labelValue(MODEL_FIT_LABELS as Record<string, string>, row.model_fit),
    labelValue(PERSONAL_FIT_LABELS as Record<string, string>, row.personal_fit),
    labelValue(AUTHENTICITY_LABELS as Record<string, string>, row.authenticity),
    labelValue(VERSION_LABELS as Record<string, string>, row.version),
    labelValue(CONDITION_LABELS as Record<string, string>, row.condition),
    labelValue(USAGE_LABELS as Record<string, string>, row.usage_level),
    row.tags,
    row.patches,
  ]
    .filter(Boolean)
    .join(' ');
}

export function syncShirtFts(db: Db, shirtId: number): void {
  const row = db.prepare(selectRow).get(shirtId) as FtsRow | undefined;
  db.prepare('DELETE FROM shirts_fts WHERE shirt_id = ?').run(shirtId);
  if (!row) return;
  db.prepare('INSERT INTO shirts_fts (shirt_id, body) VALUES (?, ?)').run(shirtId, buildBody(row));
}

export function rebuildFts(db: Db): void {
  const rows = db
    .prepare(
      `SELECT s.id, s.code, t.name AS team, c.name AS country, l.name AS league, s.season, b.name AS brand,
              s.kit_type, s.size, s.size_custom, s.player_name, s.shirt_number, s.sponsor, s.product_code,
              s.source, s.notes, s.model_fit, s.personal_fit, s.authenticity, s.version, s.condition, s.usage_level,
              (SELECT group_concat(tg.name, ' ') FROM shirt_tags st JOIN tags tg ON tg.id = st.tag_id WHERE st.shirt_id = s.id) AS tags,
              (SELECT group_concat(pp.name, ' ') FROM shirt_patches sp JOIN patches pp ON pp.id = sp.patch_id WHERE sp.shirt_id = s.id) AS patches
       FROM shirts s
       LEFT JOIN teams t ON t.id = s.team_id
       LEFT JOIN countries c ON c.id = s.country_id
       LEFT JOIN leagues l ON l.id = s.league_id
       LEFT JOIN brands b ON b.id = s.brand_id`,
    )
    .all() as FtsRow[];
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM shirts_fts').run();
    const insert = db.prepare('INSERT INTO shirts_fts (shirt_id, body) VALUES (?, ?)');
    for (const row of rows) insert.run(row.id, buildBody(row));
  });
  tx();
}

export function ensureFts(db: Db): void {
  const shirtCount = (db.prepare('SELECT COUNT(*) AS n FROM shirts').get() as { n: number }).n;
  const ftsCount = (db.prepare('SELECT COUNT(*) AS n FROM shirts_fts').get() as { n: number }).n;
  if (shirtCount !== ftsCount) rebuildFts(db);
}

export function buildFtsQuery(input: string): string | null {
  const tokens = input
    .normalize('NFKC')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter((token) => token.length > 0)
    .slice(0, 12);
  if (!tokens || tokens.length === 0) return null;
  return tokens.map((token) => `"${token.replace(/"/g, '""')}"*`).join(' AND ');
}

export function syncLookupFts(db: Db, table: 'teams' | 'countries' | 'leagues' | 'brands', lookupId: number): void {
  const column =
    table === 'teams'
      ? 'team_id'
      : table === 'countries'
        ? 'country_id'
        : table === 'leagues'
          ? 'league_id'
          : 'brand_id';
  const ids = db.prepare(`SELECT id FROM shirts WHERE ${column} = ?`).all(lookupId) as { id: number }[];
  for (const row of ids) syncShirtFts(db, row.id);
}
