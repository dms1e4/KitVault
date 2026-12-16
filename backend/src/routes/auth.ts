import type { FastifyInstance } from 'fastify';
import { loginSchema, passwordChangeSchema, setupSchema, APP_VERSION, SCHEMA_VERSION } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { badRequest, conflict, unauthorized, tooManyRequests } from '../lib/errors.js';
import { createSession, deleteExpiredSessions, deleteSession, hashPassword, verifyPassword } from '../lib/auth.js';
import { parseOrThrow } from '../lib/validate.js';
import {
  assertSetupAllowed,
  CLEAR_SITE_DATA_CACHE,
  clearSessionCookie,
  requireUser,
  setSessionCookie,
} from '../lib/security.js';

const DUMMY_HASH = `scrypt$16384$8$1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`;

function userCount(ctx: AppContext): number {
  return (ctx.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
}

function mePayload(ctx: AppContext, request: Parameters<typeof requireUser>[0]) {
  const user = requireUser(request);
  const row = ctx.db.prepare('SELECT id, username, created_at FROM users WHERE id = ?').get(user.id) as
    { id: number; username: string; created_at: string } | undefined;
  if (!row || !request.authSession) throw unauthorized();
  return {
    user: { id: row.id, username: row.username, createdAt: row.created_at },
    csrfToken: request.authSession.csrf_token,
    setupComplete: true,
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
  };
}

export async function authRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/setup/status', async () => ({
    setupComplete: userCount(ctx) > 0,
    requiresSetupToken: Boolean(ctx.config.setupToken),
    version: APP_VERSION,
  }));

  app.post('/api/setup', async (request, reply) => {
    if (userCount(ctx) > 0) throw conflict('La configurazione iniziale è già stata completata');
    const input = parseOrThrow(setupSchema, request.body);
    if (input.setupToken && !request.headers['x-setup-token']) {
      request.headers['x-setup-token'] = input.setupToken;
    }
    assertSetupAllowed(request, ctx.config.setupToken, ctx.config.allowRemoteSetup);

    const passwordHash = await hashPassword(input.password);
    const now = new Date().toISOString();
    let userId: number;
    try {
      const result = ctx.db
        .prepare('INSERT INTO users (username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(input.username, passwordHash, now, now);
      userId = Number(result.lastInsertRowid);
    } catch {
      throw conflict("Impossibile creare l'account: nome utente già esistente");
    }
    deleteExpiredSessions(ctx.db);
    const session = createSession(
      ctx.db,
      userId,
      request.ip,
      request.headers['user-agent'] ?? null,
      ctx.config.sessionDays,
    );
    setSessionCookie(request, reply, session.token, session.expiresAt, ctx.config.cookieSecure);
    request.authUser = { id: userId, username: input.username, createdAt: now };
    request.authSession = {
      id: '',
      user_id: userId,
      csrf_token: session.csrfToken,
      created_at: now,
      expires_at: session.expiresAt,
      last_seen_at: now,
      ip: request.ip,
      user_agent: null,
    };
    return {
      user: { id: userId, username: input.username, createdAt: now },
      csrfToken: session.csrfToken,
      setupComplete: true,
      version: APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
    };
  });

  app.post('/api/auth/login', async (request, reply) => {
    const input = parseOrThrow(loginSchema, request.body);
    const key = `${request.ip}|${input.username.toLowerCase()}`;
    const check = ctx.loginLimiter.check(key);
    if (!check.allowed) {
      reply.header('Retry-After', String(check.retryAfterSeconds));
      throw tooManyRequests(
        `Troppi tentativi di accesso. Riprova tra ${Math.ceil(check.retryAfterSeconds / 60)} minuti.`,
      );
    }

    const user = ctx.db
      .prepare('SELECT id, username, password_hash, created_at FROM users WHERE username = ? COLLATE NOCASE')
      .get(input.username) as { id: number; username: string; password_hash: string; created_at: string } | undefined;
    const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !valid) {
      ctx.loginLimiter.fail(key);
      throw unauthorized('Nome utente o password non corretti');
    }
    ctx.loginLimiter.reset(key);
    deleteExpiredSessions(ctx.db);
    const session = createSession(
      ctx.db,
      user.id,
      request.ip,
      request.headers['user-agent'] ?? null,
      ctx.config.sessionDays,
    );
    setSessionCookie(request, reply, session.token, session.expiresAt, ctx.config.cookieSecure);
    request.authUser = { id: user.id, username: user.username, createdAt: user.created_at };
    request.authSession = {
      id: '',
      user_id: user.id,
      csrf_token: session.csrfToken,
      created_at: new Date().toISOString(),
      expires_at: session.expiresAt,
      last_seen_at: new Date().toISOString(),
      ip: request.ip,
      user_agent: null,
    };
    return {
      user: { id: user.id, username: user.username, createdAt: user.created_at },
      csrfToken: session.csrfToken,
      setupComplete: true,
      version: APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
    };
  });

  app.get('/api/auth/me', async (request) => mePayload(ctx, request));

  app.post('/api/auth/logout', async (request, reply) => {
    const token = request.cookies['kitvault_session'];
    if (token) deleteSession(ctx.db, token);
    clearSessionCookie(request, reply, ctx.config.cookieSecure);
    reply.header('Clear-Site-Data', CLEAR_SITE_DATA_CACHE);
    return reply.code(204).send();
  });

  app.post('/api/auth/password', async (request, reply) => {
    const user = requireUser(request);
    const input = parseOrThrow(passwordChangeSchema, request.body);
    const row = ctx.db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as
      { password_hash: string } | undefined;
    if (!row) throw unauthorized();
    const valid = await verifyPassword(input.currentPassword, row.password_hash);
    if (!valid) throw badRequest('La password attuale non è corretta');
    if (input.currentPassword === input.newPassword)
      throw badRequest('La nuova password deve essere diversa da quella attuale');
    const hash = await hashPassword(input.newPassword);
    const now = new Date().toISOString();
    ctx.db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, now, user.id);
    if (request.authSession) {
      ctx.db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(user.id, request.authSession.id);
    }
    reply.header('Clear-Site-Data', CLEAR_SITE_DATA_CACHE);
    return { ok: true };
  });

  app.get('/api/health', async () => {
    let database = 'ok';
    try {
      ctx.db.prepare('SELECT 1').get();
    } catch {
      database = 'error';
    }
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      database,
      version: APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      uptimeSeconds: Math.round((Date.now() - ctx.config.startedAt) / 1000),
      setupComplete: userCount(ctx) > 0,
    };
  });

  // Il setup remoto senza token è bloccato; questo messaggio aiuta il primo avvio.
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/setup') && reply.statusCode === 403 && !ctx.config.setupToken) {
      reply.header('X-KitVault-Setup-Hint', 'private-network-only');
    }
    return payload;
  });
}
