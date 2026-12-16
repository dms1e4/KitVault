import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import compress from '@fastify/compress';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { APP_VERSION, SCHEMA_VERSION } from '@kitvault/shared';
import './types.js';
import { loadConfig, ensureDirs, removeDirContents, type AppConfig } from './config.js';
import { openDatabase, type Db } from './db/index.js';
import { ensureFts } from './db/fts.js';
import { createContext } from './context.js';
import { LoginRateLimiter } from './lib/auth.js';
import { AppError } from './lib/errors.js';
import { registerSecurityHooks } from './lib/security.js';
import { authRoutes } from './routes/auth.js';
import { metaRoutes } from './routes/meta.js';
import { footballRoutes } from './routes/football.js';
import { shirtRoutes } from './routes/shirts.js';
import { locationRoutes } from './routes/locations.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { savedViewRoutes } from './routes/saved-views.js';
import { dataRoutes } from './routes/data.js';
import { settingsRoutes } from './routes/settings.js';
import { qrRoutes } from './routes/qr.js';
import { migrateLegacyApiFootballSecret } from './services/secrets.js';

export interface BuildOptions {
  config?: Partial<AppConfig>;
  db?: Db;
}

export async function buildApp(options: BuildOptions = {}) {
  const config = loadConfig(options.config);
  ensureDirs(config);
  removeDirContents(config.tmpDir);
  const db = options.db ?? openDatabase(config.dbPath);
  migrateLegacyApiFootballSecret(db, config);
  ensureFts(db);
  const limiter = new LoginRateLimiter(config.rateLimitWindowMs, config.rateLimitMaxAttempts);
  const ctx = createContext(config, db, limiter);

  const app = Fastify({
    logger:
      config.env === 'test'
        ? false
        : {
            level: config.logLevel,
            redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
            ...(config.env === 'development'
              ? {
                  transport: {
                    target: 'pino-pretty',
                    options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
                  },
                }
              : {}),
          },
    trustProxy: config.trustProxy,
    bodyLimit: 2 * 1024 * 1024,
    requestTimeout: 60_000,
  });

  app.decorate('ctx', ctx);
  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
  });
  await app.register(compress, {
    global: true,
    threshold: 1024,
    encodings: ['gzip', 'deflate'],
  });
  await app.register(multipart, {
    limits: {
      fileSize: 13 * 1024 * 1024 * 1024,
      files: 2,
      fields: 10,
      parts: 12,
    },
  });

  registerSecurityHooks(app);

  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/')) {
      reply.header('X-Content-Type-Options', 'nosniff');
      if (!reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      });
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: 'validation_error', message: 'Dati non validi', details: error.flatten() });
    }
    const anyError = error as { code?: string; statusCode?: number; message?: string };
    if (anyError.code === 'FST_REQ_FILE_TOO_LARGE' || anyError.code === 'FST_FILES_LIMIT') {
      return reply.code(413).send({ error: 'file_too_large', message: 'File troppo grande o troppi file caricati' });
    }
    if (anyError.code === 'FST_INVALID_MULTIPART_CONTENT_TYPE') {
      return reply.code(400).send({ error: 'bad_request', message: 'Richiesta multipart non valida' });
    }
    if (anyError.code?.startsWith('SQLITE_CONSTRAINT')) {
      return reply.code(409).send({ error: 'constraint', message: 'Operazione in conflitto con i dati esistenti' });
    }
    if (anyError.statusCode && anyError.statusCode < 500) {
      return reply
        .code(anyError.statusCode)
        .send({ error: 'bad_request', message: anyError.message ?? 'Richiesta non valida' });
    }
    request.log.error({ err: error }, 'Errore interno');
    return reply.code(500).send({
      error: 'internal_error',
      message: 'Si è verificato un errore interno. Consulta i log del container.',
    });
  });

  await authRoutes(app, ctx);
  await metaRoutes(app, ctx);
  await footballRoutes(app, ctx);
  await shirtRoutes(app, ctx);
  await locationRoutes(app, ctx);
  await dashboardRoutes(app, ctx);
  await savedViewRoutes(app, ctx);
  await dataRoutes(app, ctx);
  await settingsRoutes(app, ctx);
  await qrRoutes(app, ctx);

  if (fs.existsSync(config.uploadsDir)) {
    await app.register(async (scope) => {
      await scope.register(fastifyStatic, {
        root: config.uploadsDir,
        prefix: '/media/',
        index: false,
        list: false,
        dotfiles: 'deny',
        cacheControl: false,
        setHeaders(res) {
          // Foto, logo e originali sono protetti: niente cache HTTP persistente.
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
        },
      });
    });
  }

  const indexPath = path.join(config.frontendDir, 'index.html');
  if (fs.existsSync(config.frontendDir)) {
    await app.register(async (scope) => {
      await scope.register(fastifyStatic, {
        root: config.frontendDir,
        wildcard: false,
        index: false,
        dotfiles: 'deny',
        cacheControl: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('registerSW.js')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      });
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const url = request.url.split('?')[0] ?? '';
    const acceptsHtml = String(request.headers.accept ?? '').includes('text/html');
    if (
      request.method === 'GET' &&
      acceptsHtml &&
      !url.startsWith('/api/') &&
      !url.startsWith('/media/') &&
      !path.extname(url) &&
      fs.existsSync(indexPath)
    ) {
      reply.header('Cache-Control', 'no-cache');
      reply.type('text/html; charset=utf-8');
      return reply.send(fs.createReadStream(indexPath));
    }
    return reply.code(404).send({ error: 'not_found', message: 'Risorsa non trovata' });
  });

  app.addHook('onClose', async () => {
    try {
      db.close();
    } catch {
      // già chiuso (es. ripristino backup)
    }
  });

  return app;
}

export { APP_VERSION, SCHEMA_VERSION };
