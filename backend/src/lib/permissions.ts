import fs from 'node:fs';
import path from 'node:path';

/** Permessi owner-only per dati, upload, backup, temporanei e database. */
export const PRIVATE_DIR_MODE = 0o700;
export const PRIVATE_FILE_MODE = 0o600;
const PRIVATE_UMASK = 0o077;

export function setPrivateUmask(): void {
  process.umask(PRIVATE_UMASK);
}

function chmodPrivate(target: string, mode: number): void {
  try {
    fs.chmodSync(target, mode);
  } catch (error) {
    throw new Error(`Impossibile impostare i permessi ${mode.toString(8)} su ${target}: ${(error as Error).message}`, {
      cause: error,
    });
  }
}

export function ensurePrivateDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true, mode: PRIVATE_DIR_MODE });
  chmodPrivate(dir, PRIVATE_DIR_MODE);
}

export function writePrivateFile(filePath: string, data: Buffer | string): void {
  ensurePrivateDir(path.dirname(filePath));
  fs.writeFileSync(filePath, data, { mode: PRIVATE_FILE_MODE });
  chmodPrivate(filePath, PRIVATE_FILE_MODE);
}

export function copyPrivateFile(source: string, destination: string): void {
  ensurePrivateDir(path.dirname(destination));
  fs.copyFileSync(source, destination);
  chmodPrivate(destination, PRIVATE_FILE_MODE);
}

export function createPrivateWriteStream(filePath: string): fs.WriteStream {
  ensurePrivateDir(path.dirname(filePath));
  const fd = fs.openSync(filePath, 'w', PRIVATE_FILE_MODE);
  try {
    fs.fchmodSync(fd, PRIVATE_FILE_MODE);
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
  return fs.createWriteStream(filePath, { fd, autoClose: true });
}

function lstatOrNull(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** Applica ricorsivamente 700 alle directory e 600 ai file regolari; non segue symlink. */
export function secureDataTree(root: string): void {
  const stat = lstatOrNull(root);
  if (!stat || stat.isSymbolicLink()) return;
  if (stat.isFile()) {
    chmodPrivate(root, PRIVATE_FILE_MODE);
    return;
  }
  if (!stat.isDirectory()) return;
  chmodPrivate(root, PRIVATE_DIR_MODE);
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) secureDataTree(full);
    else if (entry.isFile()) chmodPrivate(full, PRIVATE_FILE_MODE);
  }
}

export function secureDatabaseFiles(dbPath: string): void {
  for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`]) {
    if (fs.existsSync(file)) chmodPrivate(file, PRIVATE_FILE_MODE);
  }
}
