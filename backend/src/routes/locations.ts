import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { locationWriteSchema, moveLocationSchema } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import {
  createLocation,
  deleteLocation,
  descendantIds,
  flattenLocations,
  getLocation,
  getLocationHistory,
  listLocations,
  moveShirts,
  updateLocation,
} from '../services/locations.js';
import { saveLocationPhoto, removeLocationPhotoFile } from '../services/photos.js';
import { parseOrThrow } from '../lib/validate.js';
import { badRequest, notFound } from '../lib/errors.js';
import { getSettings } from '../services/settings.js';
import { nowIso } from '../lib/utils.js';

export async function locationRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/locations', async () => {
    const items = listLocations(ctx.db);
    const flat = flattenLocations(items);
    const unpositioned = (
      ctx.db.prepare('SELECT COUNT(*) AS n FROM shirts WHERE deleted_at IS NULL AND location_id IS NULL').get() as {
        n: number;
      }
    ).n;
    return {
      items,
      flat,
      total: flat.length,
      unpositioned,
    };
  });

  app.post('/api/locations', async (request, reply) => {
    const input = parseOrThrow(locationWriteSchema, request.body);
    const location = createLocation(ctx.db, {
      name: input.name,
      code: input.code,
      parentId: input.parentId ?? null,
      type: input.type,
      description: input.description ?? null,
      capacity: input.capacity ?? null,
      sortOrder: input.sortOrder,
    });
    reply.code(201);
    return location;
  });

  app.get('/api/locations/history', async (request) => {
    const query = request.query as Record<string, string | undefined>;
    return getLocationHistory(ctx.db, {
      locationId: query.locationId ? Number(query.locationId) : undefined,
      shirtId: query.shirtId ? Number(query.shirtId) : undefined,
      limit: query.limit ? Number(query.limit) : 50,
      offset: query.offset ? Number(query.offset) : 0,
    });
  });

  app.get('/api/locations/:id/history', async (request) => {
    const { id } = request.params as { id: string };
    const query = request.query as Record<string, string | undefined>;
    const locationId = Number(id);
    getLocation(ctx.db, locationId);
    return getLocationHistory(ctx.db, {
      locationId,
      shirtId: query.shirtId ? Number(query.shirtId) : undefined,
      limit: query.limit ? Number(query.limit) : 50,
      offset: query.offset ? Number(query.offset) : 0,
    });
  });

  app.get('/api/locations/:id', async (request) => {
    const { id } = request.params as { id: string };
    const locationId = Number(id);
    const location = getLocation(ctx.db, locationId);
    const history = getLocationHistory(ctx.db, { locationId, limit: 20 });
    return { location, history };
  });

  app.patch('/api/locations/:id', async (request) => {
    const { id } = request.params as { id: string };
    const locationId = Number(id);
    const input = parseOrThrow(locationWriteSchema.partial(), request.body);
    return updateLocation(ctx.db, locationId, {
      name: input.name,
      code: input.code,
      parentId: input.parentId,
      type: input.type,
      description: input.description,
      capacity: input.capacity,
      sortOrder: input.sortOrder,
    });
  });

  app.delete('/api/locations/:id', async (request) => {
    const { id } = request.params as { id: string };
    const locationId = Number(id);
    const { photoFilename } = deleteLocation(ctx.db, locationId);
    removeLocationPhotoFile(ctx.config, photoFilename);
    return { ok: true };
  });

  app.post('/api/locations/:id/photo', async (request) => {
    const { id } = request.params as { id: string };
    const locationId = Number(id);
    const settings = getSettings(ctx.db, ctx.config);
    const file = await request.file({
      limits: { fileSize: settings.maxUploadMb * 1024 * 1024, files: 1, fields: 3 },
    });
    if (!file) throw badRequest('Nessun file ricevuto');
    const buffer = await file.toBuffer();
    if (file.file.truncated || buffer.length > settings.maxUploadMb * 1024 * 1024) {
      throw badRequest(`La fotografia supera il limite di ${settings.maxUploadMb} MB`);
    }
    return saveLocationPhoto(ctx.db, ctx.config, locationId, buffer, file.filename ?? 'posizione.jpg');
  });

  app.delete('/api/locations/:id/photo', async (request) => {
    const { id } = request.params as { id: string };
    const locationId = Number(id);
    const row = ctx.db.prepare('SELECT photo_filename FROM locations WHERE id = ?').get(locationId) as
      { photo_filename: string | null } | undefined;
    if (!row) throw notFound('Posizione non trovata');
    removeLocationPhotoFile(ctx.config, row.photo_filename);
    ctx.db.prepare('UPDATE locations SET photo_filename = NULL, updated_at = ? WHERE id = ?').run(nowIso(), locationId);
    return { ok: true };
  });

  app.post('/api/locations/move-shirts', async (request) => {
    const input = parseOrThrow(moveLocationSchema, request.body);
    const moved = moveShirts(ctx.db, input.shirtIds, input.locationId, {
      note: input.note ?? 'Spostamento massivo',
      source: 'bulk',
    });
    return { moved };
  });

  app.get('/api/locations/:id/contents', async (request) => {
    const { id } = request.params as { id: string };
    const query = request.query as Record<string, string | undefined>;
    const locationId = Number(id);
    getLocation(ctx.db, locationId);
    const ids = query.descendants === '0' ? [locationId] : descendantIds(ctx.db, locationId);
    const placeholders = ids.map(() => '?').join(',');
    const rows = ctx.db
      .prepare(
        `SELECT s.id, s.code, s.player_name, s.shirt_number, s.season, s.status, s.favorite, t.name AS team,
                (SELECT COUNT(*) FROM photos p WHERE p.shirt_id = s.id) AS photoCount
         FROM shirts s LEFT JOIN teams t ON t.id = s.team_id
         WHERE s.deleted_at IS NULL AND s.location_id IN (${placeholders})
         ORDER BY s.code DESC`,
      )
      .all(...ids);
    return { items: rows, total: rows.length };
  });

  app.put('/api/locations/:id/reorder', async (request) => {
    const { id } = request.params as { id: string };
    const input = parseOrThrow(z.object({ orderedIds: z.array(z.number().int().positive()).max(500) }), request.body);
    const parentId = Number(id);
    ctx.db.prepare('SELECT id FROM locations WHERE id = ?').get(parentId);
    const update = ctx.db.prepare(
      'UPDATE locations SET sort_order = ?, updated_at = ? WHERE id = ? AND parent_id IS ?',
    );
    const now = nowIso();
    ctx.db.transaction(() => {
      input.orderedIds.forEach((childId, index) => update.run(index, now, childId, parentId === 0 ? null : parentId));
    })();
    return { ok: true };
  });
}
