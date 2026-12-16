import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig, ensureDirs } from './config.js';
import { openDatabase } from './db/index.js';
import { hashPassword } from './lib/auth.js';
import { seedCollection } from './services/seed.js';

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      count: { type: 'string', default: '100' },
      'data-dir': { type: 'string' },
      user: { type: 'string', default: 'admin' },
      password: { type: 'string' },
      seed: { type: 'string', default: '42' },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  });

  if (values.help) {
    console.log(`KitVault — generatore di collezioni sintetiche

Uso:
  npm run seed -- --count 1000

Opzioni:
  --count <n>       Numero di magliette (consigliati 20, 100, 1000, 5000)
  --data-dir <dir>  Directory dati alternativa (default: DATA_DIR o ./.data)
  --user <nome>     Nome utente admin da creare se non esiste (default: admin)
  --password <pw>   Password admin (altrimenti ne viene generata una casuale)
  --seed <n>        Seme del generatore casuale (default: 42)

Questo comando non viene mai eseguito automaticamente in produzione.
`);
    return;
  }

  const count = Number(values.count);
  if (!Number.isInteger(count) || count < 1 || count > 100_000) {
    throw new Error('--count deve essere un intero tra 1 e 100000');
  }

  const base = loadConfig();
  const dataDir = values['data-dir'] ? path.resolve(values['data-dir']) : base.dataDir;
  const config = loadConfig({
    dataDir,
    dbPath: path.join(dataDir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dataDir, 'uploads'),
    backupsDir: path.join(dataDir, 'backups'),
    tmpDir: path.join(dataDir, 'tmp'),
  });
  ensureDirs(config);
  const db = openDatabase(config.dbPath);

  const users = (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
  let generatedPassword: string | null = null;
  if (users === 0) {
    const password = values.password ?? process.env.SEED_PASSWORD ?? crypto.randomBytes(12).toString('base64url');
    generatedPassword = values.password ? null : password;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO users (username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      values.user ?? 'admin',
      await hashPassword(password),
      now,
      now,
    );
  }

  console.log(`Generazione di ${count} magliette in ${config.dbPath}…`);
  const result = seedCollection(db, { count, seed: Number(values.seed) || 42 });
  db.close();
  console.log(
    `Completato in ${result.durationMs} ms: ${result.count} magliette, ${result.teams} squadre, ${result.locations} posizioni.`,
  );
  if (generatedPassword) {
    console.log(`Account creato: ${values.user ?? 'admin'} / password: ${generatedPassword}`);
    console.log('Cambia la password al primo accesso.');
  }
  console.log('Avvia KitVault con: npm run dev (oppure docker compose up -d).');
}

void main().catch((error) => {
  console.error('Seed fallito:', error instanceof Error ? error.message : error);
  process.exit(1);
});
