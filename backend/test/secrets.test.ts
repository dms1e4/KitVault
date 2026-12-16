import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import unzipper from 'unzipper';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig, type AppConfig } from '../src/config.js';
import { openDatabase } from '../src/db/index.js';
import { apiFootballSecretPath } from '../src/services/secrets.js';
import { nowIso } from '../src/lib/utils.js';
import { apiCall, cleanupDir, createAuthedTest, type TestContext } from './helpers.js';

function configFor(dataDir: string): AppConfig {
  return loadConfig({
    env: 'test',
    dataDir,
    dbPath: path.join(dataDir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dataDir, 'uploads'),
    backupsDir: path.join(dataDir, 'backups'),
    tmpDir: path.join(dataDir, 'tmp'),
    frontendDir: path.join(dataDir, 'no-frontend'),
    restartOnRestore: false,
    logLevel: 'silent',
  });
}

function dbFiles(config: AppConfig): string[] {
  return [config.dbPath, `${config.dbPath}-wal`, `${config.dbPath}-shm`, `${config.dbPath}-journal`].filter((file) =>
    fs.existsSync(file),
  );
}

function filesContainingKey(files: string[], key: string): string[] {
  const needle = Buffer.from(key);
  return files.filter((file) => fs.readFileSync(file).includes(needle));
}

