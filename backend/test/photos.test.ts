import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import type { PhotoDto } from '@kitvault/shared';
import { apiCall, cleanupDir, createAuthedTest, createShirt, multipartBody, type TestContext } from './helpers.js';

let ctx: TestContext;
let shirtId: number;

beforeAll(async () => {
  ctx = await createAuthedTest();
  const shirt = await createShirt(ctx, { team: 'Napoli', season: '2022/23' });
  shirtId = shirt.shirt.id as number;
});

afterAll(async () => {
  await ctx.app.close();
  cleanupDir(ctx.dir);
});

async function upload(
  buffer: Buffer,
  filename: string,
  mime: string,
  fields: Record<string, string> = {},
): Promise<PhotoDto> {
  const { body, contentType } = multipartBody(buffer, filename, mime, fields);
  const response = await apiCall(ctx.app, 'POST', `/api/shirts/${shirtId}/photos`, {
    payload: body,
    cookie: ctx.cookie,
    csrf: ctx.csrf,
    headers: { 'content-type': contentType },
  });
  if (response.statusCode !== 201) throw new Error(`Upload fallito: ${response.statusCode} ${response.body}`);
  return response.json() as PhotoDto;
}

describe('fotografie', () => {
  it('carica un JPEG, genera display e thumbnail e rispetta l’orientamento EXIF', async () => {
    const input = await sharp({
      create: { width: 200, height: 100, channels: 3, background: { r: 18, g: 90, b: 60 } },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const photo = await upload(input, 'fronte.jpg', 'image/jpeg', { kind: 'front', isPrimary: '1' });
    expect(photo.kind).toBe('front');
    expect(photo.isPrimary).toBe(true);
    expect(photo.displayUrl).toContain('/media/');
    expect(photo.width).toBeLessThan(photo.height);

    const displayPath = path.join(ctx.config.uploadsDir, String(shirtId), `${photo.displayUrl.split('/').pop()}`);
    const thumbPath = path.join(ctx.config.uploadsDir, String(shirtId), `${photo.thumbUrl.split('/').pop()}`);
    expect(fs.existsSync(displayPath)).toBe(true);
    expect(fs.existsSync(thumbPath)).toBe(true);
    const thumbMeta = await sharp(thumbPath).metadata();
    expect(thumbMeta.format).toBe('webp');
    expect(thumbMeta.width ?? 0).toBeLessThanOrEqual(600);

    const media = await ctx.app.inject({
      method: 'GET',
      url: photo.thumbUrl,
      headers: { cookie: ctx.cookie },
    });
    expect(media.statusCode).toBe(200);
    expect(media.headers['content-type']).toContain('image/webp');
    expect(media.headers['cache-control']).toBe('private, no-store');
  });

  it('supporta PNG, più fotografie e la scelta della principale', async () => {
    const png = await sharp({ create: { width: 120, height: 160, channels: 3, background: { r: 200, g: 50, b: 50 } } })
      .png()
      .toBuffer();
    const second = await upload(png, 'retro.png', 'image/png', { kind: 'back' });
    expect(second.isPrimary).toBe(false);
    const primaryUpdate = await apiCall(ctx.app, 'PATCH', `/api/photos/${second.id}`, {
      payload: { isPrimary: true },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(primaryUpdate.statusCode).toBe(200);
    const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${shirtId}`, { cookie: ctx.cookie });
    const shirt = detail.json() as { photos: PhotoDto[]; primaryPhoto: PhotoDto };
    expect(shirt.photos).toHaveLength(2);
    expect(shirt.primaryPhoto.id).toBe(second.id);
  });

  it('riordina, ruota ed elimina le fotografie', async () => {
    const detail = await apiCall(ctx.app, 'GET', `/api/shirts/${shirtId}`, { cookie: ctx.cookie });
    const photos = (detail.json() as { photos: PhotoDto[] }).photos;
    const reorder = await apiCall(ctx.app, 'POST', `/api/shirts/${shirtId}/photos/reorder`, {
      payload: { ids: photos.map((photo) => photo.id).reverse() },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(reorder.statusCode).toBe(200);
    const rotated = await apiCall(ctx.app, 'POST', `/api/photos/${photos[1]?.id}/rotate`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(rotated.statusCode).toBe(200);
    expect((rotated.json() as PhotoDto).rotation).toBe(90);
    const deleted = await apiCall(ctx.app, 'DELETE', `/api/photos/${photos[1]?.id}`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(deleted.statusCode).toBe(200);
    const after = await apiCall(ctx.app, 'GET', `/api/shirts/${shirtId}`, { cookie: ctx.cookie });
    expect((after.json() as { photos: PhotoDto[] }).photos).toHaveLength(1);
    expect((after.json() as { primaryPhoto: PhotoDto }).primaryPhoto).toBeTruthy();
  });

  it('rifiuta file non immagine e accessi non autenticati ai media', async () => {
    const { body, contentType } = multipartBody(Buffer.from("non sono un'immagine"), 'malware.txt', 'text/plain');
    const response = await apiCall(ctx.app, 'POST', `/api/shirts/${shirtId}/photos`, {
      payload: body,
      cookie: ctx.cookie,
      csrf: ctx.csrf,
      headers: { 'content-type': contentType },
    });
    expect([400, 415]).toContain(response.statusCode);

    const media = await ctx.app.inject({ method: 'GET', url: '/media/1/x-display.webp' });
    expect(media.statusCode).toBe(401);
  });

  it('conserva gli originali quando l’opzione è attiva', async () => {
    const settingsUpdate = await apiCall(ctx.app, 'PATCH', '/api/settings', {
      payload: { keepOriginals: true },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(settingsUpdate.statusCode).toBe(200);
    const jpg = await sharp({ create: { width: 80, height: 80, channels: 3, background: { r: 10, g: 10, b: 10 } } })
      .jpeg()
      .toBuffer();
    const photo = await upload(jpg, 'etichetta.jpg', 'image/jpeg', { kind: 'label' });
    expect(photo.hasOriginal).toBe(true);
    expect(photo.originalUrl).toBeTruthy();
    const originalPath = path.join(ctx.config.uploadsDir, String(shirtId), String(photo.originalUrl?.split('/').pop()));
    expect(fs.existsSync(originalPath)).toBe(true);
    const original = await ctx.app.inject({
      method: 'GET',
      url: String(photo.originalUrl),
      headers: { cookie: ctx.cookie },
    });
    expect(original.statusCode).toBe(200);
    expect(original.headers['cache-control']).toBe('private, no-store');
    expect(original.headers['cache-control']).not.toContain('immutable');
  });

  it('duplica la scheda copiando anche le fotografie', async () => {
    const source = await apiCall(ctx.app, 'GET', `/api/shirts/${shirtId}`, { cookie: ctx.cookie });
    const sourceShirt = source.json() as { photos: PhotoDto[] };
    const duplicate = await apiCall(ctx.app, 'POST', `/api/shirts/${shirtId}/duplicate`, {
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(duplicate.statusCode).toBe(201);
    const copy = duplicate.json() as { id: number; code: string; photos: PhotoDto[]; primaryPhoto: PhotoDto | null };
    expect(copy.code).not.toBe(`KIT-${String(shirtId).padStart(4, '0')}`);
    expect(copy.photos.length).toBe(sourceShirt.photos.length);
    expect(copy.primaryPhoto).toBeTruthy();
    for (const photo of copy.photos) {
      const file = path.join(ctx.config.uploadsDir, String(copy.id), photo.displayUrl.split('/').pop() ?? '');
      expect(fs.existsSync(file)).toBe(true);
    }
  });

  it('valida il tipo di fotografia', async () => {
    const response = await apiCall(ctx.app, 'PATCH', '/api/photos/9999', {
      payload: { kind: 'non-valido' },
      cookie: ctx.cookie,
      csrf: ctx.csrf,
    });
    expect(response.statusCode).toBe(400);
  });
});
