import fs from 'node:fs';
import path from 'node:path';
import type {
  BulkAction,
  DuplicateWarning,
  ShirtDetail,
  ShirtListQuery,
  ShirtSummary,
  ShirtWrite,
} from '@kitvault/shared';
import {
  AUTHENTICITIES,
  CATEGORIES,
  CONDITIONS,
  KIT_TYPES,
  MODEL_FITS,
  PERSONAL_FITS,
  SIZES,
  STATUSES,
  USAGE_LEVELS,
  VERSIONS,
} from '@kitvault/shared';
import type { Db } from '../db/index.js';
import { buildFtsQuery, syncShirtFts } from '../db/fts.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { copyPrivateFile, ensurePrivateDir } from '../lib/permissions.js';
import { fromBool, nowIso, randomId, toBool } from '../lib/utils.js';
import { ensureLookup, patchesForShirt, replaceShirtPatches, replaceShirtTags, tagsForShirts } from './lookups.js';
import { flattenLocations, listLocations, locationPath, moveShirts, recordLocationMove } from './locations.js';
import { primaryPhotosForShirts, shirtPhotos } from './photos.js';

interface ShirtRow {
  id: number;
  code: string;
  team_id: number | null;
  team_name: string | null;
  category: string | null;
  country_id: number | null;
  country_name: string | null;
  league_id: number | null;
  league_name: string | null;
  season: string | null;
  kit_type: string | null;
  brand_id: number | null;
  brand_name: string | null;
  size: string | null;
  size_custom: string | null;
  model_fit: string | null;
  personal_fit: string | null;
  chest_width_cm: number | null;
  length_cm: number | null;
  customized: number | null;
  player_name: string | null;
  shirt_number: string | null;
  sponsor: string | null;
  authenticity: string | null;
  version: string | null;
  product_code: string | null;
  condition: string | null;
  tags_present: number | null;
  purchase_price_cents: number | null;
  estimated_value_cents: number | null;
  purchase_date: string | null;
  source: string | null;
  usage_level: string | null;
  favorite: number;
  status: string;
  location_id: number | null;
  location_code: string | null;
  location_name: string | null;
  location_path?: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  photo_count: number;
}

const SELECT_BASE = `
SELECT s.*, t.name AS team_name, c.name AS country_name, l.name AS league_name, b.name AS brand_name,
       loc.code AS location_code, loc.name AS location_name,
       (SELECT COUNT(*) FROM photos p WHERE p.shirt_id = s.id) AS photo_count
FROM shirts s
LEFT JOIN teams t ON t.id = s.team_id
LEFT JOIN countries c ON c.id = s.country_id
LEFT JOIN leagues l ON l.id = s.league_id
LEFT JOIN brands b ON b.id = s.brand_id
LEFT JOIN locations loc ON loc.id = s.location_id
`;

function rowPath(db: Db, row: ShirtRow): string {
  if (!row.location_id) return '';
  return row.location_path ?? locationPath(db, row.location_id);
}

function rowToSummary(db: Db, row: ShirtRow, primaryPhoto: ShirtSummary['primaryPhoto'], tags: string[]): ShirtSummary {
  return {
    id: row.id,
    code: row.code,
    team: row.team_name,
    teamId: row.team_id,
    category: (row.category as ShirtSummary['category']) ?? null,
    country: row.country_name,
    league: row.league_name,
    season: row.season,
    kitType: (row.kit_type as ShirtSummary['kitType']) ?? null,
    brand: row.brand_name,
    size: (row.size as ShirtSummary['size']) ?? null,
    sizeCustom: row.size_custom,
    playerName: row.player_name,
    number: row.shirt_number,
    authenticity: (row.authenticity as ShirtSummary['authenticity']) ?? null,
    version: (row.version as ShirtSummary['version']) ?? null,
    status: row.status as ShirtSummary['status'],
    favorite: row.favorite === 1,
    location: row.location_id
      ? {
          id: row.location_id,
          code: row.location_code ?? '',
          name: row.location_name ?? '',
          path: rowPath(db, row),
        }
      : null,
    primaryPhoto,
    photoCount: row.photo_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    purchasePriceCents: row.purchase_price_cents,
    estimatedValueCents: row.estimated_value_cents,
    tags,
  };
}

