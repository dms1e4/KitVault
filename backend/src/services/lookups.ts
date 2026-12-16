import type { Db } from '../db/index.js';
import { nowIso } from '../lib/utils.js';

export type LookupTable = 'teams' | 'countries' | 'leagues' | 'brands';

const TABLES: readonly LookupTable[] = ['teams', 'countries', 'leagues', 'brands'];

export function assertLookupTable(table: string): asserts table is LookupTable {
  if (!TABLES.includes(table as LookupTable)) throw new Error(`Tabella lookup non valida: ${table}`);
}

export function ensureLookup(db: Db, table: LookupTable, name: string | null | undefined): number | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const existing = db.prepare(`SELECT id FROM ${table} WHERE name = ? COLLATE NOCASE`).get(trimmed) as
    { id: number } | undefined;
  if (existing) return existing.id;
  const result = db.prepare(`INSERT INTO ${table} (name, created_at) VALUES (?, ?)`).run(trimmed, nowIso());
  return Number(result.lastInsertRowid);
}

export function getLookupName(db: Db, table: LookupTable, id: number | null): string | null {
  if (!id) return null;
  const row = db.prepare(`SELECT name FROM ${table} WHERE id = ?`).get(id) as { name: string } | undefined;
  return row?.name ?? null;
}

export function ensureTag(db: Db, name: string): number {
  const trimmed = name.trim();
  const existing = db.prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE').get(trimmed) as
    { id: number } | undefined;
  if (existing) return existing.id;
  return Number(db.prepare('INSERT INTO tags (name, created_at) VALUES (?, ?)').run(trimmed, nowIso()).lastInsertRowid);
}

export function ensurePatch(db: Db, name: string): number {
  const trimmed = name.trim();
  const existing = db.prepare('SELECT id FROM patches WHERE name = ? COLLATE NOCASE').get(trimmed) as
    { id: number } | undefined;
  if (existing) return existing.id;
  return Number(
    db.prepare('INSERT INTO patches (name, created_at) VALUES (?, ?)').run(trimmed, nowIso()).lastInsertRowid,
  );
}

function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(trimmed);
  }
  return output;
}

export function replaceShirtTags(db: Db, shirtId: number, names: string[]): void {
  db.prepare('DELETE FROM shirt_tags WHERE shirt_id = ?').run(shirtId);
  const insert = db.prepare('INSERT OR IGNORE INTO shirt_tags (shirt_id, tag_id) VALUES (?, ?)');
  for (const name of dedupeNames(names)) insert.run(shirtId, ensureTag(db, name));
}

export function replaceShirtPatches(db: Db, shirtId: number, names: string[]): void {
  db.prepare('DELETE FROM shirt_patches WHERE shirt_id = ?').run(shirtId);
  const insert = db.prepare('INSERT OR IGNORE INTO shirt_patches (shirt_id, patch_id) VALUES (?, ?)');
  for (const name of dedupeNames(names)) insert.run(shirtId, ensurePatch(db, name));
}

export function tagsForShirts(db: Db, shirtIds: number[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  if (shirtIds.length === 0) return map;
  const placeholders = shirtIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT st.shirt_id, t.name FROM shirt_tags st JOIN tags t ON t.id = st.tag_id
       WHERE st.shirt_id IN (${placeholders}) ORDER BY t.name COLLATE NOCASE`,
    )
    .all(...shirtIds) as { shirt_id: number; name: string }[];
  for (const row of rows) {
    const list = map.get(row.shirt_id) ?? [];
    list.push(row.name);
    map.set(row.shirt_id, list);
  }
  return map;
}

export function patchesForShirt(db: Db, shirtId: number): string[] {
  return (
    db
      .prepare(
        `SELECT p.name FROM shirt_patches sp JOIN patches p ON p.id = sp.patch_id
         WHERE sp.shirt_id = ? ORDER BY p.name COLLATE NOCASE`,
      )
      .all(shirtId) as { name: string }[]
  ).map((row) => row.name);
}
