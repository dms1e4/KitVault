# AGENTS.md — guida per agenti AI

Questo file riassume il contesto necessario per modificare KitVault senza rompere le convenzioni del progetto. Leggi anche `docs/ARCHITECTURE.md` e `TASKS.md`.

## Cos'è KitVault

Applicazione self-hosted single-user per gestire una collezione di magliette da calcio. Monolite Fastify + SQLite + React/Vite, un solo container in produzione. Interfaccia in italiano, PWA installabile, nessun servizio cloud o telemetria.

## Comandi essenziali

```bash
npm ci
npm run dev                 # API :8080, UI :5173
npm run build               # shared + backend + frontend
npm run typecheck
npm run lint
npm run format              # Prettier
npm test                    # Vitest backend
npm run test:e2e            # build + Playwright
npm run seed -- --count 1000
npm run bench -- --count 5000
docker compose up -d --build
```

Test E2E: `npx playwright install chromium` la prima volta. Il server E2E è isolato, usa `.e2e-data/` e credenziali demo `admin` / `E2EPassword123!`.

## Mappa del codice

```text
backend/src/
  app.ts                 bootstrap Fastify, plugin, static, error handler
  config.ts              env e path
  db/index.ts            apertura DB, migrazioni, seed lookup
  db/migrations.ts       schema versionato (non modificare la v1 dopo il rilascio:
                         aggiungi una nuova migration)
  db/fts.ts              sincronizzazione/ricostruzione FTS
  lib/auth.ts            password scrypt, sessioni, rate limiter
  lib/security.ts        cookie, CSRF, guardie, setup
  lib/logger.ts          log privacy: default warn, serializer richiesta/errore, redazione header
  lib/images.ts          Sharp, EXIF, HEIC, loghi squadre, file
  routes/*.ts            endpoint, validazione, risposte (football.ts per API-Football)
  services/*.ts          dominio, SQL, transazioni (teams.ts, football.ts, api-football.ts)
frontend/src/
  App.tsx                routing lazy + auth gate (stampa etichette dentro AppShell)
  components/ui/         design system
  components/shirts/     card, form foto, move dialog
  components/teams/      FootballImportModal
  components/layout/     AppShell, Brand, tema, offline banner
  pages/                 schermate (stampa, squadre, impostazioni, form…)
  lib/api.ts             fetch, CSRF, errori
  lib/queries.ts         React Query hooks
  i18n/it.ts             stringhe italiane
  sw.ts                  service worker PWA
shared/src/
  constants.ts           enum e vocabolari chiusi (SCHEMA_VERSION=2)
  labels.ts              etichette italiane + mapping
  schemas.ts             Zod condiviso (settings, team, football)
  types.ts               DTO (inclusi TeamDto e tipi football)
docs/
  screenshots/           screenshot reali da demo sintetica
  SCREENSHOTS.md         galleria
  ZIMAOS_TARGET.md       profilo e aggiornamento target ZimaOS
.github/                 CI, Dependabot, template issue/PR
```

## Invarianti architetturali

1. **Nessun BLOB nel DB.** Fotografie su `/data/uploads`, metadati in `photos`.
2. **ID permanenti**: `shirts.id` AUTOINCREMENT, `code` colonna generata `KIT-0001`. Non introdurre un contatore separato, non aggiornare il codice, non riusare ID eliminati.
3. **Prezzi in centesimi interi**. `null` = mancante, `0` = noto. Non usare `COALESCE(price,0)` nelle statistiche.
4. **Autenticità ≠ versione commerciale.** Non unire i concetti, non dedurre una dall'altra.
5. **Cestino soft delete** con `deleted_at`; eliminazione definitiva solo dopo conferma e con pulizia file.
6. **Gerarchia posizioni aciclica**. Ogni reparenting deve passare da `assertNoCycle`/`updateLocation`.
7. **Eliminare una posizione non elimina magliette**. Diventano `location_id = NULL`, con storico.
8. **Ricerca FTS**: quando crei/modifichi una scheda, tag, patch o rinomini un lookup, sincronizza l'indice (`syncShirtFts`, `syncLookupFts`). I test controllano la ricerca.
9. **Validazione Zod su ogni input**; query SQL sempre parametrizzate.
10. **CSRF** richiesto per tutte le mutazioni protette; il client lo invia automaticamente. Non creare fetch manuali senza `X-CSRF-Token`.
11. **Error handler registrato prima delle route** (Fastify cattura il contesto). Se riordini `app.ts`, mantieni questa regola.
12. **Frontend single file di stile** (`index.css`), variabili CSS per tema, niente CDN/font remoti.
13. **Stringhe italiane** centralizzate quando possibile; niente emoji al posto delle icone.
14. **Nessuna feature finta**: non aggiungere pulsanti/route placeholder. Se una funzionalità non è implementata, non mostrarla.

