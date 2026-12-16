import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION, DEFAULT_BRANDS, DEFAULT_PATCHES } from '@kitvault/shared';
import { migrations } from './migrations.js';
import { nowIso } from '../lib/utils.js';
import { ensurePrivateDir, secureDatabaseFiles, setPrivateUmask } from '../lib/permissions.js';

export type Db = Database.Database;

export function openDatabase(dbPath: string): Db {
  setPrivateUmask();
  ensurePrivateDir(path.dirname(dbPath));
  if (fs.existsSync(dbPath)) secureDatabaseFiles(dbPath);
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  secureDatabaseFiles(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  db.pragma('temp_store = MEMORY');
  migrate(db);
  secureDatabaseFiles(dbPath);
  seedLookups(db);
  return db;
}

export function migrate(db: Db): void {
  const current = db.pragma('user_version', { simple: true }) as number;
  if (current > SCHEMA_VERSION) {
    throw new Error(
      `Il database ha schema versione ${current}, ma questa versione di KitVault supporta fino alla ${SCHEMA_VERSION}. Aggiorna KitVault.`,
    );
  }
  for (const migration of migrations) {
    if (migration.version <= current) continue;
    const run = db.transaction(() => {
      db.exec(migration.sql);
      db.pragma(`user_version = ${migration.version}`);
    });
    run();
  }
}

export function seedLookups(db: Db): void {
  const now = nowIso();
  const insertBrand = db.prepare('INSERT OR IGNORE INTO brands (name, created_at) VALUES (?, ?)');
  const insertPatch = db.prepare('INSERT OR IGNORE INTO patches (name, created_at) VALUES (?, ?)');
  db.transaction(() => {
    for (const brand of DEFAULT_BRANDS) insertBrand.run(brand, now);
    for (const patch of DEFAULT_PATCHES) insertPatch.run(patch, now);
    db.prepare('INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      'schema_version',
      String(SCHEMA_VERSION),
      now,
    );
  })();
}

export function isDatabaseFile(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    return header.toString('ascii') === 'SQLite format 3\u0000';
  } catch {
    return false;
  }
}

export function checkpoint(db: Db): void {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // il checkpoint non è critico
  }
}
