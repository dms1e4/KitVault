# Changelog

Tutte le modifiche rilevanti sono documentate qui. Il formato segue [Keep a Changelog](https://keepachangelog.com/it/1.1.0/).

## [Unreleased] — 16 dicembre 2026

### Aggiunto

- Inserimento manuale delle squadre dalla sezione Squadre, anche senza magliette.
- Upload, sostituzione e rimozione del logo squadra con ottimizzazione WebP e salvataggio locale in `uploads/teams/`.
- Integrazione opzionale API-Football con chiave configurabile dalle Impostazioni, verifica connessione, ricerca squadre per nome (min. 3 caratteri), ricerca campionati e import per campionato + stagione.
- Import idempotente delle squadre con deduplicazione per ID API-Football, collegamento delle squadre manuali omonime, download locale dei loghi e report degli avvisi.
- Migrazione schema v2 additiva per logo e riferimenti esterni delle squadre; backup/ripristino e pulizia file orfani aggiornati.
- Workflow GitHub Actions per lint, typecheck, test backend, build ed E2E; template issue/PR, Dependabot, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`.
- Screenshot dell'interfaccia desktop e mobile in `docs/screenshots/` e galleria in `docs/SCREENSHOTS.md`.

### Modificato

- La pagina Stampa etichette resta dentro `AppShell`: sidebar e navigazione restano visibili e in stampa vengono nascosti automaticamente shell e controlli.
- L'inserimento rapido è il default in Aggiungi maglietta; il pulsante con il fulmine mostra i campi completi. La modifica di una scheda mostra sempre tutti i campi.
- Documentazione aggiornata: README, architettura, API, database, deploy, performance, roadmap, piano, ZimaOS target.

### Corretto

- Le squadre senza magliette non sono più escluse dall'elenco e dai filtri Club/Nazionali.
- Le risposte vuote API-Football (`204 No Content`) vengono gestite come risultati vuoti.
- Dati persistenti, upload, backup, temporanei e database sono creati e mantenuti con permessi owner-only (`700`/`600`); all'avvio vengono corretti anche i permessi permissivi di installazioni esistenti. Dockerfile crea `/data` a `700`.
- Cache PWA dei media rimossa su logout, sessione scaduta (401) e cambio password tramite `caches.delete` e messaggio al service worker; i media protetti usano `Cache-Control: private, no-store`, gli originali sono esclusi dalla cache del service worker e logout/cambio password/401 inviano `Clear-Site-Data: "cache"`. Documentato il comportamento su dispositivi condivisi.
- Log richiesta minimizzati: `LOG_LEVEL` predefinito `warn` (nessun log delle richieste normali); a `info`/`debug` vengono registrati solo metodo, path senza query, stato e durata, senza IP/porta remota, header, body o risposte. Redazione wildcard di tutti gli header (`x-setup-token`, `x-csrf-token`, `x-apisports-key` e futuri) e dei campi `password`/`token`/`apiFootballKey`; retention Docker `json-file` `10m` × 3 documentata, nessun log in `/data` o backup.

### Sicurezza

- Tracciati nella issue [#50](https://github.com/dms1e4/KitVault/issues/50) gli advisory npm rilevati su dipendenze esistenti (`npm audit`: 14 totali, 9 runtime con `--omit=dev`; dettagli e piano in `PIANO.md` §3.10). Remediation da pianificare e verificare; nessun `npm audit fix --force` eseguito.

### Dipendenze e CI

- CI GitHub: `npm run typecheck` e `npm test` compilano prima `@kitvault/shared`; il workflow compila esplicitamente il pacchetto condiviso e il selettore E2E del dettaglio è limitato al breadcrumb `Percorso`/tabella per evitare ambiguità strict mode.
- Aggiornamenti Dependabot verificati e uniti: `actions/checkout@v7`, `actions/setup-node@v7`, `postcss` 8.5.35, `dotenv` 18.0.10, `concurrently` 10.1.0, `archiver` 8.0.0 con `@types/archiver` 8.0.0, `@eslint/js` 10.0.1 con `eslint` 10.17.0.
- `archiver` 8 usa export ESM: backup e test usano `new ZipArchive(...)` invece della factory predefinita.
- ESLint 10 ha attivato nuove regole raccomandate: gli errori rilanciati includono `cause` e sono state rimosse assegnazioni ridondanti in API-Football, import/export e duplicazione magliette.

## [1.0.0] — 28 novembre 2026

### Aggiunto

- Rilascio iniziale self-hosted: catalogazione magliette, fotografie con Sharp/HEIC, ricerca FTS5, filtri, viste salvate, posizioni gerarchiche, QR e stampa etichette A4, dashboard e statistiche.
- Import/export CSV/JSON, backup ZIP con snapshot SQLite, ripristino validato, PWA offline fallback, auth locale con CSRF e rate limit.
- Immagine Docker multi-stage non-root, Compose, healthcheck, 55 test backend e 15 test E2E Playwright.
