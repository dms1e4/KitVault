import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { PhotoDto, TeamDto } from '@kitvault/shared';
import { buildApp } from '../src/app.js';
import { ensureDirs, loadConfig, type AppConfig } from '../src/config.js';
import { createPrivateWriteStream } from '../src/lib/permissions.js';
import { createBackup, validateBackupArchive } from '../src/services/backup.js';
import { apiCall, cleanupDir, createAuthedTest, createShirt, multipartBody, type TestContext } from './helpers.js';

function fileMode(target: string): number {
  return fs.statSync(target).mode & 0o777;
}

function expectTreePrivate(root: string): void {
  const stat = fs.lstatSync(root);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    expect(fileMode(root), `directory ${root}`).toBe(0o700);
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isSymbolicLink()) expectTreePrivate(path.join(root, entry.name));
    }
    return;
  }
  if (stat.isFile()) expect(fileMode(root), `file ${root}`).toBe(0o600);
}

async function uploadShirtPhoto(ctx: TestContext, shirtId: number, buffer: Buffer): Promise<PhotoDto> {
  const multipart = multipartBody(buffer, 'fronte.jpg', 'image/jpeg', { kind: 'front', isPrimary: '1' });
  const response = await apiCall(ctx.app, 'POST', `/api/shirts/${shirtId}/photos`, {
    payload: multipart.body,
    cookie: ctx.cookie,
    csrf: ctx.csrf,
    headers: { 'content-type': multipart.contentType },
  });
  if (response.statusCode !== 201) throw new Error(`Upload fallito: ${response.statusCode} ${response.body}`);
  return response.json() as PhotoDto;
}

function configFor(dataDir: string): AppConfig {
  return loadConfig({
    env: 'test',
    dataDir,
    dbPath: path.join(dataDir, 'database', 'kitvault.sqlite'),
    uploadsDir: path.join(dataDir, 'uploads'),
    backupsDir: path.join(dataDir, 'backups'),
    tmpDir: path.join(dataDir, 'tmp'),
    frontendDir: path.join(dataDir, 'no-frontend'),
    restartOnRestore: false,
    logLevel: 'silent',
  });
}

