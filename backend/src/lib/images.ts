import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type sharpType from 'sharp';
import type { OutputInfo } from 'sharp';
import { AppError } from './errors.js';
import { ensurePrivateDir, writePrivateFile } from './permissions.js';
import { randomId } from './utils.js';

type SharpFactory = typeof sharpType;
let sharpPromise: Promise<SharpFactory> | null = null;

async function loadSharp(): Promise<SharpFactory> {
  if (!sharpPromise) {
    sharpPromise = import('sharp').then((module) => {
      const candidate = module as unknown as { default?: SharpFactory };
      return (candidate.default ?? (module as unknown as SharpFactory)) as SharpFactory;
    });
  }
  return sharpPromise;
}

let heifAvailable: boolean | null = null;

function hasHeifConvert(): boolean {
  if (heifAvailable !== null) return heifAvailable;
  try {
    const result = spawnSync('heif-convert', ['--version'], { stdio: 'ignore', timeout: 5000 });
    heifAvailable = !result.error && (result.status === 0 || result.status === 1);
  } catch {
    heifAvailable = false;
  }
  return heifAvailable;
}

export function detectImageExtension(name: string): string {
  return path.extname(name).replace('.', '').toLowerCase();
}

async function convertHeic(buffer: Buffer, ext: string, tmpDir: string): Promise<Buffer> {
  ensurePrivateDir(tmpDir);
  const base = path.join(tmpDir, `heic-${randomId()}`);
  const inputPath = `${base}.${ext === 'heif' ? 'heif' : 'heic'}`;
  const outputPath = `${base}.jpg`;
  writePrivateFile(inputPath, buffer);
  try {
    const result = spawnSync('heif-convert', ['-q', '92', inputPath, outputPath], { timeout: 60_000 });
    if (result.status !== 0) {
      throw new AppError(415, 'invalid_image', "Impossibile convertire l'immagine HEIC. Prova a esportarla in JPEG.");
    }
    let candidate = outputPath;
    if (!fs.existsSync(candidate)) {
      const match = fs
        .readdirSync(tmpDir)
        .find((file) => file.startsWith(path.basename(outputPath, '.jpg')) && file.endsWith('.jpg'));
      if (!match) throw new AppError(415, 'invalid_image', 'Conversione HEIC fallita.');
      candidate = path.join(tmpDir, match);
    }
    return fs.readFileSync(candidate);
  } finally {
    for (const file of fs.readdirSync(tmpDir)) {
      if (file.startsWith(path.basename(base))) fs.rmSync(path.join(tmpDir, file), { force: true });
    }
  }
}

async function decodeInput(
  buffer: Buffer,
  originalName: string,
  tmpDir: string,
): Promise<{ buffer: Buffer; wasHeic: boolean }> {
  const sharp = await loadSharp();
  const ext = detectImageExtension(originalName);
  // HEIC/HEIF: libvips può leggere i metadati ma non decodificare tutti i codec.
  // Se heif-convert è disponibile (immagine Docker ufficiale) convertiamo sempre in JPEG.
  if ((ext === 'heic' || ext === 'heif') && hasHeifConvert()) {
    return { buffer: await convertHeic(buffer, ext, tmpDir), wasHeic: true };
  }
  try {
    const metadata = await sharp(buffer, { failOn: 'error', limitInputPixels: 60_000_000 }).metadata();
    if (!metadata.format) throw new Error('Formato non riconosciuto');
    if (metadata.format === 'heif' || metadata.format === 'avif') {
      if (hasHeifConvert()) {
        return { buffer: await convertHeic(buffer, ext, tmpDir), wasHeic: true };
      }
      if (ext !== 'heic' && ext !== 'heif') {
        throw new AppError(415, 'unsupported_image', 'Immagini HEIF/AVIF non supportate. Esporta in JPEG.');
      }
      return { buffer, wasHeic: true };
    }
    if (!['jpeg', 'png', 'webp'].includes(metadata.format)) {
      throw new AppError(
        415,
        'unsupported_image',
        `Formato immagine non supportato (${metadata.format}). Usa JPEG, PNG o WebP.`,
      );
    }
    return { buffer, wasHeic: false };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (!['heic', 'heif'].includes(ext)) {
      throw new AppError(415, 'invalid_image', "Il file non è un'immagine JPEG, PNG o WebP valida.");
    }
    if (!hasHeifConvert()) {
      throw new AppError(
        415,
        'heic_unsupported',
        "Le immagini HEIC/HEIF non sono supportate da questa installazione. Salva la foto in JPEG oppure usa l'immagine Docker ufficiale, che include libheif.",
      );
    }
    return { buffer: await convertHeic(buffer, ext, tmpDir), wasHeic: true };
  }
}

export interface RenderedFiles {
  filename: string;
  displayWidth: number;
  displayHeight: number;
  sizeBytes: number;
  thumbBuffer: Buffer;
  displayBuffer: Buffer;
  originalBuffer: Buffer | null;
  originalExt: string | null;
  mimeType: string;
}

