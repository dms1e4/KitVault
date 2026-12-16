import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { badRequest } from '../lib/errors.js';
import { createPrivateWriteStream, ensurePrivateDir } from '../lib/permissions.js';
import { parseOrThrow } from '../lib/validate.js';
import { randomId } from '../lib/utils.js';
import {
  exportCsv,
  exportJson,
  getJsonLocationCodes,
  importShirts,
  parseImportContent,
  templateCsv,
} from '../services/import-export.js';
import { createBackup, listBackups, resolveBackupPath, restoreBackup } from '../services/backup.js';

const importSchema = z.object({
  format: z.enum(['csv', 'json']),
  content: z
    .string()
    .min(1)
    .max(25 * 1024 * 1024),
  skipDuplicates: z.boolean().optional().default(true),
});

function setDownloadHeaders(reply: import('fastify').FastifyReply, fileName: string, mime: string): void {
  reply.header('Content-Type', mime);
  reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
  reply.header('Cache-Control', 'no-store');
}

const dateStamp = () => new Date().toISOString().slice(0, 10);

export async function dataRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/export/csv', async (_request, reply) => {
    setDownloadHeaders(reply, `kitvault-collezione-${dateStamp()}.csv`, 'text/csv; charset=utf-8');
    return reply.send(exportCsv(ctx.db));
  });

  app.get('/api/export/json', async (_request, reply) => {
    setDownloadHeaders(reply, `kitvault-collezione-${dateStamp()}.json`, 'application/json; charset=utf-8');
    return reply.send(exportJson(ctx.db));
  });

  app.get('/api/export/template.csv', async (_request, reply) => {
    setDownloadHeaders(reply, 'kitvault-modello-import.csv', 'text/csv; charset=utf-8');
    return reply.send(templateCsv());
  });

  app.post('/api/import/preview', { bodyLimit: 30 * 1024 * 1024 }, async (request) => {
    const input = parseOrThrow(importSchema, request.body);
    const extra = input.format === 'json' ? getJsonLocationCodes(input.content) : new Set<string>();
    const { preview } = parseImportContent(ctx.db, input.format, input.content, input.skipDuplicates, extra);
    return preview;
  });

  app.post('/api/import', { bodyLimit: 30 * 1024 * 1024 }, async (request) => {
    const input = parseOrThrow(importSchema, request.body);
    return importShirts(ctx.db, input.format, input.content, input.skipDuplicates);
  });

  app.get('/api/backups', async () => ({ items: listBackups(ctx.config) }));

  app.post('/api/backups', { bodyLimit: 1024 }, async (_request, reply) => {
    const backup = await createBackup(ctx.db, ctx.config);
    reply.code(201);
    return {
      fileName: backup.fileName,
      sizeBytes: backup.sizeBytes,
      createdAt: backup.createdAt,
    };
  });

  app.get('/api/backup/download', async (_request, reply) => {
    const fileName = `download-${randomId()}.zip`;
    const backup = await createBackup(ctx.db, ctx.config, path.join(ctx.config.tmpDir, fileName));
    const stream = fs.createReadStream(backup.path);
    const cleanup = () => fs.rmSync(backup.path, { force: true });
    reply.raw.once('close', cleanup);
    reply.raw.once('finish', cleanup);
    setDownloadHeaders(reply, `kitvault-backup-${dateStamp()}.zip`, 'application/zip');
    reply.header('Content-Length', String(backup.sizeBytes));
    return reply.send(stream);
  });

  app.get('/api/backups/:fileName/download', async (request, reply) => {
    const { fileName } = request.params as { fileName: string };
    const backupPath = resolveBackupPath(ctx.config, fileName);
    const stat = fs.statSync(backupPath);
    setDownloadHeaders(reply, `kitvault-${fileName}`, 'application/zip');
    reply.header('Content-Length', String(stat.size));
    return reply.send(fs.createReadStream(backupPath));
  });

  app.delete('/api/backups/:fileName', async (request) => {
    const { fileName } = request.params as { fileName: string };
    const backupPath = resolveBackupPath(ctx.config, fileName);
    fs.rmSync(backupPath, { force: true });
    return { ok: true };
  });

  app.post('/api/backup/restore-existing', { bodyLimit: 4096 }, async (request) => {
    const input = parseOrThrow(z.object({ fileName: z.string().min(1).max(200) }), request.body);
    const backupPath = resolveBackupPath(ctx.config, input.fileName);
    const result = await restoreBackup(ctx.db, ctx.config, backupPath);
    scheduleRestart(result.restarting);
    return {
      ...result,
      message: result.restarting
        ? 'Ripristino completato. KitVault si riavvierà tra pochi secondi.'
        : "Ripristino completato. Riavvia manualmente l'applicazione.",
    };
  });

  app.post('/api/backup/restore', async (request) => {
    const file = await request.file({ limits: { fileSize: 12 * 1024 * 1024 * 1024, files: 1 } });
    if (!file) throw badRequest('Nessun archivio ricevuto');
    if (!file.filename.toLowerCase().endsWith('.zip')) throw badRequest('Carica un archivio ZIP di backup KitVault');
    const tempZip = path.join(ctx.config.tmpDir, `upload-restore-${randomId()}.zip`);
    ensurePrivateDir(ctx.config.tmpDir);
    try {
      await pipeline(file.file, createPrivateWriteStream(tempZip));
      if (file.file.truncated) throw badRequest('Archivio troppo grande');
      const result = await restoreBackup(ctx.db, ctx.config, tempZip);
      scheduleRestart(result.restarting);
      return {
        ...result,
        message: result.restarting
          ? 'Ripristino completato. KitVault si riavvierà tra pochi secondi.'
          : "Ripristino completato. Riavvia manualmente l'applicazione.",
      };
    } finally {
      fs.rmSync(tempZip, { force: true });
    }
  });
}

function scheduleRestart(restarting: boolean): void {
  if (!restarting) return;
  setTimeout(() => {
    process.exit(0);
  }, 1500).unref();
}
