import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FootballImportResult, FootballLeagueCandidate, FootballTeamCandidate, TeamDto } from '@kitvault/shared';
import { buildApp } from '../src/app.js';
import { migrations } from '../src/db/migrations.js';
import { openDatabase } from '../src/db/index.js';
import { apiCall, cleanupDir, createAuthedTest, multipartBody, type TestContext } from './helpers.js';

let ctx: TestContext;
let server: http.Server;
let baseUrl = '';
let logoPng: Buffer;
let manualTeamId = 0;
let manualLogoUrl = '';
const providerRequests: { path: string; key: string }[] = [];

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function providerErrorFor(key: string): { status: number; body: unknown } | null {
  if (key === 'bad-key') return { status: 200, body: { errors: { token: 'Invalid API key' }, response: [] } };
  if (key === 'limited-key') {
    return { status: 429, body: { errors: { rateLimit: 'Too many requests. You have exceeded your quota.' } } };
  }
  if (key === 'plan-key') {
    return { status: 200, body: { errors: { plan: 'Free plans do not have access to this season' }, response: [] } };
  }
  return null;
}

function teamEntry(id: number, name: string, logoId: string | null = String(id)) {
  return {
    team: {
      id,
      name,
      code: name.slice(0, 3).toUpperCase(),
      country: 'Italy',
      national: false,
      logo: logoId ? `${baseUrl}/football/teams/${logoId}.png` : null,
    },
    venue: {},
  };
}

async function uploadLogo(teamId: number, buffer: Buffer, filename = 'logo.png', mime = 'image/png') {
  const multipart = multipartBody(buffer, filename, mime);
  return apiCall(ctx.app, 'POST', `/api/meta/teams/${teamId}/logo`, {
    payload: multipart.body,
    cookie: ctx.cookie,
    csrf: ctx.csrf,
    headers: { 'content-type': multipart.contentType },
  });
}

beforeAll(async () => {
  logoPng = await sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 120, b: 80, alpha: 1 } },
  })
    .png()
    .toBuffer();

  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const apiKey = String(req.headers['x-apisports-key'] ?? '');
    providerRequests.push({ path: `${url.pathname}${url.search}`, key: apiKey });

    if (url.pathname === '/status') {
      const providerError = providerErrorFor(apiKey);
      if (providerError) return json(res, providerError.status, providerError.body);
      return json(res, 200, {
        errors: [],
        response: {
          subscription: { plan: 'Free', end: '2026-12-31T00:00:00+00:00' },
          requests: { current: 5, limit_day: 100 },
        },
      });
    }

    if (url.pathname === '/teams') {
      const providerError = providerErrorFor(apiKey);
      if (providerError) return json(res, providerError.status, providerError.body);
      if (url.searchParams.get('search') === 'Nap') {
        return json(res, 200, {
          errors: [],
          response: [
            teamEntry(101, 'Napoli'),
            teamEntry(102, 'Napoli Primavera'),
            teamEntry(103, 'Napoli Broken', 'broken'),
          ],
        });
      }
      if (url.searchParams.get('league') === '135' && url.searchParams.get('season') === '2024') {
        return json(res, 200, {
          errors: [],
          response: [teamEntry(201, 'Juventus'), teamEntry(202, 'Inter')],
        });
      }
      return json(res, 200, { errors: [], response: [] });
    }

    if (url.pathname === '/leagues') {
      const providerError = providerErrorFor(apiKey);
      if (providerError) return json(res, providerError.status, providerError.body);
      if (url.searchParams.get('search') === 'Ser') {
        return json(res, 200, {
          errors: [],
          response: [
            {
              league: { id: 135, name: 'Serie A', type: 'League' },
              country: { name: 'Italy', code: 'IT' },
              seasons: [{ year: 2023 }, { year: 2024 }],
            },
          ],
        });
      }
      return json(res, 200, { errors: [], response: [] });
    }

    if (url.pathname.startsWith('/football/teams/') && url.pathname.endsWith('.png')) {
      if (url.pathname.endsWith('/broken.png')) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(logoPng.length) });
      res.end(logoPng);
      return;
    }

    json(res, 404, { errors: ['not found'], response: [] });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Server mock non avviato');
  baseUrl = `http://127.0.0.1:${address.port}`;

  ctx = await createAuthedTest({ apiFootballBaseUrl: baseUrl, apiFootballMediaBaseUrl: baseUrl });
});

afterAll(async () => {
  await ctx.app.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  cleanupDir(ctx.dir);
});

