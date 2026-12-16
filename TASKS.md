# KitVault — Piano di lavoro e stato

> Aggiornato il 28 novembre 2026. **Tutte le fasi della v1.0 sono completate.**
> Questo file permette a una sessione successiva di riprendere senza ricostruire il contesto.

## Fase 0 — Analisi e impalcatura — COMPLETATA

- [x] Analisi repository (inizialmente vuoto)
- [x] Monorepo npm workspaces: `shared`, `backend`, `frontend`, `tests`
- [x] Unico `package-lock.json`, TypeScript strict, ESM
- [x] ESLint 10 flat config, Prettier, Vitest, Playwright
- [x] Struttura repository e `.gitignore`/`.dockerignore`

## Fase 1 — Database e migrazioni — COMPLETATA

- [x] Schema SQLite normalizzato (shirts, lookup, photos, locations, location_history, tags, shirt_tags, shirt_patches, saved_views, users, sessions, settings)
- [x] Migrazione v1 versionata con `PRAGMA user_version`, transazionale
- [x] WAL, foreign key, indici mirati, CHECK constraints
- [x] ID permanenti via AUTOINCREMENT + colonna generata `KIT-%04d`
- [x] FTS5 con sincronizzazione applicativa e rebuild automatico
- [x] Soft delete per il cestino, snapshot dello storico posizioni
- [x] Cicli gerarchici bloccati con CTE ricorsiva nel servizio

## Fase 2 — Backend — COMPLETATA

- [x] Bootstrap Fastify, config env, error handler coerente (registrato prima delle route)
- [x] Setup iniziale, login, sessioni hash, scrypt, CSRF, rate limiting, cambio password
- [x] CRUD magliette con tutti i campi, patch parziale, duplicazione, cestino/ripristino/eliminazione
- [x] Rilevazione duplicati non bloccante
- [x] Ricerca FTS5, filtri combinabili, ordinamento, paginazione, archivi
- [x] Azioni massive: update, move, status, trash, restore, delete
- [x] Fotografie: multipart, validazione Sharp, EXIF, display/thumbnail/originale, rotazione, riordino, principale, HEIC via heif-convert
- [x] Media protetti da sessione con `Cache-Control: private, no-store`; cache PWA derivata rimossa su logout/401/cambio password e originali esclusi dalla cache del service worker
- [x] Posizioni gerarchiche, capienza/occupazione, foto posizione, storico, unpositioned
- [x] Elenco/stampa QR locali e target con URL pubblico configurabile
- [x] Dashboard e statistiche reali (distinzione NULL vs 0, crescita, occupazione, spesa per anno)
- [x] Viste salvate, opzioni autocomplete, rinomina squadre/tag
- [x] Import/export CSV/JSON, modello CSV, anteprima, errori, duplicati, CSV injection
- [x] Backup ZIP consistente con snapshot SQLite, fotografie, manifest e settings
- [x] Ripristino validato, pre-backup, protezione path traversal/symlink/zip bomb, riavvio
- [x] Backup server multipli, download, eliminazione
- [x] Healthcheck pubblico e metadati versione/schema
- [x] Test integrazione backend: **55 test**, tutti verdi

## Fase 3 — Frontend — COMPLETATA

