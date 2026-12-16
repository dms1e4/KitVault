export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial',
    sql: `
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE countries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE leagues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  parent_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'other',
  description TEXT,
  photo_filename TEXT,
  capacity INTEGER CHECK (capacity IS NULL OR capacity >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_locations_parent ON locations(parent_id);
CREATE INDEX idx_locations_sort ON locations(sort_order, name);

CREATE TABLE shirts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT GENERATED ALWAYS AS ('KIT-' || printf('%04d', id)) VIRTUAL UNIQUE,
  team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  category TEXT,
  country_id INTEGER REFERENCES countries(id) ON DELETE SET NULL,
  league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
  season TEXT,
  kit_type TEXT,
  brand_id INTEGER REFERENCES brands(id) ON DELETE SET NULL,
  size TEXT,
  size_custom TEXT,
  model_fit TEXT,
  personal_fit TEXT,
  chest_width_cm REAL CHECK (chest_width_cm IS NULL OR chest_width_cm >= 0),
  length_cm REAL CHECK (length_cm IS NULL OR length_cm >= 0),
  customized INTEGER CHECK (customized IS NULL OR customized IN (0,1)),
  player_name TEXT,
  shirt_number TEXT,
  sponsor TEXT,
  authenticity TEXT,
  version TEXT,
  product_code TEXT,
  condition TEXT,
  tags_present INTEGER CHECK (tags_present IS NULL OR tags_present IN (0,1)),
  purchase_price_cents INTEGER CHECK (purchase_price_cents IS NULL OR purchase_price_cents >= 0),
  estimated_value_cents INTEGER CHECK (estimated_value_cents IS NULL OR estimated_value_cents >= 0),
  purchase_date TEXT,
  source TEXT,
  usage_level TEXT,
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1)),
  status TEXT NOT NULL DEFAULT 'in_collection',
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_shirts_deleted ON shirts(deleted_at);
CREATE INDEX idx_shirts_active_updated ON shirts(updated_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_shirts_team ON shirts(team_id);
CREATE INDEX idx_shirts_country ON shirts(country_id);
CREATE INDEX idx_shirts_league ON shirts(league_id);
CREATE INDEX idx_shirts_brand ON shirts(brand_id);
CREATE INDEX idx_shirts_season ON shirts(season);
CREATE INDEX idx_shirts_status ON shirts(status);
CREATE INDEX idx_shirts_favorite ON shirts(favorite);
CREATE INDEX idx_shirts_location ON shirts(location_id);
CREATE INDEX idx_shirts_purchase_date ON shirts(purchase_date);
CREATE INDEX idx_shirts_created ON shirts(created_at);
CREATE INDEX idx_shirts_size ON shirts(size);
CREATE INDEX idx_shirts_authenticity ON shirts(authenticity);
CREATE INDEX idx_shirts_kit_type ON shirts(kit_type);
CREATE INDEX idx_shirts_product_code ON shirts(product_code);
CREATE INDEX idx_shirts_number ON shirts(shirt_number);

CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shirt_id INTEGER NOT NULL REFERENCES shirts(id) ON DELETE CASCADE,
  filename TEXT NOT NULL UNIQUE,
  original_filename TEXT,
  mime_type TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'other',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1)),
  rotation INTEGER NOT NULL DEFAULT 0,
  has_original INTEGER NOT NULL DEFAULT 0 CHECK (has_original IN (0,1)),
  original_ext TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_photos_shirt ON photos(shirt_id, sort_order);
CREATE INDEX idx_photos_primary ON photos(shirt_id, is_primary);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE shirt_tags (
  shirt_id INTEGER NOT NULL REFERENCES shirts(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (shirt_id, tag_id)
);
CREATE INDEX idx_shirt_tags_tag ON shirt_tags(tag_id);

CREATE TABLE patches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE shirt_patches (
  shirt_id INTEGER NOT NULL REFERENCES shirts(id) ON DELETE CASCADE,
  patch_id INTEGER NOT NULL REFERENCES patches(id) ON DELETE CASCADE,
  PRIMARY KEY (shirt_id, patch_id)
);
CREATE INDEX idx_shirt_patches_patch ON shirt_patches(patch_id);

CREATE TABLE location_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shirt_id INTEGER NOT NULL REFERENCES shirts(id) ON DELETE CASCADE,
  from_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  to_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  from_code TEXT,
  from_name TEXT,
  to_code TEXT,
  to_name TEXT,
  moved_at TEXT NOT NULL,
  note TEXT,
  bulk_id TEXT,
  source TEXT NOT NULL DEFAULT 'single'
);
CREATE INDEX idx_location_history_shirt ON location_history(shirt_id, moved_at);
CREATE INDEX idx_location_history_to ON location_history(to_location_id, moved_at);
CREATE INDEX idx_location_history_from ON location_history(from_location_id, moved_at);

CREATE TABLE saved_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  query_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE VIRTUAL TABLE shirts_fts USING fts5(
  shirt_id UNINDEXED,
  body,
  tokenize = 'unicode61 remove_diacritics 2'
);
`,
  },
  {
    version: 2,
    name: 'team_logos_and_external_refs',
    sql: `
ALTER TABLE teams ADD COLUMN logo_filename TEXT;
ALTER TABLE teams ADD COLUMN external_provider TEXT;
ALTER TABLE teams ADD COLUMN external_id TEXT;
CREATE UNIQUE INDEX idx_teams_external ON teams(external_provider, external_id)
  WHERE external_provider IS NOT NULL AND external_id IS NOT NULL;
`,
  },
];
