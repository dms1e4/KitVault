import { ZipArchive } from 'archiver';
import fs from 'node:fs';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import Database from 'better-sqlite3';
import unzipper from 'unzipper';
import { APP_VERSION, SCHEMA_VERSION } from '@kitvault/shared';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { isDatabaseFile } from '../db/index.js';
import { AppError, badRequest } from '../lib/errors.js';
import {
  copyPrivateFile,
  createPrivateWriteStream,
  ensurePrivateDir,
  secureDatabaseFiles,
  secureDataTree,
} from '../lib/permissions.js';
import { nowIso, randomId } from '../lib/utils.js';
import { getSettings } from './settings.js';

const MAX_RESTORE_ENTRIES = 30000;
const MAX_RESTORE_BYTES = 12 * 1024 * 1024 * 1024;

export interface BackupResult {
  path: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export async function createBackup(db: Db, config: AppConfig, destination?: string): Promise<BackupResult> {
  ensurePrivateDir(config.backupsDir);
  ensurePrivateDir(config.tmpDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const zipPath = destination
    ? path.resolve(destination)
    : path.join(config.backupsDir, `kitvault-backup-${stamp}.zip`);
  const fileName = path.basename(zipPath);
  ensurePrivateDir(path.dirname(zipPath));
  const tempDbPath = path.join(config.tmpDir, `backup-${randomId()}.sqlite`);
  try {
    await db.backup(tempDbPath);
    secureDatabaseFiles(tempDbPath);
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const output = createPrivateWriteStream(zipPath);
    const done = new Promise<void>((resolve, reject) => {
      output.on('close', () => resolve());
      output.on('error', reject);
      archive.on('error', reject);
    });
    archive.pipe(output);
    archive.append(fs.createReadStream(tempDbPath), { name: 'database.sqlite' });
    archive.append(
      JSON.stringify(
        {
          format: 'kitvault-backup',
          appVersion: APP_VERSION,
          schemaVersion: SCHEMA_VERSION,
          createdAt: nowIso(),
          settings: getSettings(db, config),
        },
        null,
        2,
      ),
      { name: 'manifest.json' },
    );
    archive.append(JSON.stringify(getSettings(db, config), null, 2), { name: 'settings.json' });
    if (fs.existsSync(config.uploadsDir)) {
      archive.directory(config.uploadsDir, 'uploads');
    }
    await archive.finalize();
    await done;
    const stat = fs.statSync(zipPath);
    return { path: zipPath, fileName, sizeBytes: stat.size, createdAt: nowIso() };
  } catch (error) {
    fs.rmSync(zipPath, { force: true });
    throw error;
  } finally {
    fs.rmSync(tempDbPath, { force: true });
  }
}

export function listBackups(config: AppConfig) {
  ensurePrivateDir(config.backupsDir);
  return fs
    .readdirSync(config.backupsDir)
    .filter((name) => name.endsWith('.zip') && /^[a-zA-Z0-9._-]+\.zip$/.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(config.backupsDir, name));
      return { fileName: name, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function resolveBackupPath(config: AppConfig, fileName: string): string {
  if (!/^[a-zA-Z0-9._-]+\.zip$/.test(fileName)) throw badRequest('Nome backup non valido');
  const full = path.join(config.backupsDir, fileName);
  if (path.dirname(full) !== config.backupsDir) throw badRequest('Percorso backup non valido');
  if (!fs.existsSync(full)) throw new AppError(404, 'backup_not_found', 'Backup non trovato');
  return full;
}

interface RestoreValidation {
  schemaVersion: number;
  manifest: Record<string, unknown>;
  extractedDir: string;
  uploadsDir: string | null;
  databasePath: string;
}

export function validateArchiveEntryPath(entryPath: string): string {
  const normalized = entryPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || normalized.includes('\u0000'))
    throw badRequest('Archivio non sicuro: percorso assoluto');
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '..')) throw badRequest('Archivio non sicuro: path traversal rilevato');
  if (
    !normalized.startsWith('uploads/') &&
    !['manifest.json', 'settings.json', 'database.sqlite'].includes(normalized)
  ) {
    throw badRequest(`Archivio non riconosciuto: file inatteso "${normalized}"`);
  }
  return normalized;
}

export async function validateBackupArchive(zipPath: string, config: AppConfig): Promise<RestoreValidation> {
  ensurePrivateDir(config.tmpDir);
  const extractDir = path.join(config.tmpDir, `restore-${randomId()}`);
  ensurePrivateDir(extractDir);
  try {
    const directory = await unzipper.Open.file(zipPath);
    if (directory.files.length > MAX_RESTORE_ENTRIES) throw badRequest('Archivio troppo grande: troppi file');
    let total = 0;
    for (const entry of directory.files) {
      const type = (entry as unknown as { type: string }).type;
      if (type === 'SymbolicLink' || type === 'Link')
        throw badRequest('Archivio non sicuro: link simbolici non consentiti');
      if (entry.type === 'Directory') continue;
      total += entry.uncompressedSize;
      if (total > MAX_RESTORE_BYTES) throw badRequest('Archivio troppo grande da ripristinare');
    }
    if (!directory.files.some((entry) => entry.path === 'database.sqlite')) {
      throw badRequest('Il backup non contiene database.sqlite');
    }
    let written = 0;
    for (const entry of directory.files) {
      if (entry.type === 'Directory') continue;
      const relative = validateArchiveEntryPath(entry.path);
      const target = path.resolve(extractDir, relative);
      if (!target.startsWith(path.resolve(extractDir) + path.sep)) throw badRequest('Archivio non sicuro');
      ensurePrivateDir(path.dirname(target));
      const limiter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          written += chunk.length;
          if (written > MAX_RESTORE_BYTES) {
            callback(badRequest('Archivio troppo grande da ripristinare'));
            return;
          }
          callback(null, chunk);
        },
      });
      await pipeline(entry.stream(), limiter, createPrivateWriteStream(target));
    }

    const databasePath = path.join(extractDir, 'database.sqlite');
    if (!isDatabaseFile(databasePath)) throw badRequest('Il database nel backup non è un file SQLite valido');
    let schemaVersion = 0;
    let manifest: Record<string, unknown> = {};
    try {
      const check = new Database(databasePath, { readonly: true, fileMustExist: true });
      try {
        schemaVersion = check.pragma('user_version', { simple: true }) as number;
        const hasShirts = check.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'shirts'").get();
        const hasUsers = check.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
        if (!hasShirts || !hasUsers) throw badRequest('Il database del backup non contiene le tabelle attese');
      } finally {
        check.close();
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw badRequest('Impossibile leggere il database del backup');
    }
    if (schemaVersion > SCHEMA_VERSION) {
      throw badRequest(
        `Il backup usa lo schema ${schemaVersion}, più recente di quello supportato (${SCHEMA_VERSION})`,
      );
    }
    const manifestPath = path.join(extractDir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
      } catch {
        throw badRequest('manifest.json non valido');
      }
      if (manifest.format !== 'kitvault-backup') throw badRequest('Il file non è un backup KitVault');
    }
    const uploadsDir = path.join(extractDir, 'uploads');
    return {
      schemaVersion,
      manifest,
      extractedDir: extractDir,
      uploadsDir: fs.existsSync(uploadsDir) ? uploadsDir : null,
      databasePath,
    };
  } catch (error) {
    fs.rmSync(extractDir, { recursive: true, force: true });
    throw error;
  }
}