function saveKey(ctx: TestContext, key: string) {
  return apiCall(ctx.app, 'PATCH', '/api/settings', {
    payload: { apiFootballKey: key },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
}

describe('segreto API-Football', () => {
  it('salva la chiave in un file privato fuori dal DB, persiste al riavvio e non la espone nelle risposte', async () => {
    const ctx = await createAuthedTest();
    const key = 'secret-key-file-storage-12345';
    try {
      const save = await saveKey(ctx, key);
      expect(save.statusCode, save.body).toBe(200);
      expect(save.body).not.toContain(key);
      expect((save.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(
        true,
      );

      const secretPath = apiFootballSecretPath(ctx.config);
      expect(fs.readFileSync(secretPath, 'utf8')).toBe(key);
      expect(fs.statSync(path.dirname(secretPath)).mode & 0o777).toBe(0o700);
      expect(fs.statSync(secretPath).mode & 0o777).toBe(0o600);
      expect(ctx.app.ctx.db.prepare("SELECT value FROM settings WHERE key = 'apiFootballKey'").get()).toBeUndefined();
      expect(filesContainingKey(dbFiles(ctx.config), key)).toEqual([]);

      const read = await apiCall(ctx.app, 'GET', '/api/settings', { cookie: ctx.cookie });
      expect(read.statusCode).toBe(200);
      expect(read.body).not.toContain(key);
      expect((read.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(
        true,
      );

      await ctx.app.close();
      ctx.app = await buildApp({ config: ctx.config });
      await ctx.app.ready();
      const afterRestart = await apiCall(ctx.app, 'GET', '/api/settings', { cookie: ctx.cookie });
      expect(
        (afterRestart.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured,
      ).toBe(true);

      const removed = await apiCall(ctx.app, 'PATCH', '/api/settings', {
        payload: { apiFootballKey: null },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(removed.statusCode, removed.body).toBe(200);
      expect(removed.body).not.toContain(key);
      expect((removed.json() as { settings: { apiFootballConfigured: boolean } }).settings.apiFootballConfigured).toBe(
        false,
      );
      expect(fs.existsSync(secretPath)).toBe(false);
      const status = await apiCall(ctx.app, 'GET', '/api/meta/football/status', { cookie: ctx.cookie });
      expect(status.statusCode).toBe(400);
      expect((status.json() as { error: string }).error).toBe('api_football_not_configured');
    } finally {
      await ctx.app.close();
      cleanupDir(ctx.dir);
    }
  });

  it('migra la chiave legacy dal DB al file segreto e bonifica DB, WAL e pagine libere', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-secret-migration-'));
    const config = configFor(dir);
    const key = 'legacy-api-key-migration-98765';
    let app: Awaited<ReturnType<typeof buildApp>> | null = null;
    try {
      const db = openDatabase(config.dbPath);
      db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run('apiFootballKey', key, nowIso());
      db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'collectionTitle',
        'Legacy',
        nowIso(),
      );
      db.close();
      expect(filesContainingKey([config.dbPath], key)).toEqual([config.dbPath]);

      app = await buildApp({ config });
      await app.ready();

      const secretPath = apiFootballSecretPath(config);
      expect(fs.readFileSync(secretPath, 'utf8')).toBe(key);
      expect(fs.statSync(path.dirname(secretPath)).mode & 0o777).toBe(0o700);
      expect(fs.statSync(secretPath).mode & 0o777).toBe(0o600);
      expect(filesContainingKey(dbFiles(config), key)).toEqual([]);

      const check = new Database(config.dbPath, { readonly: true });
      try {
        expect(check.prepare("SELECT 1 FROM settings WHERE key = 'apiFootballKey'").get()).toBeUndefined();
        expect(check.prepare("SELECT value FROM settings WHERE key = 'apiFootballSecretStore'").get()).toEqual({
          value: 'file-v1',
        });
        expect(check.prepare("SELECT value FROM settings WHERE key = 'collectionTitle'").get()).toEqual({
          value: 'Legacy',
        });
      } finally {
        check.close();
      }
    } finally {
      await app?.close();
      cleanupDir(dir);
    }
  });

  it('bonifica i residui di una chiave già rimossa in un database precedente senza sovrascrivere il segreto corrente', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-secret-residue-'));
    const config = configFor(dir);
    const oldKey = 'residual-removed-key-24680';
    const currentKey = 'current-secret-key-13579';
    let app: Awaited<ReturnType<typeof buildApp>> | null = null;
    try {
      const db = openDatabase(config.dbPath);
      db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'apiFootballKey',
        oldKey,
        nowIso(),
      );
      db.prepare("DELETE FROM settings WHERE key = 'apiFootballKey'").run();
      db.close();
      const secretPath = apiFootballSecretPath(config);
      fs.mkdirSync(path.dirname(secretPath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(secretPath, currentKey, { mode: 0o600 });

      app = await buildApp({ config });
      await app.ready();

      expect(fs.readFileSync(secretPath, 'utf8')).toBe(currentKey);
      expect(filesContainingKey(dbFiles(config), oldKey)).toEqual([]);
      const check = new Database(config.dbPath, { readonly: true });
      try {
        expect(check.prepare("SELECT value FROM settings WHERE key = 'apiFootballSecretStore'").get()).toEqual({
          value: 'file-v1',
        });
      } finally {
        check.close();
      }
    } finally {
      await app?.close();
      cleanupDir(dir);
    }
  });

  it('non espone la chiave in backup, manifest, settings.json, export e download', async () => {
    const ctx = await createAuthedTest();
    const key = 'backup-hidden-api-key-abc123';
    try {
      const save = await saveKey(ctx, key);
      expect(save.statusCode, save.body).toBe(200);

      const backup = await apiCall(ctx.app, 'POST', '/api/backups', {
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(backup.statusCode, backup.body).toBe(201);
      expect(backup.body).not.toContain(key);
      const fileName = (backup.json() as { fileName: string }).fileName;
      const zipPath = path.join(ctx.config.backupsDir, fileName);
      const directory = await unzipper.Open.file(zipPath);
      expect(directory.files.some((entry) => entry.path.startsWith('secrets/'))).toBe(false);
      let sawManifest = false;
      let sawSettings = false;
      for (const entry of directory.files) {
        if (entry.type === 'Directory') continue;
        const content = await entry.buffer();
        expect(content.includes(Buffer.from(key)), `chiave trovata in ${entry.path}`).toBe(false);
        if (entry.path === 'manifest.json') {
          sawManifest = true;
          const manifest = JSON.parse(content.toString('utf8')) as {
            settings: { apiFootballConfigured: boolean; apiFootballKey?: string };
          };
          expect(manifest.settings.apiFootballConfigured).toBe(true);
          expect(manifest.settings.apiFootballKey).toBeUndefined();
        }
        if (entry.path === 'settings.json') {
          sawSettings = true;
          const settings = JSON.parse(content.toString('utf8')) as {
            apiFootballConfigured: boolean;
            apiFootballKey?: string;
          };
          expect(settings.apiFootballConfigured).toBe(true);
          expect(settings.apiFootballKey).toBeUndefined();
        }
      }
      expect(sawManifest).toBe(true);
      expect(sawSettings).toBe(true);

      const download = await apiCall(ctx.app, 'GET', '/api/backup/download', { cookie: ctx.cookie });
      expect(download.statusCode).toBe(200);
      expect(download.rawPayload.includes(Buffer.from(key))).toBe(false);

      for (const url of ['/api/export/csv', '/api/export/json']) {
        const response = await apiCall(ctx.app, 'GET', url, { cookie: ctx.cookie });
        expect(response.statusCode, response.body).toBe(200);
        expect(response.body).not.toContain(key);
      }
    } finally {
      await ctx.app.close();
      cleanupDir(ctx.dir);
    }
  });
});

describe('validazione endpoint API-Football', () => {
  it('impone HTTPS in produzione e consente HTTP solo nei test su loopback', () => {
    expect(loadConfig({ env: 'production' }).apiFootballBaseUrl).toBe('https://v3.football.api-sports.io');
    expect(loadConfig({ env: 'production' }).apiFootballMediaBaseUrl).toBe('https://media.api-sports.io');

    expect(() => loadConfig({ env: 'production', apiFootballBaseUrl: 'http://v3.football.api-sports.io' })).toThrow(
      /https/i,
    );
    expect(() => loadConfig({ env: 'production', apiFootballMediaBaseUrl: 'http://media.api-sports.io' })).toThrow(
      /https/i,
    );
    expect(() => loadConfig({ env: 'development', apiFootballBaseUrl: 'http://127.0.0.1:9000' })).toThrow(/https/i);
    expect(() => loadConfig({ env: 'test', apiFootballBaseUrl: 'http://example.com' })).toThrow(/https/i);
    expect(() => loadConfig({ env: 'test', apiFootballMediaBaseUrl: 'http://192.168.1.10' })).toThrow(/https/i);
    expect(() =>
      loadConfig({ env: 'production', apiFootballBaseUrl: 'https://user:password@v3.football.api-sports.io' }),
    ).toThrow(/credenziali/i);
    expect(() => loadConfig({ env: 'production', apiFootballBaseUrl: 'ftp://v3.football.api-sports.io' })).toThrow(
      /https/i,
    );
    expect(() =>
      loadConfig({ env: 'production', apiFootballBaseUrl: 'https://v3.football.api-sports.io?debug=1' }),
    ).toThrow(/query/i);

    const loopback = loadConfig({
      env: 'test',
      apiFootballBaseUrl: 'http://127.0.0.1:4321/',
      apiFootballMediaBaseUrl: 'http://localhost:4321/',
    });
    expect(loopback.apiFootballBaseUrl).toBe('http://127.0.0.1:4321');
    expect(loopback.apiFootballMediaBaseUrl).toBe('http://localhost:4321');
    expect(loadConfig({ env: 'test', apiFootballBaseUrl: 'http://[::1]:4321' }).apiFootballBaseUrl).toBe(
      'http://[::1]:4321',
    );
  });

  it('rifiuta override HTTP da variabili d’ambiente in produzione', () => {
    const previousBase = process.env.API_FOOTBALL_BASE_URL;
    const previousMedia = process.env.API_FOOTBALL_MEDIA_BASE_URL;
    try {
      process.env.API_FOOTBALL_BASE_URL = 'http://v3.football.api-sports.io';
      expect(() => loadConfig({ env: 'production' })).toThrow(/https/i);
      process.env.API_FOOTBALL_BASE_URL = 'https://example.test/';
      delete process.env.API_FOOTBALL_MEDIA_BASE_URL;
      expect(loadConfig({ env: 'production' }).apiFootballBaseUrl).toBe('https://example.test');

      delete process.env.API_FOOTBALL_BASE_URL;
      process.env.API_FOOTBALL_MEDIA_BASE_URL = 'http://media.api-sports.io';
      expect(() => loadConfig({ env: 'production' })).toThrow(/https/i);
    } finally {
      if (previousBase === undefined) delete process.env.API_FOOTBALL_BASE_URL;
      else process.env.API_FOOTBALL_BASE_URL = previousBase;
      if (previousMedia === undefined) delete process.env.API_FOOTBALL_MEDIA_BASE_URL;
      else process.env.API_FOOTBALL_MEDIA_BASE_URL = previousMedia;
    }
  });
});
