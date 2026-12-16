import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { normalizeExternalBaseUrl } from './lib/endpoint-url.js';
import { ensurePrivateDir, secureDataTree, secureDatabaseFiles, setPrivateUmask } from './lib/permissions.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  port: number;
  host: string;
  dataDir: string;
  dbPath: string;
  uploadsDir: string;
  backupsDir: string;
  tmpDir: string;
  frontendDir: string;
  sessionDays: number;
  cookieSecure: 'auto' | boolean;
  trustProxy: boolean;
  setupToken: string | null;
  allowRemoteSetup: boolean;
  maxUploadMb: number;
  keepOriginalsDefault: boolean;
  restartOnRestore: boolean;
  logLevel: string;
  rateLimitWindowMs: number;
  rateLimitMaxAttempts: number;
  apiFootballBaseUrl: string;
  apiFootballMediaBaseUrl: string;
  startedAt: number;
}

function boolEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function intEnv(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const env = (
    process.env.NODE_ENV === 'production' ? 'production' : process.env.NODE_ENV === 'test' ? 'test' : 'development'
  ) as AppConfig['env'];
  const dataDir = path.resolve(
    process.env.DATA_DIR ??
      (env === 'test' ? path.join(os.tmpdir(), 'kitvault-test-data') : path.join(repoRoot, '.data')),
  );
  const config: AppConfig = {
    env,
    port: intEnv(process.env.PORT, 8080),
    host: process.env.HOST ?? '0.0.0.0',
    dataDir,
    dbPath: path.resolve(process.env.DB_PATH ?? path.join(dataDir, 'database', 'kitvault.sqlite')),
    uploadsDir: path.resolve(process.env.UPLOADS_DIR ?? path.join(dataDir, 'uploads')),
    backupsDir: path.resolve(process.env.BACKUPS_DIR ?? path.join(dataDir, 'backups')),
    tmpDir: path.resolve(process.env.TMP_DIR ?? path.join(dataDir, 'tmp')),
    frontendDir: path.resolve(process.env.FRONTEND_DIR ?? path.join(repoRoot, 'frontend', 'dist')),
    sessionDays: intEnv(process.env.SESSION_DAYS, 30),
    cookieSecure: process.env.COOKIE_SECURE === undefined ? 'auto' : boolEnv(process.env.COOKIE_SECURE, false),
    trustProxy: boolEnv(process.env.TRUST_PROXY, true),
    setupToken: process.env.KITVAULT_SETUP_TOKEN?.trim() || null,
    allowRemoteSetup: boolEnv(process.env.ALLOW_REMOTE_SETUP, false),
    maxUploadMb: intEnv(process.env.MAX_UPLOAD_MB, 25),
    keepOriginalsDefault: boolEnv(process.env.KEEP_ORIGINALS, false),
    restartOnRestore: !boolEnv(process.env.KITVAULT_NO_RESTART, false),
    logLevel: process.env.LOG_LEVEL ?? (env === 'test' ? 'silent' : 'info'),
    rateLimitWindowMs: intEnv(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    rateLimitMaxAttempts: intEnv(process.env.RATE_LIMIT_MAX_ATTEMPTS, 8),
    apiFootballBaseUrl: 'https://v3.football.api-sports.io',
    apiFootballMediaBaseUrl: 'https://media.api-sports.io',
    startedAt: Date.now(),
    ...overrides,
  };
  const baseUrlRaw =
    overrides.apiFootballBaseUrl !== undefined
      ? overrides.apiFootballBaseUrl.trim()
      : process.env.API_FOOTBALL_BASE_URL?.trim() || 'https://v3.football.api-sports.io';
  const mediaBaseUrlRaw =
    overrides.apiFootballMediaBaseUrl !== undefined
      ? overrides.apiFootballMediaBaseUrl.trim()
      : process.env.API_FOOTBALL_MEDIA_BASE_URL?.trim() || 'https://media.api-sports.io';
  config.apiFootballBaseUrl = normalizeExternalBaseUrl(baseUrlRaw, config.env, 'API_FOOTBALL_BASE_URL');
  config.apiFootballMediaBaseUrl = normalizeExternalBaseUrl(mediaBaseUrlRaw, config.env, 'API_FOOTBALL_MEDIA_BASE_URL');
  config.dbPath = path.resolve(overrides.dbPath ?? config.dbPath);
  config.uploadsDir = path.resolve(overrides.uploadsDir ?? config.uploadsDir);
  config.backupsDir = path.resolve(overrides.backupsDir ?? config.backupsDir);
  config.tmpDir = path.resolve(overrides.tmpDir ?? config.tmpDir);
  config.dataDir = path.resolve(overrides.dataDir ?? config.dataDir);
  config.frontendDir = path.resolve(overrides.frontendDir ?? config.frontendDir);
  return config;
}

export function ensureDirs(config: AppConfig): void {
  setPrivateUmask();
  const roots = [
    config.dataDir,
    path.join(config.dataDir, 'secrets'),
    path.dirname(config.dbPath),
    config.uploadsDir,
    config.backupsDir,
    config.tmpDir,
  ];
  for (const dir of roots) ensurePrivateDir(dir);
  ensurePrivateDir(path.join(config.uploadsDir, 'teams'));
  ensurePrivateDir(path.join(config.uploadsDir, 'locations'));

  // Hardening all'avvio anche di dati creati da versioni precedenti (755/644).
  const treeRoots = [config.dataDir, config.uploadsDir, config.backupsDir, config.tmpDir].map((dir) =>
    fs.realpathSync(dir),
  );
  const uniqueRoots = [...new Set(treeRoots)].filter(
    (dir) => !treeRoots.some((other) => other !== dir && dir.startsWith(other + path.sep)),
  );
  for (const root of uniqueRoots) secureDataTree(root);
  secureDatabaseFiles(config.dbPath);
}

export function removeDirContents(dir: string): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir)) {
    fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
}
