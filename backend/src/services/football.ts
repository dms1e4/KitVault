import type {
  ApiFootballStatus,
  FootballImportResult,
  FootballLeagueCandidate,
  FootballTeamCandidate,
} from '@kitvault/shared';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { nowIso } from '../lib/utils.js';
import {
  downloadApiFootballLogo,
  getApiFootballTeamsByLeague,
  searchApiFootballLeagues,
  searchApiFootballTeams,
  testApiFootballConnection,
  type ApiFootballTeamData,
} from './api-football.js';
import { getApiFootballKey } from './secrets.js';
import { storeTeamLogo } from './teams.js';

interface ExistingTeamRow {
  id: number;
  name: string;
  logo_filename: string | null;
  external_provider: string | null;
  external_id: string | null;
}

export type FootballImportSource =
  { type: 'search'; query: string } | { type: 'league'; leagueId: number; season: number };

function requireApiFootballKey(config: AppConfig): string {
  const key = getApiFootballKey(config);
  if (!key) {
    throw new AppError(
      400,
      'api_football_not_configured',
      'Configura la chiave API-Football nelle Impostazioni prima di usare questa funzione.',
    );
  }
  return key;
}

function logoErrorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Download del logo non riuscito.';
}

function annotateCandidate(db: Db, team: ApiFootballTeamData): FootballTeamCandidate {
  const linked = db
    .prepare("SELECT id, name FROM teams WHERE external_provider = 'api_football' AND external_id = ?")
    .get(team.externalId) as { id: number; name: string } | undefined;
  const existing =
    linked ??
    (db.prepare('SELECT id, name FROM teams WHERE name = ? COLLATE NOCASE').get(team.name) as
      { id: number; name: string } | undefined);
  return {
    externalId: team.externalId,
    name: team.name,
    country: team.country,
    code: team.code,
    national: team.national,
    logoAvailable: Boolean(team.logoUrl),
    existingTeamId: existing?.id ?? null,
    existingTeamName: existing?.name ?? null,
    linked: Boolean(linked),
  };
}

export async function getFootballStatus(config: AppConfig): Promise<ApiFootballStatus> {
  const key = requireApiFootballKey(config);
  const account = await testApiFootballConnection(config, key);
  return { configured: true, ...account };
}

export async function searchFootballTeams(db: Db, config: AppConfig, query: string): Promise<FootballTeamCandidate[]> {
  const key = requireApiFootballKey(config);
  const teams = await searchApiFootballTeams(config, key, query);
  return teams.map((team) => annotateCandidate(db, team));
}

export async function searchFootballLeagues(
  _db: Db,
  config: AppConfig,
  query: string,
): Promise<FootballLeagueCandidate[]> {
  const key = requireApiFootballKey(config);
  return searchApiFootballLeagues(config, key, query);
}

export async function getFootballTeamsByLeague(
  db: Db,
  config: AppConfig,
  leagueId: number,
  season: number,
): Promise<FootballTeamCandidate[]> {
  const key = requireApiFootballKey(config);
  const teams = await getApiFootballTeamsByLeague(config, key, leagueId, season);
  return teams.map((team) => annotateCandidate(db, team));
}

async function storeProviderLogo(config: AppConfig, logoUrl: string): Promise<string> {
  const buffer = await downloadApiFootballLogo(config, logoUrl);
  return storeTeamLogo(config, buffer);
}

export async function importFootballTeams(
  db: Db,
  config: AppConfig,
  source: FootballImportSource,
  externalIds: string[],
): Promise<FootballImportResult> {
  const key = requireApiFootballKey(config);
  const providerTeams =
    source.type === 'search'
      ? await searchApiFootballTeams(config, key, source.query)
      : await getApiFootballTeamsByLeague(config, key, source.leagueId, source.season);
  const byId = new Map(providerTeams.map((team) => [team.externalId, team]));
  const uniqueIds = [...new Set(externalIds)];
  const missing = uniqueIds.filter((externalId) => !byId.has(externalId));
  if (missing.length > 0) {
    throw new AppError(
      400,
      'football_team_not_found',
      `Alcune squadre non sono più presenti nei risultati API-Football (${missing.slice(0, 5).join(', ')}). Ripeti la ricerca.`,
    );
  }

  const result: FootballImportResult = { imported: 0, updated: 0, skipped: 0, warnings: [] };
  for (const externalId of uniqueIds) {
    const candidate = byId.get(externalId);
    if (!candidate) continue;
    const linked = db
      .prepare(
        "SELECT id, name, logo_filename, external_provider, external_id FROM teams WHERE external_provider = 'api_football' AND external_id = ?",
      )
      .get(candidate.externalId) as ExistingTeamRow | undefined;
    if (linked) {
      if (!linked.logo_filename && candidate.logoUrl) {
        try {
          const filename = await storeProviderLogo(config, candidate.logoUrl);
          db.prepare('UPDATE teams SET logo_filename = ? WHERE id = ?').run(filename, linked.id);
          result.updated += 1;
        } catch (error) {
          result.skipped += 1;
          result.warnings.push({ name: candidate.name, message: `Logo non scaricato: ${logoErrorText(error)}` });
        }
      } else {
        result.skipped += 1;
      }
      continue;
    }

    const byName = db
      .prepare(
        'SELECT id, name, logo_filename, external_provider, external_id FROM teams WHERE name = ? COLLATE NOCASE',
      )
      .get(candidate.name) as ExistingTeamRow | undefined;
    if (byName) {
      if (byName.external_provider || byName.external_id) {
        result.skipped += 1;
        result.warnings.push({
          name: candidate.name,
          message: 'Nome già associato a un’altra squadra API-Football: la squadra non è stata modificata.',
        });
        continue;
      }
      let logoFilename = byName.logo_filename;
      let logoWarning: string | null = null;
      if (!logoFilename && candidate.logoUrl) {
        try {
          logoFilename = await storeProviderLogo(config, candidate.logoUrl);
        } catch (error) {
          logoWarning = logoErrorText(error);
        }
      }
      db.prepare(
        "UPDATE teams SET external_provider = 'api_football', external_id = ?, logo_filename = ? WHERE id = ?",
      ).run(candidate.externalId, logoFilename, byName.id);
      result.updated += 1;
      if (logoWarning) {
        result.warnings.push({
          name: candidate.name,
          message: `Squadra collegata, logo non scaricato: ${logoWarning}`,
        });
      }
      continue;
    }

    let logoFilename: string | null = null;
    let logoWarning: string | null = null;
    if (candidate.logoUrl) {
      try {
        logoFilename = await storeProviderLogo(config, candidate.logoUrl);
      } catch (error) {
        logoWarning = logoErrorText(error);
      }
    }
    db.prepare(
      "INSERT INTO teams (name, logo_filename, external_provider, external_id, created_at) VALUES (?, ?, 'api_football', ?, ?)",
    ).run(candidate.name, logoFilename, candidate.externalId, nowIso());
    result.imported += 1;
    if (logoWarning) {
      result.warnings.push({ name: candidate.name, message: `Squadra importata, logo non scaricato: ${logoWarning}` });
    }
  }
  return result;
}
