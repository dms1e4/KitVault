export const APP_NAME = 'KitVault';
export const APP_VERSION = '1.0.0';
export const SCHEMA_VERSION = 2;

export const CATEGORIES = ['club', 'national', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const KIT_TYPES = ['home', 'away', 'third', 'fourth', 'goalkeeper', 'training', 'special', 'other'] as const;
export type KitType = (typeof KIT_TYPES)[number];

export const DEFAULT_BRANDS = ['Nike', 'Adidas', 'Puma', 'EA7', 'Kappa', 'Macron', 'Umbro', 'Altro'] as const;

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'custom'] as const;
export type Size = (typeof SIZES)[number];

export const MODEL_FITS = ['slim', 'regular', 'oversize', 'unknown'] as const;
export type ModelFit = (typeof MODEL_FITS)[number];

export const PERSONAL_FITS = ['tight', 'correct', 'loose', 'untried'] as const;
export type PersonalFit = (typeof PERSONAL_FITS)[number];

export const AUTHENTICITIES = ['original', 'unofficial_replica', 'to_verify'] as const;
export type Authenticity = (typeof AUTHENTICITIES)[number];

export const VERSIONS = ['stadium_fan', 'authentic_player', 'match_issue', 'match_worn', 'retro', 'unknown'] as const;
export type Version = (typeof VERSIONS)[number];

export const CONDITIONS = ['new_with_tags', 'new_without_tags', 'excellent', 'good', 'fair', 'damaged'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const USAGE_LEVELS = ['never', 'occasional', 'frequent'] as const;
export type UsageLevel = (typeof USAGE_LEVELS)[number];

export const STATUSES = ['in_collection', 'for_sale', 'to_gift', 'sold', 'gifted'] as const;
export type ShirtStatus = (typeof STATUSES)[number];

export const ARCHIVED_STATUSES: readonly ShirtStatus[] = ['sold', 'gifted'];

export const PHOTO_KINDS = ['front', 'back', 'label', 'tags', 'product_code', 'detail', 'defect', 'other'] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const LOCATION_TYPES = ['room', 'wardrobe', 'shelf', 'drawer', 'box', 'other'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const SORT_FIELDS = [
  'code',
  'team',
  'season',
  'purchase_date',
  'created_at',
  'purchase_price',
  'estimated_value',
  'updated_at',
] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const STAT_DIMENSIONS = [
  'team',
  'league',
  'country',
  'brand',
  'season',
  'size',
  'personal_fit',
  'authenticity',
  'kit_type',
  'status',
  'category',
  'version',
  'condition',
  'usage',
  'model_fit',
] as const;
export type StatDimension = (typeof STAT_DIMENSIONS)[number];

export const DEFAULT_PATCHES = [
  'Serie A',
  'Champions League',
  'Europa League',
  'Conference League',
  'Coppa Italia',
  'Supercoppa Italiana',
  'Coppa del Mondo',
  'Europei',
  'Copa América',
  'Mondiale per Club',
  'Scudetto',
  'Patch sponsor',
] as const;

export const PHOTO_FILE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'] as const;

export const MAX_PHOTOS_PER_SHIRT = 20;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const PAGE_SIZES = [24, 48, 96] as const;
