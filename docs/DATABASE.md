# Database KitVault

## 1. Panoramica

- Motore: **SQLite** (bundled con `better-sqlite3`, WAL abilitato).
- File: `/data/database/kitvault.sqlite` (+ `-wal`, `-shm`, `-journal`).
- Segreto API-Football: `/data/secrets/api-football.key`, separato dal DB e dai backup.
- Permessi: directory database `700`; file del database e sidecar WAL/SHM/journal `600`. Il processo usa `umask 077` e applica `chmod` esplicito all'apertura e dopo il ripristino; all'avvio corregge anche i permessi dei file esistenti creati da versioni precedenti (`755`/`644`).
- Versione schema corrente: **2** (`PRAGMA user_version`).
- Migrazioni: array versionato in `backend/src/db/migrations.ts`, applicato in transazione all'avvio.
- Nessun ORM: SQL esplicito con prepared statement parametrizzati.
- `PRAGMA foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL`, `temp_store=MEMORY`.

## 2. Diagramma delle relazioni

```text
countries ─┐
leagues ───┤
teams ─────┤
brands ────┼──< shirts >── locations (parent_id self-reference)
           │      │  │
           │      │  └──< location_history >── locations (from/to snapshot + FK)
           │      ├──< photos
           │      ├──< shirt_tags >── tags
           │      └──< shirt_patches >── patches
           │
users ──< sessions
settings (key/value)
saved_views (query_json)
shirts_fts (FTS5, shirt_id + body)
```

## 3. Tabelle

### `users`

| Colonna                    | Tipo                                | Note                             |
| -------------------------- | ----------------------------------- | -------------------------------- |
| `id`                       | INTEGER PK AUTOINCREMENT            |                                  |
| `username`                 | TEXT NOT NULL UNIQUE COLLATE NOCASE |                                  |
| `password_hash`            | TEXT NOT NULL                       | formato `scrypt$N$r$p$salt$hash` |
| `created_at`, `updated_at` | TEXT ISO 8601                       |                                  |

Account unico amministratore; non esiste registrazione pubblica.

### `sessions`

| Colonna                                    | Tipo                       | Note                                      |
| ------------------------------------------ | -------------------------- | ----------------------------------------- |
| `id`                                       | TEXT PK                    | SHA-256 del token, mai il token in chiaro |
| `user_id`                                  | FK users ON DELETE CASCADE |                                           |
| `csrf_token`                               | TEXT                       | token CSRF della sessione                 |
| `created_at`, `expires_at`, `last_seen_at` | TEXT                       |                                           |
| `ip`, `user_agent`                         | TEXT                       | solo diagnostica                          |

Indici su `user_id`, `expires_at`. Le sessioni scadute vengono eliminate al login e validate a ogni richiesta.

### Lookup

#### `teams`, `countries`, `leagues`, `brands`

| Colonna             | Tipo                                | Note                                   |
| ------------------- | ----------------------------------- | -------------------------------------- |
| `id`                | INTEGER PK AUTOINCREMENT            |                                        |
| `name`              | TEXT NOT NULL UNIQUE COLLATE NOCASE |                                        |
| `created_at`        | TEXT                                |                                        |
| `logo_filename`     | TEXT NULL                           | solo `teams`, file in `uploads/teams/` |
| `external_provider` | TEXT NULL                           | solo `teams`, es. `api_football`       |
| `external_id`       | TEXT NULL                           | solo `teams`, ID stabile API-Football  |

Indice unico parziale su `(external_provider, external_id)` dove entrambi non sono null (migrazione v2). I loghi sono file WebP generati con Sharp (nome casuale, nessun BLOB); l'insieme è incluso in backup/ripristino e la pulizia orfani considera `uploads/teams/`.

I lookup vengono creati al volo durante il salvataggio di una maglietta (autocomplete libero) e riutilizzati tramite confronto case-insensitive. Le squadre possono anche essere create manualmente o importate da API-Football dalla sezione Squadre; i brand di default sono precaricati; gli altri vengono aggiunti quando usati. I campi `shirt.*_id` sono `ON DELETE SET NULL`.

#### `tags` e `patches`

Stessa struttura (`id`, `name` unico case-insensitive, `created_at`). Le relazioni molti-a-molti vivono in `shirt_tags` e `shirt_patches` con PK composta e cascade.

