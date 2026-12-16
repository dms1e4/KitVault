import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiCall, cleanupDir, cookieFrom, createAuthedTest, createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createAuthedTest();
});

afterAll(async () => {
  await ctx.app.close();
  cleanupDir(ctx.dir);
});

describe('autenticazione', () => {
  it('richiede login per le API protette', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/shirts' });
    expect(response.statusCode).toBe(401);
  });

  it('restituisce lo stato della configurazione senza autenticazione', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/setup/status' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ setupComplete: true, requiresSetupToken: false });
  });

  it('rifiuta un login errato e accetta quello corretto', async () => {
    const wrong = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: ctx.username, password: 'Sbagliata123' },
    });
    expect(wrong.statusCode).toBe(401);

    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: ctx.username, password: ctx.password },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toMatchObject({ setupComplete: true, user: { username: ctx.username } });
    expect(login.headers['set-cookie']).toBeTruthy();
  });

  it('blocca le mutazioni senza token CSRF', async () => {
    const response = await apiCall(ctx.app, 'POST', '/api/shirts', {
      payload: { team: 'Inter' },
      cookie: ctx.cookie,
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: 'csrf_token' });
  });

  it('consente di cambiare password e invalida le altre sessioni', async () => {
    const secondLogin = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: ctx.username, password: ctx.password },
    });
    expect(secondLogin.statusCode).toBe(200);
    const newPassword = 'NuovaPassword456!';
    const change = await apiCall(ctx.app, 'POST', '/api/auth/password', {
      payload: { currentPassword: ctx.password, newPassword },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(change.statusCode).toBe(200);
    expect(change.headers['clear-site-data']).toBe('"cache"');
    ctx.password = newPassword;
    const oldLogin = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: ctx.username, password: 'SuperPassword123!' },
    });
    expect(oldLogin.statusCode).toBe(401);
    const newLogin = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: ctx.username, password: newPassword },
    });
    expect(newLogin.statusCode).toBe(200);

    const newCookie = cookieFrom(newLogin.headers['set-cookie']);
    const logout = await apiCall(ctx.app, 'POST', '/api/auth/logout', {
      cookie: newCookie,
      csrf: (newLogin.json() as { csrfToken: string }).csrfToken,
    });
    expect(logout.statusCode).toBe(204);
    expect(logout.headers['clear-site-data']).toBe('"cache"');
    const afterLogout = await apiCall(ctx.app, 'GET', '/api/auth/me', { cookie: newCookie });
    expect(afterLogout.statusCode).toBe(401);
    expect(afterLogout.headers['clear-site-data']).toBe('"cache"');
  });

  it('protegge le immagini media', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/media/1/nessuna.webp' });
    expect(response.statusCode).toBe(401);
    expect(response.headers['clear-site-data']).toBe('"cache"');
  });
});

describe('health e setup', () => {
  it('espone health pubblico', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', database: 'ok', setupComplete: true });
  });

  it('impedisce un secondo setup', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/setup',
      payload: { username: 'altro', password: 'PasswordLunga123' },
    });
    expect(response.statusCode).toBe(409);
  });

  it('applica il rate limit ai login', async () => {
    const { app, dir } = await createTestApp({ rateLimitMaxAttempts: 2, rateLimitWindowMs: 60_000 });
    try {
      await app.inject({
        method: 'POST',
        url: '/api/setup',
        payload: { username: 'admin', password: 'SuperPassword123!' },
      });
      for (let i = 0; i < 2; i += 1) {
        const failed = await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { username: 'admin', password: 'sbagliata' },
        });
        expect(failed.statusCode).toBe(401);
      }
      const limited = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { username: 'admin', password: 'SuperPassword123!' },
      });
      expect(limited.statusCode).toBe(429);
    } finally {
      await app.close();
      cleanupDir(dir);
    }
  });

  it('richiede il token di setup se configurato', async () => {
    const { app, dir } = await createTestApp({ setupToken: 'token-segreto-di-test' });
    try {
      const denied = await app.inject({
        method: 'POST',
        url: '/api/setup',
        payload: { username: 'admin', password: 'SuperPassword123!' },
      });
      expect(denied.statusCode).toBe(403);
      const allowed = await app.inject({
        method: 'POST',
        url: '/api/setup',
        headers: { 'x-setup-token': 'token-segreto-di-test' },
        payload: { username: 'admin', password: 'SuperPassword123!', setupToken: 'token-segreto-di-test' },
      });
      expect(allowed.statusCode).toBe(200);
    } finally {
      await app.close();
      cleanupDir(dir);
    }
  });
});
