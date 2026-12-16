# Roadmap KitVault

## Versione 1.0 — completata

La prima versione è funzionalmente completa rispetto ai requisiti:

- catalogazione completa con identificativi permanenti;
- fotografie con Sharp, EXIF, HEIC nel container, thumbnail/display/originale;
- ricerca FTS5, filtri combinabili, ordinamento, paginazione, viste salvate;
- posizioni gerarchiche con capienza, occupazione, storico e prevenzione cicli;
- QR code locali e stampa etichette A4;
- dashboard e statistiche interattive;
- import/export CSV/JSON, backup ZIP e ripristino sicuro;
- autenticazione locale, CSRF, rate limit, utente non root;
- PWA installabile con fallback offline;
- Docker Compose, healthcheck, documentazione, test e benchmark.

## Evoluzioni consegnate dopo la 1.0 (15–16 dicembre 2026)

Queste voci non erano nella 1.0 iniziale e sono state implementate e testate in locale, con distribuzione prevista sul target ZimaOS:

- Stampa etichette dentro la shell dell'app con barra laterale sempre disponibile; in stampa vengono nascosti automaticamente shell e controlli.
- Inserimento rapido predefinito nella creazione maglietta, con toggle tramite il pulsante fulmine per i campi completi; modifica scheda sempre completa.
- Sezione Squadre ampliata: inserimento manuale, upload/sostituzione/rimozione logo, squadre senza magliette visibili, migrazione schema v2 additiva, backup e pulizia orfani.
- Integrazione opzionale API-Football: chiave salvata sul server e inseribile dalla UI, verifica connessione, ricerca squadre per nome, ricerca campionati, import per campionato + stagione, deduplicazione e download locale dei loghi.

## Possibili evoluzioni future

Queste voci non sono implementate e non devono essere considerate promesse. Sono ordinate per valore/complessità e richiedono, prima di ogni implementazione, criteri di accettazione, impatto su dati persistenti, privacy, backup e test.

### 1.1 — qualità della vita

