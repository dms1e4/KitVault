import fs from 'node:fs';
import path from 'node:path';
import type { ExternalTeamProvider, TeamDto } from '@kitvault/shared';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { syncLookupFts } from '../db/fts.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { renderTeamLogo } from '../lib/images.js';
import { ensurePrivateDir, writePrivateFile } from '../lib/permissions.js';
import { nowIso, randomId } from '../lib/utils.js';

interface TeamAggregateRow {
  id: number;
  name: string;
  logo_filename: string | null;
  external_provider: string | null;
  external_id: string | null;
  shirtCount: number;
  favorites: number;
  national: number;
  firstSeason: string | null;
  lastSeason: string | null;
  lastUpdated: string | null;
}

export interface TeamRecord {
  id: number;
  name: string;
  logo_filename: string | null;
  external_provider: string | null;
  external_id: string | null;
}

const TEAM_AGGREGATE_SELECT = `
  SELECT t.id, t.name, t.logo_filename, t.external_provider, t.external_id,
         COUNT(s.id) AS shirtCount,
         COALESCE(SUM(CASE WHEN s.favorite = 1 THEN 1 ELSE 0 END), 0) AS favorites,
         COALESCE(SUM(CASE WHEN s.category = 'national' THEN 1 ELSE 0 END), 0) AS national,
         MIN(s.season) AS firstSeason,
         MAX(s.season) AS lastSeason,
         MAX(s.updated_at) AS lastUpdated
  FROM teams t
  LEFT JOIN shirts s ON s.team_id = t.id AND s.deleted_at IS NULL
`;

export function teamLogoUrl(filename: string | null): string | null {
  return filename ? `/media/teams/${filename}` : null;
}

function providerValue(value: string | null): ExternalTeamProvider | null {
  return value === 'api_football' ? 'api_football' : null;
}

function mapTeamRow(row: TeamAggregateRow): TeamDto {
  return {
    id: row.id,
    name: row.name,
    logoUrl: teamLogoUrl(row.logo_filename),
    shirtCount: row.shirtCount,
    favorites: row.favorites,
    national: row.national,
    firstSeason: row.firstSeason,
    lastSeason: row.lastSeason,
    lastUpdated: row.lastUpdated,
    externalProvider: providerValue(row.external_provider),
    externalId: row.external_id,
  };
}

export function listTeams(db: Db): TeamDto[] {
  const rows = db
    .prepare(`${TEAM_AGGREGATE_SELECT} GROUP BY t.id ORDER BY t.name COLLATE NOCASE`)
    .all() as TeamAggregateRow[];
  return rows.map(mapTeamRow);
}

export function getTeamById(db: Db, teamId: number): TeamDto {
  const row = db.prepare(`${TEAM_AGGREGATE_SELECT} WHERE t.id = ? GROUP BY t.id`).get(teamId) as
    TeamAggregateRow | undefined;
  if (!row) throw notFound('Squadra non trovata');
  return mapTeamRow(row);
}

export function getTeamRecord(db: Db, teamId: number): TeamRecord {
  const row = db
    .prepare('SELECT id, name, logo_filename, external_provider, external_id FROM teams WHERE id = ?')
    .get(teamId) as TeamRecord | undefined;
  if (!row) throw notFound('Squadra non trovata');
  return row;
}

export function createTeam(db: Db, name: string): TeamDto {
  const trimmed = name.trim();
  if (!trimmed) throw badRequest('Inserisci il nome della squadra');
  const duplicate = db.prepare('SELECT id FROM teams WHERE name = ? COLLATE NOCASE').get(trimmed);
  if (duplicate) throw conflict('Esiste già una squadra con questo nome');
  const result = db.prepare('INSERT INTO teams (name, created_at) VALUES (?, ?)').run(trimmed, nowIso());
  return getTeamById(db, Number(result.lastInsertRowid));
}

export function renameTeam(db: Db, teamId: number, name: string): TeamDto {
  const trimmed = name.trim();
  getTeamRecord(db, teamId);
  const duplicate = db.prepare('SELECT id FROM teams WHERE name = ? COLLATE NOCASE AND id != ?').get(trimmed, teamId);
  if (duplicate) throw conflict('Esiste già una squadra con questo nome');
  db.prepare('UPDATE teams SET name = ? WHERE id = ?').run(trimmed, teamId);
  syncLookupFts(db, 'teams', teamId);
  return getTeamById(db, teamId);
}

function teamLogoDir(config: AppConfig): string {
  return path.join(config.uploadsDir, 'teams');
}

export function removeTeamLogoFile(config: AppConfig, filename: string | null): void {
  if (!filename) return;
  const safe = path.basename(filename);
  if (!safe || safe !== filename) return;
  const file = path.join(teamLogoDir(config), safe);
  if (fs.existsSync(file)) fs.rmSync(file, { force: true });
}

export async function storeTeamLogo(config: AppConfig, buffer: Buffer): Promise<string> {
  const rendered = await renderTeamLogo(buffer);
  const filename = `${randomId()}.webp`;
  const dir = teamLogoDir(config);
  ensurePrivateDir(dir);
  writePrivateFile(path.join(dir, filename), rendered);
  return filename;
}

export async function setTeamLogo(
  db: Db,
  config: AppConfig,
  teamId: number,
  buffer: Buffer,
): Promise<{ logoUrl: string }> {
  const existing = getTeamRecord(db, teamId);
  const filename = await storeTeamLogo(config, buffer);
  db.prepare('UPDATE teams SET logo_filename = ? WHERE id = ?').run(filename, teamId);
  removeTeamLogoFile(config, existing.logo_filename);
  return { logoUrl: `/media/teams/${filename}` };
}

export function removeTeamLogo(db: Db, config: AppConfig, teamId: number): { ok: true } {
  const existing = getTeamRecord(db, teamId);
  db.prepare('UPDATE teams SET logo_filename = NULL WHERE id = ?').run(teamId);
  removeTeamLogoFile(config, existing.logo_filename);
  return { ok: true };
}
