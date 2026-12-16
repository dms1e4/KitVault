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
  SortField,
  UsageLevel,
  Version,
} from './constants.js';

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PhotoDto {
  id: number;
  kind: PhotoKind;
  isPrimary: boolean;
  sortOrder: number;
  rotation: number;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  originalFilename: string | null;
  hasOriginal: boolean;
  createdAt: string;
  thumbUrl: string;
  displayUrl: string;
  originalUrl: string | null;
}

export interface LocationRef {
  id: number;
  code: string;
  name: string;
  path: string;
}

export interface ShirtSummary {
  id: number;
  code: string;
  team: string | null;
  teamId: number | null;
  category: Category | null;
  country: string | null;
  league: string | null;
  season: string | null;
  kitType: KitType | null;
  brand: string | null;
  size: Size | null;
  sizeCustom: string | null;
  playerName: string | null;
  number: string | null;
  authenticity: Authenticity | null;
  version: Version | null;
  status: ShirtStatus;
  favorite: boolean;
  location: LocationRef | null;
  primaryPhoto: PhotoDto | null;
  photoCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  purchasePriceCents: number | null;
  estimatedValueCents: number | null;
  tags: string[];
}

export interface ShirtDetail extends ShirtSummary {
  modelFit: ModelFit | null;
  personalFit: PersonalFit | null;
  chestWidthCm: number | null;
  lengthCm: number | null;
  customized: boolean | null;
  sponsor: string | null;
  patches: string[];
  productCode: string | null;
  condition: Condition | null;
  tagsPresent: boolean | null;
  purchaseDate: string | null;
  source: string | null;
  usage: UsageLevel | null;
  notes: string | null;
  photos: PhotoDto[];
}

export interface DuplicateWarning {
  shirt: ShirtSummary;
  reasons: string[];
}

export interface LocationDto {
  id: number;
  name: string;
  code: string;
  parentId: number | null;
  type: LocationType;
  description: string | null;
  capacity: number | null;
  sortOrder: number;
  photoUrl: string | null;
  shirtCount: number;
  directShirtCount: number;
  occupancy: number | null;
  path: string;
  depth: number;
  createdAt: string;
  updatedAt: string;
  children: LocationDto[];
}

export interface LocationHistoryDto {
  id: number;
  shirtId: number;
  shirtCode: string;
  shirtLabel: string;
  fromLocationId: number | null;
  toLocationId: number | null;
  fromLabel: string | null;
  toLabel: string | null;
  movedAt: string;
  note: string | null;
  bulkId: string | null;
}

export interface TagDto {
  id: number;
  name: string;
  shirtCount: number;
}

export interface LookupDto {
  id: number;
  name: string;
  shirtCount?: number;
}

export interface SavedViewDto {
  id: number;
  name: string;
  query: string;
  createdAt: string;
}

export interface ShirtOptions {
  teams: LookupDto[];
  countries: LookupDto[];
  leagues: LookupDto[];
  brands: LookupDto[];
  tags: TagDto[];
  patches: LookupDto[];
  seasons: string[];
  purchaseYears: number[];
}

export interface DashboardStats {
  totalShirts: number;
  totalTeams: number;
  totalNationalTeams: number;
  totalCountries: number;
  original: number;
  unofficialReplicas: number;
  toVerify: number;
  neverWorn: number;
  favorites: number;
  forSale: number;
  toGift: number;
  sold: number;
  gifted: number;
  totalSpendCents: number;
  spendKnownCount: number;
  totalEstimatedValueCents: number;
  valueKnownCount: number;
  withoutPhotos: number;
  withoutLocation: number;
  withTags: number;
  addedThisMonth: number;
  recent: ShirtSummary[];
  trashCount: number;
  locationCount: number;
  taggedShirts: number;
}

export interface StatValue {
  label: string;
  value: number;
  extra?: string;
}

export interface GrowthPoint {
  month: string;
  count: number;
  cumulative: number;
  spendCents: number;
}

export interface OccupancyItem {
  id: number;
  code: string;
  name: string;
  type: LocationType;
  depth: number;
  shirtCount: number;
  capacity: number | null;
  occupancy: number | null;
}

export interface StatsResponse {
  total: number;
  dimension: string;
  values: StatValue[];
  growth: GrowthPoint[];
  occupancy: OccupancyItem[];
  spendByYear: { year: number; spendCents: number; count: number }[];
}

export interface AuthUser {
  id: number;
  username: string;
  createdAt: string;
}

export interface AuthMeResponse {
  user: AuthUser;
  csrfToken: string;
  setupComplete: boolean;
  version: string;
  schemaVersion: number;
}

export interface SetupStatus {
  setupComplete: boolean;
  requiresSetupToken: boolean;
  version: string;
}

export interface ImportRowError {
  row: number;
  message: string;
  data?: Record<string, string>;
}

export interface ImportPreview {
  format: 'csv' | 'json';
  headers?: string[];
  totalRows: number;
  validRows: number;
  errors: ImportRowError[];
  duplicates: { row: number; code?: string; label: string }[];
  sample: Record<string, unknown>[];
  rows: Record<string, unknown>[];
}

export interface ImportResult {
  created: number;
  skipped: number;
  errors: ImportRowError[];
  duplicateWarnings: number;
}

export interface BackupInfo {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SearchSuggestion {
  type: 'shirt' | 'team' | 'tag' | 'location';
  label: string;
  sublabel?: string;
  href: string;
}

export interface BulkResult {
  updated: number;
  skipped: number;
}

export interface QrTarget {
  type: 'shirt' | 'location';
  id: number;
  code: string;
  name: string;
  subtitle: string | null;
  url: string;
}

export interface AppSettings {
  publicBaseUrl: string | null;
  keepOriginals: boolean;
  maxUploadMb: number;
  labelPreset: '2x4' | '3x8' | '2x6' | '4x10';
  collectionTitle: string;
  apiFootballConfigured: boolean;
}

export type ExternalTeamProvider = 'api_football';

export interface TeamDto {
  id: number;
  name: string;
  logoUrl: string | null;
  shirtCount: number;
  favorites: number;
  national: number;
  firstSeason: string | null;
  lastSeason: string | null;
  lastUpdated: string | null;
  externalProvider: ExternalTeamProvider | null;
  externalId: string | null;
}

export interface FootballTeamCandidate {
  externalId: string;
  name: string;
  country: string | null;
  code: string | null;
  national: boolean;
  logoAvailable: boolean;
  existingTeamId: number | null;
  existingTeamName: string | null;
  linked: boolean;
}

export interface FootballLeagueCandidate {
  externalId: string;
  name: string;
  country: string | null;
  seasons: number[];
}

export interface FootballImportResult {
  imported: number;
  updated: number;
  skipped: number;
  warnings: { name: string; message: string }[];
}

export interface ApiFootballStatus {
  configured: true;
  plan: string | null;
  requestsCurrent: number | null;
  requestsLimitDay: number | null;
  subscriptionEnd: string | null;
}

export interface ShirtListMetadata {
  sort: SortField;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
}