### `locations`

| Colonna                    | Tipo                            | Note                                      |
| -------------------------- | ------------------------------- | ----------------------------------------- |
| `id`                       | INTEGER PK AUTOINCREMENT        |                                           |
| `code`                     | TEXT UNIQUE COLLATE NOCASE      | generato dal nome se assente              |
| `name`                     | TEXT NOT NULL                   |                                           |
| `parent_id`                | FK locations ON DELETE SET NULL | albero auto-referenziante                 |
| `type`                     | TEXT                            | room, wardrobe, shelf, drawer, box, other |
| `description`              | TEXT                            |                                           |
| `photo_filename`           | TEXT                            | file in `uploads/locations/`              |
| `capacity`                 | INTEGER NULL                    | 0..n                                      |
| `sort_order`               | INTEGER                         | ordinamento tra fratelli                  |
| `created_at`, `updated_at` | TEXT                            |                                           |

I cicli sono impediti dal servizio: prima di aggiornare `parent_id` si calcolano i discendenti con una CTE ricorsiva e si rifiuta il reparenting se il nuovo padre è il nodo stesso o un suo discendente. L'eliminazione di un nodo azzera `parent_id` dei figli e `shirts.location_id` delle magliette; non elimina né magliette né figli. Per ogni maglietta viene scritta una riga in `location_history` con nota “Posizione eliminata”.

### `shirts`

Tabella centrale. Colonne principali:

| Gruppo            | Colonne                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Identità          | `id` INTEGER PK AUTOINCREMENT; `code` TEXT GENERATED ALWAYS AS `'KIT-'                                      |     | printf('%04d', id)` VIRTUAL UNIQUE |
| Sportivo          | `team_id`, `category`, `country_id`, `league_id`, `season`, `kit_type`, `brand_id`, `size`, `size_custom`   |
| Personalizzazione | `customized` (0/1/NULL), `player_name`, `shirt_number`, `sponsor`                                           |
| Autenticità       | `authenticity`, `version`, `product_code`, `condition`, `tags_present` (0/1/NULL)                           |
| Vestibilità       | `model_fit`, `personal_fit`, `chest_width_cm`, `length_cm`                                                  |
| Economia          | `purchase_price_cents`, `estimated_value_cents` (NULL = mancante), `purchase_date`, `source`, `usage_level` |
| Organizzazione    | `favorite` (0/1), `status`, `location_id`, `notes`                                                          |
| Audit             | `created_at`, `updated_at`, `deleted_at`                                                                    |

Vincoli: check su valori booleani, importi/misure non negativi, capienze non negative. Enum validati da Zod a livello applicativo (per facilitare evoluzioni senza migrazioni distruttive). Foreign key verso lookup e locations con `ON DELETE SET NULL`.

Indici: `deleted_at`, `updated_at` (parziale su non cancellati), `team_id`, `country_id`, `league_id`, `brand_id`, `season`, `status`, `favorite`, `location_id`, `purchase_date`, `created_at`, `size`, `authenticity`, `kit_type`, `product_code`, `shirt_number`.

#### Codice permanente

`AUTOINCREMENT` impedisce il riuso degli ID anche dopo cancellazioni; la colonna generata produce `KIT-0001` e superiori. Non esiste un contatore separato da mantenere o che possa divergere. Gli import ignorano il codice del file e ricevono un nuovo ID.

#### Cestino

`deleted_at` NULL = attiva; valorizzato = nel cestino. La vista attiva filtra `deleted_at IS NULL`; il cestino mostra il contrario. Le relazioni e i file restano finché non si elimina definitivamente (cascade + rimozione directory `uploads/<id>`).

### `photos`

| Colonna                        | Tipo                        | Note                                                          |
| ------------------------------ | --------------------------- | ------------------------------------------------------------- |
| `id`                           | INTEGER PK AUTOINCREMENT    |                                                               |
| `shirt_id`                     | FK shirts ON DELETE CASCADE |                                                               |
| `filename`                     | TEXT UNIQUE                 | UUID base, senza estensione                                   |
| `original_filename`            | TEXT                        | nome sanificato                                               |
| `mime_type`                    | TEXT                        | display WebP                                                  |
| `width`, `height`              | INTEGER                     | display                                                       |
| `size_bytes`                   | INTEGER                     | display + thumb + eventuale originale                         |
| `kind`                         | TEXT                        | front, back, label, tags, product_code, detail, defect, other |
| `sort_order`                   | INTEGER                     |                                                               |
| `is_primary`                   | 0/1                         | al massimo una principale (gestita dal servizio)              |
| `rotation`                     | INTEGER                     | 0/90/180/270 (incremento)                                     |
| `has_original`, `original_ext` |                             | URL originale ricostruibile                                   |
| `created_at`                   | TEXT                        |                                                               |

