# Architettura di KitVault

## 1. Obiettivi e vincoli

KitVault è un'applicazione **monolitica self-hosted** per un singolo utente, pensata per girare su un home server ZimaOS con Docker. I vincoli che guidano l'architettura sono:

- funzionamento ordinario completamente offline, senza CDN, API key o servizi cloud obbligatori; l'unica integrazione esterna prevista è API-Football, opzionale, spenta di default e chiamata solo lato server su azione dell'utente;
- un solo container applicativo che serve sia API sia frontend compilato;
- SQLite con WAL come unica fonte di verità, file fotografici su filesystem;
- latenza delle API ordinarie inferiore a 100 ms p95 e RAM a riposo contenuta;
- superficie di sicurezza adeguata anche in rete locale;
- privacy e persistenza come requisiti: nessuna telemetria, chiavi mai esposte al client o ai log, backup ripristinabili e migrazioni additive;
- semplicità manutenibile, senza microservizi o astrazioni inutili.

In questa versione l'applicazione non implementa marketplace, social, chat, sincronizzazione cloud, riconoscimento AI, scraping o verifica automatica dell'autenticità. Il riconoscimento fotografico opzionale con AI e le app native desktop sono obiettivi futuri descritti in `ROADMAP.md` e `PIANO.md`.

## 2. Struttura del monorepo

```text
shared/     tipi, enum, etichette italiane, schemi Zod
backend/    Fastify, SQLite, servizi, API, test di integrazione
frontend/   React/Vite/Tailwind, PWA, E2E separati in tests/e2e
tests/      Playwright end-to-end + mock API-Football
docs/       documentazione, screenshot, profilo ZimaOS
.github/    CI, Dependabot, template issue/PR
```

- npm workspaces con **un unico `package-lock.json`** alla radice.
- `shared` viene compilato in `shared/dist` e consumato da backend e frontend. Contiene i vocabolari chiusi (tipologie, autenticità, versioni, ecc.) e i tipi DTO usati da entrambi i lati, così i valori non vengono duplicati.
- Il backend compila con `tsc` in ESM nativo Node (`module: NodeNext`).
- Il frontend è una SPA React con code splitting per pagina.

## 3. Esecuzione in produzione

Un solo processo Node esegue Fastify su `0.0.0.0:8080`. All'avvio:

1. crea le directory di `/data` se mancanti;
2. apre `better-sqlite3` con WAL, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL`;
3. applica le migrazioni mancanti dentro transazioni e imposta `PRAGMA user_version`;
4. inserisce i lookup di default (brand, patch) se assenti;
5. verifica la coerenza dell'indice FTS e lo ricostruisce in caso di mismatch;
6. registra route API, sicurezza, file statici `/media` protetti e frontend compilato;
7. espone `/api/health` per il healthcheck Docker.

Il frontend è servito dallo stesso processo: asset con hash in cache immutable, `index.html`/service worker senza cache, fallback SPA per le route client.

## 4. Livelli del backend

```text
Route Fastify
  ├── validazione Zod (shared/schemas)
  ├── guardie auth/CSRF/setup
  ├── servizi di dominio
  │     ├── shirts / lookups / locations / photos
  │     ├── teams (logo locali, riferimenti esterni)
  │     ├── football / api-football (integrazione opzionale)
  │     ├── import-export
  │     ├── backup / restore
  │     ├── stats / dashboard
  │     └── settings (preferenze + chiave opzionale lato server)
  └── SQLite (better-sqlite3, prepared statements)