function rowToDetail(db: Db, row: ShirtRow, primaryPhoto: ShirtSummary['primaryPhoto'], tags: string[]): ShirtDetail {
  return {
    ...rowToSummary(db, row, primaryPhoto, tags),
    modelFit: (row.model_fit as ShirtDetail['modelFit']) ?? null,
    personalFit: (row.personal_fit as ShirtDetail['personalFit']) ?? null,
    chestWidthCm: row.chest_width_cm,
    lengthCm: row.length_cm,
    customized: toBool(row.customized),
    sponsor: row.sponsor,
    patches: patchesForShirt(db, row.id),
    productCode: row.product_code,
    condition: (row.condition as ShirtDetail['condition']) ?? null,
    tagsPresent: toBool(row.tags_present),
    purchaseDate: row.purchase_date,
    source: row.source,
    usage: (row.usage_level as ShirtDetail['usage']) ?? null,
    notes: row.notes,
    photos: shirtPhotos(db, row.id),
  };
}

function getRow(db: Db, id: number, includeDeleted = false): ShirtRow {
  const row = db
    .prepare(`${SELECT_BASE} WHERE s.id = ?${includeDeleted ? '' : ' AND s.deleted_at IS NULL'}`)
    .get(id) as ShirtRow | undefined;
  if (!row) throw notFound('Maglietta non trovata');
  return row;
}

export function getShirt(db: Db, id: number): ShirtDetail {
  const row = getRow(db, id, true);
  const primary = primaryPhotosForShirts(db, [id]).get(id) ?? null;
  const tags = tagsForShirts(db, [id]).get(id) ?? [];
  return rowToDetail(db, row, primary, tags);
}

export function getShirtSummary(db: Db, id: number): ShirtSummary {
  const row = getRow(db, id, true);
  const primary = primaryPhotosForShirts(db, [id]).get(id) ?? null;
  const tags = tagsForShirts(db, [id]).get(id) ?? [];
  return rowToSummary(db, row, primary, tags);
}