Nessun BLOB. File:

```text
uploads/<shirt_id>/<filename>-display.webp
uploads/<shirt_id>/<filename>-thumb.webp
uploads/<shirt_id>/<filename>-original.<ext>   (opzionale)
```

### `location_history`

| Colonna                                        | Tipo                            | Note                                              |
| ---------------------------------------------- | ------------------------------- | ------------------------------------------------- |
| `id`                                           | INTEGER PK AUTOINCREMENT        |                                                   |
| `shirt_id`                                     | FK shirts ON DELETE CASCADE     |                                                   |
| `from_location_id`, `to_location_id`           | FK locations ON DELETE SET NULL |                                                   |
| `from_code`, `from_name`, `to_code`, `to_name` | TEXT                            | snapshot leggibile anche dopo eliminazione        |
| `moved_at`                                     | TEXT                            |                                                   |
| `note`                                         | TEXT                            |                                                   |
| `bulk_id`                                      | TEXT                            | raggruppa uno spostamento multiplo                |
| `source`                                       | TEXT                            | single, bulk, initial, duplicate, location_delete |

Indici su `(shirt_id, moved_at)`, `(to_location_id, moved_at)`, `(from_location_id, moved_at)`.

### `saved_views`

`id`, `name`, `query_json` (JSON della query string), `created_at`, `updated_at`. Il JSON qui è appropriato: rappresenta una query opaca della UI, non un'entità relazionale.

### `settings`

Chiave/valore testuale con `updated_at`. Valori pubblici: `collectionTitle`, `publicBaseUrl`, `keepOriginals`, `maxUploadMb`, `labelPreset`, `schema_version`. La chiave API-Football **non** viene salvata qui: dal 16 dicembre 2026 vive in `/data/secrets/api-football.key` (file `600` in directory `700`, escluso da database, backup, export, `settings.json` e manifest). Le impostazioni pubbliche sono incluse anche nel manifest del backup; `apiFootballConfigured` viene calcolato dalla presenza del file segreto.

All'avvio, se il marcatore interno `apiFootballSecretStore` non è `file-v1` oppure esiste ancora la vecchia riga `apiFootballKey`, KitVault migra la chiave nel file segreto (senza sovrascrivere un file già presente), elimina la riga dal DB e bonifica database, WAL e pagine libere con `VACUUM` + checkpoint; poi imposta il marcatore. In questo modo anche una chiave già rimossa dalla UI in una versione precedente non resta nelle pagine libere dei backup successivi. I backup creati **prima** dell'aggiornamento mantengono invece la vecchia chiave nel proprio `database.sqlite`: vanno trattati come segreti, ruotati ed eliminati. Il file segreto non è cifrato at-rest (stessa esposizione dello stesso UID/root/disco di upload e DB).

### `shirts_fts` (FTS5)