describe('squadre manuali e logo', () => {
  it('richiede la configurazione della chiave API-Football', async () => {
    const settings = await apiCall(ctx.app, 'GET', '/api/settings', { cookie: ctx.cookie });
    expect(settings.statusCode).toBe(200);
    expect((settings.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(
      false,
    );
    const search = await apiCall(ctx.app, 'GET', '/api/meta/football/teams/search?q=Nap', { cookie: ctx.cookie });
    expect(search.statusCode).toBe(400);
    expect((search.json() as { error: string }).error).toBe('api_football_not_configured');
  });

  it('crea una squadra manuale senza magliette e blocca i duplicati', async () => {
    const created = await apiCall(ctx.app, 'POST', '/api/meta/teams', {
      payload: { name: 'Napoli' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(created.statusCode).toBe(201);
    const team = (created.json() as { team: TeamDto }).team;
    manualTeamId = team.id;
    expect(team.name).toBe('Napoli');
    expect(team.shirtCount).toBe(0);
    expect(team.logoUrl).toBeNull();

    const duplicate = await apiCall(ctx.app, 'POST', '/api/meta/teams', {
      payload: { name: 'napoli' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(duplicate.statusCode).toBe(409);

    const list = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    expect((list.json() as { items: TeamDto[] }).items.some((item) => item.id === manualTeamId)).toBe(true);
  });

  it('carica, sostituisce e rimuove il logo manuale con file protetti', async () => {
    const uploaded = await uploadLogo(manualTeamId, logoPng);
    expect(uploaded.statusCode, uploaded.body).toBe(200);
    manualLogoUrl = (uploaded.json() as { logoUrl: string }).logoUrl;
    expect(manualLogoUrl).toMatch(/^\/media\/teams\/.+\.webp$/);

    const noAuth = await ctx.app.inject({ method: 'GET', url: manualLogoUrl });
    expect(noAuth.statusCode).toBe(401);
    const media = await ctx.app.inject({ method: 'GET', url: manualLogoUrl, headers: { cookie: ctx.cookie } });
    expect(media.statusCode).toBe(200);
    expect(media.headers['content-type']).toContain('image/webp');
    const firstFile = path.join(ctx.config.uploadsDir, 'teams', path.basename(manualLogoUrl));

    const replaced = await uploadLogo(manualTeamId, logoPng);
    expect(replaced.statusCode).toBe(200);
    const secondLogoUrl = (replaced.json() as { logoUrl: string }).logoUrl;
    expect(secondLogoUrl).not.toBe(manualLogoUrl);
    expect(fs.existsSync(firstFile)).toBe(false);

    const removed = await apiCall(ctx.app, 'DELETE', `/api/meta/teams/${manualTeamId}/logo`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(removed.statusCode).toBe(200);
    const secondFile = path.join(ctx.config.uploadsDir, 'teams', path.basename(secondLogoUrl));
    expect(fs.existsSync(secondFile)).toBe(false);
    const list = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    expect((list.json() as { items: TeamDto[] }).items.find((item) => item.id === manualTeamId)?.logoUrl).toBeNull();
  });

  it('rifiuta SVG e file non immagine come logo', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
    const svgResponse = await uploadLogo(manualTeamId, svg, 'logo.svg', 'image/svg+xml');
    expect(svgResponse.statusCode).toBe(400);
    const text = Buffer.from('non una immagine');
    const textResponse = await uploadLogo(manualTeamId, text, 'logo.png', 'image/png');
    expect(textResponse.statusCode).toBe(415);
  });
});

describe('connessione API-Football', () => {
  it('salva la chiave lato server senza restituirla nelle risposte', async () => {
    const save = await apiCall(ctx.app, 'PATCH', '/api/settings', {
      payload: { apiFootballKey: 'test-key' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(save.statusCode).toBe(200);
    expect((save.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(true);
    expect(save.body).not.toContain('test-key');
    const settings = await apiCall(ctx.app, 'GET', '/api/settings', { cookie: ctx.cookie });
    expect((settings.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(
      true,
    );
    expect(settings.body).not.toContain('test-key');
  });

  it('verifica la connessione con header e dati account', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/meta/football/status', { cookie: ctx.cookie });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toMatchObject({
      configured: true,
      plan: 'Free',
      requestsCurrent: 5,
      requestsLimitDay: 100,
    });
    expect(providerRequests.some((item) => item.path === '/status' && item.key === 'test-key')).toBe(true);
  });

  it('mappa correttamente errori di autenticazione, quota e piano', async () => {
    for (const [key, status, code] of [
      ['bad-key', 400, 'api_football_auth'],
      ['limited-key', 429, 'api_football_rate_limit'],
      ['plan-key', 400, 'api_football_plan'],
    ] as const) {
      await apiCall(ctx.app, 'PATCH', '/api/settings', {
        payload: { apiFootballKey: key },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      const response = await apiCall(ctx.app, 'GET', '/api/meta/football/status', { cookie: ctx.cookie });
      expect(response.statusCode, `${key}: ${response.body}`).toBe(status);
      expect((response.json() as { error: string }).error).toBe(code);
      expect(response.body).not.toContain(key);
    }
    await apiCall(ctx.app, 'PATCH', '/api/settings', {
      payload: { apiFootballKey: 'test-key' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
  });
});

describe('ricerca e import squadre API-Football', () => {
  it('cerca squadre per nome e segnala quelle già presenti', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/meta/football/teams/search?q=Nap', { cookie: ctx.cookie });
    expect(response.statusCode, response.body).toBe(200);
    const items = (response.json() as { items: FootballTeamCandidate[] }).items;
    expect(items).toHaveLength(3);
    expect(items.find((item) => item.externalId === '101')).toMatchObject({
      name: 'Napoli',
      existingTeamId: manualTeamId,
      linked: false,
      logoAvailable: true,
    });
    expect(items.find((item) => item.externalId === '102')).toMatchObject({
      name: 'Napoli Primavera',
      existingTeamId: null,
      linked: false,
      logoAvailable: true,
    });
    expect(items.some((item) => 'logoUrl' in item)).toBe(false);
    expect(providerRequests.some((item) => item.path === '/teams?search=Nap' && item.key === 'test-key')).toBe(true);
    const tooShort = await apiCall(ctx.app, 'GET', '/api/meta/football/teams/search?q=Na', { cookie: ctx.cookie });
    expect(tooShort.statusCode).toBe(400);
  });

  it('cerca campionati e carica le squadre per campionato e stagione', async () => {
    const leagues = await apiCall(ctx.app, 'GET', '/api/meta/football/leagues/search?q=Ser', { cookie: ctx.cookie });
    expect(leagues.statusCode, leagues.body).toBe(200);
    const leagueItems = (leagues.json() as { items: FootballLeagueCandidate[] }).items;
    expect(leagueItems).toEqual([{ externalId: '135', name: 'Serie A', country: 'Italy', seasons: [2024, 2023] }]);

    const teams = await apiCall(ctx.app, 'GET', '/api/meta/football/teams?leagueId=135&season=2024', {
      cookie: ctx.cookie,
    });
    expect(teams.statusCode, teams.body).toBe(200);
    const teamItems = (teams.json() as { items: FootballTeamCandidate[] }).items;
    expect(teamItems.map((item) => item.name)).toEqual(['Juventus', 'Inter']);
    expect(providerRequests.some((item) => item.path === '/teams?league=135&season=2024')).toBe(true);
  });

  it('importa squadre, collega quelle manuali, scarica i loghi e segnala i loghi falliti', async () => {
    const response = await apiCall(ctx.app, 'POST', '/api/meta/football/import', {
      payload: {
        source: { type: 'search', query: 'Nap' },
        externalIds: ['101', '102', '103'],
      },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode, response.body).toBe(200);
    const result = response.json() as FootballImportResult;
    expect(result).toMatchObject({ imported: 2, updated: 1, skipped: 0 });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.name).toBe('Napoli Broken');
    expect(result.warnings[0]?.message).toContain('logo non scaricato');

    const list = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    const teams = (list.json() as { items: TeamDto[] }).items;
    const napoli = teams.find((team) => team.id === manualTeamId);
    expect(napoli).toMatchObject({
      name: 'Napoli',
      externalProvider: 'api_football',
      externalId: '101',
      shirtCount: 0,
    });
    expect(napoli?.logoUrl).toMatch(/^\/media\/teams\/.+\.webp$/);
    const primavera = teams.find((team) => team.name === 'Napoli Primavera');
    expect(primavera).toMatchObject({ externalProvider: 'api_football', externalId: '102', shirtCount: 0 });
    expect(primavera?.logoUrl).toBeTruthy();
    const broken = teams.find((team) => team.name === 'Napoli Broken');
    expect(broken).toMatchObject({ externalProvider: 'api_football', externalId: '103', logoUrl: null });

    const mediaNoAuth = await ctx.app.inject({ method: 'GET', url: napoli?.logoUrl ?? '' });
    expect(mediaNoAuth.statusCode).toBe(401);
    const media = await ctx.app.inject({
      method: 'GET',
      url: napoli?.logoUrl ?? '',
      headers: { cookie: ctx.cookie },
    });
    expect(media.statusCode).toBe(200);
    expect(media.headers['content-type']).toContain('image/webp');
  });

  it('è idempotente al reimport e importa per campionato', async () => {
    const before = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    const beforeCount = (before.json() as { items: TeamDto[] }).items.length;
    const again = await apiCall(ctx.app, 'POST', '/api/meta/football/import', {
      payload: { source: { type: 'search', query: 'Nap' }, externalIds: ['101', '102'] },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ imported: 0, updated: 0, skipped: 2, warnings: [] });

    const leagueImport = await apiCall(ctx.app, 'POST', '/api/meta/football/import', {
      payload: { source: { type: 'league', leagueId: 135, season: 2024 }, externalIds: ['201', '202'] },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(leagueImport.statusCode, leagueImport.body).toBe(200);
    expect(leagueImport.json()).toMatchObject({ imported: 2, updated: 0, skipped: 0, warnings: [] });
    const after = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    const teams = (after.json() as { items: TeamDto[] }).items;
    expect(teams.length).toBe(beforeCount + 2);
    expect(teams.find((team) => team.name === 'Juventus')?.logoUrl).toBeTruthy();
    expect(teams.find((team) => team.name === 'Inter')?.logoUrl).toBeTruthy();
  });

  it('rifiuta un ID non presente nei risultati correnti', async () => {
    const stale = await apiCall(ctx.app, 'POST', '/api/meta/football/import', {
      payload: { source: { type: 'search', query: 'Nap' }, externalIds: ['999'] },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(stale.statusCode).toBe(400);
    expect((stale.json() as { error: string }).error).toBe('football_team_not_found');
  });
});

describe('backup, ripristino e migrazione', () => {
  it('conserva i loghi delle squadre nel backup e nel ripristino', async () => {
    const listBefore = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    const teamsBefore = (listBefore.json() as { items: TeamDto[] }).items;
    const napoliBefore = teamsBefore.find((team) => team.id === manualTeamId);
    expect(napoliBefore?.logoUrl).toBeTruthy();

    const backup = await apiCall(ctx.app, 'POST', '/api/backups', { cookie: ctx.cookie, csrf: ctx.csrf });
    expect(backup.statusCode).toBe(201);
    const fileName = (backup.json() as { fileName: string }).fileName;

    const removed = await apiCall(ctx.app, 'DELETE', `/api/meta/teams/${manualTeamId}/logo`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(removed.statusCode).toBe(200);

    const restore = await apiCall(ctx.app, 'POST', '/api/backup/restore-existing', {
      payload: { fileName },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(restore.statusCode, restore.body).toBe(200);
    await ctx.app.close();
    ctx.app = await buildApp({ config: ctx.config });
    await ctx.app.ready();

    const listAfter = await apiCall(ctx.app, 'GET', '/api/meta/teams', { cookie: ctx.cookie });
    const napoliAfter = (listAfter.json() as { items: TeamDto[] }).items.find((team) => team.id === manualTeamId);
    expect(napoliAfter?.logoUrl).toBe(napoliBefore?.logoUrl);
    const media = await ctx.app.inject({
      method: 'GET',
      url: napoliBefore?.logoUrl ?? '',
      headers: { cookie: ctx.cookie },
    });
    expect(media.statusCode).toBe(200);
  });

  it('migra un database v1 conservando le squadre esistenti', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-migration-'));
    const dbPath = path.join(dir, 'kitvault.sqlite');
    try {
      const legacy = new Database(dbPath);
      legacy.exec(migrations[0]?.sql ?? '');
      legacy.pragma('user_version = 1');
      legacy
        .prepare('INSERT INTO teams (name, created_at) VALUES (?, ?)')
        .run('Squadra V1', '2026-01-01T00:00:00.000Z');
      legacy.close();

      const migrated = openDatabase(dbPath);
      expect(migrated.pragma('user_version', { simple: true })).toBe(2);
      const columns = (migrated.prepare('PRAGMA table_info(teams)').all() as { name: string }[]).map((row) => row.name);
      expect(columns).toEqual(expect.arrayContaining(['logo_filename', 'external_provider', 'external_id']));
      const team = migrated.prepare('SELECT name, logo_filename, external_provider, external_id FROM teams').get() as {
        name: string;
        logo_filename: string | null;
        external_provider: string | null;
        external_id: string | null;
      };
      expect(team).toEqual({
        name: 'Squadra V1',
        logo_filename: null,
        external_provider: null,
        external_id: null,
      });
      migrated.close();
    } finally {
      cleanupDir(dir);
    }
  });
});