export interface ShirtListResult {
  items: ShirtSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function parseEnumFilter<T extends string>(raw: string | undefined, allowed: readonly T[], field: string): T[] {
  if (!raw) return [];
  const values = raw
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  for (const value of values) {
    if (!allowed.includes(value as T)) throw badRequest(`Filtro ${field} non valido: ${value}`);
  }
  return values as T[];
}

function buildWhere(db: Db, query: ShirtListQuery): { sql: string; params: unknown[] } {
  const clauses: string[] = ['1 = 1'];
  const params: unknown[] = [];

  if (query.view === 'trash') {
    clauses.push('s.deleted_at IS NOT NULL');
  } else if (query.view === 'active') {
    clauses.push('s.deleted_at IS NULL');
    const statuses = parseEnumFilter(query.status, STATUSES, 'status');
    if (statuses.length) {
      clauses.push(`s.status IN (${statuses.map(() => '?').join(',')})`);
      params.push(...statuses);
    } else if (query.archives === 'only') {
      clauses.push(`s.status IN ('sold','gifted')`);
    } else if (query.archives !== 'include') {
      clauses.push(`s.status NOT IN ('sold','gifted')`);
    }
  } else if (query.status) {
    const statuses = parseEnumFilter(query.status, STATUSES, 'status');
    clauses.push(`s.status IN (${statuses.map(() => '?').join(',')})`);
    params.push(...statuses);
  }

  if (query.q) {
    const fts = buildFtsQuery(query.q);
    if (fts) {
      clauses.push('s.id IN (SELECT shirt_id FROM shirts_fts WHERE shirts_fts MATCH ?)');
      params.push(fts);
    } else {
      const like = `%${query.q.replace(/[%_]/g, (m) => `\\${m}`)}%`;
      clauses.push("(s.code LIKE ? ESCAPE '\\' OR s.notes LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }
  }

  if (query.favorite !== undefined) {
    clauses.push('s.favorite = ?');
    params.push(query.favorite ? 1 : 0);
  }
  if (query.category) {
    if (!CATEGORIES.includes(query.category)) throw badRequest('Categoria non valida');
    clauses.push('s.category = ?');
    params.push(query.category);
  }
  const kitTypes = parseEnumFilter(query.kitType, KIT_TYPES, 'tipologia');
  if (kitTypes.length) {
    clauses.push(`s.kit_type IN (${kitTypes.map(() => '?').join(',')})`);
    params.push(...kitTypes);
  }
  if (query.authenticity) {
    if (!AUTHENTICITIES.includes(query.authenticity)) throw badRequest('Autenticità non valida');
    clauses.push('s.authenticity = ?');
    params.push(query.authenticity);
  }
  if (query.version) {
    if (!VERSIONS.includes(query.version)) throw badRequest('Versione non valida');
    clauses.push('s.version = ?');
    params.push(query.version);
  }
  if (query.condition) {
    if (!CONDITIONS.includes(query.condition)) throw badRequest('Condizione non valida');
    clauses.push('s.condition = ?');
    params.push(query.condition);
  }
  const sizes = parseEnumFilter(query.size, SIZES, 'taglia');
  if (sizes.length) {
    clauses.push(`s.size IN (${sizes.map(() => '?').join(',')})`);
    params.push(...sizes);
  }
  if (query.modelFit) {
    if (!MODEL_FITS.includes(query.modelFit)) throw badRequest('Vestibilità modello non valida');
    clauses.push('s.model_fit = ?');
    params.push(query.modelFit);
  }
  if (query.personalFit) {
    if (!PERSONAL_FITS.includes(query.personalFit)) throw badRequest('Vestibilità personale non valida');
    clauses.push('s.personal_fit = ?');
    params.push(query.personalFit);
  }
  if (query.usage) {
    if (!USAGE_LEVELS.includes(query.usage)) throw badRequest('Utilizzo non valido');
    clauses.push('s.usage_level = ?');
    params.push(query.usage);
  }
  if (query.teamId) {
    clauses.push('s.team_id = ?');
    params.push(query.teamId);
  }
  if (query.countryId) {
    clauses.push('s.country_id = ?');
    params.push(query.countryId);
  }
  if (query.leagueId) {
    clauses.push('s.league_id = ?');
    params.push(query.leagueId);
  }
  if (query.brandId) {
    clauses.push('s.brand_id = ?');
    params.push(query.brandId);
  }
  if (query.team) {
    clauses.push('t.name = ? COLLATE NOCASE');
    params.push(query.team);
  }
  if (query.season) {
    clauses.push('s.season = ? COLLATE NOCASE');
    params.push(query.season);
  }
  if (query.locationId) {
    if (query.includeDescendantLocations === '0') {
      clauses.push('s.location_id = ?');
      params.push(query.locationId);
    } else {
      clauses.push(
        `s.location_id IN (
           WITH RECURSIVE descendants(id) AS (
             SELECT id FROM locations WHERE id = ?
             UNION ALL
             SELECT l.id FROM locations l JOIN descendants d ON l.parent_id = d.id
           ) SELECT id FROM descendants
         )`,
      );
      params.push(query.locationId);
    }
  }
  if (query.hasLocation === '1') clauses.push('s.location_id IS NOT NULL');
  if (query.hasLocation === '0') clauses.push('s.location_id IS NULL');
  if (query.hasPhotos === '1') clauses.push('EXISTS (SELECT 1 FROM photos p WHERE p.shirt_id = s.id)');
  if (query.hasPhotos === '0') clauses.push('NOT EXISTS (SELECT 1 FROM photos p WHERE p.shirt_id = s.id)');
  if (query.tag) {
    clauses.push(
      'EXISTS (SELECT 1 FROM shirt_tags st JOIN tags tg ON tg.id = st.tag_id WHERE st.shirt_id = s.id AND tg.name = ? COLLATE NOCASE)',
    );
    params.push(query.tag);
  }
  if (query.purchaseYear) {
    clauses.push('substr(s.purchase_date, 1, 4) = ?');
    params.push(String(query.purchaseYear));
  }
  if (query.minPrice !== undefined) {
    clauses.push('s.purchase_price_cents >= ?');
    params.push(query.minPrice);
  }
  if (query.maxPrice !== undefined) {
    clauses.push('s.purchase_price_cents <= ?');
    params.push(query.maxPrice);
  }
  if (query.minValue !== undefined) {
    clauses.push('s.estimated_value_cents >= ?');
    params.push(query.minValue);
  }
  if (query.maxValue !== undefined) {
    clauses.push('s.estimated_value_cents <= ?');
    params.push(query.maxValue);
  }
  if (query.createdFrom) {
    clauses.push('s.created_at >= ?');
    params.push(`${query.createdFrom}T00:00:00.000Z`);
  }
  if (query.createdTo) {
    clauses.push('s.created_at <= ?');
    params.push(`${query.createdTo}T23:59:59.999Z`);
  }

  return { sql: clauses.join(' AND '), params };
}

const SORT_COLUMNS: Record<string, string> = {
  code: 's.id',
  team: 't.name COLLATE NOCASE',
  season: 's.season COLLATE NOCASE',
  purchase_date: 's.purchase_date',
  created_at: 's.created_at',
  purchase_price: 's.purchase_price_cents',
  estimated_value: 's.estimated_value_cents',
  updated_at: 's.updated_at',
};

export function listShirts(db: Db, query: ShirtListQuery): ShirtListResult {
  const { sql: where, params } = buildWhere(db, query);
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS n FROM shirts s LEFT JOIN teams t ON t.id = s.team_id WHERE ${where}`)
      .get(...params) as { n: number }
  ).n;
  const sortColumn = SORT_COLUMNS[query.sort] ?? 's.updated_at';
  const dir = query.dir === 'asc' ? 'ASC' : 'DESC';
  const offset = (query.page - 1) * query.pageSize;
  const rows = db
    .prepare(
      `${SELECT_BASE} WHERE ${where}
       ORDER BY (${sortColumn}) IS NULL ASC, ${sortColumn} ${dir}, s.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, query.pageSize, offset) as ShirtRow[];

  const ids = rows.map((row) => row.id);
  const primaries = primaryPhotosForShirts(db, ids);
  const tags = tagsForShirts(db, ids);
  const locationPaths = new Map(flattenLocations(listLocations(db)).map((item) => [item.id, item.path]));
  const items = rows.map((row) => {
    const withPath = { ...row, location_path: row.location_id ? (locationPaths.get(row.location_id) ?? '') : '' };
    const summary = rowToSummary(db, withPath, primaries.get(row.id) ?? null, tags.get(row.id) ?? []);
    return summary;
  });
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

function resolveLocationId(db: Db, locationId: number | null | undefined): number | null {
  if (locationId === undefined || locationId === null) return null;
  const row = db.prepare('SELECT id FROM locations WHERE id = ?').get(locationId);
  if (!row) throw badRequest('Posizione fisica non trovata');
  return locationId;
}

function writeValues(db: Db, input: ShirtWrite) {
  return {
    teamId: ensureLookup(db, 'teams', input.team),
    category: input.category,
    countryId: ensureLookup(db, 'countries', input.country),
    leagueId: ensureLookup(db, 'leagues', input.league),
    season: input.season,
    kitType: input.kitType,
    brandId: ensureLookup(db, 'brands', input.brand),
    size: input.size,
    sizeCustom: input.size === 'custom' ? input.sizeCustom : null,
    modelFit: input.modelFit,
    personalFit: input.personalFit,
    chestWidthCm: input.chestWidthCm,
    lengthCm: input.lengthCm,
    customized: fromBool(input.customized),
    playerName: input.playerName,
    number: input.number,
    sponsor: input.sponsor,
    authenticity: input.authenticity,
    version: input.version,
    productCode: input.productCode,
    condition: input.condition,
    tagsPresent: fromBool(input.tagsPresent),
    purchasePriceCents: input.purchasePriceCents,
    estimatedValueCents: input.estimatedValueCents,
    purchaseDate: input.purchaseDate,
    source: input.source,
    usageLevel: input.usage,
    favorite: input.favorite === undefined ? false : input.favorite,
    status: input.status ?? 'in_collection',
    locationId: resolveLocationId(db, input.locationId),
    notes: input.notes,
  };
}

export function createShirt(db: Db, input: ShirtWrite): ShirtDetail {
  const now = nowIso();
  const tx = db.transaction(() => {
    const values = writeValues(db, input);
    const result = db
      .prepare(
        `INSERT INTO shirts (
          team_id, category, country_id, league_id, season, kit_type, brand_id, size, size_custom,
          model_fit, personal_fit, chest_width_cm, length_cm, customized, player_name, shirt_number,
          sponsor, authenticity, version, product_code, condition, tags_present, purchase_price_cents,
          estimated_value_cents, purchase_date, source, usage_level, favorite, status, location_id, notes,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        values.teamId,
        values.category,
        values.countryId,
        values.leagueId,
        values.season,
        values.kitType,
        values.brandId,
        values.size,
        values.sizeCustom,
        values.modelFit,
        values.personalFit,
        values.chestWidthCm,
        values.lengthCm,
        values.customized,
        values.playerName,
        values.number,
        values.sponsor,
        values.authenticity,
        values.version,
        values.productCode,
        values.condition,
        values.tagsPresent,
        values.purchasePriceCents,
        values.estimatedValueCents,
        values.purchaseDate,
        values.source,
        values.usageLevel,
        values.favorite ? 1 : 0,
        values.status,
        values.locationId,
        values.notes,
        now,
        now,
      );
    const id = Number(result.lastInsertRowid);
    replaceShirtTags(db, id, input.tags ?? []);
    replaceShirtPatches(db, id, input.patches ?? []);
    if (values.locationId) {
      recordLocationMove(db, {
        shirtId: id,
        fromId: null,
        toId: values.locationId,
        source: 'initial',
        movedAt: now,
        note: 'Posizione iniziale',
      });
    }
    syncShirtFts(db, id);
    return id;
  });
  const id = tx();
  return getShirt(db, id);
}

const FIELD_MAP: Record<string, { column: string; kind: 'text' | 'number' | 'bool' }> = {
  category: { column: 'category', kind: 'text' },
  season: { column: 'season', kind: 'text' },
  kitType: { column: 'kit_type', kind: 'text' },
  size: { column: 'size', kind: 'text' },
  sizeCustom: { column: 'size_custom', kind: 'text' },
  modelFit: { column: 'model_fit', kind: 'text' },
  personalFit: { column: 'personal_fit', kind: 'text' },
  chestWidthCm: { column: 'chest_width_cm', kind: 'number' },
  lengthCm: { column: 'length_cm', kind: 'number' },
  customized: { column: 'customized', kind: 'bool' },
  playerName: { column: 'player_name', kind: 'text' },
  number: { column: 'shirt_number', kind: 'text' },
  sponsor: { column: 'sponsor', kind: 'text' },
  authenticity: { column: 'authenticity', kind: 'text' },
  version: { column: 'version', kind: 'text' },
  productCode: { column: 'product_code', kind: 'text' },
  condition: { column: 'condition', kind: 'text' },
  tagsPresent: { column: 'tags_present', kind: 'bool' },
  purchasePriceCents: { column: 'purchase_price_cents', kind: 'number' },
  estimatedValueCents: { column: 'estimated_value_cents', kind: 'number' },
  purchaseDate: { column: 'purchase_date', kind: 'text' },
  source: { column: 'source', kind: 'text' },
  usage: { column: 'usage_level', kind: 'text' },
  notes: { column: 'notes', kind: 'text' },
};

export function updateShirt(
  db: Db,
  id: number,
  input: ShirtWrite | Partial<ShirtWrite>,
  touchedKeys?: Iterable<string>,
  options: { bulkId?: string; source?: string; skipFts?: boolean } = {},
): ShirtDetail {
  const existing = getRow(db, id, true);
  const touched = new Set(touchedKeys ?? Object.keys(input));
  const now = nowIso();
  const tx = db.transaction(() => {
    const sets: string[] = [];
    const values: unknown[] = [];

    if (touched.has('team')) {
      sets.push('team_id = ?');
      values.push(ensureLookup(db, 'teams', input.team));
    }
    if (touched.has('country')) {
      sets.push('country_id = ?');
      values.push(ensureLookup(db, 'countries', input.country));
    }
    if (touched.has('league')) {
      sets.push('league_id = ?');
      values.push(ensureLookup(db, 'leagues', input.league));
    }
    if (touched.has('brand')) {
      sets.push('brand_id = ?');
      values.push(ensureLookup(db, 'brands', input.brand));
    }
    if (touched.has('favorite')) {
      sets.push('favorite = ?');
      values.push(input.favorite ? 1 : 0);
    }
    if (touched.has('status')) {
      sets.push('status = ?');
      values.push(input.status ?? 'in_collection');
    }
    if (touched.has('size') || touched.has('sizeCustom')) {
      const newSize = touched.has('size') ? input.size : existing.size;
      sets.push('size = ?');
      values.push(newSize);
      sets.push('size_custom = ?');
      values.push(newSize === 'custom' ? (touched.has('sizeCustom') ? input.sizeCustom : existing.size_custom) : null);
    }
    for (const [key, mapping] of Object.entries(FIELD_MAP)) {
      if (key === 'size' || key === 'sizeCustom') continue;
      if (!touched.has(key)) continue;
      sets.push(`${mapping.column} = ?`);
      const raw = (input as Record<string, unknown>)[key];
      if (mapping.kind === 'bool') values.push(fromBool(raw as boolean | null));
      else if (mapping.kind === 'number') values.push(raw ?? null);
      else values.push(raw ?? null);
    }
    let newLocationId = existing.location_id;
    if (touched.has('locationId')) {
      newLocationId = resolveLocationId(db, input.locationId);
      sets.push('location_id = ?');
      values.push(newLocationId);
    }
    if (sets.length > 0) {
      sets.push('updated_at = ?');
      values.push(now, id);
      db.prepare(`UPDATE shirts SET ${sets.join(', ')} WHERE id = ?`).run(...values);
    } else if (touched.size > 0) {
      db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(now, id);
    }
    if (touched.has('tags') && input.tags) replaceShirtTags(db, id, input.tags);
    if (touched.has('patches') && input.patches) replaceShirtPatches(db, id, input.patches);
    if (touched.has('locationId') && newLocationId !== existing.location_id) {
      recordLocationMove(db, {
        shirtId: id,
        fromId: existing.location_id,
        toId: newLocationId,
        movedAt: now,
        bulkId: options.bulkId ?? null,
        source: options.source ?? 'single',
      });
    }
    if (!options.skipFts) syncShirtFts(db, id);
  });
  tx();
  return getShirt(db, id);
}

export function trashShirts(db: Db, ids: number[]): number {
  const now = nowIso();
  const stmt = db.prepare('UPDATE shirts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL');
  let count = 0;
  const tx = db.transaction(() => {
    for (const id of ids) count += stmt.run(now, now, id).changes;
  });
  tx();
  return count;
}

export function restoreShirts(db: Db, ids: number[]): number {
  const now = nowIso();
  const stmt = db.prepare(
    'UPDATE shirts SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL',
  );
  let count = 0;
  const tx = db.transaction(() => {
    for (const id of ids) count += stmt.run(now, id).changes;
  });
  tx();
  return count;
}

export function permanentlyDeleteShirts(db: Db, uploadsDir: string, ids: number[]): number {
  const stmt = db.prepare('DELETE FROM shirts WHERE id = ?');
  let count = 0;
  const tx = db.transaction(() => {
    for (const id of ids) {
      const changes = stmt.run(id).changes;
      if (changes > 0) {
        count += changes;
        db.prepare('DELETE FROM shirts_fts WHERE shirt_id = ?').run(id);
      }
    }
  });
  tx();
  for (const id of ids) {
    fs.rmSync(path.join(uploadsDir, String(id)), { recursive: true, force: true });
  }
  return count;
}

export function bulkAction(db: Db, uploadsDir: string, action: BulkAction): { updated: number; skipped: number } {
  switch (action.action) {
    case 'trash': {
      const updated = trashShirts(db, action.ids);
      return { updated, skipped: action.ids.length - updated };
    }
    case 'restore':
      return { updated: restoreShirts(db, action.ids), skipped: 0 };
    case 'delete':
      return { updated: permanentlyDeleteShirts(db, uploadsDir, action.ids), skipped: 0 };
    case 'status': {
      const stmt = db.prepare('UPDATE shirts SET status = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL');
      const now = nowIso();
      let updated = 0;
      db.transaction(() => {
        for (const id of action.ids) updated += stmt.run(action.status, now, id).changes;
      })();
      return { updated, skipped: action.ids.length - updated };
    }
    case 'update': {
      let updated = 0;
      let skipped = 0;
      const bulkId = randomId();
      const fields = action.fields as ShirtWrite;
      const touched = Object.keys(fields);
      const tx = db.transaction(() => {
        for (const id of action.ids) {
          try {
            updateShirt(db, id, fields, touched, { bulkId, source: 'bulk' });
            updated += 1;
          } catch {
            skipped += 1;
          }
        }
      });
      tx();
      return { updated, skipped };
    }
    case 'move': {
      const updated = moveShirts(db, action.ids, action.locationId, { source: 'bulk', note: 'Spostamento massivo' });
      return { updated, skipped: action.ids.length - updated };
    }
    default:
      throw badRequest('Azione non supportata');
  }
}

export function findDuplicates(
  db: Db,
  params: {
    teamId: number | null;
    season: string | null;
    playerName: string | null;
    number: string | null;
    productCode: string | null;
  },
  excludeId?: number,
): DuplicateWarning[] {
  const hasSignal = Boolean(params.playerName || params.number || params.productCode);
  if (!hasSignal) return [];
  const rows = db
    .prepare(
      `${SELECT_BASE}
       WHERE s.deleted_at IS NULL
         AND (? IS NULL OR s.id != ?)
         AND (
           (? IS NOT NULL AND s.product_code IS NOT NULL AND s.product_code = ? COLLATE NOCASE)
           OR (? IS NOT NULL AND s.player_name IS NOT NULL AND s.player_name = ? COLLATE NOCASE AND s.team_id IS ? AND (s.season IS ? OR ? IS NULL))
           OR (? IS NOT NULL AND s.shirt_number = ? AND s.team_id IS ? AND (s.season IS ? OR ? IS NULL))
         )
       LIMIT 10`,
    )
    .all(
      excludeId ?? null,
      excludeId ?? null,
      params.productCode,
      params.productCode,
      params.playerName,
      params.playerName,
      params.teamId,
      params.season,
      params.season,
      params.number,
      params.number,
      params.teamId,
      params.season,
      params.season,
    ) as ShirtRow[];
  const primaries = primaryPhotosForShirts(
    db,
    rows.map((row) => row.id),
  );
  const tags = tagsForShirts(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => {
    const reasons: string[] = [];
    if (params.productCode && row.product_code?.toLowerCase() === params.productCode.toLowerCase())
      reasons.push('Stesso codice prodotto');
    if (params.playerName && row.player_name?.toLowerCase() === params.playerName.toLowerCase())
      reasons.push('Stesso giocatore');
    if (params.number && row.shirt_number === params.number) reasons.push('Stesso numero');
    if (row.team_name && params.teamId === row.team_id) reasons.push('Stessa squadra');
    return {
      shirt: rowToSummary(db, row, primaries.get(row.id) ?? null, tags.get(row.id) ?? []),
      reasons,
    };
  });
}

export function duplicatesForShirt(db: Db, id: number): DuplicateWarning[] {
  const shirt = getShirt(db, id);
  return findDuplicates(
    db,
    {
      teamId: shirt.teamId,
      season: shirt.season,
      playerName: shirt.playerName,
      number: shirt.number,
      productCode: shirt.productCode,
    },
    id,
  );
}

export function duplicateShirt(db: Db, config: { uploadsDir: string }, id: number): ShirtDetail {
  const source = getShirt(db, id);
  if (source.deletedAt) throw conflict('Ripristina la maglietta prima di duplicarla');
  const now = nowIso();
  const newId = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO shirts (
          team_id, category, country_id, league_id, season, kit_type, brand_id, size, size_custom,
          model_fit, personal_fit, chest_width_cm, length_cm, customized, player_name, shirt_number,
          sponsor, authenticity, version, product_code, condition, tags_present, purchase_price_cents,
          estimated_value_cents, purchase_date, source, usage_level, favorite, status, location_id, notes,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        source.teamId,
        source.category,
        source.country ? ensureLookup(db, 'countries', source.country) : null,
        source.league ? ensureLookup(db, 'leagues', source.league) : null,
        source.season,
        source.kitType,
        source.brand ? ensureLookup(db, 'brands', source.brand) : null,
        source.size,
        source.sizeCustom,
        source.modelFit,
        source.personalFit,
        source.chestWidthCm,
        source.lengthCm,
        fromBool(source.customized),
        source.playerName,
        source.number,
        source.sponsor,
        source.authenticity,
        source.version,
        source.productCode,
        source.condition,
        fromBool(source.tagsPresent),
        source.purchasePriceCents,
        source.estimatedValueCents,
        source.purchaseDate,
        source.source,
        source.usage,
        source.favorite ? 1 : 0,
        'in_collection',
        source.location?.id ?? null,
        source.notes,
        now,
        now,
      );
    const copyId = Number(result.lastInsertRowid);
    replaceShirtTags(db, copyId, source.tags);
    replaceShirtPatches(db, copyId, source.patches);

    const dir = path.join(config.uploadsDir, String(copyId));
    const sourceDir = path.join(config.uploadsDir, String(source.id));
    if (source.photos.length > 0) ensurePrivateDir(dir);
    for (const photo of source.photos) {
      const newFilename = randomId();
      const suffixes = [
        ['-display.webp', '-display.webp'],
        ['-thumb.webp', '-thumb.webp'],
      ] as const;
      for (const [oldSuffix, newSuffix] of suffixes) {
        const oldFile = path.join(sourceDir, `${photoFilenameFromUrl(photo.displayUrl)}${oldSuffix}`);
        const newFile = path.join(dir, `${newFilename}${newSuffix}`);
        if (fs.existsSync(oldFile)) copyPrivateFile(oldFile, newFile);
      }
      let originalExt: string | null = null;
      if (photo.originalUrl) {
        const ext = photo.originalUrl.split('.').pop() ?? null;
        originalExt = ext;
        const oldFile = path.join(sourceDir, `${photoFilenameFromUrl(photo.displayUrl)}-original.${ext}`);
        if (fs.existsSync(oldFile)) copyPrivateFile(oldFile, path.join(dir, `${newFilename}-original.${ext}`));
      } else {
        originalExt = null;
      }
      db.prepare(
        `INSERT INTO photos (shirt_id, filename, original_filename, mime_type, width, height, size_bytes, kind, sort_order, is_primary, rotation, has_original, original_ext, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        copyId,
        newFilename,
        photo.originalFilename,
        'image/webp',
        photo.width,
        photo.height,
        photo.sizeBytes,
        photo.kind,
        photo.sortOrder,
        photo.isPrimary ? 1 : 0,
        photo.rotation,
        photo.originalUrl ? 1 : 0,
        originalExt,
        now,
      );
    }
    if (source.location?.id) {
      recordLocationMove(db, {
        shirtId: copyId,
        fromId: null,
        toId: source.location.id,
        source: 'duplicate',
        movedAt: now,
        note: `Duplicata da ${source.code}`,
      });
    }
    syncShirtFts(db, copyId);
    return copyId;
  })();
  return getShirt(db, newId);
}

function photoFilenameFromUrl(url: string): string {
  const base = url.split('/').pop() ?? '';
  return base.replace(/-(?:display|thumb)\.webp$/, '').replace(/-original\..+$/, '');
}

export function unpositionedShirts(db: Db, query: ShirtListQuery): ShirtListResult {
  return listShirts(db, { ...query, hasLocation: '0' });
}
