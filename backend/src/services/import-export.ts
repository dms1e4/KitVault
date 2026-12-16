import {
  AUTHENTICITIES,
  AUTHENTICITY_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  KIT_TYPES,
  KIT_TYPE_LABELS,
  LOCATION_TYPES,
  LOCATION_TYPE_LABELS,
  MODEL_FITS,
  MODEL_FIT_LABELS,
  PERSONAL_FITS,
  PERSONAL_FIT_LABELS,
  SIZES,
  SIZE_LABELS,
  STATUSES,
  STATUS_LABELS,
  USAGE_LEVELS,
  USAGE_LABELS,
  VERSIONS,
  VERSION_LABELS,
  valueFromLabel,
  type ImportPreview,
  type ImportResult,
  type ShirtStatus,
  type ShirtWrite,
  shirtWriteSchema,
} from '@kitvault/shared';
import { parse as parseCsv } from 'csv-parse/sync';
import { stringify as stringifyCsv } from 'csv-stringify/sync';
import type { Db } from '../db/index.js';
import { badRequest } from '../lib/errors.js';
import { parseBooleanLike, splitMulti } from '../lib/utils.js';
import { createShirt } from './shirts.js';
import { locationCodes } from './locations.js';

export const CSV_HEADERS = [
  'codice',
  'squadra',
  'categoria',
  'nazione',
  'campionato',
  'stagione',
  'tipologia',
  'brand',
  'taglia',
  'taglia_personalizzata',
  'vestibilita_modello',
  'vestibilita_personale',
  'larghezza_torace_cm',
  'lunghezza_cm',
  'personalizzata',
  'nome_giocatore',
  'numero',
  'sponsor',
  'patch',
  'autenticita',
  'versione',
  'codice_prodotto',
  'condizioni',
  'cartellino_presente',
  'prezzo_acquisto_eur',
  'valore_stimato_eur',
  'data_acquisto',
  'provenienza',
  'utilizzo',
  'preferita',
  'stato',
  'posizione_codice',
  'tag',
  'note',
  'data_creazione',
  'ultima_modifica',
] as const;

type CanonicalKey =
  | 'code'
  | 'team'
  | 'category'
  | 'country'
  | 'league'
  | 'season'
  | 'kitType'
  | 'brand'
  | 'size'
  | 'sizeCustom'
  | 'modelFit'
  | 'personalFit'
  | 'chestWidthCm'
  | 'lengthCm'
  | 'customized'
  | 'playerName'
  | 'number'
  | 'sponsor'
  | 'patches'
  | 'authenticity'
  | 'version'
  | 'productCode'
  | 'condition'
  | 'tagsPresent'
  | 'purchasePriceEur'
  | 'estimatedValueEur'
  | 'purchaseDate'
  | 'source'
  | 'usage'
  | 'favorite'
  | 'status'
  | 'locationCode'
  | 'tags'
  | 'notes'
  | 'createdAt'
  | 'updatedAt';

