import fs from 'node:fs';
import path from 'node:path';
import type { PhotoDto, PhotoKind } from '@kitvault/shared';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { badRequest, notFound } from '../lib/errors.js';
import {
  persistRenderedPhoto,
  removePhotoFiles,
  renderImage,
  renderLocationPhoto,
  rotateImageFiles,
} from '../lib/images.js';
import { ensurePrivateDir, writePrivateFile } from '../lib/permissions.js';
import { nowIso } from '../lib/utils.js';

export interface PhotoRow {
  id: number;
  shirt_id: number;
  filename: string;
  original_filename: string | null;
  mime_type: string;
  width: number | null;
  height: number | null;
  size_bytes: number;
  kind: PhotoKind;
  sort_order: number;
  is_primary: number;
  rotation: number;
  has_original: number;
  original_ext: string | null;
  created_at: string;
}

export function mapPhoto(row: PhotoRow): PhotoDto {
  const base = `/media/${row.shirt_id}/${row.filename}`;
  return {
    id: row.id,
    kind: row.kind,
    isPrimary: row.is_primary === 1,
    sortOrder: row.sort_order,
    rotation: row.rotation,
    width: row.width,
    height: row.height,
    sizeBytes: row.size_bytes,
    originalFilename: row.original_filename,
    hasOriginal: row.has_original === 1,
    createdAt: row.created_at,
    thumbUrl: `${base}-thumb.webp`,
    displayUrl: `${base}-display.webp`,
    originalUrl: row.has_original && row.original_ext ? `${base}-original.${row.original_ext}` : null,
  };
}

export function getPhotoRow(db: Db, id: number): PhotoRow {
  const row = db.prepare('SELECT * FROM photos WHERE id = ?').get(id) as PhotoRow | undefined;
  if (!row) throw notFound('Fotografia non trovata');
  return row;
}

export function shirtPhotos(db: Db, shirtId: number): PhotoDto[] {
  const rows = db
    .prepare('SELECT * FROM photos WHERE shirt_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC')
    .all(shirtId) as PhotoRow[];
  return rows.map(mapPhoto);
}

export function primaryPhotosForShirts(db: Db, shirtIds: number[]): Map<number, PhotoDto> {
  const map = new Map<number, PhotoDto>();
  if (shirtIds.length === 0) return map;
  const placeholders = shirtIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT p.* FROM photos p
       WHERE p.shirt_id IN (${placeholders})
         AND p.id = (
           SELECT p2.id FROM photos p2 WHERE p2.shirt_id = p.shirt_id
           ORDER BY p2.is_primary DESC, p2.sort_order ASC, p2.id ASC LIMIT 1
         )`,
    )
    .all(...shirtIds) as PhotoRow[];
  for (const row of rows) map.set(row.shirt_id, mapPhoto(row));
  return map;
}

function sanitizeOriginalName(name: string | undefined): string | null {
  if (!name) return null;
  const base = path
    .basename(name)
    .replace(/[^\w.\- ()[\]]/g, '_')
    .slice(0, 200);
  return base || null;
}

export async function addPhoto(
  db: Db,
  config: AppConfig,
  params: {
    shirtId: number;
    buffer: Buffer;
    originalName: string;
    kind: PhotoKind;
    isPrimary: boolean;
    keepOriginal: boolean;
  },
): Promise<PhotoDto> {
  const shirt = db.prepare('SELECT id FROM shirts WHERE id = ? AND deleted_at IS NULL').get(params.shirtId);
  if (!shirt) throw notFound('Maglietta non trovata');
  const count = (db.prepare('SELECT COUNT(*) AS n FROM photos WHERE shirt_id = ?').get(params.shirtId) as { n: number })
    .n;
  if (count >= 20) throw badRequest('Hai raggiunto il limite di 20 fotografie per maglietta');

  const rendered = await renderImage(params.buffer, params.originalName, {
    tmpDir: config.tmpDir,
    keepOriginal: params.keepOriginal,
  });
  persistRenderedPhoto(config.uploadsDir, params.shirtId, rendered);

  const now = nowIso();
  const tx = db.transaction(() => {
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS n FROM photos WHERE shirt_id = ?').get(params.shirtId) as {
        n: number;
      }
    ).n;
    const makePrimary = params.isPrimary || count === 0;
    if (makePrimary) {
      db.prepare('UPDATE photos SET is_primary = 0 WHERE shirt_id = ?').run(params.shirtId);
    }
    const result = db
      .prepare(
        `INSERT INTO photos (shirt_id, filename, original_filename, mime_type, width, height, size_bytes, kind, sort_order, is_primary, has_original, original_ext, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        params.shirtId,
        rendered.filename,
        sanitizeOriginalName(params.originalName),
        rendered.mimeType,
        rendered.displayWidth,
        rendered.displayHeight,
        rendered.sizeBytes,
        params.kind,
        maxOrder + 1,
        makePrimary ? 1 : 0,
        rendered.originalBuffer ? 1 : 0,
        rendered.originalExt,
        now,
      );
    db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(now, params.shirtId);
    return Number(result.lastInsertRowid);
  });

  let id: number;
  try {
    id = tx();
  } catch (error) {
    removePhotoFiles(config.uploadsDir, params.shirtId, rendered.filename, rendered.originalExt);
    throw error;
  }
  return mapPhoto(getPhotoRow(db, id));
}

