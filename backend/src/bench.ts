import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildApp } from './app.js';
import { ensureDirs, loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { seedCollection } from './services/seed.js';

interface Measurement {
  name: string;
  url: string;
  samples: number[];
  bytes: number[];
}

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[Math.max(index, 0)] ?? 0;
}

function ms(value: number): string {
  return `${value.toFixed(2)} ms`;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      count: { type: 'string', default: '5000' },
      iterations: { type: 'string', default: '60' },
    },
  });
  const count = Number(values.count) || 5000;
  const iterations = Math.max(10, Number(values.iterations) || 60);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-bench-'));
  const config = loadConfig({
    env: 'test',
    dataDir: dir,
    dbPath: path.join(dir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dir, 'uploads'),
    backupsDir: path.join(dir, 'backups'),
    tmpDir: path.join(dir, 'tmp'),
    frontendDir: path.join(dir, 'frontend'),
    logLevel: 'silent',
    restartOnRestore: false,
  });
  ensureDirs(config);

  try {
    const seedStart = process.hrtime.bigint();
    const db = openDatabase(config.dbPath);
    const seeded = seedCollection(db, { count });
    db.close();
    const seedMs = Number(process.hrtime.bigint() - seedStart) / 1_000_000;

    const startupStart = process.hrtime.bigint();
    const app = await buildApp({ config });
    await app.ready();
    const startupMs = Number(process.hrtime.bigint() - startupStart) / 1_000_000;

    const setup = await app.inject({
      method: 'POST',
      url: '/api/setup',
      payload: { username: 'admin', password: 'BenchPassword123!' },
    });
    if (setup.statusCode !== 200) throw new Error(`Setup bench fallito: ${setup.body}`);
    const setupBody = setup.json() as { csrfToken: string };
    const setCookie = setup.headers['set-cookie'];
    const cookieHeader = Array.isArray(setCookie) ? setCookie.join(';') : (setCookie ?? '');
    const cookie = `kitvault_session=${/kitvault_session=([^;]+)/.exec(cookieHeader)?.[1]}`;
    const headers = { cookie, 'x-csrf-token': setupBody.csrfToken };

    const locations = (await app.inject({ method: 'GET', url: '/api/locations', headers })).json() as {
      flat: { id: number; shirtCount: number }[];
    };
    const usedLocation = locations.flat.find((location) => location.shirtCount > 0)?.id ?? 1;
    const shirts = (await app.inject({ method: 'GET', url: '/api/shirts?pageSize=1', headers })).json() as {
      items: { id: number }[];
    };
    const shirtId = shirts.items[0]?.id ?? 1;

    const endpoints: { name: string; url: string }[] = [
      { name: 'Galleria 48 schede', url: '/api/shirts?pageSize=48&sort=updated_at&dir=desc' },
      { name: 'Ricerca FTS "napoli"', url: '/api/shirts?q=napoli&pageSize=48' },
      { name: 'Ricerca FTS giocatore', url: '/api/shirts?q=maradona&pageSize=48' },
      { name: 'Filtro preferite', url: '/api/shirts?favorite=1&pageSize=48' },
      { name: 'Filtro posizione', url: `/api/shirts?locationId=${usedLocation}&pageSize=48` },
      { name: 'Senza posizione', url: '/api/shirts?hasLocation=0&pageSize=48' },
      { name: 'Dettaglio maglietta', url: `/api/shirts/${shirtId}` },
      { name: 'Dashboard', url: '/api/dashboard' },
      { name: 'Statistiche brand', url: '/api/stats?dimension=brand' },
      { name: 'Opzioni autocomplete', url: '/api/meta/options' },
      { name: 'Albero posizioni', url: '/api/locations' },
      { name: 'Cestino vuoto', url: '/api/shirts?view=trash&pageSize=48' },
    ];

    const measurements: Measurement[] = endpoints.map((endpoint) => ({ ...endpoint, samples: [], bytes: [] }));
    for (let round = 0; round < 5; round += 1) {
      for (const measurement of measurements) {
        await app.inject({ method: 'GET', url: measurement.url, headers });
      }
    }
    for (let round = 0; round < iterations; round += 1) {
      for (const measurement of measurements) {
        const start = process.hrtime.bigint();
        const response = await app.inject({ method: 'GET', url: measurement.url, headers });
        const elapsed = Number(process.hrtime.bigint() - start) / 1_000_000;
        if (response.statusCode >= 400) throw new Error(`${measurement.url} → ${response.statusCode} ${response.body}`);
        measurement.samples.push(elapsed);
        measurement.bytes.push(Buffer.byteLength(response.body));
      }
    }

    console.log(`KitVault benchmark — ${count} magliette, ${iterations} iterazioni per endpoint`);
    console.log(`Seed: ${(seedMs / 1000).toFixed(2)} s · Avvio (apertura DB + Fastify): ${startupMs.toFixed(0)} ms`);
    console.log('');
    console.log('Endpoint                          avg       p50       p95       max      risposta');
    for (const measurement of measurements) {
      const avg = measurement.samples.reduce((sum, value) => sum + value, 0) / measurement.samples.length;
      const avgBytes = measurement.bytes.reduce((sum, value) => sum + value, 0) / measurement.bytes.length;
      console.log(
        `${measurement.name.padEnd(32)} ${ms(avg).padStart(9)} ${ms(percentile(measurement.samples, 0.5)).padStart(9)} ${ms(percentile(measurement.samples, 0.95)).padStart(9)} ${ms(Math.max(...measurement.samples)).padStart(9)} ${(avgBytes / 1024).toFixed(1).padStart(8)} KB`,
      );
    }
    const memory = process.memoryUsage();
    console.log('');
    console.log(
      `RAM RSS dopo il benchmark: ${(memory.rss / 1024 / 1024).toFixed(1)} MB (heap ${(memory.heapUsed / 1024 / 1024).toFixed(1)} MB)`,
    );
    console.log(`Dati temporanei: ${dir}`);

    await app.close();
    void seeded;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

void main().catch((error) => {
  console.error('Benchmark fallito:', error);
  process.exit(1);
});
