import type { FastifyInstance } from 'fastify';
import { footballImportSchema, footballLeagueTeamsQuerySchema, footballSearchSchema } from '@kitvault/shared';
import type { AppContext } from '../context.js';
import { parseOrThrow } from '../lib/validate.js';
import {
  getFootballStatus,
  getFootballTeamsByLeague,
  importFootballTeams,
  searchFootballLeagues,
  searchFootballTeams,
} from '../services/football.js';

export async function footballRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/meta/football/status', async () => getFootballStatus(ctx.db, ctx.config));

  app.get('/api/meta/football/teams/search', async (request) => {
    const input = parseOrThrow(footballSearchSchema, request.query);
    return { items: await searchFootballTeams(ctx.db, ctx.config, input.q) };
  });

  app.get('/api/meta/football/leagues/search', async (request) => {
    const input = parseOrThrow(footballSearchSchema, request.query);
    return { items: await searchFootballLeagues(ctx.db, ctx.config, input.q) };
  });

  app.get('/api/meta/football/teams', async (request) => {
    const input = parseOrThrow(footballLeagueTeamsQuerySchema, request.query);
    return { items: await getFootballTeamsByLeague(ctx.db, ctx.config, input.leagueId, input.season) };
  });

  app.post('/api/meta/football/import', async (request) => {
    const input = parseOrThrow(footballImportSchema, request.body);
    return importFootballTeams(ctx.db, ctx.config, input.source, input.externalIds);
  });
}
