import type { LocationDto, LocationHistoryDto, LocationType } from '@kitvault/shared';
import type { Db } from '../db/index.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { nowIso, randomId, slugify } from '../lib/utils.js';

interface LocationRow {
  id: number;
  code: string;
  name: string;
  parent_id: number | null;
  type: LocationType;
  description: string | null;
  photo_filename: string | null;
  capacity: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface LocationInput {
  name: string;
  code?: string;
  parentId?: number | null;
  type: LocationType;
  description?: string | null;
  capacity?: number | null;
  sortOrder?: number;
}

export function photoUrlForLocation(filename: string | null): string | null {
  return filename ? `/media/locations/${filename}-display.webp` : null;
}

function generateCode(db: Db, name: string): string {
  const base = slugify(name) || 'POS';
  let candidate = base;
  let counter = 2;
  while (db.prepare('SELECT 1 FROM locations WHERE code = ? COLLATE NOCASE').get(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
    if (counter > 999) candidate = `${base}-${Math.floor(Math.random() * 100000)}`;
  }
  return candidate;
}

export function getLocationRow(db: Db, id: number): LocationRow {
  const row = db.prepare('SELECT * FROM locations WHERE id = ?').get(id) as LocationRow | undefined;
  if (!row) throw notFound('Posizione non trovata');
  return row;
}

export function locationPath(db: Db, id: number | null): string {
  if (!id) return '';
  const parts: string[] = [];
  const seen = new Set<number>();
  let current: number | null = id;
  while (current) {
    if (seen.has(current)) break;
    seen.add(current);
    const row: LocationRow | undefined = db.prepare('SELECT * FROM locations WHERE id = ?').get(current) as
      LocationRow | undefined;
    if (!row) break;
    parts.unshift(row.name);
    current = row.parent_id;
  }
  return parts.join(' › ');
}

export function descendantIds(db: Db, id: number): number[] {
  const rows = db
    .prepare(
      `WITH RECURSIVE descendants(id) AS (
         SELECT id FROM locations WHERE id = ?
         UNION ALL
         SELECT l.id FROM locations l JOIN descendants d ON l.parent_id = d.id
       )
       SELECT id FROM descendants`,
    )
    .all(id) as { id: number }[];
  return rows.map((row) => row.id);
}

export function listLocations(db: Db): LocationDto[] {
  const rows = db
    .prepare('SELECT * FROM locations ORDER BY sort_order ASC, name COLLATE NOCASE ASC')
    .all() as LocationRow[];
  const directCounts = new Map(
    (
      db
        .prepare(
          `SELECT location_id, COUNT(*) AS n FROM shirts
           WHERE deleted_at IS NULL AND location_id IS NOT NULL GROUP BY location_id`,
        )
        .all() as { location_id: number; n: number }[]
    ).map((row) => [row.location_id, row.n]),
  );

  const byParent = new Map<number | null, LocationDto[]>();
  const byId = new Map<number, LocationDto>();
  const pathById = new Map<number, string>();

  for (const row of rows) {
    const dto: LocationDto = {
      id: row.id,
      name: row.name,
      code: row.code,
      parentId: row.parent_id,
      type: row.type,
      description: row.description,
      capacity: row.capacity,
      sortOrder: row.sort_order,
      photoUrl: photoUrlForLocation(row.photo_filename),
      shirtCount: 0,
      directShirtCount: directCounts.get(row.id) ?? 0,
      occupancy: null,
      path: '',
      depth: 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      children: [],
    };
    byId.set(row.id, dto);
    const siblings = byParent.get(row.parent_id) ?? [];
    siblings.push(dto);
    byParent.set(row.parent_id, siblings);
  }

  // Radici: parent inesistente o padre mancante.
  const roots: LocationDto[] = [];
  for (const dto of byId.values()) {
    if (dto.parentId !== null && byId.has(dto.parentId)) continue;
    roots.push(dto);
  }

  const finalize = (node: LocationDto, parentPath: string, depth: number, seen: Set<number>): number => {
    if (seen.has(node.id)) return 0;
    seen.add(node.id);
    node.path = parentPath ? `${parentPath} › ${node.name}` : node.name;
    node.depth = depth;
    node.children = (byParent.get(node.id) ?? []).filter((child) => !seen.has(child.id));
    pathById.set(node.id, node.path);
    let total = node.directShirtCount;
    for (const child of node.children) total += finalize(child, node.path, depth + 1, seen);
    node.shirtCount = total;
    node.occupancy = node.capacity && node.capacity > 0 ? Math.round((total / node.capacity) * 1000) / 10 : null;
    return total;
  };

  for (const root of roots) finalize(root, '', 0, new Set());
  // Eventuali nodi ciclici diventano radici isolate per non sparire.
  for (const dto of byId.values()) {
    if (!pathById.has(dto.id)) {
      dto.children = [];
      finalize(dto, '', 0, new Set());
    }
  }

  const sortTree = (nodes: LocationDto[]) => {
    nodes.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'it'));
    for (const node of nodes) sortTree(node.children);
  };
  sortTree(roots);
  return roots;
}

