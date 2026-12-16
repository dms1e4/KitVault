import type { FastifyInstance, FastifyRequest } from 'fastify';
import { PHOTO_KINDS, shirtListQuerySchema, shirtWriteSchema } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { badRequest } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import {
  bulkAction,
  createShirt,
  duplicateShirt,
  duplicatesForShirt,
  findDuplicates,
  getShirt,
  listShirts,
  permanentlyDeleteShirts,
  restoreShirts,
  trashShirts,
  updateShirt,
} from '../services/shirts.js';
import {
  addPhoto,
  deletePhoto,
  getPhotoRow,
  reorderPhotos,
  rotatePhoto,
  shirtPhotos,
  updatePhoto,
} from '../services/photos.js';
import { getLocationHistory, moveShirts } from '../services/locations.js';
import { getSettings } from '../services/settings.js';
import { getOptions } from '../routes/meta.js';
import { bulkActionSchema, photoReorderSchema, photoUpdateSchema } from '@kitvault/shared';
import { z } from 'zod';

function normalizeQuery(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    out[key] = Array.isArray(value) ? value.join(',') : String(value);
  }
  return out;
}

function touchedKeys(request: FastifyRequest): string[] {
  if (!request.body || typeof request.body !== 'object') return [];
  return Object.keys(request.body as Record<string, unknown>);
}

function parseId(request: FastifyRequest): number {
  const { id } = request.params as { id: string };
  const parsed = Number(id);
  if (!Number.isInteger(parsed) || parsed <= 0) throw badRequest('Identificativo non valido');
  return parsed;
}

const moveSchema = z.object({
  locationId: z.number().int().positive().nullable(),
  note: z.string().trim().max(300).optional(),
});

const favoriteSchema = z.object({ favorite: z.boolean() });

function fieldValue(file: { fields: Record<string, unknown> }, name: string): string | undefined {
  const field = file.fields[name] as { value?: unknown } | undefined;
  if (!field) return undefined;
  if (Array.isArray(field)) {
    const first = field[0] as { value?: unknown } | undefined;
    return first?.value === undefined ? undefined : String(first.value);
  }
  return field.value === undefined ? undefined : String(field.value);
}

