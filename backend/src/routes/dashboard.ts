import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { getDashboard } from '../services/dashboard.js';
import { getStats, STAT_DIMENSIONS, type StatDimension } from './stats-service.js';
import { badRequest } from '../lib/errors.js';

export async function dashboardRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/dashboard', async () => getDashboard(ctx.db));

  app.get('/api/stats', async (request) => {
    const query = request.query as { dimension?: string };
    const dimension = (query.dimension ?? 'team') as StatDimension;
    if (!STAT_DIMENSIONS.includes(dimension)) throw badRequest('Dimensione statistica non valida');
    return getStats(ctx.db, dimension);
  });

  app.get('/api/stats/dimensions', async () => ({
    items: [
      { key: 'team', label: 'Squadra' },
      { key: 'league', label: 'Campionato' },
      { key: 'country', label: 'Nazione' },
      { key: 'brand', label: 'Brand' },
      { key: 'season', label: 'Stagione' },
      { key: 'size', label: 'Taglia' },
      { key: 'personal_fit', label: 'Vestibilità personale' },
      { key: 'authenticity', label: 'Autenticità' },
      { key: 'kit_type', label: 'Tipologia' },
      { key: 'status', label: 'Stato' },
      { key: 'category', label: 'Categoria' },
      { key: 'version', label: 'Versione' },
      { key: 'condition', label: 'Condizioni' },
      { key: 'usage', label: 'Utilizzo' },
      { key: 'model_fit', label: 'Vestibilità modello' },
    ],
  }));
}