export function getLocation(db: Db, id: number): LocationDto {
  const row = getLocationRow(db, id);
  const all = flattenLocations(listLocations(db));
  const found = all.find((item) => item.id === id);
  if (!found) {
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      parentId: row.parent_id,
      type: row.type,
      description: row.description,
      capacity: row.capacity,
      sortOrder: row.sort_order,
      photoUrl: photoUrlForLocation(row.photo_filename),
      shirtCount: 0,
      directShirtCount: 0,
      occupancy: null,
      path: locationPath(db, id),
      depth: 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      children: [],
    };
  }
  return { ...found, children: found.children };
}

export function flattenLocations(nodes: LocationDto[]): LocationDto[] {
  const out: LocationDto[] = [];
  const visit = (node: LocationDto) => {
    out.push(node);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return out;
}

export function assertNoCycle(db: Db, locationId: number | null, parentId: number | null): void {
  if (!locationId || !parentId) return;
  if (locationId === parentId) throw badRequest('Una posizione non può essere figlia di se stessa');
  const descendants = descendantIds(db, locationId);
  if (descendants.includes(parentId)) {
    throw badRequest('Impossibile spostare la posizione sotto una sua discendente');
  }
}

function validateParent(db: Db, parentId: number | null | undefined): number | null {
  if (parentId === null || parentId === undefined) return null;
  getLocationRow(db, parentId);
  return parentId;
}

export function createLocation(db: Db, input: LocationInput): LocationDto {
  const parentId = validateParent(db, input.parentId ?? null);
  const code = input.code?.trim() || generateCode(db, input.name);
  if (db.prepare('SELECT 1 FROM locations WHERE code = ? COLLATE NOCASE').get(code)) {
    throw conflict(`Il codice posizione "${code}" è già in uso`);
  }
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO locations (code, name, parent_id, type, description, capacity, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      code,
      input.name.trim(),
      parentId,
      input.type,
      input.description?.trim() || null,
      input.capacity ?? null,
      input.sortOrder ?? 0,
      now,
      now,
    );
  return getLocation(db, Number(result.lastInsertRowid));
}

export function updateLocation(db: Db, id: number, input: Partial<LocationInput>): LocationDto {
  const existing = getLocationRow(db, id);
  const parentId = input.parentId !== undefined ? validateParent(db, input.parentId) : existing.parent_id;
  assertNoCycle(db, id, parentId);
  if (input.code !== undefined) {
    const code = input.code.trim();
    if (!code) throw badRequest('Il codice posizione non può essere vuoto');
    const duplicate = db.prepare('SELECT id FROM locations WHERE code = ? COLLATE NOCASE AND id != ?').get(code, id);
    if (duplicate) throw conflict(`Il codice posizione "${code}" è già in uso`);
    db.prepare('UPDATE locations SET code = ? WHERE id = ?').run(code, id);
  }
  const fields: string[] = [];
  const values: unknown[] = [];
  if (input.name !== undefined) {
    fields.push('name = ?');
    values.push(input.name.trim());
  }
  if (input.parentId !== undefined) {
    fields.push('parent_id = ?');
    values.push(parentId);
  }
  if (input.type !== undefined) {
    fields.push('type = ?');
    values.push(input.type);
  }
  if (input.description !== undefined) {
    fields.push('description = ?');
    values.push(input.description?.trim() || null);
  }
  if (input.capacity !== undefined) {
    fields.push('capacity = ?');
    values.push(input.capacity);
  }
  if (input.sortOrder !== undefined) {
    fields.push('sort_order = ?');
    values.push(input.sortOrder);
  }
  if (fields.length > 0) {
    fields.push('updated_at = ?');
    values.push(nowIso(), id);
    db.prepare(`UPDATE locations SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }
  return getLocation(db, id);
}

export function recordLocationMove(
  db: Db,
  params: {
    shirtId: number;
    fromId: number | null;
    toId: number | null;
    note?: string | null;
    bulkId?: string | null;
    source?: string;
    movedAt?: string;
  },
): void {
  const from = params.fromId
    ? (db.prepare('SELECT code, name FROM locations WHERE id = ?').get(params.fromId) as
        { code: string; name: string } | undefined)
    : undefined;
  const to = params.toId
    ? (db.prepare('SELECT code, name FROM locations WHERE id = ?').get(params.toId) as
        { code: string; name: string } | undefined)
    : undefined;
  db.prepare(
    `INSERT INTO location_history (shirt_id, from_location_id, to_location_id, from_code, from_name, to_code, to_name, moved_at, note, bulk_id, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    params.shirtId,
    params.fromId,
    params.toId,
    from?.code ?? null,
    from?.name ?? null,
    to?.code ?? null,
    to?.name ?? null,
    params.movedAt ?? nowIso(),
    params.note ?? null,
    params.bulkId ?? null,
    params.source ?? 'single',
  );
}

export function moveShirts(
  db: Db,
  shirtIds: number[],
  locationId: number | null,
  options: { note?: string | null; source?: string } = {},
): number {
  if (locationId !== null) getLocationRow(db, locationId);
  const unique = [...new Set(shirtIds)];
  const placeholders = unique.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id, location_id FROM shirts WHERE id IN (${placeholders}) AND deleted_at IS NULL`)
    .all(...unique) as { id: number; location_id: number | null }[];
  const now = nowIso();
  const bulkId = randomId();
  let moved = 0;
  const tx = db.transaction(() => {
    const update = db.prepare('UPDATE shirts SET location_id = ?, updated_at = ? WHERE id = ?');
    for (const row of rows) {
      if (row.location_id === locationId) continue;
      update.run(locationId, now, row.id);
      recordLocationMove(db, {
        shirtId: row.id,
        fromId: row.location_id,
        toId: locationId,
        note: options.note ?? null,
        bulkId: rows.length > 1 ? bulkId : null,
        source: options.source ?? (rows.length > 1 ? 'bulk' : 'single'),
        movedAt: now,
      });
      moved += 1;
    }
  });
  tx();
  return moved;
}

export function deleteLocation(db: Db, id: number): { photoFilename: string | null } {
  const row = getLocationRow(db, id);
  const shirtRows = db
    .prepare('SELECT id, location_id FROM shirts WHERE location_id = ? AND deleted_at IS NULL')
    .all(id) as { id: number; location_id: number | null }[];
  const now = nowIso();
  const bulkId = randomId();
  const tx = db.transaction(() => {
    db.prepare('UPDATE locations SET parent_id = NULL WHERE parent_id = ?').run(id);
    for (const shirt of shirtRows) {
      recordLocationMove(db, {
        shirtId: shirt.id,
        fromId: id,
        toId: null,
        note: 'Posizione eliminata',
        bulkId,
        source: 'location_delete',
        movedAt: now,
      });
    }
    db.prepare('UPDATE shirts SET location_id = NULL, updated_at = ? WHERE location_id = ?').run(now, id);
    db.prepare('DELETE FROM locations WHERE id = ?').run(id);
  });
  tx();
  return { photoFilename: row.photo_filename };
}

export interface LocationHistoryOptions {
  shirtId?: number;
  locationId?: number;
  limit?: number;
  offset?: number;
}

export function getLocationHistory(
  db: Db,
  options: LocationHistoryOptions = {},
): { items: LocationHistoryDto[]; total: number } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (options.shirtId) {
    clauses.push('h.shirt_id = ?');
    params.push(options.shirtId);
  }
  if (options.locationId) {
    const ids = descendantIds(db, options.locationId);
    clauses.push(
      `(h.from_location_id IN (${ids.map(() => '?').join(',')}) OR h.to_location_id IN (${ids.map(() => '?').join(',')}))`,
    );
    params.push(...ids, ...ids);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const offset = Math.max(options.offset ?? 0, 0);
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM location_history h ${where}`).get(...params) as { n: number }).n;
  const rows = db
    .prepare(
      `SELECT h.*, s.code AS shirt_code, t.name AS team, s.season, s.player_name
       FROM location_history h
       JOIN shirts s ON s.id = h.shirt_id
       LEFT JOIN teams t ON t.id = s.team_id
       ${where}
       ORDER BY h.moved_at DESC, h.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as (Record<string, unknown> & {
    id: number;
    shirt_id: number;
    shirt_code: string;
    team: string | null;
    season: string | null;
    player_name: string | null;
    from_location_id: number | null;
    to_location_id: number | null;
    from_name: string | null;
    to_name: string | null;
    moved_at: string;
    note: string | null;
    bulk_id: string | null;
  })[];

  const items = rows.map((row) => ({
    id: row.id,
    shirtId: row.shirt_id,
    shirtCode: row.shirt_code,
    shirtLabel: [row.team ?? 'Senza squadra', row.season, row.player_name].filter(Boolean).join(' · '),
    fromLocationId: row.from_location_id,
    toLocationId: row.to_location_id,
    fromLabel: row.from_name,
    toLabel: row.to_name,
    movedAt: row.moved_at,
    note: row.note,
    bulkId: row.bulk_id,
  }));
  return { items, total };
}

export function locationCodes(db: Db): Map<string, number> {
  const rows = db.prepare('SELECT code, id FROM locations').all() as { code: string; id: number }[];
  return new Map(rows.map((row) => [row.code.toLowerCase(), row.id]));
}
