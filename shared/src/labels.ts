import type {
  Authenticity,
  Category,
  Condition,
  KitType,
  LocationType,
  ModelFit,
  PersonalFit,
  PhotoKind,
  ShirtStatus,
  Size,
  UsageLevel,
  Version,
} from './constants.js';

export const CATEGORY_LABELS: Record<Category, string> = {
  club: 'Club',
  national: 'Nazionale',
  other: 'Altro',
};

export const KIT_TYPE_LABELS: Record<KitType, string> = {
  home: 'Home',
  away: 'Away',
  third: 'Third',
  fourth: 'Fourth',
  goalkeeper: 'Goalkeeper',
  training: 'Training',
  special: 'Special Edition',
  other: 'Altro',
};

export const SIZE_LABELS: Record<Size, string> = {
  XS: 'XS',
  S: 'S',
  M: 'M',
  L: 'L',
  XL: 'XL',
  XXL: 'XXL',
  XXXL: 'XXXL',
  custom: 'Personalizzata',
};

export const MODEL_FIT_LABELS: Record<ModelFit, string> = {
  slim: 'Slim',
  regular: 'Regular',
  oversize: 'Oversize',
  unknown: 'Sconosciuta',
};

export const PERSONAL_FIT_LABELS: Record<PersonalFit, string> = {
  tight: 'Stretta',
  correct: 'Giusta',
  loose: 'Larga',
  untried: 'Non provata',
};

export const AUTHENTICITY_LABELS: Record<Authenticity, string> = {
  original: 'Originale',
  unofficial_replica: 'Riproduzione non ufficiale',
  to_verify: 'Da verificare',
};

export const VERSION_LABELS: Record<Version, string> = {
  stadium_fan: 'Stadium/Fan',
  authentic_player: 'Authentic/Player',
  match_issue: 'Match Issue',
  match_worn: 'Match Worn',
  retro: 'Retro',
  unknown: 'Sconosciuta',
};

export const CONDITION_LABELS: Record<Condition, string> = {
  new_with_tags: 'Nuova con cartellino',
  new_without_tags: 'Nuova senza cartellino',
  excellent: 'Ottime',
  good: 'Buone',
  fair: 'Discrete',
  damaged: 'Danneggiata',
};

export const USAGE_LABELS: Record<UsageLevel, string> = {
  never: 'Mai indossata',
  occasional: 'Occasionale',
  frequent: 'Frequente',
};

export const STATUS_LABELS: Record<ShirtStatus, string> = {
  in_collection: 'In collezione',
  for_sale: 'Da vendere',
  to_gift: 'Da regalare',
  sold: 'Venduta',
  gifted: 'Regalata',
};

export const PHOTO_KIND_LABELS: Record<PhotoKind, string> = {
  front: 'Fronte',
  back: 'Retro',
  label: 'Etichetta interna',
  tags: 'Cartellino',
  product_code: 'Codice prodotto',
  detail: 'Dettaglio',
  defect: 'Difetto',
  other: 'Altro',
};

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  room: 'Stanza',
  wardrobe: 'Armadio',
  shelf: 'Ripiano',
  drawer: 'Cassetto',
  box: 'Contenitore',
  other: 'Altro',
};

export function labelOf<T extends string>(map: Record<T, string>, value: T | null | undefined): string {
  return value ? (map[value] ?? value) : '—';
}

/** Accetta sia il valore interno sia l'etichetta italiana (utile per import CSV). */
export function valueFromLabel<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
  input: string,
): T | null {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return null;
  const byValue = values.find((value) => value.toLowerCase() === normalized);
  if (byValue) return byValue;
  const byLabel = values.find((value) => labels[value].toLowerCase() === normalized);
  return byLabel ?? null;
}

export const VALUE_TO_LABELS = {
  category: CATEGORY_LABELS,
  kitType: KIT_TYPE_LABELS,
  size: SIZE_LABELS,
  modelFit: MODEL_FIT_LABELS,
  personalFit: PERSONAL_FIT_LABELS,
  authenticity: AUTHENTICITY_LABELS,
  version: VERSION_LABELS,
  condition: CONDITION_LABELS,
  usage: USAGE_LABELS,
  status: STATUS_LABELS,
  photoKind: PHOTO_KIND_LABELS,
  locationType: LOCATION_TYPE_LABELS,
} as const;