- [x] Design system: Tailwind, variabili tema chiaro/scuro, accento verde, Sora/Inter locali, Lucide
- [x] Shell responsive desktop/mobile, bottom navigation, drawer “Altro”, ricerca
- [x] Login e setup primo avvio, errori rete, sessione
- [x] Dashboard con conteggi, valore/spesa, grafici squadra/crescita/occupazione, salute collezione
- [x] Collezione: galleria (default), lista, tabella, filtri, chip, ordinamento, paginazione
- [x] Viste salvate, selezione multipla, bulk bar, modifica massiva estesa, spostamento massivo
- [x] Form creazione/modifica completo, inserimento rapido, consecutivo con campi comuni, warning duplicati
- [x] Dettaglio: galleria/zoom, dati sportivi, autenticità/versione, vestibilità, economia, posizione, storico, note, QR, foto
- [x] Gestione foto: upload multiplo, drag&drop, fotocamera, tipi, principale, riordino, rotazione, viewer, eliminazione
- [x] Squadre con rinomina, Preferiti, Da vendere, Cestino
- [x] Posizioni: vista d'insieme grafica, albero, creazione/modifica, foto, capacità, contenuto, storico, QR
- [x] Statistiche interattive per 15 dimensioni + crescita/occupazione/spesa
- [x] Stampa etichette A4 con formati, selezione, QR locali, toggle nome/codice
- [x] Impostazioni: account/password, tema, preferenze, storage, manutenzione, info/PWA
- [x] Import wizard con anteprima/report; export; backup list/download/restore con conferma
- [x] Stati vuoti, skeleton, toast, modali, conferme, errori comprensibili
- [x] Italiano centralizzato in `src/i18n/it.ts`, formato EUR/date italiane/unità metriche

## Fase 4 — PWA, Docker, sicurezza — COMPLETATA

- [x] Manifest, icone PNG/SVG generate localmente, standalone, apple-touch-icon
- [x] Service worker custom: precache, navigazioni network-first, cache-first solo per media derivati (originali esclusi), offline fallback
- [x] Pagina offline statica e test E2E del fallback
- [x] Dockerfile multi-stage Alpine, non-root, tini, healthcheck, `/data`
- [x] Compose con porta 3080→8080, volume configurabile, restart, env, healthcheck, logging
- [x] Supporto HEIC nell'immagine Docker verificato con file HEIC reale
- [x] Persistenza verificata con restart container e Compose
- [x] Immagine finale ~355,8 MB; runtime pulito; utente UID/GID 1000
- [x] Helmet/CSP, cookie sicuri, CSRF, rate limit, path traversal, upload validation, backup validation

## Fase 5 — Test, prestazioni, qualità — COMPLETATA

- [x] 55 test backend (auth, CRUD/ID, validazione, ricerca/filtri, foto/EXIF, posizioni/cicli, bulk, cestino, import/export, backup/restore, stats, persistenza)
- [x] 15 test E2E Playwright: desktop 1440px + iPhone 13 emulato; login, CRUD, foto, filtri, viste, posizioni, QR/stampa, impostazioni, export, backup, PWA, offline
- [x] Seed riproducibile per 20/100/1.000/5.000 (e altri conteggi)
- [x] Benchmark HTTP 5.000 schede: tutte le API p95 < 10 ms; dettagli in `docs/PERFORMANCE.md`
- [x] Misura RAM container a freddo ~35–55 MiB; dopo prima elaborazione foto ~165 MiB
- [x] Immagine Docker ~355,8 MB (target preferibile <300 non raggiunto, documentato)
- [x] `npm run lint` pulito (0 errori/0 warning)
- [x] `npm run typecheck` su shared/backend/frontend
- [x] `npm run build` di produzione
- [x] `npm run test:e2e` verde
- [x] Build Docker e `docker compose up` verificati; setup, upload HEIC, restart, persistenza

## Fase 6 — Documentazione — COMPLETATA

- [x] README italiano completo (installazione, ZimaOS, Tailscale, HTTPS, PWA, volumi, backup, update, troubleshooting)
- [x] docs/ARCHITECTURE.md
- [x] docs/DATABASE.md
- [x] docs/API.md
- [x] docs/DEPLOYMENT.md
- [x] docs/PERFORMANCE.md
- [x] docs/ROADMAP.md
- [x] AGENTS.md
- [x] TASKS.md
- [x] LICENSE MIT

## Fase 7 — Evoluzioni post-test (15-16 dicembre 2026) — COMPLETATA

