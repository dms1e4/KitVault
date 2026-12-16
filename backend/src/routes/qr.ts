import type { FastifyInstance } from 'fastify';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { badRequest } from '../lib/errors.js';
import { getSettings, resolveBaseUrl } from '../services/settings.js';
import { parseOrThrow } from '../lib/validate.js';

const qrQuerySchema = z.object({
  text: z.string().min(1).max(1500),
  size: z.coerce.number().int().min(80).max(1024).optional().default(320),
});

const targetsQuerySchema = z.object({
  mode: z.enum(['shirts', 'locations']).optional(),
  shirtIds: z.string().max(100000).optional(),
  locationIds: z.string().max(100000).optional(),
});

function parseIds(raw: string | undefined): number[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value > 0)
        .slice(0, 5000),
    ),
  ];
}

export async function qrRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/qr.svg', async (request, reply) => {
    const query = parseOrThrow(qrQuerySchema, request.query);
    const svg = await QRCode.toString(query.text, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: query.size,
      color: { dark: '#0b1f17', light: '#ffffff' },
    });
    reply.header('Content-Type', 'image/svg+xml; charset=utf-8');
    reply.header('Cache-Control', 'private, max-age=3600');
    return reply.send(svg);
  });

  app.get('/api/qr.png', async (request, reply) => {
    const query = parseOrThrow(qrQuerySchema, request.query);
    const buffer = await QRCode.toBuffer(query.text, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: query.size,
      color: { dark: '#0b1f17', light: '#ffffff' },
    });
    reply.header('Content-Type', 'image/png');
    reply.header('Cache-Control', 'private, max-age=3600');
    return reply.send(buffer);
  });

  app.get('/api/qr/targets', async (request) => {
    const query = parseOrThrow(targetsQuerySchema, request.query);
    const settings = getSettings(ctx.db, ctx.config);
    const baseUrl = resolveBaseUrl(settings, request);
    const targets: {
      type: 'shirt' | 'location';
      id: number;
      code: string;
      name: string;
      subtitle: string | null;
      url: string;
    }[] = [];

    let shirtIds = parseIds(query.shirtIds);
    let locationIds = parseIds(query.locationIds);
    if (query.mode === 'locations' && locationIds.length === 0) {
      locationIds = (
        ctx.db.prepare('SELECT id FROM locations ORDER BY sort_order, name').all() as { id: number }[]
      ).map((row) => row.id);
    }
    if (query.mode === 'shirts' && shirtIds.length === 0) {
      shirtIds = (
        ctx.db.prepare('SELECT id FROM shirts WHERE deleted_at IS NULL ORDER BY id ASC').all() as { id: number }[]
      ).map((row) => row.id);
    }

    if (shirtIds.length > 0) {
      const placeholders = shirtIds.map(() => '?').join(',');
      const rows = ctx.db
        .prepare(
          `SELECT s.id, s.code, s.season, t.name AS team, s.player_name, s.shirt_number
           FROM shirts s LEFT JOIN teams t ON t.id = s.team_id WHERE s.id IN (${placeholders})`,
        )
        .all(...shirtIds) as {
        id: number;
        code: string;
        season: string | null;
        team: string | null;
        player_name: string | null;
        shirt_number: string | null;
      }[];
      const index = new Map(rows.map((row) => [row.id, row]));
      for (const id of shirtIds) {
        const row = index.get(id);
        if (!row) continue;
        targets.push({
          type: 'shirt',
          id: row.id,
          code: row.code,
          name: [row.team ?? 'Senza squadra', row.season].filter(Boolean).join(' · '),
          subtitle: [row.player_name, row.shirt_number].filter(Boolean).join(' · ') || null,
          url: `${baseUrl}/collezione/${row.id}`,
        });
      }
    }

    if (locationIds.length > 0) {
      const placeholders = locationIds.map(() => '?').join(',');
      const rows = ctx.db
        .prepare(`SELECT id, code, name, type FROM locations WHERE id IN (${placeholders})`)
        .all(...locationIds) as { id: number; code: string; name: string; type: string }[];
      const index = new Map(rows.map((row) => [row.id, row]));
      for (const id of locationIds) {
        const row = index.get(id);
        if (!row) continue;
        targets.push({
          type: 'location',
          id: row.id,
          code: row.code,
          name: row.name,
          subtitle: row.type,
          url: `${baseUrl}/posizioni/${row.id}`,
        });
      }
    }

    return { targets, baseUrl };
  });

  app.get('/api/qr/targets/:type/:id', async (request) => {
    const params = request.params as { type: string; id: string };
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('Identificativo non valido');
    const settings = getSettings(ctx.db, ctx.config);
    const baseUrl = resolveBaseUrl(settings, request);
    if (params.type === 'shirt') {
      const row = ctx.db.prepare('SELECT id, code FROM shirts WHERE id = ?').get(id) as
        { id: number; code: string } | undefined;
      if (!row) throw badRequest('Maglietta non trovata');
      return { url: `${baseUrl}/collezione/${row.id}`, code: row.code };
    }
    if (params.type === 'location') {
      const row = ctx.db.prepare('SELECT id, code FROM locations WHERE id = ?').get(id) as
        { id: number; code: string } | undefined;
      if (!row) throw badRequest('Posizione non trovata');
      return { url: `${baseUrl}/posizioni/${row.id}`, code: row.code };
    }
    throw badRequest('Tipo QR non valido');
  });
}
