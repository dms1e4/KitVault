import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { cleanupDir, setupAdmin } from './helpers.js';

async function createLoggedApp(logLevel: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-logging-'));
  const chunks: string[] = [];
  const stream = {
    write(msg: string) {
      chunks.push(msg);
    },
  };
  const config = loadConfig({
    env: 'test',
    dataDir: dir,
    dbPath: path.join(dir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dir, 'uploads'),
    backupsDir: path.join(dir, 'backups'),
    tmpDir: path.join(dir, 'tmp'),
    frontendDir: path.join(dir, 'no-frontend'),
    restartOnRestore: false,
    logLevel,
  });
  const app = await buildApp({ config, loggerStream: stream });
  await app.ready();
  return {
    app,
    dir,
    logs: () => chunks.join(''),
    clearLogs: () => {
      chunks.length = 0;
    },
  };
}

describe('log privacy', () => {
  it('usa un livello predefinito prudente e rispetta LOG_LEVEL', () => {
    const previousEnv = process.env.NODE_ENV;
    const previousLevel = process.env.LOG_LEVEL;
    try {
      delete process.env.LOG_LEVEL;
      process.env.NODE_ENV = 'production';
      expect(loadConfig().logLevel).toBe('warn');
      process.env.NODE_ENV = 'development';
      expect(loadConfig().logLevel).toBe('warn');
      process.env.NODE_ENV = 'test';
      expect(loadConfig().logLevel).toBe('silent');
      process.env.NODE_ENV = 'production';
      process.env.LOG_LEVEL = 'info';
      expect(loadConfig().logLevel).toBe('info');
    } finally {
      if (previousEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnv;
      if (previousLevel === undefined) delete process.env.LOG_LEVEL;
      else process.env.LOG_LEVEL = previousLevel;
    }
  });

  it('nel livello predefinito warn non registra richieste, query o IP', async () => {
    const logged = await createLoggedApp('warn');
    try {
      const response = await logged.app.inject({
        method: 'GET',
        url: '/api/health?q=ricerca-personale-segreta',
        remoteAddress: '203.0.113.77',
      });
      expect(response.statusCode).toBe(200);
      expect(logged.logs()).toBe('');
    } finally {
      await logged.app.close();
      cleanupDir(logged.dir);
    }
  });

  it('a info registra solo metodo, path senza query e stato; niente IP, header o body', async () => {
    const logged = await createLoggedApp('info');
    const secrets = [
      'SuperPassword123!',
      'setup-token-segreto',
      'csrf-token-segreto',
      'api-key-segreta',
      'Bearer auth-segreto',
      'cookie-sessione-segreto',
      'ricerca-personale-segreta',
      'corpo-scheda-segreto',
      'header-futuro-segreto',
      'agente-personale-segreto',
      '203.0.113.77',
    ];
    try {
      const setup = await logged.app.inject({
        method: 'POST',
        url: '/api/setup?q=ricerca-personale-segreta',
        remoteAddress: '127.0.0.1',
        headers: {
          'x-setup-token': 'setup-token-segreto',
          'x-csrf-token': 'csrf-token-segreto',
          'x-apisports-key': 'api-key-segreta',
          authorization: 'Bearer auth-segreto',
          cookie: 'kitvault_session=cookie-sessione-segreto',
          'user-agent': 'agente-personale-segreto',
        },
        payload: { username: 'admin', password: 'SuperPassword123!' },
      });
      expect(setup.statusCode, setup.body).toBe(200);
      const cookie = String(setup.headers['set-cookie'] ?? '');
      const sessionCookie = `kitvault_session=${/kitvault_session=([^;]+)/.exec(cookie)?.[1] ?? ''}`;
      const csrfToken = (setup.json() as { csrfToken: string }).csrfToken;

      const search = await logged.app.inject({
        method: 'GET',
        url: '/api/shirts?q=ricerca-personale-segreta&team=Napoli',
        remoteAddress: '203.0.113.77',
        headers: {
          cookie: sessionCookie,
          'x-csrf-token': csrfToken,
          'x-setup-token': 'setup-token-segreto',
          'x-apisports-key': 'api-key-segreta',
          authorization: 'Bearer auth-segreto',
          'user-agent': 'agente-personale-segreto',
        },
      });
      expect(search.statusCode, search.body).toBe(200);

      const created = await logged.app.inject({
        method: 'POST',
        url: '/api/shirts',
        remoteAddress: '203.0.113.77',
        headers: {
          cookie: sessionCookie,
          'x-csrf-token': csrfToken,
        },
        payload: {
          team: 'Napoli',
          category: 'club',
          season: '2022/23',
          brand: 'EA7',
          notes: 'corpo-scheda-segreto',
        },
      });
      expect(created.statusCode, created.body).toBe(201);

      const missing = await logged.app.inject({
        method: 'GET',
        url: '/route-inesistente?q=ricerca-personale-segreta',
        remoteAddress: '203.0.113.77',
      });
      expect(missing.statusCode).toBe(404);

      const requestLogs = logged.logs();
      expect(requestLogs).toContain('/api/shirts');
      expect(requestLogs).toContain('request completed');
      for (const secret of secrets) {
        expect(requestLogs, `segreto trovato nei log: ${secret}`).not.toContain(secret);
      }
      expect(requestLogs).not.toContain('?q=');
      expect(requestLogs).not.toContain('"remoteAddress"');
      expect(requestLogs).not.toContain('"headers"');
      expect(requestLogs).not.toContain('"body"');

      logged.app.log.info(
        {
          req: {
            method: 'GET',
            url: '/api/raw?q=ricerca-personale-segreta',
            headers: {
              cookie: 'cookie-sessione-segreto',
              authorization: 'Bearer auth-segreto',
              'x-setup-token': 'setup-token-segreto',
              'x-csrf-token': 'csrf-token-segreto',
              'x-apisports-key': 'api-key-segreta',
              'x-header-futuro': 'header-futuro-segreto',
            },
            body: { notes: 'corpo-scheda-segreto' },
          },
          headers: {
            cookie: 'cookie-sessione-segreto',
            authorization: 'Bearer auth-segreto',
            'x-setup-token': 'setup-token-segreto',
            'x-csrf-token': 'csrf-token-segreto',
            'x-apisports-key': 'api-key-segreta',
            'x-header-futuro': 'header-futuro-segreto',
          },
          password: 'SuperPassword123!',
          apiFootballKey: 'api-key-segreta',
        },
        'verifica redazione',
      );
      const errorWithHeaders = Object.assign(new Error('errore di prova'), {
        headers: { authorization: 'Bearer auth-segreto', 'x-header-futuro': 'header-futuro-segreto' },
        body: 'corpo-scheda-segreto',
      });
      logged.app.log.error({ err: errorWithHeaders }, 'errore redatto');

      const output = logged.logs();
      expect(output).toContain('verifica redazione');
      expect(output).toContain('errore redatto');
      expect(output).toContain('[REDACTED]');
      for (const secret of secrets) {
        expect(output, `segreto trovato nei log: ${secret}`).not.toContain(secret);
      }
      expect(output).not.toContain('127.0.0.1');
      expect(output).not.toContain('"body"');
    } finally {
      await logged.app.close();
      cleanupDir(logged.dir);
    }
  });

  it('redige gli header sensibili anche se un oggetto raw viene passato al logger', async () => {
    const logged = await createLoggedApp('info');
    try {
      await setupAdmin(logged.app);
      logged.clearLogs();
      logged.app.log.info(
        {
          headers: {
            cookie: 'valore-cookie-segreto',
            authorization: 'Bearer valore-auth-segreto',
            'set-cookie': 'valore-set-cookie-segreto',
            'x-setup-token': 'valore-setup-segreto',
            'x-csrf-token': 'valore-csrf-segreto',
            'x-apisports-key': 'valore-api-segreto',
            'x-altro-header-sensibile': 'valore-futuro-segreto',
          },
        },
        'header raw',
      );
      const output = logged.logs();
      expect(output).toContain('[REDACTED]');
      for (const value of [
        'valore-cookie-segreto',
        'valore-auth-segreto',
        'valore-set-cookie-segreto',
        'valore-setup-segreto',
        'valore-csrf-segreto',
        'valore-api-segreto',
        'valore-futuro-segreto',
      ]) {
        expect(output).not.toContain(value);
      }
    } finally {
      await logged.app.close();
      cleanupDir(logged.dir);
    }
  });
});
