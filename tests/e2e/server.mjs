import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const dataDir = path.join(root, '.e2e-data');
const port = process.env.E2E_PORT ?? '3100';

fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });

const seed = spawnSync(
  process.execPath,
  [
    path.join(root, 'backend/dist/seed.js'),
    '--count',
    '20',
    '--data-dir',
    dataDir,
    '--user',
    'admin',
    '--password',
    'E2EPassword123!',
  ],
  { cwd: root, stdio: 'inherit' },
);
if (seed.status !== 0) {
  process.exit(seed.status ?? 1);
}

// L'ambiente E2E parte senza utenti per collaudare anche la schermata di setup iniziale.
const db = new Database(path.join(dataDir, 'database', 'kitvault.sqlite'));
db.pragma('foreign_keys = ON');
db.prepare('DELETE FROM sessions').run();
db.prepare('DELETE FROM users').run();
db.close();

// Mock locale di API-Football per testare il flusso completo senza rete né chiavi reali.
const mockLogoPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const mockFootball = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const sendJson = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === '/football/teams/901.png' || url.pathname === '/football/teams/902.png') {
    res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(mockLogoPng.length) });
    res.end(mockLogoPng);
    return;
  }
  const apiKey = String(req.headers['x-apisports-key'] ?? '');
  if (!apiKey) return sendJson(401, { errors: { token: 'Missing API key' }, response: [] });
  const mockBase = `http://127.0.0.1:${mockFootball.address().port}`;
  const entry = (id, name) => ({
    team: {
      id,
      name,
      code: name.slice(0, 3).toUpperCase(),
      country: 'Italia',
      national: false,
      logo: `${mockBase}/football/teams/${id}.png`,
    },
    venue: {},
  });
  if (url.pathname === '/status') {
    return sendJson(200, {
      errors: [],
      response: {
        subscription: { plan: 'Free', end: '2026-12-31T00:00:00+00:00' },
        requests: { current: 2, limit_day: 100 },
      },
    });
  }
  if (url.pathname === '/teams') {
    if (url.searchParams.get('search') === 'E2E' || url.searchParams.get('league') === '999') {
      return sendJson(200, { errors: [], response: [entry(901, 'E2E Calcio'), entry(902, 'E2E United')] });
    }
    return sendJson(200, { errors: [], response: [] });
  }
  if (url.pathname === '/leagues') {
    if (url.searchParams.get('search') === 'E2E') {
      return sendJson(200, {
        errors: [],
        response: [
          {
            league: { id: 999, name: 'E2E League', type: 'League' },
            country: { name: 'Italia', code: 'IT' },
            seasons: [{ year: 2024 }, { year: 2023 }],
          },
        ],
      });
    }
    return sendJson(200, { errors: [], response: [] });
  }
  sendJson(404, { errors: ['not found'], response: [] });
});
await new Promise((resolve) => mockFootball.listen(0, '127.0.0.1', resolve));
const mockFootballBaseUrl = `http://127.0.0.1:${mockFootball.address().port}`;

const child = spawn(process.execPath, [path.join(root, 'backend/dist/index.js')], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'test', // test: ammette gli override HTTP solo su loopback verso il mock locale
    DATA_DIR: dataDir,
    PORT: port,
    HOST: '127.0.0.1',
    FRONTEND_DIR: path.join(root, 'frontend/dist'),
    LOG_LEVEL: 'warn',
    COOKIE_SECURE: 'false',
    KITVAULT_NO_RESTART: '1',
    API_FOOTBALL_BASE_URL: mockFootballBaseUrl,
    API_FOOTBALL_MEDIA_BASE_URL: mockFootballBaseUrl,
  },
});

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
child.on('exit', (code) => {
  process.exit(code ?? 0);
});
