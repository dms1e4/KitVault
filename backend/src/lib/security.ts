import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import crypto from 'node:crypto';
import { AppError } from '../lib/errors.js';
import { isPrivateIp } from '../lib/utils.js';
import type { SessionRow } from '../lib/auth.js';
import type { AuthUser } from '@kitvault/shared';

export const SESSION_COOKIE = 'kitvault_session';
export const CLEAR_SITE_DATA_CACHE = '"cache"';

declare module 'fastify' {
  interface FastifyRequest {
    authUser: AuthUser | null;
    authSession: SessionRow | null;
  }
}

export function isSecureRequest(request: FastifyRequest): boolean {
  return request.protocol === 'https' || request.headers['x-forwarded-proto'] === 'https';
}

export function setSessionCookie(
  request: FastifyRequest,
  reply: FastifyReply,
  token: string,
  expiresAt: string,
  cookieSecure: 'auto' | boolean,
): void {
  const secure = cookieSecure === 'auto' ? isSecureRequest(request) : cookieSecure;
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(request: FastifyRequest, reply: FastifyReply, cookieSecure: 'auto' | boolean): void {
  const secure = cookieSecure === 'auto' ? isSecureRequest(request) : cookieSecure;
  reply.clearCookie(SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
  });
}

export function assertSameOrigin(request: FastifyRequest): void {
  const origin = request.headers.origin;
  const host = request.headers.host;
  if (!origin || !host) return;
  try {
    const originUrl = new URL(origin);
    if (originUrl.host !== host) {
      throw new AppError(403, 'csrf_origin', 'Origine della richiesta non consentita');
    }
  } catch {
    throw new AppError(403, 'csrf_origin', 'Origine della richiesta non valida');
  }
}

export function csrfMatches(header: string | string[] | undefined, expected: string): boolean {
  if (typeof header !== 'string' || header.length !== expected.length) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function assertSetupAllowed(request: FastifyRequest, setupToken: string | null, allowRemote: boolean): void {
  if (setupToken) {
    const provided = (request.headers['x-setup-token'] as string | undefined) ?? '';
    if (
      provided.length !== setupToken.length ||
      !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(setupToken))
    ) {
      throw new AppError(403, 'setup_token', 'Token di configurazione mancante o non valido');
    }
    return;
  }
  if (!isPrivateIp(request.ip) && !allowRemote) {
    throw new AppError(
      403,
      'setup_remote',
      'La configurazione iniziale è consentita solo dalla rete locale. Configura KITVAULT_SETUP_TOKEN per procedere da remoto.',
    );
  }
}

export function publicApiPath(url: string, method: string): boolean {
  const path = url.split('?')[0] ?? '';
  if (path === '/api/health') return true;
  if (path === '/api/setup/status' && method === 'GET') return true;
  if (path === '/api/setup' && method === 'POST') return true;
  if (path === '/api/auth/login' && method === 'POST') return true;
  return false;
}

export function registerSecurityHooks(app: FastifyInstance): void {
  app.decorateRequest('authUser', null);
  app.decorateRequest('authSession', null);

  app.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const protectedArea = path.startsWith('/api/') || path.startsWith('/media/');
    if (!protectedArea) return;
    if (publicApiPath(request.url, request.method)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') assertSameOrigin(request);
      return;
    }

    const token = request.cookies[SESSION_COOKIE];
    if (!token) {
      reply.header('Clear-Site-Data', CLEAR_SITE_DATA_CACHE);
      throw new AppError(401, 'unauthorized', 'Accesso richiesto');
    }
    const session = app.ctx.validateSession(token);
    if (!session) {
      reply.header('Clear-Site-Data', CLEAR_SITE_DATA_CACHE);
      if (path.startsWith('/media/')) {
        clearSessionCookie(request, reply, app.ctx.config.cookieSecure);
      }
      throw new AppError(401, 'unauthorized', 'Sessione scaduta o non valida');
    }

    request.authSession = session;
    request.authUser = { id: session.user_id, username: session.username, createdAt: '' };

    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      assertSameOrigin(request);
      const header = request.headers['x-csrf-token'];
      if (!csrfMatches(header, session.csrf_token)) {
        throw new AppError(403, 'csrf_token', 'Token CSRF mancante o non valido. Ricarica la pagina.');
      }
    }

    const lastSeen = new Date(session.last_seen_at).getTime();
    if (Date.now() - lastSeen > 10 * 60 * 1000) {
      app.ctx.touchSession(session.id);
    }
  });
}

export function requireUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) throw new AppError(401, 'unauthorized', 'Accesso richiesto');
  return request.authUser;
}
