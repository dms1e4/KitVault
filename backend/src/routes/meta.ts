import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { teamCreateSchema, type ShirtOptions } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { syncShirtFts } from '../db/fts.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { getSettings } from '../services/settings.js';
import { createTeam, getTeamRecord, listTeams, removeTeamLogo, renameTeam, setTeamLogo } from '../services/teams.js';

const renameSchema = z.object({ name: z.string().trim().min(1).max(120) });

export function getOptions(ctx: AppContext): ShirtOptions {
  const db = ctx.db;
  const teams = db
    .prepare(
      `SELECT t.id, t.name, COUNT(s.id) AS shirtCount FROM teams t
       LEFT JOIN shirts s ON s.team_id = t.id AND s.deleted_at IS NULL
       GROUP BY t.id ORDER BY t.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const countries = db
    .prepare(
      `SELECT c.id, c.name, COUNT(s.id) AS shirtCount FROM countries c
       LEFT JOIN shirts s ON s.country_id = c.id AND s.deleted_at IS NULL
       GROUP BY c.id ORDER BY c.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const leagues = db
    .prepare(
      `SELECT l.id, l.name, COUNT(s.id) AS shirtCount FROM leagues l
       LEFT JOIN shirts s ON s.league_id = l.id AND s.deleted_at IS NULL
       GROUP BY l.id ORDER BY l.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const brands = db
    .prepare(
      `SELECT b.id, b.name, COUNT(s.id) AS shirtCount FROM brands b
       LEFT JOIN shirts s ON s.brand_id = b.id AND s.deleted_at IS NULL
       GROUP BY b.id ORDER BY shirtCount DESC, b.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const tags = db
    .prepare(
      `SELECT t.id, t.name, COUNT(st.shirt_id) AS shirtCount FROM tags t
       LEFT JOIN shirt_tags st ON st.tag_id = t.id
       LEFT JOIN shirts s ON s.id = st.shirt_id AND s.deleted_at IS NULL
       GROUP BY t.id ORDER BY t.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const patches = db
    .prepare(
      `SELECT p.id, p.name, COUNT(sp.shirt_id) AS shirtCount FROM patches p
       LEFT JOIN shirt_patches sp ON sp.patch_id = p.id
       LEFT JOIN shirts s ON s.id = sp.shirt_id AND s.deleted_at IS NULL
       GROUP BY p.id ORDER BY p.name COLLATE NOCASE`,
    )
    .all() as { id: number; name: string; shirtCount: number }[];
  const seasons = db
    .prepare(
      `SELECT DISTINCT season FROM shirts WHERE season IS NOT NULL AND season != '' AND deleted_at IS NULL ORDER BY season DESC`,
    )
    .all() as { season: string }[];
  const years = db
    .prepare(
      `SELECT DISTINCT CAST(substr(purchase_date, 1, 4) AS INTEGER) AS year FROM shirts
       WHERE purchase_date IS NOT NULL AND deleted_at IS NULL ORDER BY year DESC`,
    )
    .all() as { year: number }[];
  return {
    teams,
    countries,
    leagues,
    brands,
    tags,
    patches,
    seasons: seasons.map((row) => row.season),
    purchaseYears: years.map((row) => row.year),
  };
}

export async function metaRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/meta/options', async () => getOptions(ctx));

  app.get('/api/meta/teams', async () => ({ items: listTeams(ctx.db) }));

  app.post('/api/meta/teams', async (request, reply) => {
    const input = parseOrThrow(teamCreateSchema, request.body);
    const team = createTeam(ctx.db, input.name);
    reply.code(201);
    return { team };
  });

  app.patch('/api/meta/teams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const teamId = Number(id);
    const input = parseOrThrow(renameSchema, request.body);
    const team = renameTeam(ctx.db, teamId, input.name);
    return { ok: true, team };
  });

  app.post('/api/meta/teams/:id/logo', async (request) => {
    const { id } = request.params as { id: string };
    const teamId = Number(id);
    getTeamRecord(ctx.db, teamId);
    const settings = getSettings(ctx.db, ctx.config);
    const limitBytes = Math.min(settings.maxUploadMb, 10) * 1024 * 1024;
    const file = await request.file({ limits: { fileSize: limitBytes, files: 1, fields: 2 } });
    if (!file) throw badRequest('Nessun file ricevuto');
    const lowerName = (file.filename ?? '').toLowerCase();
    if (lowerName.endsWith('.svg')) throw badRequest('Formato SVG non supportato per i loghi');
    let buffer: Buffer;
    try {
      buffer = await file.toBuffer();
    } catch {
      throw badRequest('Il logo supera il limite di 10 MB');
    }
    if (file.file.truncated || buffer.length > limitBytes) throw badRequest('Il logo supera il limite di 10 MB');
    return setTeamLogo(ctx.db, ctx.config, teamId, buffer);
  });

  app.delete('/api/meta/teams/:id/logo', async (request) => {
    const { id } = request.params as { id: string };
    return removeTeamLogo(ctx.db, ctx.config, Number(id));
  });

  app.get('/api/meta/tags', async () => {
    return {
      items: ctx.db
        .prepare(
          `SELECT t.id, t.name, COUNT(st.shirt_id) AS shirtCount FROM tags t
           LEFT JOIN shirt_tags st ON st.tag_id = t.id
           GROUP BY t.id ORDER BY t.name COLLATE NOCASE`,
        )
        .all(),
    };
  });

  app.patch('/api/meta/tags/:id', async (request) => {
    const { id } = request.params as { id: string };
    const tagId = Number(id);
    const input = parseOrThrow(renameSchema, request.body);
    const tag = ctx.db.prepare('SELECT id FROM tags WHERE id = ?').get(tagId);
    if (!tag) throw notFound('Tag non trovato');
    const duplicate = ctx.db
      .prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE AND id != ?')
      .get(input.name, tagId);
    if (duplicate) throw conflict('Esiste già un tag con questo nome');
    ctx.db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(input.name, tagId);
    const shirtIds = ctx.db.prepare('SELECT shirt_id FROM shirt_tags WHERE tag_id = ?').all(tagId) as {
      shirt_id: number;
    }[];
    for (const row of shirtIds) syncShirtFts(ctx.db, row.shirt_id);
    return { ok: true };
  });

  app.delete('/api/meta/tags/:id', async (request) => {
    const { id } = request.params as { id: string };
    const tagId = Number(id);
    const usage = (ctx.db.prepare('SELECT COUNT(*) AS n FROM shirt_tags WHERE tag_id = ?').get(tagId) as { n: number })
      .n;
    if (usage > 0) throw conflict('Il tag è utilizzato da alcune magliette. Rimuovilo prima dalle schede.');
    ctx.db.prepare('DELETE FROM tags WHERE id = ?').run(tagId);
    return { ok: true };
  });
}