export interface RestoreResult {
  ok: true;
  preRestoreBackup: string;
  schemaVersion: number;
  restarting: boolean;
}

export async function restoreBackup(
  db: Db,
  config: AppConfig,
  zipPath: string,
  options: { skipPreBackup?: boolean } = {},
): Promise<RestoreResult> {
  const validated = await validateBackupArchive(zipPath, config);
  let preRestoreBackup = '';
  if (!options.skipPreBackup) {
    const current = await createBackup(db, config);
    preRestoreBackup = current.fileName;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const oldUploads = path.join(config.dataDir, `uploads-pre-restore-${stamp}`);
  const oldDbDir = path.join(config.dataDir, `db-pre-restore-${stamp}`);
  ensurePrivateDir(oldDbDir);

  try {
    if (config.env !== 'test') {
      db.pragma('wal_checkpoint(TRUNCATE)');
    }
    db.close();
  } catch {
    // il database potrebbe essere già chiuso
  }

  try {
    if (fs.existsSync(config.uploadsDir)) fs.renameSync(config.uploadsDir, oldUploads);
    if (validated.uploadsDir) {
      fs.renameSync(validated.uploadsDir, config.uploadsDir);
    } else {
      ensurePrivateDir(config.uploadsDir);
    }
    ensurePrivateDir(path.join(config.uploadsDir, 'teams'));
    ensurePrivateDir(path.join(config.uploadsDir, 'locations'));
    for (const file of [config.dbPath, `${config.dbPath}-wal`, `${config.dbPath}-shm`, `${config.dbPath}-journal`]) {
      if (fs.existsSync(file)) fs.renameSync(file, path.join(oldDbDir, path.basename(file)));
    }
    secureDataTree(oldDbDir);
    ensurePrivateDir(path.dirname(config.dbPath));
    copyPrivateFile(validated.databasePath, config.dbPath);
    secureDatabaseFiles(config.dbPath);
  } catch (error) {
    throw new AppError(
      500,
      'restore_failed',
      `Ripristino non completato. Il backup preventivo è disponibile: ${preRestoreBackup || 'non creato'}. Errore: ${(error as Error).message}`,
    );
  } finally {
    fs.rmSync(validated.extractedDir, { recursive: true, force: true });
  }

  return {
    ok: true,
    preRestoreBackup,
    schemaVersion: validated.schemaVersion,
    restarting: config.restartOnRestore,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