export async function renderImage(
  buffer: Buffer,
  originalName: string,
  options: { tmpDir: string; keepOriginal: boolean; maxDimension?: number },
): Promise<RenderedFiles> {
  if (buffer.length === 0) throw new AppError(400, 'empty_file', 'Il file caricato è vuoto');
  const { buffer: decoded, wasHeic } = await decodeInput(buffer, originalName, options.tmpDir);
  const heightLimit = Math.round((options.maxDimension ?? 1800) * (4 / 3));
  const sharp = await loadSharp();
  const maxDimension = options.maxDimension ?? 1800;

  let displayBuffer: Buffer;
  let displayInfo: OutputInfo;
  try {
    const pipeline = sharp(decoded, { failOn: 'error', limitInputPixels: 60_000_000 }).rotate();
    const result = await pipeline
      .resize({ width: maxDimension, height: heightLimit, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    displayBuffer = result.data;
    displayInfo = result.info;
  } catch {
    throw new AppError(415, 'invalid_image', "Impossibile elaborare l'immagine. Il file potrebbe essere corrotto.");
  }

  const thumbResult = await sharp(displayBuffer)
    .resize({ width: 600, height: 800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  let originalBuffer: Buffer | null = null;
  let originalExt: string | null = null;
  if (options.keepOriginal) {
    if (wasHeic) {
      const converted = await sharp(decoded).rotate().jpeg({ quality: 92 }).toBuffer();
      originalBuffer = converted;
      originalExt = 'jpg';
    } else {
      originalBuffer = buffer;
      originalExt = detectImageExtension(originalName) || 'bin';
      if (!['jpg', 'jpeg', 'png', 'webp'].includes(originalExt)) originalExt = 'bin';
    }
  }

  return {
    filename: randomId(),
    displayWidth: displayInfo.width,
    displayHeight: displayInfo.height,
    sizeBytes: displayBuffer.length + thumbResult.data.length + (originalBuffer?.length ?? 0),
    thumbBuffer: thumbResult.data,
    displayBuffer,
    originalBuffer,
    originalExt,
    mimeType: 'image/webp',
  };
}

export function photoPaths(uploadsDir: string, shirtId: number, filename: string, originalExt: string | null) {
  const dir = path.join(uploadsDir, String(shirtId));
  return {
    dir,
    display: path.join(dir, `${filename}-display.webp`),
    thumb: path.join(dir, `${filename}-thumb.webp`),
    original: originalExt ? path.join(dir, `${filename}-original.${originalExt}`) : null,
  };
}

export function persistRenderedPhoto(uploadsDir: string, shirtId: number, rendered: RenderedFiles): void {
  const paths = photoPaths(uploadsDir, shirtId, rendered.filename, rendered.originalExt);
  ensurePrivateDir(paths.dir);
  writePrivateFile(paths.display, rendered.displayBuffer);
  writePrivateFile(paths.thumb, rendered.thumbBuffer);
  if (rendered.originalBuffer && paths.original) writePrivateFile(paths.original, rendered.originalBuffer);
}

export function removePhotoFiles(
  uploadsDir: string,
  shirtId: number,
  filename: string,
  originalExt: string | null,
): void {
  const paths = photoPaths(uploadsDir, shirtId, filename, originalExt);
  for (const file of [paths.display, paths.thumb, paths.original]) {
    if (file && fs.existsSync(file)) fs.rmSync(file, { force: true });
  }
}

export function removeShirtDirectory(uploadsDir: string, shirtId: number): void {
  fs.rmSync(path.join(uploadsDir, String(shirtId)), { recursive: true, force: true });
}

export async function rotateImageFiles(uploadsDir: string, shirtId: number, filename: string): Promise<void> {
  const sharp = await loadSharp();
  const displayPath = photoPaths(uploadsDir, shirtId, filename, null).display;
  if (!fs.existsSync(displayPath)) throw new AppError(404, 'photo_file_missing', 'File immagine non trovato');
  const rotated = await sharp(displayPath).rotate(90).webp({ quality: 82, effort: 4 }).toBuffer();
  const thumb = await sharp(rotated)
    .resize({ width: 600, height: 800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72, effort: 4 })
    .toBuffer();
  writePrivateFile(displayPath, rotated);
  writePrivateFile(photoPaths(uploadsDir, shirtId, filename, null).thumb, thumb);
}

export async function renderLocationPhoto(
  buffer: Buffer,
  originalName: string,
  tmpDir: string,
): Promise<{ filename: string; displayBuffer: Buffer }> {
  const rendered = await renderImage(buffer, originalName, { tmpDir, keepOriginal: false, maxDimension: 1600 });
  return { filename: rendered.filename, displayBuffer: rendered.displayBuffer };
}

export async function renderTeamLogo(buffer: Buffer): Promise<Buffer> {
  if (buffer.length === 0) throw new AppError(400, 'empty_file', 'Il file del logo è vuoto');
  const sharp = await loadSharp();
  try {
    const metadata = await sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 }).metadata();
    if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format)) {
      throw new AppError(415, 'unsupported_image', 'Formato logo non supportato. Usa PNG, JPEG o WebP.');
    }
    return await sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 })
      .rotate()
      .resize({ width: 256, height: 256, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88, effort: 4 })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(415, 'invalid_image', "Il file non è un'immagine PNG, JPEG o WebP valida.");
  }
}
