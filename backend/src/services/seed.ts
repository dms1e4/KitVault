import type { Db } from '../db/index.js';
import { rebuildFts } from '../db/fts.js';
import { nowIso } from '../lib/utils.js';

const TEAMS: { name: string; category: 'club' | 'national'; country: string; league: string }[] = [
  { name: 'Napoli', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Inter', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Milan', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Juventus', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Roma', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Lazio', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Fiorentina', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Atalanta', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Torino', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Sampdoria', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Parma', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Genoa', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Bologna', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Cagliari', category: 'club', country: 'Italia', league: 'Serie A' },
  { name: 'Manchester United', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Liverpool', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Arsenal', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Chelsea', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Manchester City', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Tottenham', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Newcastle', category: 'club', country: 'Inghilterra', league: 'Premier League' },
  { name: 'Real Madrid', category: 'club', country: 'Spagna', league: 'La Liga' },
  { name: 'Barcellona', category: 'club', country: 'Spagna', league: 'La Liga' },
  { name: 'Atletico Madrid', category: 'club', country: 'Spagna', league: 'La Liga' },
  { name: 'Siviglia', category: 'club', country: 'Spagna', league: 'La Liga' },
  { name: 'Valencia', category: 'club', country: 'Spagna', league: 'La Liga' },
  { name: 'Bayern Monaco', category: 'club', country: 'Germania', league: 'Bundesliga' },
  { name: 'Borussia Dortmund', category: 'club', country: 'Germania', league: 'Bundesliga' },
  { name: 'Bayer Leverkusen', category: 'club', country: 'Germania', league: 'Bundesliga' },
  { name: 'PSG', category: 'club', country: 'Francia', league: 'Ligue 1' },
  { name: 'Marsiglia', category: 'club', country: 'Francia', league: 'Ligue 1' },
  { name: 'Lione', category: 'club', country: 'Francia', league: 'Ligue 1' },
  { name: 'Boca Juniors', category: 'club', country: 'Argentina', league: 'Primera División' },
  { name: 'River Plate', category: 'club', country: 'Argentina', league: 'Primera División' },
  { name: 'Flamengo', category: 'club', country: 'Brasile', league: 'Brasileirão' },
  { name: 'Palmeiras', category: 'club', country: 'Brasile', league: 'Brasileirão' },
  { name: 'Corinthians', category: 'club', country: 'Brasile', league: 'Brasileirão' },
  { name: 'Italia', category: 'national', country: 'Italia', league: 'Nazionali' },
  { name: 'Francia', category: 'national', country: 'Francia', league: 'Nazionali' },
  { name: 'Germania', category: 'national', country: 'Germania', league: 'Nazionali' },
  { name: 'Spagna', category: 'national', country: 'Spagna', league: 'Nazionali' },
  { name: 'Inghilterra', category: 'national', country: 'Inghilterra', league: 'Nazionali' },
  { name: 'Brasile', category: 'national', country: 'Brasile', league: 'Nazionali' },
  { name: 'Argentina', category: 'national', country: 'Argentina', league: 'Nazionali' },
  { name: 'Portogallo', category: 'national', country: 'Portogallo', league: 'Nazionali' },
  { name: 'Paesi Bassi', category: 'national', country: 'Paesi Bassi', league: 'Nazionali' },
  { name: 'Belgio', category: 'national', country: 'Belgio', league: 'Nazionali' },
  { name: 'Croazia', category: 'national', country: 'Croazia', league: 'Nazionali' },
  { name: 'Giappone', category: 'national', country: 'Giappone', league: 'Nazionali' },
  { name: 'Messico', category: 'national', country: 'Messico', league: 'Nazionali' },
  { name: 'USA', category: 'national', country: 'Stati Uniti', league: 'Nazionali' },
  { name: 'Nigeria', category: 'national', country: 'Nigeria', league: 'Nazionali' },
  { name: 'Senegal', category: 'national', country: 'Senegal', league: 'Nazionali' },
];

const BRANDS = [
  'Nike',
  'Adidas',
  'Puma',
  'EA7',
  'Kappa',
  'Macron',
  'Umbro',
  'Castore',
  'New Balance',
  'Hummel',
  'Joma',
  'Erreà',
];
const KIT_TYPES = ['home', 'home', 'home', 'away', 'away', 'third', 'goalkeeper', 'training', 'special'];
const SIZES = ['XS', 'S', 'M', 'M', 'L', 'L', 'L', 'XL', 'XL', 'XXL', 'XXXL'];
const MODEL_FITS = ['slim', 'regular', 'regular', 'oversize', 'unknown'];
const PERSONAL_FITS = ['tight', 'correct', 'correct', 'loose', 'untried'];
const AUTHENTICITIES = [
  'original',
  'original',
  'original',
  'original',
  'original',
  'original',
  'original',
  'unofficial_replica',
  'to_verify',
];
const VERSIONS = [
  'stadium_fan',
  'stadium_fan',
  'stadium_fan',
  'authentic_player',
  'match_issue',
  'match_worn',
  'retro',
  'unknown',
];
const CONDITIONS = ['new_with_tags', 'new_without_tags', 'excellent', 'excellent', 'good', 'good', 'fair', 'damaged'];
const USAGE = ['never', 'never', 'occasional', 'occasional', 'frequent'];
const STATUSES = [
  'in_collection',
  'in_collection',
  'in_collection',
  'in_collection',
  'in_collection',
  'in_collection',
  'for_sale',
  'to_gift',
  'sold',
  'gifted',
];
const SOURCES = [
  'Negozio ufficiale',
  'Sito del club',
  'Vinted',
  'eBay',
  'Mercatino',
  'Regalo',
  'Asta online',
  'Negozio vintage',
];
const PLAYERS = [
  'Maradona',
  'Baggio',
  'Totti',
  'Del Piero',
  'Pirlo',
  'Maldini',
  'Zanetti',
  'Batistuta',
  'Ronaldo',
  'Messi',
  'Cristiano Ronaldo',
  'Zidane',
  'Iniesta',
  'Xavi',
  'Henry',
  'Beckham',
  'Gerrard',
  'Lampard',
  'Drogba',
  "Eto'o",
  'Kaká',
  'Ronaldinho',
  'Rivaldo',
  'Romário',
  'Bebeto',
  'Cannavaro',
  'Nesta',
  'Buffon',
  'Ibrahimović',
  'Kane',
  'Salah',
  'De Bruyne',
  'Modrić',
  'Lewandowski',
  'Neymar',
  'Mbappé',
  'Haaland',
  'Bellingham',
  'Yamal',
  'Nedvěd',
];
const TAGS = [
  'Vintage',
  'Serie A',
  'Champions League',
  'Cult',
  'Prima maglia',
  'Regalo',
  'Affare',
  'Da restaurare',
  'Match worn',
  'Edizione limitata',
  'Nazionale',
  'Derby',
];
const PATCHES = [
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
];
const NOTES = [
  'Acquistata al mercatino di Porta Portese.',
  'Piccola macchia sul colletto, visibile in foto.',
  'Maglia indossata in una finale indimenticabile.',
  'Taglio vintage, tessuto molto leggero.',
  'Regalo di compleanno, mai indossata.',
  "Stampato il nome dopo l'acquisto.",
  '',
  '',
  '',
  '',
];

function mulberry32(seed: number) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedOptions {
  count: number;
  withPhotos?: number;
  seed?: number;
}

export interface SeedResult {
  count: number;
  teams: number;
  locations: number;
  durationMs: number;
}

export function seedCollection(db: Db, options: SeedOptions): SeedResult {
  const count = Math.max(1, Math.floor(options.count));
  const random = mulberry32(options.seed ?? 42);
  const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)] as T;
  const chance = (probability: number) => random() < probability;
  const start = Date.now();
  const now = nowIso();

  const tx = db.transaction(() => {
    const ensure = (table: 'teams' | 'countries' | 'leagues' | 'brands', name: string): number => {
      const existing = db.prepare(`SELECT id FROM ${table} WHERE name = ? COLLATE NOCASE`).get(name) as
        { id: number } | undefined;
      if (existing) return existing.id;
      return Number(db.prepare(`INSERT INTO ${table} (name, created_at) VALUES (?, ?)`).run(name, now).lastInsertRowid);
    };

    const teamIds = new Map<string, number>();
    const countryIds = new Map<string, number>();
    const leagueIds = new Map<string, number>();
    for (const team of TEAMS) {
      countryIds.set(team.country, ensure('countries', team.country));
      leagueIds.set(team.league, ensure('leagues', team.league));
      teamIds.set(team.name, ensure('teams', team.name));
    }
    for (const brand of BRANDS) ensure('brands', brand);
    const patchIds = new Map<string, number>();
    for (const patch of PATCHES) {
      const existing = db.prepare('SELECT id FROM patches WHERE name = ? COLLATE NOCASE').get(patch) as
        { id: number } | undefined;
      patchIds.set(
        patch,
        existing?.id ??
          Number(db.prepare('INSERT INTO patches (name, created_at) VALUES (?, ?)').run(patch, now).lastInsertRowid),
      );
    }
    const tagIds = new Map<string, number>();
    for (const tag of TAGS) {
      const existing = db.prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE').get(tag) as
        { id: number } | undefined;
      tagIds.set(
        tag,
        existing?.id ??
          Number(db.prepare('INSERT INTO tags (name, created_at) VALUES (?, ?)').run(tag, now).lastInsertRowid),
      );
    }

    let locationIds: number[] = (db.prepare('SELECT id FROM locations').all() as { id: number }[]).map((row) => row.id);
    if (locationIds.length === 0) {
      const camera = Number(
        db
          .prepare(
            `INSERT INTO locations (code, name, parent_id, type, description, capacity, sort_order, created_at, updated_at) VALUES (?, ?, NULL, 'room', ?, NULL, 0, ?, ?)`,
          )
          .run('CAMERA', 'Camera', 'La stanza principale della collezione.', now, now).lastInsertRowid,
      );
      const wardrobe = Number(
        db
          .prepare(
            `INSERT INTO locations (code, name, parent_id, type, description, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'wardrobe', ?, NULL, 0, ?, ?)`,
          )
          .run('ARMADIO-MAGLIETTE', 'Armadio magliette', camera, 'Armadio principale con ante scorrevoli.', now, now)
          .lastInsertRowid,
      );
      const drawers = Number(
        db
          .prepare(
            `INSERT INTO locations (code, name, parent_id, type, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'wardrobe', NULL, 1, ?, ?)`,
          )
          .run('CASSETTIERA', 'Cassettiera', camera, now, now).lastInsertRowid,
      );
      const cubes = Number(
        db
          .prepare(
            `INSERT INTO locations (code, name, parent_id, type, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'wardrobe', NULL, 2, ?, ?)`,
          )
          .run('MOBILE-CUBI', 'Mobile a cubi', camera, now, now).lastInsertRowid,
      );
      const children: number[] = [];
      for (let index = 1; index <= 3; index += 1) {
        children.push(
          Number(
            db
              .prepare(
                `INSERT INTO locations (code, name, parent_id, type, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'shelf', ?, ?, ?, ?)`,
              )
              .run(`RIPIANO-0${index}`, `Ripiano 0${index}`, wardrobe, 38 + index, index, now, now).lastInsertRowid,
          ),
        );
      }
      for (let index = 1; index <= 4; index += 1) {
        children.push(
          Number(
            db
              .prepare(
                `INSERT INTO locations (code, name, parent_id, type, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'drawer', ?, ?, ?, ?)`,
              )
              .run(`CASSETTO-0${index}`, `Cassetto 0${index}`, drawers, 18, index, now, now).lastInsertRowid,
          ),
        );
      }
      for (let index = 1; index <= 6; index += 1) {
        children.push(
          Number(
            db
              .prepare(
                `INSERT INTO locations (code, name, parent_id, type, capacity, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'box', ?, ?, ?, ?)`,
              )
              .run(`CUBO-C0${index}`, `Contenitore C0${index}`, cubes, 12, index, now, now).lastInsertRowid,
          ),
        );
      }
      locationIds = [wardrobe, drawers, cubes, ...children];
    }

    const insertShirt = db.prepare(`
      INSERT INTO shirts (
        team_id, category, country_id, league_id, season, kit_type, brand_id, size, size_custom,
        model_fit, personal_fit, chest_width_cm, length_cm, customized, player_name, shirt_number,
        sponsor, authenticity, version, product_code, condition, tags_present, purchase_price_cents,
        estimated_value_cents, purchase_date, source, usage_level, favorite, status, location_id, notes,
        created_at, updated_at
      ) VALUES (${new Array(33).fill('?').join(', ')})
    `);
    const insertTag = db.prepare('INSERT OR IGNORE INTO shirt_tags (shirt_id, tag_id) VALUES (?, ?)');
    const insertPatch = db.prepare('INSERT OR IGNORE INTO shirt_patches (shirt_id, patch_id) VALUES (?, ?)');

    const startYear = 1990;
    const currentYear = 2025;
    for (let index = 0; index < count; index += 1) {
      const team = pick(TEAMS);
      const year = startYear + Math.floor(random() * (currentYear - startYear + 1));
      const season =
        team.category === 'national' && chance(0.15) ? String(year) : `${year}/${String(year + 1).slice(-2)}`;
      const brand =
        (db.prepare('SELECT id FROM brands WHERE name = ?').get(pick(BRANDS)) as { id: number } | undefined)?.id ??
        null;
      const customized = chance(0.68);
      const playerName = customized ? pick(PLAYERS) : null;
      const shirtNumber = customized ? String(1 + Math.floor(random() * 30)) : null;
      const hasPrice = chance(0.72);
      const price = hasPrice ? Math.round(random() < 0.1 ? 0 : 500 + random() * 14500) : null;
      const hasValue = chance(0.58);
      const value = hasValue ? Math.round((price ?? 3000) * (0.8 + random() * 0.9)) : null;
      const purchaseYear = Math.min(year + Math.floor(random() * 4), 2025);
      const purchaseMonth = 1 + Math.floor(random() * 12);
      const purchaseDay = 1 + Math.floor(random() * 27);
      const createdAt = new Date(Date.now() - Math.floor(random() * 7 * 365 * 24 * 60 * 60 * 1000)).toISOString();
      const status = pick(STATUSES);
      const result = insertShirt.run(
        teamIds.get(team.name),
        team.category,
        countryIds.get(team.country),
        leagueIds.get(team.league),
        season,
        pick(KIT_TYPES),
        brand,
        pick(SIZES),
        null,
        pick(MODEL_FITS),
        pick(PERSONAL_FITS),
        chance(0.3) ? 48 + Math.round(random() * 16) : null,
        chance(0.3) ? 66 + Math.round(random() * 12) : null,
        customized ? 1 : 0,
        playerName,
        shirtNumber,
        chance(0.2) ? pick(['Pirelli', 'Jeep', 'Emirates', 'Fly Emirates', 'TeamViewer', 'Spotify', 'Rakuten']) : null,
        pick(AUTHENTICITIES),
        pick(VERSIONS),
        chance(0.35) ? String(100000 + Math.floor(random() * 899999)) : null,
        pick(CONDITIONS),
        chance(0.25) ? (chance(0.5) ? 1 : 0) : null,
        price,
        value,
        chance(0.75)
          ? `${purchaseYear}-${String(purchaseMonth).padStart(2, '0')}-${String(purchaseDay).padStart(2, '0')}`
          : null,
        chance(0.75) ? pick(SOURCES) : null,
        pick(USAGE),
        chance(0.15) ? 1 : 0,
        status,
        chance(0.88) ? pick(locationIds) : null,
        pick(NOTES),
        createdAt,
        createdAt,
      );
      const shirtId = Number(result.lastInsertRowid);
      if (chance(0.55)) {
        const tags = [...new Set([pick(TAGS), ...(chance(0.35) ? [pick(TAGS)] : [])])];
        for (const tag of tags) insertTag.run(shirtId, tagIds.get(tag));
      }
      if (chance(0.4)) insertPatch.run(shirtId, patchIds.get(pick(PATCHES)));
    }
  });
  tx();
  rebuildFts(db);
  return {
    count,
    teams: (db.prepare('SELECT COUNT(*) AS n FROM teams').get() as { n: number }).n,
    locations: (db.prepare('SELECT COUNT(*) AS n FROM locations').get() as { n: number }).n,
    durationMs: Date.now() - start,
  };
}
