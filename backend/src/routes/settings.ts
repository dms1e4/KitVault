import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { APP_VERSION, SCHEMA_VERSION, settingsSchema } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { parseOrThrow } from '../lib/validate.js';
import { getSettings, updateSettings } from '../services/settings.js';
import { rebuildFts } from '../db/fts.js';

function dirSize(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSize(full);
    else if (entry.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch {
        // file rimosso durante il calcolo
      }
    }
  }
  return total;
}

function storageSummary(ctx: AppContext) {
  const dbSize = fs.existsSync(ctx.config.dbPath) ? fs.statSync(ctx.config.dbPath).size : 0;
  const walSize = fs.existsSync(`${ctx.config.dbPath}-wal`) ? fs.statSync(`${ctx.config.dbPath}-wal`).size : 0;
  const photoCount = (ctx.db.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n;
  return {
    databaseBytes: dbSize + walSize,
    uploadsBytes: dirSize(ctx.config.uploadsDir),
    backupsBytes: dirSize(ctx.config.backupsDir),
    photoCount,
    photoStorageBytes: (ctx.db.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS n FROM photos').get() as { n: number })
      .n,
  };
}

export async function settingsRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/settings', async () => ({
    settings: getSettings(ctx.db, ctx.config),
    app: { version: APP_VERSION, schemaVersion: SCHEMA_VERSION, env: ctx.config.env },
    storage: storageSummary(ctx),
  }));

  app.patch('/api/settings', async (request) => {
    const input = parseOrThrow(settingsSchema, request.body);
    const patch = { ...input };
    if (patch.publicBaseUrl) patch.publicBaseUrl = patch.publicBaseUrl.replace(/\/+$/, '');
    const settings = updateSettings(ctx.db, patch, ctx.config);
    return { settings };
  });

  app.post('/api/settings/maintenance', async (request) => {
    const input = parseOrThrow(
      z.object({ action: z.enum(['vacuum', 'rebuild-fts', 'clean-orphans', 'optimize']) }),
      request.body,
    );
    if (input.action === 'vacuum') {
      ctx.db.exec('VACUUM');
      ctx.db.pragma('optimize');
      return { ok: true, message: 'Database compattato' };
    }
    if (input.action === 'rebuild-fts') {
      rebuildFts(ctx.db);
      return { ok: true, message: 'Indice di ricerca ricostruito' };
    }
    if (input.action === 'optimize') {
      ctx.db.pragma('optimize');
      return { ok: true, message: 'Statistiche del database aggiornate' };
    }

    let removedDirs = 0;
    let removedFiles = 0;
    const shirtIds = new Set((ctx.db.prepare('SELECT id FROM shirts').all() as { id: number }[]).map((row) => row.id));
    if (fs.existsSync(ctx.config.uploadsDir)) {
      for (const entry of fs.readdirSync(ctx.config.uploadsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) {
          if (entry.name !== 'locations') {
            fs.rmSync(path.join(ctx.config.uploadsDir, entry.name), { force: true });
            removedFiles += 1;
          }
          continue;
        }
        const id = Number(entry.name);
        const dir = path.join(ctx.config.uploadsDir, entry.name);
        if (entry.name === 'locations') continue;
        if (entry.name === 'teams') {
          const allowed = new Set(
            (
              ctx.db.prepare('SELECT logo_filename FROM teams WHERE logo_filename IS NOT NULL').all() as {
                logo_filename: string;
              }[]
            ).map((row) => row.logo_filename),
          );
          for (const file of fs.readdirSync(dir)) {
            if (!allowed.has(file)) {
              fs.rmSync(path.join(dir, file), { force: true });
              removedFiles += 1;
            }
          }
          continue;
        }
        if (!Number.isInteger(id) || !shirtIds.has(id)) {
          fs.rmSync(dir, { recursive: true, force: true });
          removedDirs += 1;
          continue;
        }
        const photos = ctx.db
          .prepare('SELECT filename, original_ext, has_original FROM photos WHERE shirt_id = ?')
          .all(id) as {
          filename: string;
          original_ext: string | null;
          has_original: number;
        }[];
        const allowed = new Set<string>();
        for (const photo of photos) {
          allowed.add(`${photo.filename}-display.webp`);
          allowed.add(`${photo.filename}-thumb.webp`);
          if (photo.has_original && photo.original_ext) allowed.add(`${photo.filename}-original.${photo.original_ext}`);
        }
        for (const file of fs.readdirSync(dir)) {
          if (!allowed.has(file)) {
            fs.rmSync(path.join(dir, file), { force: true });
            removedFiles += 1;
          }
        }
      }
    }
    return { ok: true, removedDirs, removedFiles, message: 'File orfani rimossi' };
  });
}