```

- **Route**: parsing HTTP, autenticazione, risposta, mapping errori. Nessuna logica di dominio complessa.
- **Servizi**: transazioni, query, generazione ID, FTS, file system, immagini. Funzioni pure rispetto a Fastify, testabili con un DB temporaneo.
- **Contesto applicativo**: `config`, `db`, rate limiter e sessioni vengono creati una volta per istanza e passati alle route tramite closure (`buildApp`), evitando singleton globali e rendendo i test isolati.

### Gestione degli errori

`AppError(status, code, message)` produce errori JSON coerenti:

```json
{ "error": "not_found", "message": "Maglietta non trovata" }
```

Gli errori Zod restituiscono `validation_error` con dettagli; gli errori SQLite di vincolo diventano `409`; i file troppo grandi `413`. Il gestore globale è registrato **prima** delle route, perché Fastify cattura l'error handler per contesto al momento della registrazione.

## 5. Autenticazione e sessioni

- Setup iniziale: consentito solo se non esistono utenti; da IP privato oppure con token `KITVAULT_SETUP_TOKEN`. Non ci sono credenziali predefinite.
- Password: `scrypt` con salt casuale e formato versionato `scrypt$N$r$p$salt$hash`.
- Sessione: token casuale a 256 bit nel cookie, hash SHA-256 nel DB. Cookie `HttpOnly`, `SameSite=Lax`, `Secure` quando la richiesta è HTTPS (o forzato da configurazione).
- CSRF: token casuale per sessione restituito da `/auth/me` e richiesto nell'header `X-CSRF-Token` per ogni mutazione. Viene inoltre verificata la stessa origine quando `Origin` è presente.
- Rate limiting login in memoria per IP+username; blocchi temporanei.
- Logout elimina la sessione; cambio password elimina le altre sessioni. Logout, cambio password e risposte 401 inviano `Clear-Site-Data: "cache"` per rimuovere la cache HTTP del browser; il client elimina inoltre la cache PWA dei media su logout, 401 e cambio password.

I media `/media/*` sono protetti dallo stesso cookie di sessione: un URL immagine non è utilizzabile senza autenticazione. Le risposte usano `Cache-Control: private, no-store` (nessuna cache HTTP persistente) e gli originali non vengono memorizzati nella cache del service worker.

## 6. Database e integrità

Schema normalizzato:

- lookup: `teams`, `countries`, `leagues`, `brands`, `tags`, `patches`;
- entità principale: `shirts`;
- relazioni: `shirt_tags`, `shirt_patches`;
- foto: `photos`;
- organizzazione: `locations`, `location_history`;
- supporto: `saved_views`, `settings`, `users`, `sessions`;
- ricerca: `shirts_fts` (FTS5).

Schema corrente: **v2** (migrazione additiva `team_logos_and_external_refs`), con logo e riferimenti API-Football su `teams`. I dettagli sono in [DATABASE.md](DATABASE.md).

Dettagli completi in [DATABASE.md](DATABASE.md).

Scelte rilevanti:

- **ID permanenti**: `shirts.id INTEGER PRIMARY KEY AUTOINCREMENT` e colonna generata `code = 'KIT-' || printf('%04d', id)`. SQLite non riusa gli ID eliminati con `AUTOINCREMENT`; il codice è quindi stabile e univoco senza una tabella contatori.
- **Soft delete**: `deleted_at` per il cestino. Le foto e le relazioni restano; l'eliminazione definitiva cancella righe (cascade) e directory fisica.
- **Cicli delle posizioni**: controllo applicativo che cammina la gerarchia; il DB mantiene FK e `ON DELETE SET NULL` per proteggere magliette e figli.
- **Storico spostamenti**: snapshot di codice e nome delle posizioni, così lo storico resta leggibile anche se una posizione viene eliminata.
- **Prezzi**: interi in centesimi, `NULL` = dato mancante, `0` = importo noto pari a zero. Mai coalescere i due casi nelle statistiche.
- **FTS5**: tabella standalone (`shirt_id UNINDEXED, body`) sincronizzata dal servizio a ogni modifica di scheda/tag/patch/lookup; ricostruzione automatica all'avvio se il conteggio non coincide. La ricerca usa token con prefisso e AND.
- **Transazioni**: creazione/duplicazione, bulk, import, spostamenti, backup di lookup e migrazioni sono atomici.
- **Squadre e loghi**: `teams.logo_filename` referenzia un WebP casuale in `uploads/teams/`, incluso in backup/ripristino; `external_provider`/`external_id` collegano in modo idempotente le squadre importate. I loghi non sono BLOB.
- **Preferenze**: `settings` è una tabella chiave/valore per le preferenze pubbliche; la chiave API-Football è un segreto opzionale salvato fuori dal DB in `/data/secrets/api-football.key` (`600` in directory `700`), mai restituito dalle API né scritto in log, backup, export, `settings.json` o manifest. Le installazioni con la vecchia `settings.apiFootballKey` vengono migrate all'avvio con bonifica di DB/WAL/pagine libere.

## 7. Fotografie

Pipeline di upload:

1. `@fastify/multipart` limita dimensione dichiarata e numero file.
2. Il servizio verifica il limite configurato, quindi decodifica con Sharp.
3. EXIF orientation applicata con `.rotate()`. HEIC/HEIF passa da `heif-convert` se disponibile (immagine Docker) prima di Sharp.
4. Vengono generati:
   - display WebP max 1800×2400 circa, qualità 82;
   - thumbnail WebP max 600×800, qualità 72;
   - originale raw (o JPEG ricodificato per HEIC) solo se la preferenza è attiva.
5. I file sono scritti in `/data/uploads/<shirtId>/<uuid>-*.webp` con nomi casuali; il DB conserva solo metadati e `filename`.
6. Rotazione, cambio principale, riordino e cancellazione aggiornano file e DB in modo coerente.

Vantaggi: nessun BLOB, backup incrementale semplice, servizio statico efficiente. Sharp viene importato dinamicamente al primo upload per ridurre RAM e tempo di avvio.

## 8. Organizzazione fisica

`locations` è un albero auto-referenziante (`parent_id`). Ogni nodo ha codice univoco, tipo, capacità, foto e ordinamento. Il servizio:

- costruisce l'albero in memoria con conteggi diretti e aggregati (subtree);
- calcola l'occupazione come `shirtCount / capacity * 100` (nulla se capacità non configurata);
- impedisce cicli verificando i discendenti prima di un reparenting;
- su eliminazione: i figli diventano radici, le magliette perdono la posizione ma **non vengono eliminate**, e viene scritta una riga di storico per ciascuna.

La vista “d'insieme” mostra le radici con figli e barre di occupazione; la vista albero mostra la gerarchia completa. La pagina di dettaglio contiene foto, capacità, contenuto, storico e QR.

## 9. Ricerca e filtri

`GET /api/shirts` è l'endpoint più importante:

- costruzione dinamica di clausole SQL parametrizzate;
- filtri per campi normalizzati, lookup, tag, posizione con discendenti, prezzi, date, presenza foto/posizione, archivio;
- FTS5 per il testo libero; fallback LIKE solo per input senza token utili;
- conteggio e pagina eseguiti sulla stessa `WHERE`;
- ordinamento con `NULLS LAST` implicito (`col IS NULL ASC`) e tie-breaker sull'ID;
- restituzione di thumbnail primaria e tag in query separate, evitando N+1;
- paginazione server-side (default 48, max 200) e `placeholderData` lato client per evitare flicker.

La vista salvata conserva la query string in `saved_views.query_json`; l'applicazione la riapplica all'URL.

## 10. Statistiche

Le query sono aggregate SQL dirette su schede non eliminate:

- conteggi dashboard;
- distribuzioni per dimensione con limite e aggregazione “Altre / non mostrate”;
- crescita mensile con punto iniziale a zero e cumulativo;
- spesa per anno di acquisto (solo righe con prezzo non nullo);
- occupazione calcolata dallo stesso servizio posizioni.

I grafici sono SVG/React leggeri, senza librerie pesanti; tooltip e click filtrano la collezione quando la dimensione è mappabile.

## 11. Import/export e backup

- CSV: parser `csv-parse`, serializer `csv-stringify`, intestazioni italiane, conversione di etichette/enum, importi localizzati, date multiple, tag/patch multipli, gestione BOM e protezione CSV injection.
- JSON: formato strutturato con `locations` e `shirts`; l'import può creare le posizioni mancanti per codice.
- Anteprima e import condividono lo stesso parser; gli errori non bloccano le righe valide. I duplicati sono segnalati e, se richiesto, saltati.
- Backup: snapshot consistente tramite `db.backup(tempFile)` (API SQLite), ZIP con database, manifest, settings e uploads. Il ripristino valida l'archivio prima di toccare i dati, crea un backup preventivo, chiude il DB, sostituisce database/uploads e richiede il riavvio del processo. In Docker il riavvio è automatico.
- Sicurezza archivi: rifiuto di path assoluti, `..`, symlink, file inattesi, schema futuro, archivi enormi; limite anche sui byte decompressi reali.

### 11.1 Integrazione API-Football opzionale e privacy

- **Disattivata di default:** nessuna chiamata al provider se la chiave API-Football non è configurata o se l'utente non avvia una ricerca/import/verifica.
- **Solo backend:** il browser non contatta mai API-Football; il backend chiama solo endpoint HTTPS validati (`https://v3.football.api-sports.io` predefinito, override HTTP ammesso solo nei test su loopback) con header `x-apisports-key`, timeout, `redirect: 'error'`, validazione della struttura JSON e mappatura degli errori upstream (`api_football_auth`, `api_football_plan`, `api_football_rate_limit`, rete/timeout/invalid_response). In produzione un override `http://` viene rifiutato all'avvio.
- **Chiave:** salvata fuori dal DB in `/data/secrets/api-football.key` (`600` in directory `700`), mai restituita dalle API né loggata; configurabile/rimossa dalla UI con `PATCH /api/settings`. È esclusa da backup, export, `settings.json` e manifest; i backup creati prima del 16 dicembre 2026 possono ancora contenerla nel `database.sqlite` storico e vanno eliminati dopo la rotazione. La rimozione dalla UI non riscrive i backup storici; procedura di revoca/rotazione documentata in README/SECURITY/DEPLOYMENT.
- **Loghi:** scaricati solo da `https://media.api-sports.io` (origin allowlist), limite 2 MiB, timeout, `redirect: 'error'`, verifica content-type, validazione/riduzione Sharp a WebP in `uploads/teams/`. Nessun hotlink.
- **Import idempotente:** corrispondenza per `(external_provider, external_id)`; le squadre manuali omonime vengono collegate senza sovrascrivere il nome; loghi mancanti scaricati; eventuali fallimenti sono avvisi non bloccanti.
- **Nessuna telemetria** e nessun invio automatico di dati; la funzionalità manuale/offline resta sempre disponibile.

## 12. Frontend

- **React Router** con route lazy e shell responsive; anche `/stampa-etichette` vive dentro `AppShell`, così sidebar e navigazione restano disponibili; in stampa CSS dedicato nasconde shell, drawer e controlli e produce solo il foglio A4.
- **TanStack Query** per cache, invalidazione e refetch; chiavi basate sulla query string.
- Stato filtri nella **URL** (condivisibile/ricaricabile); ricerca con debounce; viste galleria/lista/tabella.
- `AuthProvider` gestisce bootstrap, setup/login, scadenza sessione (evento globale su 401) e logout.
- Design system in `components/ui` (Button, Field, Modal, Drawer, Toast, Badge, Skeleton, EmptyState, Pagination, charts).
- Stringhe italiane centralizzate in `src/i18n/it.ts` con interpolazione; struttura pronta per un futuro dizionario inglese.
- Tema tramite variabili CSS RGB e classe `.dark`; font locali (`@fontsource-variable`).
- Mobile: barra inferiore, drawer “Altro”, card a due colonne, fotocamera tramite input `capture="environment"`, aree sicure iOS.
- Form maglietta: in creazione parte in **inserimento rapido** (campi essenziali), con toggle tramite pulsante fulmine per i campi completi; in modifica mostra sempre tutti i campi.
- Squadre: `TeamsPage` espone creazione manuale, modale rinomina con logo e `FootballImportModal` per ricerca/import API-Football con anteprima, selezione e avvisi.
- Impostazioni: card API-Football con stato configurato/non configurato, salvataggio/rimozione chiave e verifica connessione.
- PWA: manifest, icone, service worker custom con precache, navigazione network-first, cache-first solo per media derivati (esclusi gli originali), fallback `/offline.html`, pagina offline statica con tentativo di riconnessione. La cache `kitvault-media` viene eliminata su logout, 401/sessione scaduta e cambio password tramite `caches.delete` e messaggio al service worker, con pulizia anche dei metadati Workbox.
- Screenshot reali di riferimento in `docs/screenshots/` e `docs/SCREENSHOTS.md` (istanza demo isolata, nessun dato reale).

## 13. Sicurezza complessiva

Difese applicate: query parametrizzate, Zod su ogni input, escaping React, CSP Helmet, cookie HttpOnly/SameSite/Secure, CSRF, rate limit, sessioni hash, setup protetto, path traversal, validazione immagini e loghi, limiti upload, validazione backup, utente non root nel container, nessuna credenziale hardcoded. Le chiamate API-Football sono server-side con allowlist degli host, timeout, limiti di dimensione e nessuna esposizione della chiave; il logger di default è `warn` (nessun log richiesta), `info` registra solo metodo/path senza query/stato/durata senza IP, header o body, e tutti gli header e i campi segreti sono redatti come `[REDACTED]`.

La privacy è un requisito architetturale: nessuna telemetria, nessun analytics, integrazioni esterne solo opt-in e on-demand, chiavi escluse da risposte, log, backup ed export. Il segreto API-Football vive in `/data/secrets/api-football.key` (escluso dallo snapshot DB e dai backup); i backup completi contengono comunque database e fotografie e vanno protetti, e quelli creati prima del 16 dicembre 2026 possono contenere la vecchia chiave nel DB.

I log non sono un archivio applicativo: il default `LOG_LEVEL=warn` non registra le richieste normali, `info` produce solo metodo/path senza query, stato e durata, e i campi sensibili sono redatti. La retention dipende dal driver Docker (`json-file` `10m` × 3 nel Compose fornito); accesso e inoltro vanno limitati a host/destinazioni fidati.

Sul client, le immagini protette non finiscono nella cache HTTP (`private, no-store`); la cache PWA conserva solo varianti derivate mentre la sessione è attiva e viene rimossa su logout, 401 e cambio password. Logout, cambio password e 401 inviano `Clear-Site-Data: "cache"`. Su dispositivi condivisi può restare necessario pulire i dati del sito/browser e chiudere le schede, soprattutto per copie residue di versioni precedenti o browser che non supportano l'header.

Il modello di minaccia assume una rete locale fidata ma non Internet. L'esposizione pubblica è esplicitamente sconsigliata; per l'accesso remoto usare una VPN (Tailscale) o un reverse proxy HTTPS.

## 14. Test e qualità

- **Vitest + Fastify inject**: 82 test in 10 file con DB temporaneo, migrazioni reali v1→v2, upload reali con Sharp/HEIC, logo squadre, segreto API-Football in file privato con migrazione legacy e bonifica DB/WAL/pagine libere, backup/ripristino con riapertura database, API-Football con server HTTP mock (header, ricerca, import, loghi, errori), validazione HTTPS endpoint, log privacy (default `warn`, `info` senza query/IP/header/body, redazione header futuri), header `Clear-Site-Data`/`Cache-Control: private, no-store` e permessi owner-only 700/600 su directory/file creati da upload, backup, segreto e restore.
- **Playwright**: 18 test E2E su server isolato con seed, login, CRUD, foto, filtri, viste salvate, posizioni, QR, stampa con sidebar e media print, import/export, backup, tema responsive, PWA, fallback offline, pulizia cache media su logout e sessione scaduta, inserimento rapido, squadre/loghi e flusso completo API-Football con mock locale.
- **TypeScript** su tutte le workspace, **ESLint 10**, **Prettier**.
- **CI GitHub Actions** per lint, typecheck, test backend, build ed E2E (compila `@kitvault/shared` come prerequisito e usa `actions/checkout@v7` e `actions/setup-node@v7`); Dependabot per dipendenze e actions.
- Nessun test disabilitato per nascondere errori.

## 15. Decisioni e alternative scartate

| Decisione               | Motivazione                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Monolito Fastify + SPA  | Semplicità di deploy, un container, nessun CORS/proxy interno.                                                                   |
| SQLite + WAL            | Dati locali, single user, backup semplice, zero servizi esterni.                                                                 |
| better-sqlite3          | API sincrona veloce, transazioni, backup nativo, ecosistema maturo.                                                              |
| File system + Sharp     | Niente BLOB, thumbnail efficienti, backup file-based.                                                                            |
| FTS5                    | Ricerca locale veloce senza servizi di search.                                                                                   |
| QR locali               | Funziona offline, nessuna dipendenza da API.                                                                                     |
| React Query + URL state | Cache e filtri condivisibili senza stato globale complesso.                                                                      |
| Grafici SVG custom      | Evita librerie pesanti e mantiene il controllo del design.                                                                       |
| Service worker custom   | Navigazione network-first, fallback offline e cache media derivata rimossa su logout/401/cambio password; originali non cachati. |
| Utente Docker non root  | Riduce l'impatto di una compromissione; permessi volume documentati.                                                             |

Non sono stati introdotti Redis, PostgreSQL, coda di job, ORM, GraphQL, autenticazione OAuth o microservizi: non necessari per un singolo utente e un dataset di migliaia di righe.
