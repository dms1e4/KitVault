import fs from 'node:fs';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import unzipper from 'unzipper';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ImportPreview, ImportResult, PhotoDto } from '@kitvault/shared';
import { buildApp } from '../src/app.js';
import { validateArchiveEntryPath } from '../src/services/backup.js';
import { apiCall, cleanupDir, createAuthedTest, createShirt, multipartBody, type TestContext } from './helpers.js';

let ctx: TestContext;
let locationCode = '';

beforeAll(async () => {
  ctx = await createAuthedTest();
  const location = await apiCall(ctx.app, 'POST', '/api/locations', {
    payload: { name: 'Scaffale import', type: 'shelf' },
    cookie: ctx.cookie,
    csrf: ctx.csrf,
  });
  locationCode = (location.json() as { code: string }).code;
  const shirt = await createShirt(ctx, {
    team: 'Napoli',
    season: '2022/23',
    playerName: 'Diego Armando Maradona',
    number: '10',
    locationId: (location.json() as { id: number }).id,
  });
  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 100, b: 60 } } })
    .jpeg()
    .toBuffer();
  const multipart = multipartBody(image, 'fronte.jpg', 'image/jpeg', { kind: 'front' });
  await apiCall(ctx.app, 'POST', `/api/shirts/${(shirt.shirt as { id: number }).id}/photos`, {
    payload: multipart.body,
    cookie: ctx.cookie,
    csrf: ctx.csrf,
    headers: { 'content-type': multipart.contentType },
  });
});

afterAll(async () => {
  await ctx.app.close();
  cleanupDir(ctx.dir);
});

describe('esportazione', () => {
  it('esporta CSV con intestazioni italiane e valori leggibili', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/export/csv', { cookie: ctx.cookie });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.body).toContain('squadra');
    expect(response.body).toContain('Napoli');
    expect(response.body).toContain('Diego Armando Maradona');
    expect(response.body).toContain(locationCode);
  });

  it('esporta JSON strutturato con posizioni', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/export/json', { cookie: ctx.cookie });
    expect(response.statusCode).toBe(200);
    const data = JSON.parse(response.body) as {
      format: string;
      locations: { code: string }[];
      shirts: { team: string; locationCode: string; patches: string[] }[];
    };
    expect(data.format).toBe('kitvault-export');
    expect(data.locations.some((location) => location.code === locationCode)).toBe(true);
    expect(data.shirts.some((shirt) => shirt.locationCode === locationCode)).toBe(true);
  });

  it('fornisce un modello CSV vuoto', async () => {
    const response = await apiCall(ctx.app, 'GET', '/api/export/template.csv', { cookie: ctx.cookie });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('squadra');
    expect(response.body).not.toContain('Napoli');
  });
});