const normalizeHeader = (value: string): string =>
  value
    .replace(/^\uFEFF/, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const HEADER_ALIASES: Record<string, CanonicalKey> = {
  codice: 'code',
  code: 'code',
  squadra: 'team',
  team: 'team',
  categoria: 'category',
  category: 'category',
  nazione: 'country',
  country: 'country',
  campionato: 'league',
  league: 'league',
  stagione: 'season',
  season: 'season',
  tipologia: 'kitType',
  kit_type: 'kitType',
  kittipo: 'kitType',
  kittype: 'kitType',
  brand: 'brand',
  taglia: 'size',
  size: 'size',
  taglia_personalizzata: 'sizeCustom',
  size_custom: 'sizeCustom',
  sizecustom: 'sizeCustom',
  vestibilita_modello: 'modelFit',
  model_fit: 'modelFit',
  modelfit: 'modelFit',
  vestibilita_personale: 'personalFit',
  personal_fit: 'personalFit',
  personalfit: 'personalFit',
  larghezza_torace_cm: 'chestWidthCm',
  chest_width_cm: 'chestWidthCm',
  chestwidthcm: 'chestWidthCm',
  lunghezza_cm: 'lengthCm',
  length_cm: 'lengthCm',
  lengthcm: 'lengthCm',
  personalizzata: 'customized',
  customized: 'customized',
  nome_giocatore: 'playerName',
  player_name: 'playerName',
  playername: 'playerName',
  numero: 'number',
  number: 'number',
  sponsor: 'sponsor',
  patch: 'patches',
  patches: 'patches',
  autenticita: 'authenticity',
  authenticity: 'authenticity',
  versione: 'version',
  version: 'version',
  codice_prodotto: 'productCode',
  product_code: 'productCode',
  productcode: 'productCode',
  condizioni: 'condition',
  condition: 'condition',
  cartellino_presente: 'tagsPresent',
  tags_present: 'tagsPresent',
  tagspresent: 'tagsPresent',
  prezzo_acquisto_eur: 'purchasePriceEur',
  prezzo_acquisto: 'purchasePriceEur',
  purchase_price: 'purchasePriceEur',
  purchase_price_cents: 'purchasePriceEur',
  purchasepriceeur: 'purchasePriceEur',
  valore_stimato_eur: 'estimatedValueEur',
  valore_stimato: 'estimatedValueEur',
  estimated_value: 'estimatedValueEur',
  estimated_value_cents: 'estimatedValueEur',
  estimatedvalueeur: 'estimatedValueEur',
  data_acquisto: 'purchaseDate',
  purchase_date: 'purchaseDate',
  purchasedate: 'purchaseDate',
  provenienza: 'source',
  source: 'source',
  utilizzo: 'usage',
  usage: 'usage',
  usage_level: 'usage',
  preferita: 'favorite',
  favorite: 'favorite',
  stato: 'status',
  status: 'status',
  posizione_codice: 'locationCode',
  posizione: 'locationCode',
  location_code: 'locationCode',
  locationcode: 'locationCode',
  tag: 'tags',
  tags: 'tags',
  note: 'notes',
  notes: 'notes',
  data_creazione: 'createdAt',
  created_at: 'createdAt',
  ultima_modifica: 'updatedAt',
  updated_at: 'updatedAt',
};

function canonicalize(record: Record<string, unknown>): Record<CanonicalKey, unknown> {
  const out: Partial<Record<CanonicalKey, unknown>> = {};
  for (const [key, value] of Object.entries(record)) {
    const canonical = HEADER_ALIASES[normalizeHeader(key)];
    if (canonical) out[canonical] = value;
  }
  return out as Record<CanonicalKey, unknown>;
}

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str.replace(/^'/, '');
}

function enumValue<T extends string>(
  raw: unknown,
  values: readonly T[],
  labels: Record<T, string>,
  field: string,
): T | null {
  const value = text(raw);
  if (!value) return null;
  const parsed = valueFromLabel(values, labels, value);
  if (!parsed) throw new Error(`Valore non valido per ${field}: "${value}"`);
  return parsed;
}

function decimal(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${field} non valido`);
    return value;
  }
  const raw = String(value).trim().replace(/\s/g, '').replace('€', '');
  if (!raw) return null;
  let normalized = raw;
  if (raw.includes(',') && raw.includes('.')) {
    normalized =
      raw.lastIndexOf(',') > raw.lastIndexOf('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  } else if (raw.includes(',')) {
    normalized = raw.replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${field} non valido: "${raw}"`);
  return parsed;
}

function moneyCents(value: unknown, field: string): number | null {
  const amount = decimal(value, field);
  return amount === null ? null : Math.round(amount * 100);
}

function boolValue(value: unknown, field: string): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
    throw new Error(`${field} non valido`);
  }
  const raw = text(value);
  if (!raw) return null;
  if (
    ['non specificato', 'non specificata', 'n.d.', 'nd', 'unknown', 'sconosciuto', 'sconosciuta'].includes(
      raw.toLowerCase(),
    )
  )
    return null;
  const parsed = parseBooleanLike(raw);
  if (parsed === null) throw new Error(`${field} non valido: "${raw}"`);
  return parsed;
}