describe('permessi dati privati', () => {
  it('crea directory 700 e file 600, correggendo dati preesistenti 755/644 senza seguire symlink', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kitvault-permissions-'));
    try {
      const dataDir = path.join(root, 'data');
      const dirs = [
        dataDir,
        path.join(dataDir, 'database'),
        path.join(dataDir, 'uploads'),
        path.join(dataDir, 'uploads', '1'),
        path.join(dataDir, 'uploads', 'teams'),
        path.join(dataDir, 'uploads', 'locations'),
        path.join(dataDir, 'backups'),
        path.join(dataDir, 'tmp'),
      ];
      for (const dir of dirs) {
        fs.mkdirSync(dir, { recursive: true });
        fs.chmodSync(dir, 0o755);
      }
      const files = [
        path.join(dataDir, 'database', 'kitvault.sqlite'),
        path.join(dataDir, 'uploads', '1', 'foto-display.webp'),
        path.join(dataDir, 'uploads', 'teams', 'logo.webp'),
        path.join(dataDir, 'uploads', 'locations', 'posizione-display.webp'),
        path.join(dataDir, 'backups', 'kitvault-backup.zip'),
        path.join(dataDir, 'tmp', 'temporaneo.bin'),
      ];
      for (const file of files) {
        fs.writeFileSync(file, 'contenuto');
        fs.chmodSync(file, 0o644);
      }

      const external = path.join(root, 'esterno');
      const externalFile = path.join(external, 'file.txt');
      fs.mkdirSync(external, { recursive: true });
      fs.writeFileSync(externalFile, 'non toccare');
      fs.chmodSync(external, 0o755);
      fs.chmodSync(externalFile, 0o644);
      fs.symlinkSync(external, path.join(dataDir, 'uploads', 'link-esterno'), 'dir');

      const config = configFor(dataDir);
      ensureDirs(config);

      for (const dir of dirs) expect(fileMode(dir), `directory ${dir}`).toBe(0o700);
      for (const file of files) expect(fileMode(file), `file ${file}`).toBe(0o600);
      expect(fileMode(external)).toBe(0o755);
      expect(fileMode(externalFile)).toBe(0o644);

      const streamingFile = path.join(dataDir, 'tmp', 'stream.bin');
      fs.writeFileSync(streamingFile, 'vecchio');
      fs.chmodSync(streamingFile, 0o644);
      const stream = createPrivateWriteStream(streamingFile);
      const closed = new Promise<void>((resolve, reject) => {
        stream.on('close', () => resolve());
        stream.on('error', reject);
      });
      stream.end('nuovo');
      await closed;
      expect(fileMode(streamingFile)).toBe(0o600);
    } finally {
      cleanupDir(root);
    }
  });

  it('applica 700/600 a database, WAL/SHM, upload, loghi, posizioni, duplicati e rotazione', async () => {
    const ctx = await createAuthedTest();
    try {
      for (const dir of [
        ctx.config.dataDir,
        path.dirname(ctx.config.dbPath),
        ctx.config.uploadsDir,
        path.join(ctx.config.uploadsDir, 'teams'),
        path.join(ctx.config.uploadsDir, 'locations'),
        ctx.config.backupsDir,
        ctx.config.tmpDir,
      ]) {
        expect(fileMode(dir), `directory ${dir}`).toBe(0o700);
      }

      await apiCall(ctx.app, 'PATCH', '/api/settings', {
        payload: { keepOriginals: true },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      const shirt = await createShirt(ctx, { team: 'Squadra Permessi', season: '2025/26' });
      const jpg = await sharp({ create: { width: 120, height: 160, channels: 3, background: { r: 18, g: 90, b: 60 } } })
        .jpeg()
        .toBuffer();
      const photo = await uploadShirtPhoto(ctx, shirt.id, jpg);
      expect(photo.hasOriginal).toBe(true);
      const shirtDir = path.join(ctx.config.uploadsDir, String(shirt.id));
      expect(fileMode(shirtDir)).toBe(0o700);
      for (const url of [photo.displayUrl, photo.thumbUrl, photo.originalUrl].filter(Boolean) as string[]) {
        const file = path.join(shirtDir, url.split('/').pop() ?? '');
        expect(fileMode(file), `upload ${file}`).toBe(0o600);
      }

      const rotated = await apiCall(ctx.app, 'POST', `/api/photos/${photo.id}/rotate`, {
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(rotated.statusCode).toBe(200);
      expectTreePrivate(shirtDir);

      const duplicated = await apiCall(ctx.app, 'POST', `/api/shirts/${shirt.id}/duplicate`, {
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(duplicated.statusCode).toBe(201);
      const copy = duplicated.json() as { id: number };
      expect(fileMode(path.join(ctx.config.uploadsDir, String(copy.id)))).toBe(0o700);
      expectTreePrivate(path.join(ctx.config.uploadsDir, String(copy.id)));

      const teamResponse = await apiCall(ctx.app, 'POST', '/api/meta/teams', {
        payload: { name: 'Team Logo Privato' },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(teamResponse.statusCode).toBe(201);
      const team = (teamResponse.json() as { team: TeamDto }).team;
      const png = await sharp({
        create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 120, b: 80, alpha: 1 } },
      })
        .png()
        .toBuffer();
      const logoMultipart = multipartBody(png, 'logo.png', 'image/png');
      const logoResponse = await apiCall(ctx.app, 'POST', `/api/meta/teams/${team.id}/logo`, {
        payload: logoMultipart.body,
        cookie: ctx.cookie,
        csrf: ctx.csrf,
        headers: { 'content-type': logoMultipart.contentType },
      });
      expect(logoResponse.statusCode).toBe(200);
      const logoUrl = (logoResponse.json() as { logoUrl: string }).logoUrl;
      const logoFile = path.join(ctx.config.uploadsDir, 'teams', path.basename(logoUrl));
      expect(fileMode(path.dirname(logoFile))).toBe(0o700);
      expect(fileMode(logoFile)).toBe(0o600);

      const locationResponse = await apiCall(ctx.app, 'POST', '/api/locations', {
        payload: { name: 'Camera Privata', type: 'room' },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(locationResponse.statusCode).toBe(201);
      const location = locationResponse.json() as { id: number };
      const locationMultipart = multipartBody(jpg, 'posizione.jpg', 'image/jpeg');
      const locationPhotoResponse = await apiCall(ctx.app, 'POST', `/api/locations/${location.id}/photo`, {
        payload: locationMultipart.body,
        cookie: ctx.cookie,
        csrf: ctx.csrf,
        headers: { 'content-type': locationMultipart.contentType },
      });
      expect(locationPhotoResponse.statusCode).toBe(200);
      const locationPhotoUrl = (locationPhotoResponse.json() as { photoUrl: string }).photoUrl;
      const locationFile = path.join(ctx.config.uploadsDir, 'locations', path.basename(locationPhotoUrl));
      expect(fileMode(path.dirname(locationFile))).toBe(0o700);
      expect(fileMode(locationFile)).toBe(0o600);

      for (const file of [ctx.config.dbPath, `${ctx.config.dbPath}-wal`, `${ctx.config.dbPath}-shm`]) {
        expect(fs.existsSync(file), `file database ${file}`).toBe(true);
        expect(fileMode(file), `file database ${file}`).toBe(0o600);
      }
    } finally {
      await ctx.app.close();
      cleanupDir(ctx.dir);
    }
  });

  it('mantiene i permessi su backup, archivio estratto, download temporaneo e ripristino', async () => {
    const ctx = await createAuthedTest();
    try {
      const shirt = await createShirt(ctx, { team: 'Backup Privato', season: '2024/25' });
      const jpg = await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 80, g: 40, b: 120 } },
      })
        .jpeg()
        .toBuffer();
      await uploadShirtPhoto(ctx, shirt.id, jpg);

      const backupResponse = await apiCall(ctx.app, 'POST', '/api/backups', {
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(backupResponse.statusCode).toBe(201);
      const fileName = (backupResponse.json() as { fileName: string }).fileName;
      const zipPath = path.join(ctx.config.backupsDir, fileName);
      expect(fileMode(ctx.config.backupsDir)).toBe(0o700);
      expect(fileMode(zipPath)).toBe(0o600);

      const validated = await validateBackupArchive(zipPath, ctx.config);
      expectTreePrivate(validated.extractedDir);
      expect(fileMode(path.join(validated.extractedDir, 'database.sqlite'))).toBe(0o600);
      fs.rmSync(validated.extractedDir, { recursive: true, force: true });

      const downloadPath = path.join(ctx.config.tmpDir, 'download-temporaneo.zip');
      const download = await createBackup(ctx.app.ctx.db, ctx.config, downloadPath);
      expect(download.fileName).toBe('download-temporaneo.zip');
      expect(fileMode(ctx.config.tmpDir)).toBe(0o700);
      expect(fileMode(downloadPath)).toBe(0o600);
      fs.rmSync(downloadPath, { force: true });

      const downloadRoute = await apiCall(ctx.app, 'GET', '/api/backup/download', { cookie: ctx.cookie });
      expect(downloadRoute.statusCode).toBe(200);
      expect(downloadRoute.headers['content-type']).toContain('application/zip');

      const marker = await createShirt(ctx, { team: 'DaRimuovere', season: '2099/00' });
      const restore = await apiCall(ctx.app, 'POST', '/api/backup/restore-existing', {
        payload: { fileName },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(restore.statusCode, restore.body).toBe(200);
      const result = restore.json() as { preRestoreBackup: string };
      const preRestoreZip = path.join(ctx.config.backupsDir, result.preRestoreBackup);
      expect(fileMode(preRestoreZip)).toBe(0o600);

      const oldDbDirs = fs.readdirSync(ctx.config.dataDir).filter((name) => name.startsWith('db-pre-restore-'));
      const oldUploadDirs = fs
        .readdirSync(ctx.config.dataDir)
        .filter((name) => name.startsWith('uploads-pre-restore-'));
      expect(oldDbDirs.length).toBeGreaterThan(0);
      expect(oldUploadDirs.length).toBeGreaterThan(0);
      for (const dir of [...oldDbDirs, ...oldUploadDirs]) {
        expectTreePrivate(path.join(ctx.config.dataDir, dir));
      }

      expect(fileMode(ctx.config.dbPath)).toBe(0o600);
      expectTreePrivate(ctx.config.uploadsDir);
      expect(fs.readdirSync(ctx.config.tmpDir).filter((name) => name.startsWith('restore-'))).toHaveLength(0);

      await ctx.app.close();
      ctx.app = await buildApp({ config: ctx.config });
      await ctx.app.ready();
      const shirts = await apiCall(ctx.app, 'GET', '/api/shirts?pageSize=100', { cookie: ctx.cookie });
      expect(shirts.statusCode).toBe(200);
      const codes = (shirts.json() as { items: { code: string }[] }).items.map((item) => item.code);
      expect(codes).toContain(shirt.code);
      expect(codes).not.toContain(marker.code);
      const postRestoreWrite = await apiCall(ctx.app, 'PATCH', '/api/settings', {
        payload: { collectionTitle: 'Dopo il ripristino' },
        cookie: ctx.cookie,
        csrf: ctx.csrf,
      });
      expect(postRestoreWrite.statusCode, postRestoreWrite.body).toBe(200);
      for (const file of [ctx.config.dbPath, `${ctx.config.dbPath}-wal`, `${ctx.config.dbPath}-shm`]) {
        expect(fs.existsSync(file), `file database ${file}`).toBe(true);
        expect(fileMode(file), `file database ${file}`).toBe(0o600);
      }
      expectTreePrivate(ctx.config.uploadsDir);

      const uploadBackup = fs.readFileSync(zipPath);
      const multipart = multipartBody(uploadBackup, 'backup.zip', 'application/zip');
      const uploadRestore = await apiCall(ctx.app, 'POST', '/api/backup/restore', {
        payload: multipart.body,
        cookie: ctx.cookie,
        csrf: ctx.csrf,
        headers: { 'content-type': multipart.contentType },
      });
      expect(uploadRestore.statusCode, uploadRestore.body).toBe(200);
      expect(fileMode(ctx.config.dbPath)).toBe(0o600);
      expectTreePrivate(ctx.config.uploadsDir);
      expect(
        fs
          .readdirSync(ctx.config.tmpDir)
          .filter((name) => name.startsWith('upload-restore-') || name.startsWith('restore-')),
      ).toHaveLength(0);

      await ctx.app.close();
      ctx.app = await buildApp({ config: ctx.config });
      await ctx.app.ready();
      for (const file of [ctx.config.dbPath, `${ctx.config.dbPath}-wal`, `${ctx.config.dbPath}-shm`]) {
        if (fs.existsSync(file)) expect(fileMode(file), `file database ${file}`).toBe(0o600);
      }
      expectTreePrivate(ctx.config.uploadsDir);
    } finally {
      await ctx.app.close();
      cleanupDir(ctx.dir);
    }
  });
});