- [x] Stampa etichette dentro la shell con barra laterale e navigazione; in stampa nascosti shell e controlli
- [x] Inserimento rapido predefinito in “Aggiungi maglietta”; toggle fulmine per i campi completi; modifica sempre completa
- [x] Creazione manuale squadre, upload/sostituzione/rimozione logo, visibilità anche senza magliette
- [x] Migrazione schema v2 additiva per logo e riferimenti esterni squadre; backup/ripristino e pulizia orfani aggiornati
- [x] Impostazioni API-Football: chiave lato server non esposta, salvataggio/rimozione, verifica connessione
- [x] Import API-Football: ricerca per nome, ricerca campionati, import per campionato+stagione, deduplicazione, loghi locali, gestione errori
- [x] Test backend con server HTTP mock per API-Football e test E2E del flusso UI completo
- [x] Documentazione completa e coerente: README, architettura, API, database, deploy, performance, roadmap, piano, ZimaOS target, AGENTS
- [x] Repository pronto per GitHub: `.github/workflows/ci.yml`, Dependabot, template issue/PR, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `.gitattributes`, `.gitignore`
- [x] Screenshot reali da istanza demo isolata in `docs/screenshots/` e galleria `docs/SCREENSHOTS.md`
- [x] Pianificati in `PIANO.md` e `ROADMAP.md` gli obiettivi futuri: app native standalone macOS/Windows con dati locali, privacy API e persistenza, riconoscimento fotografico opzionale con API compatibili OpenAI o modello locale
- [x] Installazione produttiva ZimaOS aggiornata all'immagine `015ab9370484…` (schema v2, dati preservati); da inserire e verificare la chiave API-Football reale dalla UI

## Hardening privacy (16 dicembre 2026) — IN CORSO