function dateValue(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(raw);
  if (match) {
    let year = Number(match[3]);
    if (year < 100) year += year > 50 ? 1900 : 2000;
    const month = Number(match[2]);
    const day = Number(match[1]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new Error(`Data non valida: "${raw}"`);
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  throw new Error(`Data non valida: "${raw}" (usa AAAA-MM-GG o GG/MM/AAAA)`);
}

interface ParsedRow {
  row: number;
  shirt: ShirtWrite | null;
  error?: string;
  duplicate?: { label: string; code?: string };
  raw: Record<string, unknown>;
}

const existingSignatures = (db: Db) => {
  const rows = db
    .prepare(
      `SELECT s.code, s.product_code, s.season, s.player_name, s.shirt_number, s.size, t.name AS team
       FROM shirts s LEFT JOIN teams t ON t.id = s.team_id WHERE s.deleted_at IS NULL`,
    )
    .all() as {
    code: string;
    product_code: string | null;
    season: string | null;
    player_name: string | null;
    shirt_number: string | null;
    size: string | null;
    team: string | null;
  }[];
  const signatures = new Map<string, string>();
  const products = new Map<string, string>();
  for (const row of rows) {
    const sig = duplicateSignature(row.team, row.season, row.player_name, row.shirt_number);
    if (sig) signatures.set(sig, row.code);
    if (row.product_code) products.set(row.product_code.toLowerCase(), row.code);
  }
  return { signatures, products };
};

function duplicateSignature(
  team: string | null,
  season: string | null,
  player: string | null,
  number: string | null,
): string | null {
  if (!team && !season && !player && !number) return null;
  if (!player && !number) return null;
  return [team ?? '', season ?? '', player ?? '', number ?? ''].map((v) => v.trim().toLowerCase()).join('|');
}

export function parseImportContent(
  db: Db,
  format: 'csv' | 'json',
  content: string,
  skipDuplicates: boolean,
  extraLocationCodes: Set<string> = new Set(),
): { preview: ImportPreview; rows: ParsedRow[] } {
  if (content.length > 25 * 1024 * 1024) throw badRequest('Il file supera i 25 MB');
  let records: Record<string, unknown>[] = [];
  let headers: string[] | undefined;

  if (format === 'csv') {
    try {
      const parsed = parseCsv(content.replace(/^\uFEFF/, ''), {
        columns: (header: string[]) => {
          headers = header;
          return header.map((h) => h.replace(/^\uFEFF/, ''));
        },
        skip_empty_lines: true,
        relax_column_count: true,
        trim: true,
        bom: true,
      }) as Record<string, unknown>[];
      records = parsed;
    } catch (error) {
      throw badRequest(`CSV non valido: ${(error as Error).message}`);
    }
    const known = new Set((headers ?? []).map((h) => HEADER_ALIASES[normalizeHeader(h)]).filter(Boolean));
    if (known.size === 0) throw badRequest('Il CSV non contiene colonne riconosciute da KitVault');
  } else {
    let json: unknown;
    try {
      json = JSON.parse(content);
    } catch {
      throw badRequest('JSON non valido');
    }
    if (Array.isArray(json)) {
      records = json as Record<string, unknown>[];
    } else if (json && typeof json === 'object') {
      const object = json as Record<string, unknown>;
      if (!Array.isArray(object.shirts)) throw badRequest('Il JSON deve contenere un array "shirts"');
      records = object.shirts as Record<string, unknown>[];
    } else {
      throw badRequest('Struttura JSON non riconosciuta');
    }
  }

  if (records.length > 20000) throw badRequest('Massimo 20.000 righe per importazione');
  const existing = existingSignatures(db);
  const seenSignatures = new Set<string>();
  const seenProducts = new Set<string>();
  const rows: ParsedRow[] = [];
  const errors: ImportPreview['errors'] = [];
  const duplicates: ImportPreview['duplicates'] = [];
  const locations = locationCodes(db);

  records.forEach((record, index) => {
    const rowNumber = index + 2;
    const canonical = canonicalize(record);
    const result: ParsedRow = { row: rowNumber, shirt: null, raw: record };
    try {
      const team = text(canonical.team);
      const season = text(canonical.season);
      const player = text(canonical.playerName);
      const number = text(canonical.number);
      const productCode = text(canonical.productCode);
      const sizeRaw = text(canonical.size);
      const size = sizeRaw ? enumValue(sizeRaw, SIZES, SIZE_LABELS, 'taglia') : null;
      const locationCode = text(canonical.locationCode);
      let locationId: number | null = null;
      if (locationCode) {
        const found = locations.get(locationCode.toLowerCase());
        if (found) {
          locationId = found;
        } else if (!extraLocationCodes.has(locationCode.toLowerCase())) {
          throw new Error(`Posizione "${locationCode}" non trovata. Creala prima di importare.`);
        }
      }
      const candidate = {
        team,
        category: enumValue(canonical.category, CATEGORIES, CATEGORY_LABELS, 'categoria'),
        country: text(canonical.country),
        league: text(canonical.league),
        season,
        kitType: enumValue(canonical.kitType, KIT_TYPES, KIT_TYPE_LABELS, 'tipologia'),
        brand: text(canonical.brand),
        size,
        sizeCustom: text(canonical.sizeCustom),
        modelFit: enumValue(canonical.modelFit, MODEL_FITS, MODEL_FIT_LABELS, 'vestibilità modello'),
        personalFit: enumValue(canonical.personalFit, PERSONAL_FITS, PERSONAL_FIT_LABELS, 'vestibilità personale'),
        chestWidthCm: decimal(canonical.chestWidthCm, 'larghezza torace'),
        lengthCm: decimal(canonical.lengthCm, 'lunghezza'),
        customized: boolValue(canonical.customized, 'personalizzata'),
        playerName: player,
        number,
        sponsor: text(canonical.sponsor),
        patches: splitMulti(canonical.patches),
        authenticity: enumValue(canonical.authenticity, AUTHENTICITIES, AUTHENTICITY_LABELS, 'autenticità'),
        version: enumValue(canonical.version, VERSIONS, VERSION_LABELS, 'versione'),
        productCode,
        condition: enumValue(canonical.condition, CONDITIONS, CONDITION_LABELS, 'condizioni'),
        tagsPresent: boolValue(canonical.tagsPresent, 'cartellino presente'),
        purchasePriceCents: moneyCents(canonical.purchasePriceEur, "prezzo d'acquisto"),
        estimatedValueCents: moneyCents(canonical.estimatedValueEur, 'valore stimato'),
        purchaseDate: dateValue(canonical.purchaseDate),
        source: text(canonical.source),
        usage: enumValue(canonical.usage, USAGE_LEVELS, USAGE_LABELS, 'utilizzo'),
        favorite: boolValue(canonical.favorite, 'preferita') ?? false,
        status:
          (enumValue(canonical.status, STATUSES, STATUS_LABELS, 'stato') as ShirtStatus | null) ?? 'in_collection',
        locationId,
        tags: splitMulti(canonical.tags),
        notes: text(canonical.notes),
      };
      const parsed = shirtSchemaSafe(candidate);
      if (!parsed) throw new Error('Dati della riga non validi');
      result.shirt = parsed;
      const sig = duplicateSignature(team, season, player, number);
      const productKey = productCode?.toLowerCase();
      let duplicateCode: string | undefined;
      if (productKey) {
        const existingProduct = existing.products.get(productKey);
        if (existingProduct) duplicateCode = existingProduct;
        else if (seenProducts.has(productKey)) duplicateCode = 'duplicato nel file';
      }
      const duplicateBySig = sig
        ? (existing.signatures.get(sig) ?? (seenSignatures.has(sig) ? 'duplicato nel file' : undefined))
        : undefined;
      const reportedCode =
        duplicateCode && duplicateCode !== 'duplicato nel file'
          ? duplicateCode
          : duplicateBySig && duplicateBySig !== 'duplicato nel file'
            ? duplicateBySig
            : undefined;
      if (duplicateCode || duplicateBySig) {
        result.duplicate = {
          label: [team ?? 'Senza squadra', season, player, number].filter(Boolean).join(' · '),
          code: reportedCode,
        };
        duplicates.push({ row: rowNumber, code: reportedCode, label: result.duplicate.label });
      }
      if (sig) seenSignatures.add(sig);
      if (productKey) seenProducts.add(productKey);
      if (skipDuplicates && result.duplicate) {
        result.shirt = null;
      }
    } catch (error) {
      result.error = (error as Error).message;
      errors.push({
        row: rowNumber,
        message: result.error,
        data: { squadra: String(canonical.team ?? ''), stagione: String(canonical.season ?? '') },
      });
    }
    rows.push(result);
  });

  const importable = rows.filter((row) => row.shirt !== null);
  const preview: ImportPreview = {
    format,
    headers,
    totalRows: rows.length,
    validRows: importable.length,
    errors: errors.slice(0, 100),
    duplicates: duplicates.slice(0, 100),
    sample: rows.slice(0, 8).map((row) => ({
      row: row.row,
      ...(row.shirt ?? row.raw),
    })),
    rows: [],
  };
  return { preview, rows };
}

function shirtSchemaSafe(candidate: Record<string, unknown>): ShirtWrite | null {
  const result = shirtWriteSchema.safeParse(candidate);
  if (!result.success) {
    const messages = result.error.issues.slice(0, 3).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(messages.join('; '));
  }
  return result.data;
}

export function importShirts(db: Db, format: 'csv' | 'json', content: string, skipDuplicates: boolean): ImportResult {
  if (format === 'json') {
    ensureJsonLocations(db, getImportLocations(content));
  }
  const { preview, rows } = parseImportContent(db, format, content, skipDuplicates);
  let created = 0;
  let skipped = 0;
  const duplicateWarnings = preview.duplicates.length;
  const errors = [...preview.errors];
  const tx = db.transaction(() => {
    for (const row of rows) {
      if (!row.shirt) {
        if (row.duplicate) skipped += 1;
        continue;
      }
      try {
        createShirt(db, row.shirt);
        created += 1;
      } catch (error) {
        if (errors.length < 100) errors.push({ row: row.row, message: (error as Error).message });
      }
    }
  });
  tx();
  return { created, skipped, errors, duplicateWarnings };
}

function shirtRowToCsvRecord(row: Record<string, unknown>, locationCode: string | null): Record<string, string> {
  const value = (key: string): string => {
    const v = row[key];
    return v === null || v === undefined ? '' : String(v);
  };
  const enumLabel = (key: string, labels: Record<string, string>): string => {
    const v = value(key);
    return v ? (labels[v] ?? v) : '';
  };
  const money = (key: string): string => {
    const cents = row[key] as number | null;
    return cents === null || cents === undefined ? '' : (cents / 100).toFixed(2).replace('.', ',');
  };
  const bool = (key: string): string => {
    const v = row[key];
    return v === 1 || v === true ? 'Sì' : v === 0 || v === false ? 'No' : '';
  };
  const record = {
    codice: value('code'),
    squadra: value('team'),
    categoria: enumLabel('category', CATEGORY_LABELS),
    nazione: value('country'),
    campionato: value('league'),
    stagione: value('season'),
    tipologia: enumLabel('kit_type', KIT_TYPE_LABELS),
    brand: value('brand'),
    taglia: enumLabel('size', SIZE_LABELS),
    taglia_personalizzata: value('size_custom'),
    vestibilita_modello: enumLabel('model_fit', MODEL_FIT_LABELS),
    vestibilita_personale: enumLabel('personal_fit', PERSONAL_FIT_LABELS),
    larghezza_torace_cm: value('chest_width_cm'),
    lunghezza_cm: value('length_cm'),
    personalizzata: bool('customized'),
    nome_giocatore: value('player_name'),
    numero: value('shirt_number'),
    sponsor: value('sponsor'),
    patch: splitMulti(row.patches).join('; '),
    autenticita: enumLabel('authenticity', AUTHENTICITY_LABELS),
    versione: enumLabel('version', VERSION_LABELS),
    codice_prodotto: value('product_code'),
    condizioni: enumLabel('condition', CONDITION_LABELS),
    cartellino_presente: bool('tags_present'),
    prezzo_acquisto_eur: money('purchase_price_cents'),
    valore_stimato_eur: money('estimated_value_cents'),
    data_acquisto: value('purchase_date'),
    provenienza: value('source'),
    utilizzo: enumLabel('usage_level', USAGE_LABELS),
    preferita: bool('favorite'),
    stato: enumLabel('status', STATUS_LABELS),
    posizione_codice: locationCode ?? '',
    tag: splitMulti(row.tags).join('; '),
    note: value('notes'),
    data_creazione: value('created_at'),
    ultima_modifica: value('updated_at'),
  };
  // Mitiga CSV formula injection: i valori testuali che iniziano con un carattere
  // pericoloso vengono prefissati con un apostrofo (rimosso in importazione).
  for (const [key, cell] of Object.entries(record)) {
    if (typeof cell !== 'string' || !cell) continue;
    if (
      key === 'larghezza_torace_cm' ||
      key === 'lunghezza_cm' ||
      key.includes('prezzo') ||
      key.includes('valore') ||
      key.includes('data_')
    )
      continue;
    if (/^[=+\-@\t\r]/.test(cell)) record[key as keyof typeof record] = `'${cell}`;
  }
  return record;
}

export function exportCsv(db: Db): string {
  const rows = db
    .prepare(
      `SELECT s.*, t.name AS team, c.name AS country, l.name AS league, b.name AS brand, loc.code AS location_code,
              (SELECT group_concat(tg.name, '; ') FROM shirt_tags st JOIN tags tg ON tg.id = st.tag_id WHERE st.shirt_id = s.id) AS tags,
              (SELECT group_concat(pp.name, '; ') FROM shirt_patches sp JOIN patches pp ON pp.id = sp.patch_id WHERE sp.shirt_id = s.id) AS patches
       FROM shirts s
       LEFT JOIN teams t ON t.id = s.team_id
       LEFT JOIN countries c ON c.id = s.country_id
       LEFT JOIN leagues l ON l.id = s.league_id
       LEFT JOIN brands b ON b.id = s.brand_id
       LEFT JOIN locations loc ON loc.id = s.location_id
       WHERE s.deleted_at IS NULL
       ORDER BY s.id ASC`,
    )
    .all() as Record<string, unknown>[];
  const records = rows.map((row) => shirtRowToCsvRecord(row, (row.location_code as string) ?? null));
  return `\uFEFF${stringifyCsv(records, { header: true, columns: [...CSV_HEADERS], delimiter: ',', quoted: true })}`;
}

export function exportJson(db: Db): string {
  const rows = db
    .prepare(
      `SELECT s.*, t.name AS team, c.name AS country, l.name AS league, b.name AS brand, loc.code AS locationCode,
              (SELECT json_group_array(tg.name) FROM shirt_tags st JOIN tags tg ON tg.id = st.tag_id WHERE st.shirt_id = s.id) AS tags,
              (SELECT json_group_array(pp.name) FROM shirt_patches sp JOIN patches pp ON pp.id = sp.patch_id WHERE sp.shirt_id = s.id) AS patches
       FROM shirts s
       LEFT JOIN teams t ON t.id = s.team_id
       LEFT JOIN countries c ON c.id = s.country_id
       LEFT JOIN leagues l ON l.id = s.league_id
       LEFT JOIN brands b ON b.id = s.brand_id
       LEFT JOIN locations loc ON loc.id = s.location_id
       WHERE s.deleted_at IS NULL ORDER BY s.id ASC`,
    )
    .all() as Record<string, unknown>[];
  const shirts = rows.map((row) => ({
    code: row.code,
    team: row.team,
    category: row.category,
    country: row.country,
    league: row.league,
    season: row.season,
    kitType: row.kit_type,
    brand: row.brand,
    size: row.size,
    sizeCustom: row.size_custom,
    modelFit: row.model_fit,
    personalFit: row.personal_fit,
    chestWidthCm: row.chest_width_cm,
    lengthCm: row.length_cm,
    customized: row.customized === 1 ? true : row.customized === 0 ? false : null,
    playerName: row.player_name,
    number: row.shirt_number,
    sponsor: row.sponsor,
    patches: JSON.parse((row.patches as string) || '[]') as string[],
    authenticity: row.authenticity,
    version: row.version,
    productCode: row.product_code,
    condition: row.condition,
    tagsPresent: row.tags_present === 1 ? true : row.tags_present === 0 ? false : null,
    purchasePriceEur: row.purchase_price_cents === null ? null : (row.purchase_price_cents as number) / 100,
    estimatedValueEur: row.estimated_value_cents === null ? null : (row.estimated_value_cents as number) / 100,
    purchaseDate: row.purchase_date,
    source: row.source,
    usage: row.usage_level,
    favorite: row.favorite === 1,
    status: row.status,
    locationCode: row.locationCode,
    tags: JSON.parse((row.tags as string) || '[]') as string[],
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
  const locations = db
    .prepare(
      `SELECT l.code, l.name, l.type, l.description, l.capacity, l.sort_order AS sortOrder, p.code AS parentCode
       FROM locations l LEFT JOIN locations p ON p.id = l.parent_id ORDER BY l.id ASC`,
    )
    .all();
  return JSON.stringify(
    {
      format: 'kitvault-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      locations,
      shirts,
    },
    null,
    2,
  );
}

export function templateCsv(): string {
  return `\uFEFF${stringifyCsv([], { header: true, columns: [...CSV_HEADERS], delimiter: ',' })}`;
}

export function ensureJsonLocations(db: Db, rawLocations: unknown): void {
  if (!Array.isArray(rawLocations)) return;
  const typed = rawLocations
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      code: text(item.code),
      name: text(item.name),
      parentCode: text(item.parentCode ?? item.parent_code),
      type: text(item.type),
      description: text(item.description),
      capacity: typeof item.capacity === 'number' ? item.capacity : null,
      sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
    }))
    .filter((item) => item.code && item.name);
  if (typed.length === 0) return;

  const resolveType = (type: string | null) => {
    if (!type) return 'other' as const;
    return valueFromLabel(LOCATION_TYPES, LOCATION_TYPE_LABELS, type) ?? 'other';
  };

  db.transaction(() => {
    const byCode = new Map<string, number>();
    for (const row of db.prepare('SELECT code, id FROM locations').all() as { code: string; id: number }[]) {
      byCode.set(row.code.toLowerCase(), row.id);
    }
    let remaining = [...typed];
    for (let pass = 0; pass < typed.length + 2 && remaining.length > 0; pass += 1) {
      const next: typeof remaining = [];
      for (const row of remaining) {
        if (!row.code || !row.name) continue;
        const key = row.code.toLowerCase();
        if (byCode.has(key)) continue;
        const parentId = row.parentCode ? byCode.get(row.parentCode.toLowerCase()) : null;
        if (row.parentCode && parentId === undefined) {
          next.push(row);
          continue;
        }
        const result = db
          .prepare(
            `INSERT INTO locations (code, name, parent_id, type, description, capacity, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            row.code,
            row.name,
            parentId ?? null,
            resolveType(row.type),
            row.description,
            row.capacity,
            row.sortOrder,
            new Date().toISOString(),
            new Date().toISOString(),
          );
        byCode.set(key, Number(result.lastInsertRowid));
      }
      remaining = next;
    }
  })();
}

export function getImportLocations(content: string): unknown {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return (parsed as Record<string, unknown>).locations;
    }
  } catch {
    // gestito dal parser principale
  }
  return undefined;
}

export function getJsonLocationCodes(content: string): Set<string> {
  const locations = getImportLocations(content);
  if (!Array.isArray(locations)) return new Set();
  return new Set(
    locations
      .map((item) => (item && typeof item === 'object' ? text((item as Record<string, unknown>).code) : null))
      .filter((code): code is string => Boolean(code))
      .map((code) => code.toLowerCase()),
  );
}
