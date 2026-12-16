import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { apiCall, cleanupDir, createAuthedTest, createShirt } from './helpers.js';

describe('persistenza dopo il riavvio', () => {
  it('mantiene dati, sessioni e impostazioni dopo la riapertura del database', async () => {
    const ctx = await createAuthedTest();
    try {
      const shirt = await createShirt(ctx, {
        team: 'Persistenza FC',
        season: '2024/25',
        playerName: 'Test Riavvio',
        number: '42',
        notes: 'Deve sopravvivere al riavvio',
      });
      const settings = await apiCall(ctx.app, 'PATCH', '/api/settings', {
        payload: { collectionTitle: 'Collezione persistente', keepOriginals: true },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(settings.statusCode).toBe(200);

      await ctx.app.close();
      ctx.app = await buildApp({ config: ctx.config });
      await ctx.app.ready();

      const list = await apiCall(ctx.app, 'GET', '/api/shirts?q=Persistenza&pageSize=10', { cookie: ctx.cookie });
      expect(list.statusCode).toBe(200);
      const items = (list.json() as { items: { id: number; code: string }[] }).items;
      expect(items).toHaveLength(1);
      expect(items[0]?.code).toBe(shirt.code);
      const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${items[0]?.id}`, { cookie: ctx.cookie });
      expect((detail.json() as { notes: string }).notes).toBe('Deve sopravvivere al riavvio');

      const me = await apiCall(ctx.app, 'GET', '/api/auth/me', { cookie: ctx.cookie });
      expect(me.statusCode).toBe(200);

      const persistedSettings = await apiCall(ctx.app, 'GET', '/api/settings', { cookie: ctx.cookie });
      expect(
        (persistedSettings.json() as { settings: { collectionTitle: string; keepOriginals: boolean } }).settings,
      ).toMatchObject({
        collectionTitle: 'Collezione persistente',
        keepOriginals: true,
      });
    } finally {
      await ctx.app.close();
      cleanupDir(ctx.dir);
    }
  });
});