describe('importazione CSV', () => {
  it('analizza, segnala errori e duplicati e importa le righe valide', async () => {
    const csv = [
      'squadra,categoria,stagione,nome_giocatore,numero,taglia,autenticita,prezzo_acquisto_eur,data_acquisto,posizione_codice,tag,patch',
      `Napoli,Club,2022/23,Diego Armando Maradona,10,L,Originale,89.90,2023-01-10,${locationCode},Vintage;Serie A,Scudetto`,
      `Inter,Club,2024/25,Lautaro Martinez,10,XL,Originale,"1.234,56",12/05/2023,${locationCode},Capitano,Champions League`,
      'Milan,CategoriaInesistente,2022/23,Test,1,M,Originale,10,2023-01-01,,tag,',
      'Sampdoria,Club,1991/92,Roberto Mancini,10,M,Originale,0,01/01/2020,,Vintage,',
    ].join('\n');
    const previewResponse = await apiCall(ctx.app, 'POST', '/api/import/preview', {
      payload: { format: 'csv', content: csv, skipDuplicates: true },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(previewResponse.statusCode).toBe(200);
    const preview = previewResponse.json() as ImportPreview;
    expect(preview.totalRows).toBe(4);
    expect(preview.errors.length).toBe(1);
    expect(preview.duplicates.length).toBe(1);
    expect(preview.validRows).toBe(2);

    const importResponse = await apiCall(ctx.app, 'POST', '/api/import', {
      payload: { format: 'csv', content: csv, skipDuplicates: true },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(importResponse.statusCode).toBe(200);
    const result = importResponse.json() as ImportResult;
    expect(result.created).toBe(2);
    expect(result.skipped).toBe(1);
    expect(result.errors.length).toBe(1);

    const lautaro = await apiCall(ctx.app, 'GET', '/api/shirts?q=Lautaro&pageSize=10', { cookie: ctx.cookie });
    const items = (lautaro.json() as { items: { id: number; tags: string[]; patches: string[] }[] }).items;
    expect(items.length).toBe(1);
    const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${items[0]?.id}`, { cookie: ctx.cookie });
    const imported = detail.json() as {
      purchasePriceCents: number;
      purchaseDate: string;
      location: { code: string };
      tags: string[];
      patches: string[];
    };
    expect(imported.purchasePriceCents).toBe(123456);
    expect(imported.purchaseDate).toBe('2023-05-12');
    expect(imported.location.code).toBe(locationCode);
    expect(imported.tags).toContain('Capitano');
    expect(imported.patches).toContain('Champions League');
  });

  it('rifiuta CSV senza colonne riconosciute', async () => {
    const response = await apiCall(ctx.app, 'POST', '/api/import/preview', {
      payload: { format: 'csv', content: 'colonna1,colonna2\na,b', skipDuplicates: true },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode).toBe(400);
  });

  it('gestisce import JSON completo', async () => {
    const exported = await apiCall(ctx.app, 'GET', '/api/export/json', { cookie: ctx.cookie });
    const before = (await apiCall(ctx.app, 'GET', '/api/shirts?pageSize=1&archives=include', {
      cookie: ctx.cookie,
    }).then((response) => response.json())) as { total: number };
    const importResponse = await apiCall(ctx.app, 'POST', '/api/import', {
      payload: { format: 'json', content: exported.body, skipDuplicates: false },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(importResponse.statusCode).toBe(200);
    const result = importResponse.json() as ImportResult;
    expect(result.created).toBe(before.total);
    expect(result.errors).toHaveLength(0);
  });

  it('protegge dall’iniezione di formule nei CSV', async () => {
    const csv = 'squadra,stagione\n=HYPERLINK_EVIL,2020/21';
    const response = await apiCall(ctx.app, 'POST', '/api/import', {
      payload: { format: 'csv', content: csv },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode).toBe(200);
    const exported = await apiCall(ctx.app, 'GET', '/api/export/csv', { cookie: ctx.cookie });
    expect(exported.body).toContain("'=HYPERLINK_EVIL");
  });
});

describe('backup e ripristino', () => {
  let backupFileName = '';

  it('crea un backup ZIP con database, manifest e fotografie', async () => {
    const response = await apiCall(ctx.app, 'POST', '/api/backups', {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode).toBe(201);
    const body = response.json() as { fileName: string; sizeBytes: number };
    backupFileName = body.fileName;
    expect(body.sizeBytes).toBeGreaterThan(1000);
    const zipPath = path.join(ctx.config.backupsDir, backupFileName);
    expect(fs.existsSync(zipPath)).toBe(true);
    const directory = await unzipper.Open.file(zipPath);
    const names = directory.files.map((entry) => entry.path);
    expect(names).toContain('database.sqlite');
    expect(names).toContain('manifest.json');
    expect(names.some((name) => name.startsWith('uploads/'))).toBe(true);
    const listing = await apiCall(ctx.app, 'GET', '/api/backups', { cookie: ctx.cookie });
    expect(
      (listing.json() as { items: { fileName: string }[] }).items.some((item) => item.fileName === backupFileName),
    ).toBe(true);
    const download = await apiCall(ctx.app, 'GET', `/api/backups/${encodeURIComponent(backupFileName)}/download`, {
      cookie: ctx.cookie,
    });
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toContain('application/zip');
  });

  it('blocca percorsi pericolosi negli archivi', () => {
    expect(() => validateArchiveEntryPath('../etc/passwd')).toThrow();
    expect(() => validateArchiveEntryPath('/etc/passwd')).toThrow();
    expect(() => validateArchiveEntryPath('uploads/../../evil')).toThrow();
    expect(() => validateArchiveEntryPath('altro/file.txt')).toThrow();
    expect(validateArchiveEntryPath('uploads/1/foto.webp')).toBe('uploads/1/foto.webp');
  });

  it('rifiuta un archivio privo di database', async () => {
    const zipPath = path.join(ctx.config.tmpDir, 'invalid.zip');
    fs.mkdirSync(ctx.config.tmpDir, { recursive: true });
    const output = fs.createWriteStream(zipPath);
    const archive = new ZipArchive();
    const done = new Promise<void>((resolve, reject) => {
      output.on('close', () => resolve());
      archive.on('error', reject);
      archive.pipe(output);
      archive.append(JSON.stringify({ format: 'kitvault-backup' }), { name: 'manifest.json' });
      void archive.finalize();
    });
    await done;
    const payload = fs.readFileSync(zipPath);
    const multipart = multipartBody(payload, 'invalid.zip', 'application/zip');
    const response = await apiCall(ctx.app, 'POST', '/api/backup/restore', {
      payload: multipart.body,
      cookie: ctx.cookie,
      csrf: ctx.csrf,
      headers: { 'content-type': multipart.contentType },
    });
    expect(response.statusCode).toBe(400);
    fs.rmSync(zipPath, { force: true });
  });

  it('ripristina il database e i file, creando un backup preventivo', async () => {
    const marker = await createShirt(ctx, { team: 'SquadraDaRimuovere', season: '2099/00' });
    const markerCode = marker.code;
    const restore = await apiCall(ctx.app, 'POST', '/api/backup/restore-existing', {
      payload: { fileName: backupFileName },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(restore.statusCode, restore.body).toBe(200);
    const result = restore.json() as { ok: boolean; preRestoreBackup: string; restarting: boolean };
    expect(result.ok).toBe(true);
    expect(result.preRestoreBackup).toContain('.zip');
    expect(result.restarting).toBe(false);

    await ctx.app.close();
    ctx.app = await buildApp({ config: ctx.config });
    await ctx.app.ready();

    const list = await apiCall(ctx.app, 'GET', '/api/shirts?pageSize=200&archives=include', { cookie: ctx.cookie });
    expect(list.statusCode).toBe(200);
    const items = (list.json() as { items: { code: string }[] }).items;
    expect(items.some((item) => item.code === markerCode)).toBe(false);
    expect(items.some((item) => item.code === 'KIT-0001')).toBe(true);

    const uploads = fs.readdirSync(ctx.config.uploadsDir);
    expect(uploads.length).toBeGreaterThan(0);
    const firstShirtDir = path.join(ctx.config.uploadsDir, '1');
    expect(fs.existsSync(firstShirtDir)).toBe(true);

    const backups = await apiCall(ctx.app, 'GET', '/api/backups', { cookie: ctx.cookie });
    const backupItems = (backups.json() as { items: { fileName: string }[] }).items;
    expect(backupItems.some((item) => item.fileName === result.preRestoreBackup)).toBe(true);

    const photo = (await apiCall(ctx.app, 'GET', '/api/shirts/1/photos', { cookie: ctx.cookie })).json() as {
      items: PhotoDto[];
    };
    expect(photo.items.length).toBeGreaterThan(0);
    const media = await ctx.app.inject({
      method: 'GET',
      url: photo.items[0]!.thumbUrl,
      headers: { cookie: ctx.cookie },
    });
    expect(media.statusCode).toBe(200);
  });
});
