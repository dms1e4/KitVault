import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiCall, cleanupDir, createAuthedTest, createShirt, type TestContext } from './helpers.js';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createAuthedTest();
});

afterAll(async () => {
  await ctx.app.close();
  cleanupDir(ctx.dir);
});

const created: number[] = [];

async function make(payload: Record<string, unknown> = {}) {
  const result = await createShirt(ctx, payload);
  created.push(result.shirt.id as number);
  return result;
}

describe('CRUD e identificativi', () => {
  it('crea una maglietta con identificativo permanente', async () => {
    const first = await make({
      team: 'Napoli',
      category: 'club',
      country: 'Italia',
      league: 'Serie A',
      season: '2022/23',
      kitType: 'home',
      brand: 'EA7',
      size: 'L',
      playerName: 'Diego Armando Maradona',
      number: '10',
      authenticity: 'original',
      version: 'stadium_fan',
      condition: 'excellent',
      tags: ['Vintage', 'Serie A'],
      patches: ['Scudetto'],
      purchasePriceCents: 8990,
      favorite: true,
      notes: 'Prima maglia della collezione',
    });
    expect(first.code).toMatch(/^KIT-\d{4}$/);
    const shirt = first.shirt as Record<string, unknown>;
    expect(shirt).toMatchObject({
      team: 'Napoli',
      country: 'Italia',
      league: 'Serie A',
      playerName: 'Diego Armando Maradona',
      authenticity: 'original',
      version: 'stadium_fan',
      favorite: true,
      purchasePriceCents: 8990,
    });
    expect(shirt.tags).toEqual(['Serie A', 'Vintage']);
    expect(shirt.patches).toEqual(['Scudetto']);
    expect(shirt.estimatedValueCents).toBeNull();
    expect(shirt.customized).toBeNull();
  });

  it('non riutilizza identificativi dopo eliminazione definitiva', async () => {
    const a = await make({ team: 'Inter', season: '2023/24' });
    const b = await make({ team: 'Milan', season: '2021/22' });
    const deleteResponse = await apiCall(ctx.app, 'DELETE', `/api/shirts/${b.shirt.id}/permanent`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(deleteResponse.statusCode).toBe(200);
    const c = await make({ team: 'Juventus', season: '2020/21' });
    const numberA = Number(a.code.split('-')[1]);
    const numberC = Number(c.code.split('-')[1]);
    expect(numberC).toBeGreaterThan(numberA);
    expect(c.code).not.toBe(a.code);
  });

  it('recupera il dettaglio e aggiorna solo i campi inviati', async () => {
    const createdShirt = await make({ team: 'Roma', season: '2019/20', size: 'M', notes: 'Nota originale' });
    const update = await apiCall(ctx.app, 'PATCH', `/api/shirts/${createdShirt.shirt.id}`, {
      payload: { size: 'XL', estimatedValueCents: 5000 },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(update.statusCode).toBe(200);
    const updated = (update.json() as { shirt: Record<string, unknown> }).shirt;
    expect(updated.size).toBe('XL');
    expect(updated.expectedValueCents).toBeUndefined();
    expect(updated.estimatedValueCents).toBe(5000);
    expect(updated.notes).toBe('Nota originale');
    expect(updated.team).toBe('Roma');
  });

  it('valida i campi e rifiuta valori non ammessi', async () => {
    const invalidDate = await apiCall(ctx.app, 'POST', '/api/shirts', {
      payload: { purchaseDate: '31/12/2020' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(invalidDate.statusCode).toBe(400);
    const invalidEnum = await apiCall(ctx.app, 'POST', '/api/shirts', {
      payload: { category: 'sconosciuta' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(invalidEnum.statusCode).toBe(400);
    const negative = await apiCall(ctx.app, 'POST', '/api/shirts', {
      payload: { purchasePriceCents: -5 },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(negative.statusCode).toBe(400);
  });

  it('segnala potenziali duplicati senza bloccarli', async () => {
    const first = await make({ team: 'Lazio', season: '1999/00', playerName: 'Pavel Nedved', number: '11' });
    const second = await createShirt(ctx, {
      team: 'Lazio',
      season: '1999/00',
      playerName: 'Pavel Nedved',
      number: '11',
    });
    created.push(second.shirt.id as number);
    expect(second.duplicates.length).toBeGreaterThan(0);
    expect((second.duplicates[0] as { shirt: { code: string } }).shirt.code).toBe(first.code);
  });

  it('acquisisce tag e patch personalizzati', async () => {
    const shirt = await make({ team: 'Atalanta', tags: ['Vintage', 'Vintage', 'Collina'], patches: ['Patch custom'] });
    const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${shirt.shirt.id}`, { cookie: ctx.cookie });
    const data = detail.json() as { tags: string[]; patches: string[] };
    expect(data.tags).toEqual(['Collina', 'Vintage']);
    expect(data.patches).toContain('Patch custom');
  });
});

describe('ricerca, filtri e ordinamento', () => {
  it('cerca con FTS su giocatore, numero, tag, note e codice', async () => {
    const shirt = await make({
      team: 'Fiorentina',
      season: '1998/99',
      playerName: 'Gabriel Batistuta',
      number: '9',
      tags: ['Legend'],
      notes: 'Maglia con macchia sul colletto',
    });
    for (const term of ['Batistuta', 'Fiorentina', 'Legend', 'macchia', shirt.code]) {
      const response = await apiCall(ctx.app, 'GET', `/api/shirts?q=${encodeURIComponent(term)}&pageSize=100`, {
        cookie: ctx.cookie,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as { items: { id: number }[] };
      expect(body.items.some((item) => item.id === shirt.shirt.id)).toBe(true);
    }
  });

  it('filtra per squadra, tag, autenticità, taglia e stato', async () => {
    const options = await apiCall(ctx.app, 'GET', '/api/meta/options', { cookie: ctx.cookie });
    const teams = (options.json() as { teams: { id: number; name: string }[] }).teams;
    const napoli = teams.find((team) => team.name === 'Napoli');
    expect(napoli).toBeTruthy();
    const byTeam = await apiCall(ctx.app, 'GET', `/api/shirts?teamId=${napoli?.id}&pageSize=100`, {
      cookie: ctx.cookie,
    });
    expect((byTeam.json() as { items: { team: string }[] }).items.every((item) => item.team === 'Napoli')).toBe(true);

    const byTag = await apiCall(ctx.app, 'GET', '/api/shirts?tag=Legend&pageSize=100', { cookie: ctx.cookie });
    expect((byTag.json() as { items: unknown[] }).items.length).toBeGreaterThan(0);

    const byAuth = await apiCall(ctx.app, 'GET', '/api/shirts?authenticity=original&pageSize=100', {
      cookie: ctx.cookie,
    });
    expect(byAuth.statusCode).toBe(200);
    expect(
      (byAuth.json() as { items: { authenticity: string }[] }).items.every((item) => item.authenticity === 'original'),
    ).toBe(true);

    const bySize = await apiCall(ctx.app, 'GET', '/api/shirts?size=L&pageSize=100', { cookie: ctx.cookie });
    expect((bySize.json() as { items: { size: string }[] }).items.every((item) => item.size === 'L')).toBe(true);
  });

  it('filtra per fascia di prezzo e distingue il prezzo mancante da zero', async () => {
    await make({ team: 'Torino', purchasePriceCents: 0 });
    await make({ team: 'Torino', purchasePriceCents: null });
    const zero = await apiCall(ctx.app, 'GET', '/api/shirts?minPrice=0&maxPrice=0&pageSize=100', {
      cookie: ctx.cookie,
    });
    const items = (zero.json() as { items: { purchasePriceCents: number | null }[] }).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.purchasePriceCents === 0)).toBe(true);
    const dashboard = await apiCall(ctx.app, 'GET', '/api/dashboard', { cookie: ctx.cookie });
    expect((dashboard.json() as { spendKnownCount: number }).spendKnownCount).toBeGreaterThan(0);
  });

  it('pagine e ordina i risultati', async () => {
    const page = await apiCall(ctx.app, 'GET', '/api/shirts?pageSize=2&page=1&sort=code&dir=asc', {
      cookie: ctx.cookie,
    });
    expect(page.statusCode).toBe(200);
    const body = page.json() as { items: { code: string }[]; total: number; totalPages: number; pageSize: number };
    expect(body.items).toHaveLength(2);
    expect(body.total).toBeGreaterThan(2);
    expect(body.pageSize).toBe(2);
    expect(body.items[0]?.code.localeCompare(body.items[1]?.code ?? '')).toBeLessThan(0);
  });

  it('gestisce le magliette archiviate', async () => {
    await make({ team: 'Genoa', status: 'sold' });
    const active = await apiCall(ctx.app, 'GET', '/api/shirts?q=Genoa&pageSize=100', { cookie: ctx.cookie });
    expect((active.json() as { items: unknown[] }).items).toHaveLength(0);
    const onlyArchived = await apiCall(ctx.app, 'GET', '/api/shirts?q=Genoa&archives=only&pageSize=100', {
      cookie: ctx.cookie,
    });
    expect((onlyArchived.json() as { items: unknown[] }).items).toHaveLength(1);
    const included = await apiCall(ctx.app, 'GET', '/api/shirts?q=Genoa&archives=include&pageSize=100', {
      cookie: ctx.cookie,
    });
    expect((included.json() as { items: unknown[] }).items).toHaveLength(1);
  });

  it('salva e recupera viste personalizzate', async () => {
    const view = await apiCall(ctx.app, 'POST', '/api/saved-views', {
      payload: { name: 'Napoli preferite', query: { teamId: '1', favorite: '1' } },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(view.statusCode).toBe(201);
    const list = await apiCall(ctx.app, 'GET', '/api/saved-views', { cookie: ctx.cookie });
    const items = (list.json() as { items: { name: string; query: string }[] }).items;
    expect(items.some((item) => item.name === 'Napoli preferite')).toBe(true);
  });
});

describe('cestino, duplicazione e azioni massive', () => {
  it('sposta nel cestino e ripristina', async () => {
    const shirt = await make({ team: 'Bologna' });
    const trash = await apiCall(ctx.app, 'DELETE', `/api/shirts/${shirt.shirt.id}`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(trash.statusCode).toBe(200);
    const trashList = await apiCall(ctx.app, 'GET', '/api/shirts?view=trash&q=Bologna', { cookie: ctx.cookie });
    expect((trashList.json() as { items: unknown[] }).items).toHaveLength(1);
    const restore = await apiCall(ctx.app, 'POST', `/api/shirts/${shirt.shirt.id}/restore`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(restore.statusCode).toBe(200);
    const active = await apiCall(ctx.app, 'GET', `/api/shirts?q=Bologna`, { cookie: ctx.cookie });
    expect((active.json() as { items: unknown[] }).items).toHaveLength(1);
  });

  it('duplica una scheda con un nuovo identificativo', async () => {
    const source = await make({ team: 'Parma', playerName: 'Hernan Crespo', number: '9', tags: ['Cult'] });
    const duplicate = await apiCall(ctx.app, 'POST', `/api/shirts/${source.shirt.id}/duplicate`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(duplicate.statusCode).toBe(201);
    const copy = duplicate.json() as { id: number; code: string; playerName: string; tags: string[] };
    created.push(copy.id);
    expect(copy.code).not.toBe(source.code);
    expect(copy.playerName).toBe('Hernan Crespo');
    expect(copy.tags).toContain('Cult');
  });

  it('esegue modifiche massive e spostamenti', async () => {
    const locationRoot = await apiCall(ctx.app, 'POST', '/api/locations', {
      payload: { name: 'Test armadio', type: 'wardrobe' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(locationRoot.statusCode).toBe(201);
    const locationId = (locationRoot.json() as { id: number }).id;
    const a = await make({ team: 'Cagliari' });
    const b = await make({ team: 'Cagliari' });
    const bulk = await apiCall(ctx.app, 'POST', '/api/shirts/bulk', {
      payload: { action: 'update', ids: [a.shirt.id, b.shirt.id], fields: { status: 'for_sale', brand: 'Macron' } },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(bulk.statusCode).toBe(200);
    expect((bulk.json() as { updated: number }).updated).toBe(2);
    const moved = await apiCall(ctx.app, 'POST', '/api/locations/move-shirts', {
      payload: { shirtIds: [a.shirt.id, b.shirt.id], locationId },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(moved.statusCode).toBe(200);
    const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${a.shirt.id}`, { cookie: ctx.cookie });
    const shirt = detail.json() as { status: string; brand: string; location: { id: number } };
    expect(shirt.status).toBe('for_sale');
    expect(shirt.brand).toBe('Macron');
    expect(shirt.location.id).toBe(locationId);
    const history = await apiCall(ctx.app, 'GET', `/api/shirts/${a.shirt.id}/history`, { cookie: ctx.cookie });
    expect((history.json() as { items: unknown[] }).items.length).toBeGreaterThan(0);
  });

  it('elimina definitivamente più schede', async () => {
    const a = await make({ team: 'Verona' });
    const b = await make({ team: 'Verona' });
    const response = await apiCall(ctx.app, 'POST', '/api/shirts/bulk', {
      payload: { action: 'delete', ids: [a.shirt.id, b.shirt.id] },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode).toBe(200);
    expect((response.json() as { updated: number }).updated).toBe(2);
  });
});

describe('dashboard', () => {
  it('calcola statistiche reali e valori mancanti', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/dashboard', { cookie: ctx.cookie });
    expect(response.statusCode).toBe(200);
    const data = response.json() as Record<string, number | unknown[]>;
    expect(data.totalShirts).toBeGreaterThan(0);
    expect(data.totalTeams).toBeGreaterThan(0);
    expect(data.original).toBeGreaterThan(0);
    expect(data.recent).toBeInstanceOf(Array);
    const teams = await apiCall(ctx.app, 'GET', '/api/stats?dimension=team', { cookie: ctx.cookie });
    expect(teams.statusCode).toBe(200);
    const stats = teams.json() as { total: number; values: unknown[]; growth: unknown[]; occupancy: unknown[] };
    expect(stats.total).toBe(data.totalShirts);
    expect(stats.values.length).toBeGreaterThan(0);
    expect(stats.growth.length).toBeGreaterThan(0);
    const invalid = await apiCall(ctx.app, 'GET', '/api/stats?dimension=evil', { cookie: ctx.cookie });
    expect(invalid.statusCode).toBe(400);
  });
});