## Sicurezza

- Password: scrypt; non sostituire con hash deboli.
- Sessioni: token random, hash SHA-256 nel DB, cookie HttpOnly/SameSite, Secure su HTTPS.
- Setup consentito solo da rete privata o con `KITVAULT_SETUP_TOKEN`; nessuna credenziale default.
- Upload: Sharp deve decodificare davvero; rifiutare SVG e formati non previsti; rispettare i limiti.
- Backup restore: validare path, symlink, dimensione, versione schema; creare sempre pre-backup.
- Path dei file generati: solo nomi random e join sotto `uploadsDir`; mai usare input utente come path.
- CSP/Helmet attivi; non introdurre script inline/CSP unsafe senza motivo.
- Non esporre segreti nei log o nelle risposte.

## Convenzioni di codice

- TypeScript strict; ESM (`NodeNext` backend/shared, bundler frontend).
- Backend: route sottili, servizi con `Db` esplicito. Errori con `AppError`.
- Frontend: React Query per dati server, stato locale per UI; filtri nella URL quando condivisibili.
- Componenti UI riutilizzabili da `components/ui`; non duplicare stili di bottoni/input.
- Tailwind: usare i token (`bg-card`, `text-muted`, `border-line`, `text-accent`), non colori hardcoded se non per palette grafici.
- Prettier: 120 colonne, single quote, trailing comma.
- Nomi DB in `snake_case`, DTO/JSON in `camelCase`.
- Commenti in italiano o inglese, concisi e utili; evitare commenti ovvi.

## Testing