export function deletePhoto(db: Db, config: AppConfig, photoId: number): void {
  const row = getPhotoRow(db, photoId);
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM photos WHERE id = ?').run(photoId);
    if (row.is_primary === 1) {
      const next = db
        .prepare('SELECT id FROM photos WHERE shirt_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1')
        .get(row.shirt_id) as { id: number } | undefined;
      if (next) db.prepare('UPDATE photos SET is_primary = 1 WHERE id = ?').run(next.id);
    }
    db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(nowIso(), row.shirt_id);
  });
  tx();
  removePhotoFiles(config.uploadsDir, row.shirt_id, row.filename, row.original_ext);
}

export async function rotatePhoto(db: Db, config: AppConfig, photoId: number): Promise<PhotoDto> {
  const row = getPhotoRow(db, photoId);
  await rotateImageFiles(config.uploadsDir, row.shirt_id, row.filename);
  db.prepare('UPDATE photos SET rotation = (rotation + 90) % 360 WHERE id = ?').run(photoId);
  db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(nowIso(), row.shirt_id);
  return mapPhoto(getPhotoRow(db, photoId));
}

export function updatePhoto(
  db: Db,
  photoId: number,
  patch: { kind?: PhotoKind; isPrimary?: boolean; sortOrder?: number },
): PhotoDto {
  const row = getPhotoRow(db, photoId);
  if (patch.isPrimary) {
    db.prepare('UPDATE photos SET is_primary = 0 WHERE shirt_id = ?').run(row.shirt_id);
    db.prepare('UPDATE photos SET is_primary = 1 WHERE id = ?').run(photoId);
  }
  if (patch.kind !== undefined) db.prepare('UPDATE photos SET kind = ? WHERE id = ?').run(patch.kind, photoId);
  if (patch.sortOrder !== undefined)
    db.prepare('UPDATE photos SET sort_order = ? WHERE id = ?').run(patch.sortOrder, photoId);
  db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(nowIso(), row.shirt_id);
  return mapPhoto(getPhotoRow(db, photoId));
}

export function reorderPhotos(db: Db, shirtId: number, ids: number[]): PhotoDto[] {
  const existing = db.prepare('SELECT id FROM photos WHERE shirt_id = ?').all(shirtId) as { id: number }[];
  const allowed = new Set(existing.map((row) => row.id));
  if (ids.some((id) => !allowed.has(id))) throw badRequest('Una delle fotografie non appartiene a questa maglietta');
  const tx = db.transaction(() => {
    const update = db.prepare('UPDATE photos SET sort_order = ? WHERE id = ?');
    ids.forEach((id, index) => update.run(index, id));
    db.prepare('UPDATE shirts SET updated_at = ? WHERE id = ?').run(nowIso(), shirtId);
  });
  tx();
  return shirtPhotos(db, shirtId);
}

export async function saveLocationPhoto(
  db: Db,
  config: AppConfig,
  locationId: number,
  buffer: Buffer,
  originalName: string,
): Promise<{ photoUrl: string }> {
  const row = db.prepare('SELECT photo_filename FROM locations WHERE id = ?').get(locationId) as
    { photo_filename: string | null } | undefined;
  if (!row) throw notFound('Posizione non trovata');
  const rendered = await renderLocationPhoto(buffer, originalName, config.tmpDir);
  const dir = path.join(config.uploadsDir, 'locations');
  ensurePrivateDir(dir);
  writePrivateFile(path.join(dir, `${rendered.filename}-display.webp`), rendered.displayBuffer);
  db.prepare('UPDATE locations SET photo_filename = ?, updated_at = ? WHERE id = ?').run(
    rendered.filename,
    nowIso(),
    locationId,
  );
  if (row.photo_filename) {
    const old = path.join(dir, `${row.photo_filename}-display.webp`);
    if (fs.existsSync(old)) fs.rmSync(old, { force: true });
  }
  return { photoUrl: `/media/locations/${rendered.filename}-display.webp` };
}

export function removeLocationPhotoFile(config: AppConfig, filename: string | null): void {
  if (!filename) return;
  const file = path.join(config.uploadsDir, 'locations', `${filename}-display.webp`);
  if (fs.existsSync(file)) fs.rmSync(file, { force: true });
}
