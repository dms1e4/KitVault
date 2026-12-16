import type { FastifyInstance } from 'fastify';
import { savedViewSchema } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { notFound } from '../lib/errors.js';
import { nowIso } from '../lib/utils.js';
import { parseOrThrow } from '../lib/validate.js';

export async function savedViewRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/saved-views', async () => {
    const rows = ctx.db.prepare('SELECT * FROM saved_views ORDER BY created_at ASC').all() as {
      id: number;
      name: string;
      query_json: string;
      created_at: string;
    }[];
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        query: row.query_json,
        createdAt: row.created_at,
      })),
    };
  });

  app.post('/api/saved-views', async (request, reply) => {
    const input = parseOrThrow(savedViewSchema, request.body);
    const query = typeof input.query === 'string' ? input.query : JSON.stringify(input.query);
    const now = nowIso();
    const result = ctx.db
      .prepare('INSERT INTO saved_views (name, query_json, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(input.name, query, now, now);
    reply.code(201);
    return { id: Number(result.lastInsertRowid), name: input.name, query, createdAt: now };
  });

  app.patch('/api/saved-views/:id', async (request) => {
    const { id } = request.params as { id: string };
    const viewId = Number(id);
    const input = parseOrThrow(savedViewSchema.partial(), request.body);
    const existing = ctx.db.prepare('SELECT * FROM saved_views WHERE id = ?').get(viewId) as
      { id: number; name: string; query_json: string } | undefined;
    if (!existing) throw notFound('Vista salvata non trovata');
    const name = input.name ?? existing.name;
    const query =
      input.query === undefined
        ? existing.query_json
        : typeof input.query === 'string'
          ? input.query
          : JSON.stringify(input.query);
    ctx.db
      .prepare('UPDATE saved_views SET name = ?, query_json = ?, updated_at = ? WHERE id = ?')
      .run(name, query, nowIso(), viewId);
    return { id: viewId, name, query };
  });

  app.delete('/api/saved-views/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = ctx.db.prepare('DELETE FROM saved_views WHERE id = ?').run(Number(id));
    if (result.changes === 0) throw notFound('Vista salvata non trovata');
    return { ok: true };
  });
}
