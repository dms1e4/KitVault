import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LocationDto } from '@kitvault/shared';
import { apiCall, cleanupDir, createAuthedTest, createShirt, type TestContext } from './helpers.js';

let ctx: TestContext;
let root: LocationDto;
let child: LocationDto;
let grandchild: LocationDto;

beforeAll(async () => {
  ctx = await createAuthedTest();
  const rootResponse = await apiCall(ctx.app, 'POST', '/api/locations', {
    payload: { name: 'Camera', type: 'room', capacity: 100 },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
  root = rootResponse.json() as LocationDto;
  const childResponse = await apiCall(ctx.app, 'POST', '/api/locations', {
    payload: { name: 'Armadio magliette', type: 'wardrobe', parentId: root.id },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
  child = childResponse.json() as LocationDto;
  const grandchildResponse = await apiCall(ctx.app, 'POST', '/api/locations', {
    payload: { name: 'Ripiano 01', type: 'shelf', parentId: child.id, capacity: 2 },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
  grandchild = grandchildResponse.json() as LocationDto;
});

afterAll(async () => {
  await ctx.app.close();
  cleanupDir(ctx.dir);
});

describe('posizioni fisiche', () => {
  it('crea una gerarchia con codici automatici e percorso', async () => {
    expect(root.code).toBe('CAMERA');
    expect(child.code).toBe('ARMADIO-MAGLIETTE');
    expect(grandchild.parentId).toBe(child.id);
    const list = await apiCall(ctx.app, 'GET', '/api/locations', { cookie: ctx.cookie });
    const body = list.json() as { items: LocationDto[]; flat: LocationDto[]; total: number };
    expect(body.total).toBeGreaterThanOrEqual(3);
    const found = body.flat.find((item) => item.id === grandchild.id);
    expect(found?.path).toBe('Camera › Armadio magliette › Ripiano 01');
    expect(found?.depth).toBe(2);
  });

  it('impedisce i cicli nella gerarchia', async () => {
    const self = await apiCall(ctx.app, 'PATCH', `/api/locations/${root.id}`, {
      payload: { parentId: root.id },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(self.statusCode).toBe(400);
    const descendant = await apiCall(ctx.app, 'PATCH', `/api/locations/${root.id}`, {
      payload: { parentId: grandchild.id },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(descendant.statusCode).toBe(400);
  });

  it('calcola occupazione, capienza e conteggi aggregati', async () => {
    const shirts = await Promise.all([
      createShirt(ctx, { team: 'Inter', season: '2009/10' }),
      createShirt(ctx, { team: 'Inter', season: '2010/11' }),
    ]);
    const move = await apiCall(ctx.app, 'POST', '/api/locations/move-shirts', {
      payload: { shirtIds: shirts.map((shirt) => shirt.shirt.id), locationId: grandchild.id },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(move.statusCode).toBe(200);
    const response = await apiCall(ctx.app, 'GET', '/api/locations', { cookie: ctx.cookie });
    const body = response.json() as { flat: LocationDto[] };
    const shelf = body.flat.find((item) => item.id === grandchild.id);
    expect(shelf?.directShirtCount).toBe(2);
    expect(shelf?.occupancy).toBe(100);
    const wardrobe = body.flat.find((item) => item.id === child.id);
    expect(wardrobe?.shirtCount).toBe(2);
    const room = body.flat.find((item) => item.id === root.id);
    expect(room?.shirtCount).toBe(2);
    expect(room?.occupancy).toBe(2);
  });

  it('filtra le magliette per posizione e discendenti', async () => {
    const direct = await apiCall(ctx.app, 'GET', `/api/shirts?locationId=${grandchild.id}`, { cookie: ctx.cookie });
    expect((direct.json() as { total: number }).total).toBe(2);
    const parent = await apiCall(ctx.app, 'GET', `/api/shirts?locationId=${root.id}`, { cookie: ctx.cookie });
    expect((parent.json() as { total: number }).total).toBe(2);
    const noDescendants = await apiCall(
      ctx.app,
      'GET',
      `/api/shirts?locationId=${root.id}&includeDescendantLocations=0`,
      {
        cookie: ctx.cookie,
      },
    );
    expect((noDescendants.json() as { total: number }).total).toBe(0);
  });

  it('registra lo storico degli spostamenti', async () => {
    const response = await apiCall(ctx.app, 'GET', `/api/locations/${root.id}/history`, { cookie: ctx.cookie });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      items: { fromLabel: string | null; toLabel: string | null; note: string | null }[];
      total: number;
    };
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.items[0]?.toLabel).toBe('Ripiano 01');
  });

  it('sposta una maglietta tra posizioni e aggiorna lo storico', async () => {
    const shirt = await createShirt(ctx, { team: 'Sampdoria' });
    const firstMove = await apiCall(ctx.app, 'POST', `/api/shirts/${shirt.shirt.id}/move`, {
      payload: { locationId: child.id },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(firstMove.statusCode).toBe(200);
    const secondMove = await apiCall(ctx.app, 'POST', `/api/shirts/${shirt.shirt.id}/move`, {
      payload: { locationId: grandchild.id, note: 'Riordino' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(secondMove.statusCode).toBe(200);
    const history = await apiCall(ctx.app, 'GET', `/api/shirts/${shirt.shirt.id}/history`, { cookie: ctx.cookie });
    const items = (
      history.json() as { items: { fromLabel: string | null; toLabel: string | null; note: string | null }[] }
    ).items;
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0]?.note).toBe('Riordino');
  });

  it('non elimina le magliette quando elimina una posizione', async () => {
    const shirtBefore = await apiCall(ctx.app, 'GET', `/api/shirts?locationId=${grandchild.id}`, {
      cookie: ctx.cookie,
    });
    expect((shirtBefore.json() as { total: number }).total).toBeGreaterThan(0);
    const deletion = await apiCall(ctx.app, 'DELETE', `/api/locations/${grandchild.id}`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(deletion.statusCode).toBe(200);
    const shirts = await apiCall(ctx.app, 'GET', `/api/shirts?hasLocation=0&pageSize=100`, { cookie: ctx.cookie });
    expect((shirts.json() as { total: number }).total).toBeGreaterThan(0);
    const locations = await apiCall(ctx.app, 'GET', '/api/locations', { cookie: ctx.cookie });
    const body = locations.json() as { flat: LocationDto[]; items: LocationDto[] };
    expect(body.flat.find((item) => item.id === grandchild.id)).toBeUndefined();
    expect(body.flat.find((item) => item.id === child.id)?.children).toHaveLength(0);
    const history = await apiCall(ctx.app, 'GET', '/api/locations/history?limit=10', { cookie: ctx.cookie });
    expect(
      (history.json() as { items: { note: string | null }[] }).items.some(
        (item) => item.note === 'Posizione eliminata',
      ),
    ).toBe(true);
  });

  it('elimina una posizione padre senza eliminare i figli', async () => {
    const deletion = await apiCall(ctx.app, 'DELETE', `/api/locations/${child.id}`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(deletion.statusCode).toBe(200);
    const locations = await apiCall(ctx.app, 'GET', '/api/locations', { cookie: ctx.cookie });
    const body = locations.json() as { flat: LocationDto[]; items: LocationDto[] };
    expect(body.items.some((item) => item.id === root.id)).toBe(true);
  });

  it('valida i campi delle posizioni', async () => {
    const invalid = await apiCall(ctx.app, 'POST', '/api/locations', {
      payload: { name: '', type: 'room' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(invalid.statusCode).toBe(400);
    const duplicateCode = await apiCall(ctx.app, 'POST', '/api/locations', {
      payload: { name: 'Altra camera', type: 'room', code: 'CAMERA' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(duplicateCode.statusCode).toBe(409);
  });
});