- [ ] Internazionalizzazione completa: dizionario inglese, selettore lingua e migrazione delle stringhe inline.
- [ ] Drag & drop nativo per riordinare fotografie e posizioni.
- [ ] Editing massivo dei campi residui (misure, patch, tag) con un editor dedicato.
- [ ] Unione/merge di schede duplicate con regole esplicite per foto, relazioni, storico e conflitti.
- [ ] Filtri preimpostati per tag e patch, con conteggi.
- [ ] Esportazione PDF del catalogo o di una selezione.
- [ ] Layout etichette personalizzabile (dimensioni, margini, logo).
- [ ] Scansione QR interna tramite fotocamera con apertura diretta della scheda.
- [ ] Backup pianificati (cron interno) con retention configurabile.
- [ ] Pulizia automatica controllata delle directory `*-pre-restore-*`, con protezioni per dati recenti, unici o ancora necessari al rollback.
- [ ] Eliminazione chiara e immediata delle squadre aggiunte manualmente o importate da API-Football, con conferma esplicita, gestione delle magliette collegate e rimozione del logo (issue [#51](https://github.com/dms1e4/KitVault/issues/51)).

### 1.2 — infrastruttura e affidabilità

- [ ] Riduzione dell'immagine Docker con bundling backend (es. esbuild), mantenendo Sharp/better-sqlite3 nativi e HEIC; misurare ARM64 e AMD64. Nota: la build `amd64` su ZimaOS con legacy builder è già stata misurata a ~240 MiB, mentre la build locale ARM64 è ~356 MiB.
- [ ] Valutare un'immagine distroless come variante, includendo e testando correttamente `libheif` e tutte le librerie native necessarie.
- [ ] Storage fotografico configurabile su percorso esterno/NAS, mantenendo path sicuri, backup/ripristino coerenti e compatibilità con installazioni esistenti.
- [ ] Healthcheck arricchito con spazio disco e stato backup, senza esporre dati sensibili o dati personali.
- [ ] Metriche Prometheus opzionali e self-hosted, disattivate di default, senza telemetria esterna.
- [ ] Test di restore automatico periodico su database temporaneo, con isolamento, cleanup sicuro, limiti di risorse e allarme in caso di errore.

### 1.3 — consultazione e mobile

- [ ] Cache offline in sola lettura delle schede visitate; definire scadenza, invalidazione, protezione dei dati locali e comportamento logout/dispositivo condiviso. Non introdurre sincronizzazione bidirezionale.
- [ ] Condivisione opt-in di una scheda tramite link firmato temporaneo, senza esporre l'intera app; definire revoca, scadenza, minimizzazione e modello di minaccia.
- [ ] Valutare QR firmati per consultazione senza login, con revisione di sicurezza e scelta esplicita dei campi/foto visibili.
- [ ] Confronto affiancato di due magliette (misure e foto).
- [ ] Timeline visuale della collezione.
- [ ] Suggerimenti locali di completamento campi basati sui dati esistenti, senza AI esterna e senza sovrascrivere dati senza conferma.

### 2.0 — app native standalone macOS e Windows

**Obiettivo:** offrire KitVault come applicazione desktop per macOS e Windows che salva tutti i dati in locale sul computer, senza richiedere server, Docker o connessione a Internet.

- [ ] Scegliere e motivare lo stack (es. Tauri o Electron + core condiviso) valutando dimensione, sicurezza, accesso SQLite/Sharp nativi, aggiornamenti e packaging.
- [ ] Riusare lo stesso modello dati e gli stessi servizi di dominio (schema versionato, migrazioni additive, ID permanenti, ricerca FTS5, foto su filesystem, backup ZIP).
- [ ] Definisci directory dati persistente per piattaforma (es. `Application Support` su macOS, `%LOCALAPPDATA%` su Windows) con indicazione visibile all'utente, backup facilitato e disinstallazione che **non** cancelli silenziosamente i dati.
- [ ] Esperienza single-user locale senza login obbligatorio, oppure login locale opzionale con protezione dei dati; importazione di un backup ZIP KitVault esistente.
- [ ] Gestire atomicità e crash-safety: transazioni SQLite, WAL, checkpoint, scrittura file temporanea + rename atomico, verifica integrità all'avvio, recovery da backup.
- [ ] Firma del codice, notarizzazione macOS, installer Windows firmato, aggiornamenti opt-in e verificati; nessuna telemetria.
- [ ] Testare aggiornamenti dell'app con migrazioni, rollback documentato, backup automatico consigliato e verifica su dataset da 5.000+ schede.

### 2.1 — dati persistenti e privacy delle API (principi permanenti)

**Dati persistenti**

- [ ] Considerare i dati dell'utente la priorità assoluta: nessuna operazione distruttiva silenziosa, nessun backup cancellato automaticamente senza regole esplicite.
- [ ] Backup pre-migrazione/pre-ripristino sempre creato e verificato; ripristino validato prima di toccare i dati attivi.
- [ ] Versionamento schema e backup compatibile anche tra server, app native e future versioni; rifiutare archivi di schema più recente.
- [ ] Documentare chiaramente percorsi dati, formato backup, limiti (originali foto, upload, retention) e procedura di recovery d'emergenza.

**Privacy delle API**

- [ ] Chiavi e segreti mai nei log, nei crash report, negli screenshot o nei file di configurazione condivisi; nelle app native usare Portachiavi macOS / Windows Credential Manager, sul server valutare storage segreto separato o cifratura rispetto al DB.
- [ ] I backup completi non dovrebbero contenere segreti in chiaro: la chiave API-Football è ora in un file locale escluso da backup/export (F2); restano da valutare cifratura at-rest e la gestione dei backup storici creati prima del 16 dicembre 2026, che possono ancora contenere la vecchia chiave nel DB.
- [ ] Ogni integrazione esterna è opt-in, disattivata per default, con elenco chiaro di host contattati e dati inviati; nessuna chiamata in background senza consenso.
- [ ] Timeout, limiti di dimensione, allowlist di domini, validazione delle risposte, redazione log e pulsante di revoca della chiave.
- [ ] Nessuna telemetria, analytics, crash reporting remoto o pubblicità. Eventuali metriche solo self-hosted e opt-in.

### 2.2 — riconoscimento fotografico con AI (opzionale, privacy-first)

**Obiettivo:** scattando o caricando una foto di una maglietta, ottenere proposte per identificarla e catalogarla — anno/stagione, colori dominanti, squadra, brand/sponsor, tipologia, nome e numero del giocatore se presenti, patch e altre caratteristiche — sempre con conferma dell'utente.

**Modalità possibili**

1. **API compatibile OpenAI (esterna, opt-in):** base URL, modello e chiave configurabili dall'utente (es. endpoint self-hosted o provider compatibile). L'invio della foto avviene solo dopo azione esplicita e consenso chiaro; mostrare quale endpoint riceve l'immagine.
2. **Modello locale piccolo:** modello di visione/OCR eseguito sul server o direttamente nell'app standalone, senza inviare immagini a Internet. Download del modello separato, opt-in, con verifica checksum, requisiti hardware e fallback su CPU; nessun modello pesante di default nell'immagine base.

**Requisiti e limiti**

- [ ] Funzionalità disattivata di default; l'app resta completamente usabile senza AI e senza Internet.
- [ ] Nessun salvataggio automatico: mostrare suggerimenti con confidenza, fonte e campi proposti; l'utente accetta/modifica solo ciò che vuole. Non sovrascrivere campi esistenti senza conferma.
- [ ] Separare chiaramente il riconoscimento visivo dalla verifica di autenticità: l'AI non dichiara mai “originale” o “autentica” in modo definitivo.
- [ ] Prima dell'invio esterno rimuovere metadati EXIF/GPS e ridimensionare l'immagine; non inviare foto di altre schede o dati personali non necessari.
- [ ] Per API esterne: chiave lato server/portachiavi, timeout, limiti di costo/richieste, redazione log, gestione errori e rate limit, nessuna condivisione di cronologia o dataset con il provider.
- [ ] Per modello locale: isolamento del processo/risorse, limiti CPU/RAM/GPU, comportamento offline, nessuna telemetria e nessun addestramento sui dati dell'utente.
- [ ] Test con provider finto (mock) per flusso UI/API, test OCR/classificazione su immagini sintetiche, verifica che nessuna chiamata parta quando la funzione è spenta e che nessuna chiave compaia in log/backup/risposte.
- [ ] Misurare impatto su immagine/app nativa, prestazioni su 5.000+ schede e dispositivi senza GPU.

## Esplicitamente fuori scope

- Marketplace, aste, pagamenti.
- Social network, feed, commenti, chat.
- App native iOS/Android (le app native previste sono desktop macOS/Windows; il mobile resta PWA).
- Autenticazione cloud obbligatoria, account multi-dispositivo o sincronizzazione cloud.
- Scraping di siti esterni o aggiornamento automatico del valore di mercato.
- Integrazioni con servizi a pagamento obbligatorie o dipendenze cloud per il funzionamento ordinario.
- Multiutente con ruoli complessi; l'app resta personale.
- Riconoscimento AI come verifica automatica di autenticità o sostituzione del giudizio dell'utente.

## Principi per le evoluzioni

1. Nessuna dipendenza cloud obbligatoria; integrazioni esterne solo opzionali e on-demand.
2. Migrazioni additive e backup compatibili; nessun dato perso in aggiornamenti o ripristini.
3. Testare ogni modifica a schema, backup/ripristino, ricerca, persistenza e sicurezza.
4. Non introdurre astrazioni o servizi prima che siano realmente necessari.
5. Ogni nuova feature deve funzionare con 5.000+ schede e su iPhone.
6. Privacy e consenso esplicito prima di qualunque invio di dati o immagini all'esterno.
7. La documentazione e i test fanno parte della feature, non sono un extra.
