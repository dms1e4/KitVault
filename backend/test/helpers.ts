import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig, type AppConfig } from '../src/config.js';

export interface TestContext {
  app: FastifyInstance;
  config: AppConfig;
  dir: string;
  cookie: string;
  csrf: string;
  username: string;
  password: string;
}

export async function createTestApp(overrides: Partial<AppConfig> = {}): Promise<{
  app: FastifyInstance;
  config: AppConfig;
  dir: string;
}> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-test-'));
  const config = loadConfig({
    env: 'test',
    dataDir: dir,
    dbPath: path.join(dir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dir, 'uploads'),
    backupsDir: path.join(dir, 'backups'),
    tmpDir: path.join(dir, 'tmp'),
    frontendDir: path.join(dir, 'no-frontend'),
    restartOnRestore: false,
    logLevel: 'silent',
    ...overrides,
  });
  const app = await buildApp({ config });
  await app.ready();
  return { app, config, dir };
}

export async function setupAdmin(
  app: FastifyInstance,
  username = 'admin',
  password = 'SuperPassword123!',
): Promise<{ cookie: string; csrf: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { username, password },
  });
  if (response.statusCode !== 200) throw new Error(`Setup fallito: ${response.statusCode} ${response.body}`);
  const payload = response.json() as { csrfToken: string };
  return { cookie: cookieFrom(response.headers['set-cookie']), csrf: payload.csrfToken };
}

export async function createAuthedTest(overrides: Partial<AppConfig> = {}): Promise<TestContext> {
  const { app, config, dir } = await createTestApp(overrides);
  const username = 'admin';
  const password = 'SuperPassword123!';
  const { cookie, csrf } = await setupAdmin(app, username, password);
  return { app, config, dir, cookie, csrf, username, password };
}

export function cookieFrom(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie.join(';') : (setCookie ?? '');
  const match = /kitvault_session=([^;]+)/.exec(raw);
  if (!match?.[1]) throw new Error('Cookie di sessione mancante');
  return `kitvault_session=${match[1]}`;
}

export function authHeaders(
  ctx: Pick<TestContext, 'cookie' | 'csrf'>,
  extra: Record<string, string> = {},
): Record<string, string> {
  return { cookie: ctx.cookie, 'x-csrf-token': ctx.csrf, ...extra };
}

export async function apiCall(
  app: FastifyInstance,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT',
  url: string,
  options: { payload?: unknown; cookie?: string; csrf?: string; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.cookie) headers.cookie = options.cookie;
  if (options.csrf) headers['x-csrf-token'] = options.csrf;
  return app.inject({ method, url, headers, payload: options.payload as never });
}

export async function createShirt(
  ctx: TestContext,
  payload: Record<string, unknown> = {},
): Promise<{ id: number; code: string; shirt: Record<string, unknown>; duplicates: unknown[] }> {
  const response = await apiCall(ctx.app, 'POST', '/api/shirts', {
    payload: { team: 'Napoli', category: 'club', season: '2022/23', brand: 'EA7', ...payload },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
  if (response.statusCode !== 201) throw new Error(`Creazione fallita: ${response.statusCode} ${response.body}`);
  const json = response.json() as {
    shirt: Record<string, unknown> & { id: number; code: string };
    duplicates: unknown[];
  };
  return { ...json, id: json.shirt.id, code: json.shirt.code };
}

export function cleanupDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

export function multipartBody(file: Buffer, filename: string, mime: string, fields: Record<string, string> = {}) {
  const boundary = `----kitvaulttest${Math.random().toString(16).slice(2)}`;
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
    ),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}