Prima di considerare conclusa una modifica:

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e   # se tocchi UI, PWA, auth o flussi principali
npm run build
```

- Backend test in `backend/test/` con DB temporaneo, mai il DB reale.
- E2E in `tests/e2e/`; il server viene rilanciato con seed isolato.
- Aggiungi test quando cambi:
  - schema/migrazioni → testa backup/restore e persistenza;
  - ricerca → FTS e filtri;
  - upload → validazione, file, EXIF, media protetti;
  - posizioni → cicli, delete senza perdita schede, storico;
  - auth/security → 401/403, CSRF, rate limit, setup.
- Non disabilitare test per far passare la build.

## Migrazioni e compatibilità

- `SCHEMA_VERSION` in `shared/src/constants.ts` deve corrispondere alla migrazione più recente.
- Aggiungi una nuova voce all'array `migrations`; non modificare una migrazione già rilasciata se il DB può già averla applicata.
- Aggiorna `docs/DATABASE.md`, il manifest/backup se serve e i test di ripristino.
- I backup con `user_version` superiore vanno rifiutati.

## API e client

- Route protette sotto `/api` salvo eccezioni pubbliche in `publicApiPath`.
- Aggiungendo una route, aggiorna anche `docs/API.md`.
- Nuove mutazioni: il client usa `api()` (CSRF automatico). I download GET possono usare anchor.
- DTO: mantenerli in `shared/src/types.ts` se condivisi; non duplicare tipi lato client.

## PWA

- Il service worker è in `frontend/src/sw.ts` (injectManifest).
- Non replicare logica offline complessa: l'app richiede il server per i dati.
- Se cambi asset/percorsi, verifica precache e fallback `/offline.html`.
- HTTPS è documentato; non promettere installazione PWA su HTTP LAN.

## Docker

- Il Dockerfile usa Node 22 Alpine, staging per le sole dipendenze backend, `tini`, non-root, `/data`.
- Non aggiungere dipendenze al runtime senza aggiornare l'immagine e misurarne la dimensione.
- Mantieni l'healthcheck `/api/health`.
- Test dopo modifiche al Docker: build, run con volume, setup/login, upload (incluso HEIC), restart e persistenza.
- Non eseguire push/deploy remoti senza autorizzazione dell'utente.

## Stato attuale / limiti noti

- 82 test backend in 10 file + 18 E2E (Chromium desktop/iPhone emulato) passano.
  Schema corrente v2 (loghi squadre e riferimenti API-Football). API-Football è
  opzionale, con chiave salvata fuori dal DB in `/data/secrets/api-football.key`
  (`600` in directory `700`, esclusa da backup/export) e inseribile dalla UI; i
  test usano mock HTTP solo su loopback in ambiente test. Dati, upload, backup,
  tmp, database e segreto sono creati con permessi owner-only 700/600 (F1 chiuso
  con verifica sul target ZimaOS, issue #8).
- Immagine Docker variabile per piattaforma/builder: ~240 MiB su ZimaOS
  `linux/amd64` (legacy builder, sotto il target <300 MB) e ~356 MiB su Docker
  Desktop `linux/arm64`. La UI include screenshot in `docs/screenshots/`.
- RAM a riposo container ~35–55 MiB a freddo; dopo la prima elaborazione immagine può salire a ~165 MiB per le librerie native Sharp/libvips, e sotto carico il processo può trattenere molta RSS (V8), documentato.
- HEIC supportato nell'immagine Docker; su host senza `heif-convert` viene mostrato un errore esplicito.
- Restore richiede il riavvio; in Docker è automatico, in dev no.
- Non ci sono funzionalità offline di modifica, multiutente, marketplace o AI.
  App native standalone macOS/Windows e riconoscimento fotografico AI sono
  obiettivi futuri non implementati, documentati in `PIANO.md` e `docs/ROADMAP.md`.
- Log minimizzati: default `LOG_LEVEL=warn` (nessun log richiesta); `info` registra solo metodo, path senza query, stato e durata senza IP/porta, header o body; redazione wildcard di header e campi segreti; nessun log in `/data` o backup, retention Docker `json-file` `10m` × 3 documentata. Verifica manuale sul target ZimaOS da registrare (issue #11 aperta).
- Privacy: nessuna telemetria; integrazioni esterne solo opt-in e su azione
  esplicita. La chiave API-Football vive in `/data/secrets/api-football.key`
  (`600` in directory `700`) ed è esclusa da DB, backup, export, `settings.json`,
  manifest, risposte API e log; i backup creati prima del 16 dicembre 2026
  possono ancora contenerla nel `database.sqlite` storico (ruotare/eliminare).
  Non esporla in log, screenshot o fixture; endpoint API-Football solo HTTPS in
  produzione, override HTTP solo test su loopback. Issue #9 aperta in review
  (label `in-review`) dal 16 dicembre 2026 con verifica manuale sul target
  ZimaOS rimandata; chiuderla come Done solo dopo la verifica o riaprirla/segnalare
  se fallisce. F3 (#10, cache media PWA): `kitvault-media` rimossa su
  logout/401/cambio password, media protetti con `Cache-Control: private, no-store`,
  originali esclusi dalla cache del service worker, `Clear-Site-Data: "cache"` su
  logout/cambio password/401; test automatici verdi, verifica manuale sul target
  ZimaOS da registrare. Su dispositivi condivisi può servire pulire i dati del
  sito/browser.
- Preparazione GitHub: workflow CI, Dependabot, template issue/PR,
  `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`; repository attivo su
  GitHub (`origin`) con push e merge gestiti su autorizzazione dell'utente.
- **Advisory dipendenze npm aperti (issue #50, 16 dicembre 2026):**
  `npm audit` sul commit `35e4ff4` segnala 14 advisory (3 critical, 3 high,
  8 moderate); `npm audit --omit=dev` 9 (1 critical, 3 high, 5 moderate) su
  dipendenze runtime come `@fastify/static`, `sharp`, `zod`, `csv-parse`,
  `archiver`, `cross-spawn`, `glob`/`minimatch`/`readdir-glob`. Remediation,
  piano e criteri in `PIANO.md` §3.10 e nella issue #50; non usare
  `npm audit fix --force` né downgrade non verificati. Da valutare prima
  della prossima release.

## Prima di implementare una nuova feature

1. Verifica se esiste già una funzione/servizio riutilizzabile.
2. Controlla i vincoli in questo file e in `docs/ARCHITECTURE.md`.
3. Aggiorna `TASKS.md` con lo stato.
4. Implementa backend + test + client + documentazione in modo coerente.
5. Misura le prestazioni se la feature tocca query, upload o liste grandi.
6. Non introdurre infrastrutture non necessarie.