export async function shirtRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/shirts', async (request) => {
    const query = parseOrThrow(shirtListQuerySchema, normalizeQuery(request.query));
    return listShirts(ctx.db, query);
  });

  app.post('/api/shirts', async (request, reply) => {
    const input = parseOrThrow(shirtWriteSchema, request.body);
    const shirt = createShirt(ctx.db, input);
    const duplicates = findDuplicates(
      ctx.db,
      {
        teamId: shirt.teamId,
        season: shirt.season,
        playerName: shirt.playerName,
        number: shirt.number,
        productCode: shirt.productCode,
      },
      shirt.id,
    );
    reply.code(201);
    return { shirt, duplicates };
  });

  app.post('/api/shirts/bulk', async (request) => {
    const action = parseOrThrow(bulkActionSchema, request.body);
    return bulkAction(ctx.db, ctx.config.uploadsDir, action);
  });

  app.get('/api/shirts/:id', async (request) => {
    return getShirt(ctx.db, parseId(request));
  });

  app.patch('/api/shirts/:id', async (request) => {
    const id = parseId(request);
    const input = parseOrThrow(shirtWriteSchema, request.body);
    const shirt = updateShirt(ctx.db, id, input, touchedKeys(request));
    const duplicates = findDuplicates(
      ctx.db,
      {
        teamId: shirt.teamId,
        season: shirt.season,
        playerName: shirt.playerName,
        number: shirt.number,
        productCode: shirt.productCode,
      },
      shirt.id,
    );
    return { shirt, duplicates };
  });

  app.delete('/api/shirts/:id', async (request) => {
    const id = parseId(request);
    const query = normalizeQuery(request.query);
    getShirt(ctx.db, id);
    if (query.permanent === '1' || query.permanent === 'true') {
      permanentlyDeleteShirts(ctx.db, ctx.config.uploadsDir, [id]);
      return { ok: true, permanent: true };
    }
    const count = trashShirts(ctx.db, [id]);
    if (count === 0) throw badRequest('La maglietta è già nel cestino');
    return { ok: true };
  });

  app.post('/api/shirts/:id/restore', async (request) => {
    const id = parseId(request);
    const count = restoreShirts(ctx.db, [id]);
    if (count === 0) throw badRequest('La maglietta non è nel cestino');
    return getShirt(ctx.db, id);
  });

  app.delete('/api/shirts/:id/permanent', async (request) => {
    const id = parseId(request);
    permanentlyDeleteShirts(ctx.db, ctx.config.uploadsDir, [id]);
    return { ok: true };
  });

  app.post('/api/shirts/:id/duplicate', async (request, reply) => {
    const id = parseId(request);
    const shirt = duplicateShirt(ctx.db, ctx.config, id);
    reply.code(201);
    return shirt;
  });

  app.get('/api/shirts/:id/duplicates', async (request) => ({
    duplicates: duplicatesForShirt(ctx.db, parseId(request)),
  }));

  app.get('/api/shirts/:id/history', async (request) => {
    const id = parseId(request);
    getShirt(ctx.db, id);
    const query = normalizeQuery(request.query);
    return getLocationHistory(ctx.db, {
      shirtId: id,
      limit: query.limit ? Number(query.limit) : 50,
      offset: query.offset ? Number(query.offset) : 0,
    });
  });

  app.post('/api/shirts/:id/move', async (request) => {
    const id = parseId(request);
    const input = parseOrThrow(moveSchema, request.body);
    const moved = moveShirts(ctx.db, [id], input.locationId, { note: input.note ?? null, source: 'single' });
    return { moved, shirt: getShirt(ctx.db, id) };
  });

  app.post('/api/shirts/:id/favorite', async (request) => {
    const id = parseId(request);
    const input = parseOrThrow(favoriteSchema, request.body);
    const shirt = getShirt(ctx.db, id);
    updateShirt(ctx.db, id, { favorite: input.favorite }, ['favorite']);
    return { favorite: input.favorite, shirt: { ...shirt, favorite: input.favorite } };
  });

  app.get('/api/shirts/:id/photos', async (request) => ({ items: shirtPhotos(ctx.db, parseId(request)) }));

  app.post('/api/shirts/:id/photos', async (request, reply) => {
    const shirtId = parseId(request);
    const settings = getSettings(ctx.db, ctx.config);
    const file = await request.file({
      limits: { fileSize: settings.maxUploadMb * 1024 * 1024, files: 1, fields: 5 },
    });
    if (!file) throw badRequest('Nessun file ricevuto');
    const kindRaw = fieldValue(file, 'kind') ?? 'other';
    if (!file.filename) throw badRequest('Nome file mancante');
    const kind = PHOTO_KINDS.includes(kindRaw as (typeof PHOTO_KINDS)[number])
      ? (kindRaw as (typeof PHOTO_KINDS)[number])
      : 'other';
    const isPrimary = ['1', 'true', 'on'].includes((fieldValue(file, 'isPrimary') ?? '').toLowerCase());
    let buffer: Buffer;
    try {
      buffer = await file.toBuffer();
    } catch (error) {
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        throw badRequest(`La fotografia supera il limite di ${settings.maxUploadMb} MB`);
      }
      throw error;
    }
    if (file.file.truncated || buffer.length > settings.maxUploadMb * 1024 * 1024) {
      throw badRequest(`La fotografia supera il limite di ${settings.maxUploadMb} MB`);
    }
    const photo = await addPhoto(ctx.db, ctx.config, {
      shirtId,
      buffer,
      originalName: file.filename,
      kind,
      isPrimary,
      keepOriginal: settings.keepOriginals,
    });
    reply.code(201);
    return photo;
  });

  app.patch('/api/photos/:id', async (request) => {
    const { id } = request.params as { id: string };
    const input = parseOrThrow(photoUpdateSchema, request.body);
    getPhotoRow(ctx.db, Number(id));
    return updatePhoto(ctx.db, Number(id), input);
  });

  app.delete('/api/photos/:id', async (request) => {
    const { id } = request.params as { id: string };
    deletePhoto(ctx.db, ctx.config, Number(id));
    return { ok: true };
  });

  app.post('/api/photos/:id/rotate', async (request) => {
    const { id } = request.params as { id: string };
    return rotatePhoto(ctx.db, ctx.config, Number(id));
  });

  app.post('/api/shirts/:id/photos/reorder', async (request) => {
    const shirtId = parseId(request);
    const input = parseOrThrow(photoReorderSchema, request.body);
    return { items: reorderPhotos(ctx.db, shirtId, input.ids) };
  });

  app.post('/api/shirts/bulk/move', async (request) => {
    const input = parseOrThrow(
      z.object({
        shirtIds: z.array(z.number().int().positive()).min(1).max(5000),
        locationId: z.number().int().positive().nullable(),
      }),
      request.body,
    );
    const moved = moveShirts(ctx.db, input.shirtIds, input.locationId, { source: 'bulk' });
    return { moved };
  });

  app.get('/api/shirts/options', async () => getOptions(ctx));
}