```sql
CREATE VIRTUAL TABLE shirts_fts USING fts5(
  shirt_id UNINDEXED,
  body,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

`body` contiene codice, squadra, nazione, campionato, stagione, brand, tipologia (valore + etichetta), taglia, personalizzazione, giocatore, numero, sponsor, codice prodotto, provenienza, note, vestibilità, autenticità, versione, condizioni, utilizzo, tag e patch.

La sincronizzazione è applicativa (`syncShirtFts`, `rebuildFts`) per includere i join e i lookup. All'avvio, se `COUNT(shirts) != COUNT(shirts_fts)`, l'indice viene ricostruito. Query sanificata in token con prefisso (`"nap"* AND "10"*`). Se l'input non produce token utili, il servizio usa un fallback LIKE su codice/note.

## 4. Migrazioni

- `migrations` è un array `{version, name, sql}`.
- `migrate(db)` legge `PRAGMA user_version`; se è maggiore della versione supportata, rifiuta l'avvio.
- Ogni migrazione gira in una transazione con aggiornamento di `user_version`.
- Le migrazioni future devono essere **additive** per quanto possibile e testate con backup reali.
- Migrazione v2 (`team_logos_and_external_refs`): aggiunge a `teams` le colonne `logo_filename`, `external_provider`, `external_id` e l'indice unico parziale esterno; i database v1 esistenti vengono aggiornati senza perdere squadre o schede.
- Il manifest del backup espone la versione schema; il ripristino rifiuta schemi più nuovi di quelli supportati.

## 5. Backup e consistenza

- `db.backup(path)` crea uno snapshot consistente anche con WAL attivo, senza bloccare l'app.
- Il backup ZIP include il file SQLite, `manifest.json`, `settings.json` e la directory `uploads` (fotografie, foto posizioni e loghi squadre in `uploads/teams/`).
- La chiave API-Football in `/data/secrets/api-football.key` è **esclusa** dal backup e da ogni export; lo snapshot SQLite non la contiene più. `manifest.json` e `settings.json` riportano solo il booleano `apiFootballConfigured`. I backup storici creati prima del 16 dicembre 2026 possono contenere la vecchia chiave nel `database.sqlite`: non vengono riscritti automaticamente e vanno eliminati/ruotati.
- Il ripristino:
  1. estrae e valida in una directory temporanea;
  2. verifica header SQLite, presenza di `shirts`/`users`, `user_version <= SCHEMA_VERSION`;
  3. crea un backup preventivo;
  4. chiude il database;
  5. sposta uploads e DB correnti in directory `*-pre-restore-*`;
  6. copia il nuovo DB e gli uploads;
  7. richiede il riavvio del processo (Docker riavvia il container).
- Il ripristino non tocca `/data/secrets/`: la chiave configurata sul server resta quella corrente. Se si ripristina un backup storico con la vecchia chiave nel DB e non esiste un file segreto, l'avvio la migra nel file e bonifica il DB; se il file esiste già, prevale quello corrente.
- I file `-wal` e `-shm` non vengono inclusi nello ZIP: lo snapshot API produce già un DB consistente.
- Permessi di backup e ripristino: `backups/` e `tmp/` sono `700`; backup ZIP, snapshot SQLite temporaneo, archivio caricato per il restore e file estratti sono `600`; le directory di estrazione e le copie `*-pre-restore-*` sono `700` con file `600`. Il nuovo database copiato in `database/kitvault.sqlite` è `600` e i sidecar creati alla riapertura restano `600` grazie a `umask 077` e `chmod` esplicito. Anche `secrets/` è `700` con file `600`. I backup esportati fuori dal server vanno protetti separatamente (contengono comunque fotografie e dati personali).

## 6. Importazioni e transazioni

- L'import CSV/JSON viene validato riga per riga prima della scrittura.
- Le righe valide vengono inserite in un'unica transazione; gli errori non bloccano le altre righe valide e vengono riportati.
- Lookup e tag vengono creati in modo idempotente (`COLLATE NOCASE`, unique).
- Le posizioni da CSV devono esistere; un JSON può contenerle e vengono create in ordine di parentela.
- Le firme dei duplicati (codice prodotto o squadra+stagione+giocatore+numero) vengono calcolate in memoria per evitare N query per riga.

## 7. Integrità e manutenzione

- Foreign key attive a ogni connessione.
- `DELETE` definitivo: cascade su photos/tags/patches/history; rimozione della directory uploads.
- Manutenzione UI: `VACUUM`, `PRAGMA optimize`, rebuild FTS, pulizia file orfani.
- Non eliminare manualmente il DB durante l'uso; usare il backup integrato.
- Per ispezioni manuali è possibile usare `sqlite3 /data/database/kitvault.sqlite`, ma l'app dovrebbe essere ferma o in sola lettura. I file sono `600` e le directory `700`: esegui l'ispezione con lo stesso UID/GID del container (ad esempio `docker exec`) oppure dopo aver fermato il container e con i permessi del proprietario.

## 8. Dimensionamento

- 5.000 schede: pochi MB di database, indice FTS trascurabile.
- Le fotografie dominano lo spazio: 3 foto medie per maglietta (150–400 KB ciascuna) ≈ 2–4 GB per 5.000 schede; gli originali possono moltiplicare lo spazio.
- La capienza è configurata per posizione; le percentuali non sono vincoli rigidi.
