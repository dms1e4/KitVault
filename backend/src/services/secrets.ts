import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { ensurePrivateDir, secureDatabaseFiles, writePrivateFile } from '../lib/permissions.js';
import { nowIso, randomId } from '../lib/utils.js';

const MAX_SECRET_BYTES = 4096;
const SECRET_STORE_MARKER = 'apiFootballSecretStore';
const SECRET_STORE_VERSION = 'file-v1';

export function apiFootballSecretPath(config: AppConfig): string {
  return path.join(config.dataDir, 'secrets', 'api-football.key');
}

function secretError(message: string): AppError {
  return new AppError(500, 'secret_store_error', message);
}

function lstatExisting(filePath: string): fs.Stats | null {
  try {
    return fs.lstatSync(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function wipeExistingSecret(filePath: string): void {
  const stat = lstatExisting(filePath);
  if (!stat) return;
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('Percorso del file segreto API-Football non sicuro');
  }
  if (stat.size === 0) return;
  const fd = fs.openSync(filePath, 'r+');
  try {
    const zeros = Buffer.alloc(Math.min(stat.size, 64 * 1024));
    let remaining = stat.size;
    let position = 0;
    while (remaining > 0) {
      const length = Math.min(remaining, zeros.length);
      fs.writeSync(fd, zeros, 0, length, position);
      position += length;
      remaining -= length;
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function getApiFootballKey(config: AppConfig): string | null {
  const filePath = apiFootballSecretPath(config);
  try {
    const stat = lstatExisting(filePath);
    if (!stat) return null;
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw secretError('File segreto API-Football non valido. Correggi i permessi della cartella dati.');
    }
    if (stat.size > MAX_SECRET_BYTES) {
      throw secretError('File segreto API-Football troppo grande.');
    }
    const value = fs.readFileSync(filePath, 'utf8').trim();
    if (!value) return null;
    if (/\s/.test(value)) {
      throw secretError('File segreto API-Football non valido.');
    }
    return value;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw secretError('Impossibile leggere il file segreto API-Football. Controlla i permessi della cartella dati.');
  }
}

export function setApiFootballKey(config: AppConfig, key: string): void {
  const trimmed = key.trim();
  if (!trimmed || trimmed.length > 300 || /\s/.test(trimmed)) {
    throw new AppError(400, 'validation_error', 'Chiave API-Football non valida');
  }
  const filePath = apiFootballSecretPath(config);
  const dir = path.dirname(filePath);
  ensurePrivateDir(dir);
  const tempPath = path.join(dir, `.api-football-${randomId()}.tmp`);
  try {
    writePrivateFile(tempPath, trimmed);
    wipeExistingSecret(filePath);
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    fs.rmSync(tempPath, { force: true });
    if (error instanceof AppError) throw error;
    throw secretError('Impossibile salvare la chiave API-Football in modo sicuro.');
  }
}

export function clearApiFootballKey(config: AppConfig): void {
  const filePath = apiFootballSecretPath(config);
  try {
    wipeExistingSecret(filePath);
    fs.rmSync(filePath, { force: true });
  } catch {
    throw secretError('Impossibile rimuovere il file segreto API-Football.');
  }
}

/**
 * Porta le installazioni esistenti dal vecchio `settings.apiFootballKey` a un file
 * locale escluso da backup/export e bonifica DB, WAL e pagine libere con VACUUM.
 * Il marcatore evita di ripetere la bonifica a ogni avvio.
 */
export function migrateLegacyApiFootballSecret(db: Db, config: AppConfig): void {
  const marker = db.prepare('SELECT value FROM settings WHERE key = ?').get(SECRET_STORE_MARKER) as
    { value: string } | undefined;
  const legacy = db.prepare("SELECT value FROM settings WHERE key = 'apiFootballKey'").get() as
    { value: string } | undefined;
  if (marker?.value === SECRET_STORE_VERSION && !legacy) return;

  const legacyKey = legacy?.value.trim() || null;
  try {
    if (legacyKey && !getApiFootballKey(config)) {
      setApiFootballKey(config, legacyKey);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'errore sconosciuto';
    throw new Error(`Migrazione segreto API-Football non riuscita: ${message}`, { cause: error });
  }

  try {
    db.pragma('secure_delete = ON');
    db.prepare("DELETE FROM settings WHERE key = 'apiFootballKey'").run();
    db.exec('VACUUM');
    db.pragma('wal_checkpoint(TRUNCATE)');
    const now = nowIso();
    db.prepare(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    ).run(SECRET_STORE_MARKER, SECRET_STORE_VERSION, now);
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.pragma('secure_delete = OFF');
  } catch (error) {
    if (error instanceof Error && error.message.includes('database is locked')) {
      throw new Error("Migrazione segreto API-Football non riuscita: database occupato. Riavvia l'app.", {
        cause: error,
      });
    }
    throw new Error('Migrazione segreto API-Football non riuscita durante la bonifica del database.', {
      cause: error,
    });
  } finally {
    secureDatabaseFiles(config.dbPath);
  }
}
