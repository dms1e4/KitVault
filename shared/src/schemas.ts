import { z } from 'zod';
import {
  AUTHENTICITIES,
  CATEGORIES,
  CONDITIONS,
  KIT_TYPES,
  LOCATION_TYPES,
  MODEL_FITS,
  PERSONAL_FITS,
  PHOTO_KINDS,
  SIZES,
  SORT_FIELDS,
  STATUSES,
  USAGE_LEVELS,
  VERSIONS,
} from './constants.js';

const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Massimo ${max} caratteri`)
    .nullable()
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const optionalEnum = <T extends [string, ...string[]]>(values: T) =>
  z
    .enum(values)
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const optionalMoney = z
  .number()
  .int()
  .min(0)
  .max(100_000_000)
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const optionalMeasure = z
  .number()
  .min(0)
  .max(300)
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const optionalBool = z
  .boolean()
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const shirtWriteSchema = z.object({
  team: optionalText(120),
  category: optionalEnum([...CATEGORIES]),
  country: optionalText(100),
  league: optionalText(120),
  season: optionalText(30),
  kitType: optionalEnum([...KIT_TYPES]),
  brand: optionalText(80),
  size: optionalEnum([...SIZES]),
  sizeCustom: optionalText(40),
  modelFit: optionalEnum([...MODEL_FITS]),
  personalFit: optionalEnum([...PERSONAL_FITS]),
  chestWidthCm: optionalMeasure,
  lengthCm: optionalMeasure,
  customized: optionalBool,
  playerName: optionalText(120),
  number: optionalText(10),
  sponsor: optionalText(120),
  patches: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  authenticity: optionalEnum([...AUTHENTICITIES]),
  version: optionalEnum([...VERSIONS]),
  productCode: optionalText(80),
  condition: optionalEnum([...CONDITIONS]),
  tagsPresent: optionalBool,
  purchasePriceCents: optionalMoney,
  estimatedValueCents: optionalMoney,
  purchaseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data non valida (AAAA-MM-GG)')
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  source: optionalText(200),
  usage: optionalEnum([...USAGE_LEVELS]),
  favorite: z.boolean().optional(),
  status: optionalEnum([...STATUSES]),
  locationId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  notes: optionalText(5000),
});

export type ShirtWriteInput = z.input<typeof shirtWriteSchema>;
export type ShirtWrite = z.output<typeof shirtWriteSchema>;

export const bulkActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
    fields: shirtWriteSchema.partial(),
  }),
  z.object({
    action: z.literal('move'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
    locationId: z.number().int().positive().nullable(),
  }),
  z.object({
    action: z.literal('status'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
    status: z.enum(STATUSES),
  }),
  z.object({
    action: z.literal('trash'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
  }),
  z.object({
    action: z.literal('restore'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
  }),
  z.object({
    action: z.literal('delete'),
    ids: z.array(z.number().int().positive()).min(1).max(5000),
  }),
]);

export type BulkAction = z.infer<typeof bulkActionSchema>;

export const shirtListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(48),
  sort: z.enum(SORT_FIELDS).default('updated_at'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  view: z.enum(['active', 'trash', 'all']).default('active'),
  favorite: z
    .union([z.literal('1'), z.literal('0'), z.literal('true'), z.literal('false')])
    .transform((v) => v === '1' || v === 'true')
    .optional(),
  category: z.enum(CATEGORIES).optional(),
  kitType: z.string().trim().optional(),
  authenticity: z.enum(AUTHENTICITIES).optional(),
  version: z.enum(VERSIONS).optional(),
  condition: z.enum(CONDITIONS).optional(),
  size: z.string().trim().optional(),
  modelFit: z.enum(MODEL_FITS).optional(),
  personalFit: z.enum(PERSONAL_FITS).optional(),
  usage: z.enum(USAGE_LEVELS).optional(),
  status: z.string().trim().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  teamId: z.coerce.number().int().positive().optional(),
  countryId: z.coerce.number().int().positive().optional(),
  leagueId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  team: z.string().trim().max(120).optional(),
  season: z.string().trim().max(30).optional(),
  purchaseYear: z.coerce.number().int().min(1900).max(2100).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minValue: z.coerce.number().int().min(0).optional(),
  maxValue: z.coerce.number().int().min(0).optional(),
  tag: z.string().trim().max(60).optional(),
  hasPhotos: z.enum(['1', '0']).optional(),
  hasLocation: z.enum(['1', '0']).optional(),
  includeDescendantLocations: z.enum(['1', '0']).optional(),
  archives: z.enum(['include', 'only']).optional(),
  createdFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  createdTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type ShirtListQuery = z.infer<typeof shirtListQuerySchema>;

export const locationWriteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(40).optional(),
  parentId: z.number().int().positive().nullable().optional(),
  type: z.enum(LOCATION_TYPES).default('other'),
  description: optionalText(1000),
  capacity: z.number().int().min(0).max(100000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
});

export const savedViewSchema = z.object({
  name: z.string().trim().min(1).max(80),
  query: z.record(z.string(), z.string()).or(z.string().max(5000)),
});

export const settingsSchema = z.object({
  publicBaseUrl: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), 'Inserisci un URL completo che inizi con http:// o https://'),
  keepOriginals: z.boolean().optional(),
  maxUploadMb: z.number().int().min(1).max(100).optional(),
  labelPreset: z.enum(['2x4', '3x8', '2x6', '4x10']).optional(),
  collectionTitle: z.string().trim().max(120).optional(),
  apiFootballKey: z
    .string()
    .trim()
    .min(1, 'Inserisci la chiave API-Football')
    .max(300, 'Chiave API-Football troppo lunga')
    .regex(/^[^\s]+$/, 'La chiave API-Football non deve contenere spazi')
    .nullable()
    .optional(),
});

export const teamCreateSchema = z.object({
  name: z.string().trim().min(1, 'Inserisci il nome della squadra').max(120, 'Massimo 120 caratteri'),
});

export const footballSearchSchema = z.object({
  q: z.string().trim().min(3, 'Inserisci almeno 3 caratteri').max(80, 'Massimo 80 caratteri'),
});

export const footballLeagueTeamsQuerySchema = z.object({
  leagueId: z.coerce.number().int().positive('ID campionato non valido'),
  season: z.coerce.number().int().min(1900).max(2200, 'Stagione non valida'),
});

export const footballImportSchema = z.object({
  source: z.discriminatedUnion('type', [
    z.object({ type: z.literal('search'), query: z.string().trim().min(3).max(80) }),
    z.object({
      type: z.literal('league'),
      leagueId: z.number().int().positive(),
      season: z.number().int().min(1900).max(2200),
    }),
  ]),
  externalIds: z.array(z.string().trim().min(1).max(40)).min(1, 'Seleziona almeno una squadra').max(100),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(200),
});

export const setupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Usa solo lettere, numeri, punto, trattino o underscore'),
  password: z.string().min(10, 'La password deve avere almeno 10 caratteri').max(200),
  setupToken: z.string().max(300).optional(),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(10, 'La password deve avere almeno 10 caratteri').max(200),
});

export const photoUpdateSchema = z.object({
  kind: z.enum(PHOTO_KINDS).optional(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const photoReorderSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(50),
});

export const moveLocationSchema = z.object({
  shirtIds: z.array(z.number().int().positive()).min(1).max(5000),
  locationId: z.number().int().positive().nullable(),
  note: z.string().trim().max(300).optional(),
});

export type LocationWriteInput = z.input<typeof locationWriteSchema>;