- [x] Privacy F1 (#8) — implementazione e test: directory `700` e file `600` con `umask 077` e hardening all'avvio per dati, database/WAL/SHM, upload, loghi, foto posizioni, backup, tmp, download temporanei, restore e copie `*-pre-restore-*`; Dockerfile crea `/data` a `700`; documentazione aggiornata; 3 test dedicati in `backend/test/permissions.test.ts` (72 test backend totali).
- [x] Privacy F1 (#8) — verifica manuale sul target ZimaOS (UID/GID `999:1000`) con l'immagine aggiornata: `find /DATA/AppData/KitVault/data -xdev -perm /077 -print` non produce output, directory `700` e file `600`; documentazione allineata e issue #8 chiusa il 16 dicembre 2026.
- [x] Privacy F2 (#9) — implementazione e test: chiave API-Football spostata da `settings` a `/data/secrets/api-football.key` (`600` in directory `700`), esclusa da DB, backup, export, `settings.json`, manifest e risposte; migrazione legacy con bonifica `VACUUM`/checkpoint di DB/WAL/pagine libere; endpoint API-Football solo HTTPS in produzione con override HTTP solo test su loopback; UI aggiornata con avviso di revoca/rotazione; documentazione aggiornata (README, SECURITY, DATABASE, DEPLOYMENT, ARCHITECTURE, API, PIANO); 6 test dedicati in `backend/test/secrets.test.ts` (78 test backend totali in 9 file, 16/16 E2E verdi).
- [ ] Privacy F2 (#9) — verifica manuale sul target ZimaOS rimandata: issue #9 aperta in review con label `in-review` dal 16 dicembre 2026 per poter proseguire (prosecuzione autorizzata dall'utente; chiudere come Done solo dopo la verifica o riaprire/segnalare se fallisce); eliminare dopo la rotazione gli eventuali backup creati prima dell'aggiornamento che contengono la vecchia chiave nel `database.sqlite`.
- [x] Privacy F3 (#10) — implementazione e test: cache `kitvault-media` rimossa su logout, 401/sessione scaduta e cambio password con `caches.delete` e messaggio al service worker (pulizia metadati Workbox); `Clear-Site-Data: "cache"` su logout, cambio password e 401; media protetti con `Cache-Control: private, no-store`; originali esclusi dalla route cache-first del service worker; documentazione aggiornata (README, SECURITY, ARCHITECTURE, API, PIANO, AGENTS, TASKS); 2 nuovi test E2E su logout e sessione scaduta (78 test backend, 18/18 E2E verdi).
- [ ] Privacy F3 (#10) — verifica manuale sul target ZimaOS da registrare: dopo l'aggiornamento dell'immagine, verificare su browser/PWA logout, sessione scaduta, cache rimossa e media non disponibile offline; chiudere #10 solo dopo la verifica o riaprire/segnalare se fallisce.
- [x] Privacy F4 (#11) — implementazione e test: `LOG_LEVEL=warn` di default (nessun log delle richieste normali); a `info`/`debug` i log richiesta riportano solo metodo, path senza query, stato e durata senza IP/porta, header o body; serializer error senza header/body; redazione wildcard di tutti gli header (`x-setup-token`, `x-csrf-token`, `x-apisports-key`, futuri) e di `password`/`token`/`apiFootballKey`; retention Docker `json-file` `10m` × 3 e accesso documentati in SECURITY, DEPLOYMENT, README, ARCHITECTURE, AGENTS e PIANO; 4 test dedicati in `backend/test/logging.test.ts` (82 test backend totali in 10 file, 18/18 E2E verdi).
- [ ] Privacy F4 (#11) — verifica manuale sul target ZimaOS da registrare: con `LOG_LEVEL=warn` e `info`, verificare che i log non contengano query personali, IP/porta, header/token o body; chiudere #11 solo dopo la verifica o riaprire/segnalare se fallisce.
- [ ] Privacy F5–F9 (#12–#16) — da pianificare secondo `PIANO.md` §3.8 e §4.2, verificando le dipendenze prima di ogni issue.

## Dipendenze e CI (16 dicembre 2026) — COMPLETATA

- [x] CI GitHub riparata: build di `@kitvault/shared` come prerequisito di `typecheck`/`test` e step esplicito nel workflow; selettore E2E del dettaglio limitato a `Percorso` e tabella.
- [x] `actions/checkout` e `actions/setup-node` aggiornati da v4 a v7; conflitto di rebase in `ci.yml` risolto mantenendo entrambe le action a v7.
- [x] `postcss` 8.5.34 → 8.5.35; `dotenv` 17.4.2 → 18.0.10 (caricamento `.env` verificato); `concurrently` 9.2.5 → 10.1.0 (avvio di `npm run dev` verificato con API e frontend).
- [x] `archiver` 7.0.1 → 8.0.0 e `@types/archiver` 6.0.4 → 8.0.0: migrazione all'API ESM `ZipArchive` in `backend/src/services/backup.ts` e `backend/test/data.test.ts`.
- [x] `@eslint/js` 9.39.5 → 10.0.1 con peer `eslint` aggiornato da 9.39.5 a 10.17.0; corretti i nuovi errori raccomandati ESLint 10 (`cause` sugli errori rilanciati in permessi/segreto, rimozione di assegnazioni ridondanti in API-Football, import/export e duplicazione magliette).
- [x] Tutte le 7 PR Dependabot verificate e unite; dopo `npm ci` su `main`: lint, typecheck, 82/82 test backend, build di produzione e 18/18 E2E verdi.

## Remediation advisory dipendenze (16 dicembre 2026) — APERTA

- [ ] Issue [#50](https://github.com/dms1e4/KitVault/issues/50): `npm audit` sul commit `35e4ff4` segnala 14 advisory (3 critical, 3 high, 8 moderate); `npm audit --omit=dev` 9 (1 critical, 3 high, 5 moderate). Rimedi, pacchetti interessati e criteri di chiusura in `PIANO.md` §3.10. Nessun aggiornamento forzato applicato; non usare `npm audit fix --force`. Aggiornare `SECURITY.md`, `PIANO.md`, `TASKS.md`, `AGENTS.md`, `CHANGELOG.md` e testi di deploy pertinenti dopo la verifica.

## Correzioni e decisioni rilevanti

- ID maglietta: colonna generata SQLite, niente contatore separato; gli ID non vengono riusati.
- Prezzi in centesimi, NULL distinto da 0 ovunque (dati, UI, statistiche).
- Autenticità e versione commerciale restano concetti separati, con nota esplicita in UI.
- Error handler Fastify registrato **prima** delle route, altrimenti le route usano il default.
- La ricerca usa FTS5 con token prefissati; sincronizzazione esplicita dopo update di tag/patch/lookup.
- Bulk edit esteso a squadra, brand, categoria, taglia, stato, autenticità, condizioni, utilizzo, preferita, stagione, nazione, campionato, tipologia, versione, vestibilità e personalizzata.
- Permessi owner-only per dati e backup (F1): directory `700` e file `600` con `umask 077`, hardening all'avvio anche di dati preesistenti, copertura di upload, loghi, foto posizioni, duplicati, DB/WAL/SHM, backup, download temporanei, restore e copie pre-restore.
- Cache media PWA (F3): `kitvault-media` contiene solo varianti derivate (non originali) ed è rimossa su logout, 401 e cambio password; i media protetti usano `Cache-Control: private, no-store` e logout/cambio password/401 inviano `Clear-Site-Data: "cache"`. Su dispositivi condivisi resta consigliato pulire i dati del sito/browser.
- Import CSV: protezione CSV injection, gestione importi/date localizzate, duplicati con firma.
- Backup: snapshot SQLite, ZIP validato, pre-backup, limite reale sui byte estratti, symlink/path traversal bloccati.
- HEIC: Sharp non decodifica tutti i codec; l'app usa `heif-convert` quando disponibile e lo preferisce per HEIC/HEIF. Testato in Docker.
- PWA: service worker custom perché NetworkFirst di Workbox non copriva il fallback offline nel test Playwright.
- Immagine Docker: Node Alpine + sole dipendenze backend; dimensione superiore al target preferibile documentata come limite.
- `sharp` importato dinamicamente per ridurre RAM/startup finché non si caricano foto.
- La UI usa paginazione server-side invece di virtualizzazione DOM (massimo 96 card per pagina).
- Seed e benchmark non vengono mai eseguiti in produzione automaticamente.

## Come riprendere

1. `npm ci`
2. `npm run dev` (o `docker compose up -d --build`)
3. Credenziali E2E: `admin` / `E2EPassword123!` solo nell'ambiente isolato `.e2e-data`.
4. Leggere `AGENTS.md` prima di modificare.
5. Dopo ogni modifica: lint, typecheck, test, E2E se UI/PWA/auth, build.
6. Aggiornare questo file, README/API/DB e i test quando si cambia comportamento.

## Backlog noto e obiettivi futuri

- App native standalone per macOS e Windows con dati salvati localmente, senza server (vedi `PIANO.md` §3.5).
- Dati persistenti e privacy API come vincoli permanenti, con chiavi preferibilmente in portachiavi/secret store (vedi `PIANO.md` §3.6).
- Riconoscimento fotografico opzionale con AI: API compatibili OpenAI o piccolo modello locale, con suggerimenti da confermare e consenso esplicito (vedi `PIANO.md` §3.7).
- Ridurre l'immagine Docker ARM64 sotto 300 MB (bundling/distroless) mantenendo HEIC; la build amd64 ZimaOS è già ~240 MiB.
- Internazionalizzazione inglese completa delle stringhe residue.
- Backup pianificati e retention automatica.
- Eliminazione chiara e immediata delle squadre già aggiunte (manuali o importate da API-Football), con conferma esplicita e magliette collegate preservate senza squadra (issue [#51](https://github.com/dms1e4/KitVault/issues/51)).
- Drag & drop nativo per foto/posizioni.
- Eventuale cache offline in sola lettura.
- Vedi `docs/ROADMAP.md` e `PIANO.md` per il dettaglio.
