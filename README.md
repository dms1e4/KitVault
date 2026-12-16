# KitVault

**KitVault** è un'applicazione self-hosted e **local-first** per catalogare, fotografare, ricercare e organizzare fisicamente una collezione personale di magliette da calcio.

Nasce per un singolo collezionista che vuole i propri dati a casa propria: database **SQLite** con WAL e ricerca **FTS5**, fotografie su filesystem, backup ZIP ripristinabili, interfaccia interamente in italiano, responsive e installabile come **PWA**. Il funzionamento ordinario non richiede Internet, non usa CDN, non include telemetria e non invia dati a servizi esterni. L'unica integrazione esterna prevista è **API-Football**, opzionale e inattiva finché l'utente non inserisce una chiave e avvia esplicitamente una ricerca o un import.

Stack: **React 19 + Vite + Tailwind CSS · Fastify 5 · Node.js 22 · TypeScript strict · SQLite/FTS5 · Sharp** · Licenza **MIT**.

---

## Obiettivo e principi

KitVault vuole rendere semplice e durevole la gestione di una collezione di magliette da calcio, senza trasformarla in un servizio cloud:

- **Il catalogo è tuo:** ID permanenti (`KIT-0001`, …), dati relazionali leggibili, file immagine esportabili e backup completi.
- **Local-first prima di tutto:** il core funziona in LAN o sul singolo computer senza account esterni, abbonamenti o Internet.
- **Integrazioni opzionali:** API-Football è utile solo se configurata; nessuna chiamata parte senza azione dell'utente e senza chiave salvata sul server.
- **Privacy come requisito:** nessuna telemetria, nessun analytics, nessun segreto hardcoded, chiavi escluse da risposte e log.
- **Dati persistenti al centro:** migrazioni additive e versionate, backup consistente con `db.backup`, ripristino validato e pre-backup automatico.
- **Usabilità quotidiana:** inserimento rapido predefinito, ricerca e filtri veloci, stampa etichette A4 con QR, esperienza mobile curata.
- **Evoluzione responsabile:** app native macOS/Windows e riconoscimento fotografico con AI restano obiettivi futuri documentati, con privacy e consenso esplicito come vincoli di progetto.

---

## Anteprima

![Dashboard KitVault](docs/screenshots/dashboard.png)

| Collezione                                     | Dettaglio maglietta                                       |
| ---------------------------------------------- | --------------------------------------------------------- |
| ![Collezione](docs/screenshots/collection.png) | ![Dettaglio maglietta](docs/screenshots/shirt-detail.png) |

| Squadre e loghi                                | Stampa etichette A4                                                |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| ![Squadre e loghi](docs/screenshots/teams.png) | ![Stampa etichette con sidebar](docs/screenshots/print-labels.png) |

| Esperienza mobile                                            | Impostazioni API-Football                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| ![Collezione mobile](docs/screenshots/mobile-collection.png) | ![Impostazioni API-Football](docs/screenshots/api-football-settings.png) |

Tutti gli screenshot sono catturati dall'interfaccia reale con dati sintetici in un'istanza demo isolata. Galleria completa in [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md).

---

## Indice

- [Obiettivo e principi](#obiettivo-e-principi)
- [Anteprima](#anteprima)
- [Funzionalità](#funzionalità)
- [Stack tecnologico](#stack-tecnologico)
- [Requisiti](#requisiti)
- [Avvio rapido con Docker](#avvio-rapido-con-docker)
- [Primo accesso](#primo-accesso)
- [Installazione locale per sviluppo](#installazione-locale-per-sviluppo)
- [Installazione su ZimaOS](#installazione-su-zimaos)
- [Accesso da iPhone, Tailscale e HTTPS](#accesso-da-iphone-tailscale-e-https)
- [Installazione PWA su iPhone](#installazione-pwa-su-iphone)
- [Configurazione](#configurazione)
- [API-Football e privacy](#api-football-e-privacy)
- [Volumi e dati persistenti](#volumi-e-dati-persistenti)
- [Backup e ripristino](#backup-e-ripristino)
- [Aggiornamento](#aggiornamento)
- [Importazione ed esportazione](#importazione-ed-esportazione)
- [Sicurezza](#sicurezza)
- [Prestazioni](#prestazioni)
- [Comandi di sviluppo e testing](#comandi-di-sviluppo-e-testing)
- [Struttura del repository](#struttura-del-repository)
- [Documentazione](#documentazione)
- [Roadmap e visione futura](#roadmap-e-visione-futura)
- [Contribuire e sicurezza](#contribuire-e-sicurezza)
- [Troubleshooting](#troubleshooting)
- [Limiti noti e scelte consapevoli](#limiti-noti-e-scelte-consapevoli)
- [Licenza](#licenza)

---

## Funzionalità

### Catalogazione

- Identificativi permanenti generati automaticamente (`KIT-0001`, `KIT-0002`, …) mai riutilizzati.
- Tutti i campi della scheda: squadra, categoria, nazione, campionato, stagione, tipologia, brand, taglia (anche personalizzata), vestibilità del modello e personale, misure, personalizzazione, nome, numero, sponsor, patch, autenticità, versione commerciale, codice prodotto, condizioni, cartellino, prezzi, data e provenienza d'acquisto, utilizzo, preferita, stato, posizione fisica, tag, note, fotografie.
- Campi opzionali realmente opzionali: una scheda può essere salvata anche solo con la squadra. I dati mancanti restano “non indicati” e non vengono inventati.
- Distinzione netta tra **autenticità** (originale / riproduzione non ufficiale / da verificare) e **versione commerciale** (Stadium/Fan, Authentic/Player, Match Issue, Match Worn, Retro, Sconosciuta).
- Inserimento rapido predefinito per le nuove magliette, con passaggio ai campi completi tramite il pulsante con il fulmine; inserimento consecutivo con mantenimento dei campi comuni, duplicazione, modifica massiva, spostamento massivo.
- Cestino con ripristino ed eliminazione definitiva protetta da conferma.
- Segnalazione di potenziali duplicati senza bloccare il salvataggio.

### Fotografie

- Più fotografie per maglietta: fronte, retro, etichetta interna, cartellino, codice prodotto, dettaglio, difetto, altro.
- Upload multiplo, drag & drop e acquisizione dalla fotocamera su smartphone.
- Gestione EXIF/auto-orientamento tramite Sharp, generazione di thumbnail e immagine ottimizzata WebP; originale opzionale secondo la preferenza.
- HEIC/HEIF da iPhone supportato nell'immagine Docker ufficiale tramite `libheif-tools`; fuori da Docker viene restituito un errore chiaro se il convertitore non è disponibile.
- Riordinamento, fotografia principale, rotazione, eliminazione, viewer a schermo intero con zoom.
- Nessun BLOB nel database: file su filesystem, metadati nel DB.

### Ricerca, filtri e viste

- Ricerca full-text FTS5 su squadra, stagione, giocatore, numero, brand, codice, codice prodotto, tag, note, patch e paesi/campionati.
- Filtri combinabili per tutti i principali attributi, prezzo, anno d'acquisto, presenza foto e posizione, stato, archivio.
- Ordinamento per squadra, stagione, data d'acquisto, data d'inserimento, prezzo, valore, identificativo, ultima modifica.
- Viste personalizzate salvate.
- Tre modalità di consultazione: galleria (predefinita), lista compatta, tabella dettagliata.

### Organizzazione fisica

- Gerarchia libera di stanze, armadi, ripiani, cassetti, contenitori e altro.
- Codici posizione automatici, descrizione, fotografia, capienza stimata, conteggio magliette e percentuale di occupazione.
- Spostamento singolo e massivo, storico degli spostamenti con snapshot delle posizioni.
- Blocco dei cicli gerarchici.
- Eliminazione di una posizione senza eliminare le magliette: diventano “senza posizione” e lo spostamento viene registrato.
- Vista d'insieme grafica e vista ad albero.

### Squadre e loghi

- Inserimento manuale di nuove squadre dalla sezione Squadre, anche senza magliette, con upload opzionale del logo (PNG/JPEG/WebP ottimizzato in WebP e salvato sul server).
- Rinomina, sostituzione o rimozione del logo; le squadre senza magliette restano visibili.
- Integrazione **opzionale** con API-Football: chiave API configurabile dalle Impostazioni, verifica connessione, ricerca per nome (min. 3 caratteri) e import per campionato + stagione.
- I loghi restituiti da API-Football vengono scaricati lato server, validati con Sharp e salvati localmente: nessun hotlink e nessuna dipendenza dalla CDN esterna a runtime.
- Import idempotente: collega le squadre manuali omonime, non duplica quelle già importate e segnala eventuali loghi non scaricati. L'app resta pienamente utilizzabile offline con inserimento manuale.

### QR code ed etichette

- QR generati localmente (libreria `qrcode`, nessun servizio esterno) per magliette e posizioni.
- Pagina di stampa A4 con formati 2×4, 3×8, 2×6 e 4×10, selezione multipla, nome, codice e QR.
- La pagina di stampa resta dentro l'interfaccia con barra laterale e navigazione; in stampa vengono nascosti automaticamente tutti i controlli e viene prodotto solo il foglio etichette.
- URL configurabile per rete locale o Tailscale.

### Dashboard e statistiche

- Conteggi reali: totale, squadre, nazionali, nazioni, originali, riproduzioni, da verificare, mai indossate, preferite, da vendere, spesa, valore, foto mancanti, posizioni mancanti, archiviate, cestino.
- Grafici interattivi per squadra, campionato, nazione, brand, stagione, taglia, vestibilità, autenticità, tipologia e altre dimensioni.
- Crescita della collezione, spesa per anno, occupazione fisica.
- I prezzi mancanti sono distinti dagli importi pari a zero.

### Import, export e backup

- Export CSV/JSON, modello CSV, import con anteprima, validazione, report errori e gestione duplicati.
- Backup ZIP completo e consistente (snapshot SQLite + fotografie + configurazioni + versione schema), scaricabile o conservato sul server. La chiave API-Football è salvata in `/data/secrets/api-football.key` (file `600` in directory `700`) ed è esclusa da backup ed export; i backup creati prima del 16 dicembre 2026 possono invece contenerla nel DB: conservali in modo protetto, ruota la chiave ed eliminali.
- Ripristino da interfaccia con validazione dell'archivio, conferma esplicita, backup preventivo e protezione da path traversal/symlink/zip bomb.
- Backup server multipli con download ed eliminazione.

### Esperienza

- Design system con tema chiaro/scuro, palette neutra e accento verde, font Sora/Inter serviti localmente, icone Lucide.
- Interfaccia completamente italiana, responsive, con barra inferiore su smartphone e pulsanti raggiungibili.
- PWA installabile con service worker, pagina offline e cache delle risorse statiche. Le varianti derivate dei media (thumbnail, display, loghi) sono in cache per la sessione attiva e vengono rimosse su logout, sessione scaduta e cambio password; gli originali non vengono mai memorizzati nella cache del service worker.
- Skeleton loader, stati vuoti, feedback toast, conferme, animazioni leggere.

---

## Stack tecnologico

| Livello     | Tecnologia                                                                     |
| ----------- | ------------------------------------------------------------------------------ |
| Frontend    | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS, Lucide |
| Backend     | Node.js 22 LTS, TypeScript, Fastify 5                                          |
| Database    | SQLite con WAL, driver `better-sqlite3`, migrazioni versionate                 |
| Ricerca     | SQLite FTS5 (`unicode61`, prefissi)                                            |
| Validazione | Zod                                                                            |
| Immagini    | Sharp, `heif-convert` (libheif) nell'immagine Docker                           |
| QR          | `qrcode`, generazione locale                                                   |
| Backup      | `better-sqlite3` backup API, `archiver`, `unzipper`                            |
| Test        | Vitest (integrazione backend), Playwright (E2E desktop e mobile)               |
| Deploy      | Docker multi-stage, Docker Compose, utente non root                            |

Scelte deliberate: niente microservizi, niente Redis/PostgreSQL, niente CDN, niente telemetria, niente servizi di autenticazione esterni.

---

## Requisiti

### Produzione (Docker)

- ZimaOS, Linux, macOS o altro host con Docker e Docker Compose.
- Almeno 1 GB di RAM libera (consigliati 2 GB); l'istanza a riposo usa poche decine di MB.
- Spazio disco in base alle fotografie: una foto ottimizzata pesa tipicamente 100–500 KB, l'originale opzionale può pesare diversi MB.
- Porta host libera (predefinita **3080**).
- Accesso alla rete locale. Per PWA e fotocamera da iPhone: **HTTPS** (Tailscale o reverse proxy).

### Sviluppo

- Node.js 22 LTS o superiore (testato con Node 24).
- npm 10+.
- Build tools per moduli nativi (`better-sqlite3`, `sharp`) se non sono disponibili prebuild per la piattaforma.

---

## Avvio rapido con Docker

```bash
git clone <url-del-repository> kitvault
cd kitvault
cp .env.example .env
# Apri .env e imposta almeno KITVAULT_DATA_DIR e KITVAULT_PORT

docker compose up -d --build
```

Apri `http://IP-DEL-SERVER:3080`.

Al primo avvio non esistono credenziali predefinite. KitVault mostra la procedura di creazione dell'account amministratore. La configurazione è consentita dalla rete locale; per completarla da remoto occorre impostare un `KITVAULT_SETUP_TOKEN` (vedi [Configurazione](#configurazione)).

Comandi utili:

```bash
docker compose ps
docker compose logs -f kitvault
docker compose down
```

I dati persistono nel volume definito da `KITVAULT_DATA_DIR`, anche dopo `docker compose down` e la ricreazione del container.

### Build e pubblicazione manuale dell'immagine

```bash
# Build locale
docker build -t kitvault:1.0.0 .

# Test rapido
docker run --rm -p 3080:8080 -v "$PWD/data:/data" kitvault:1.0.0

# Pubblicazione su GitHub Container Registry (facoltativa)
echo "$GHCR_TOKEN" | docker login ghcr.io -u IL_TUO_UTENTE --password-stdin
docker tag kitvault:1.0.0 ghcr.io/IL_TUO_UTENTE/kitvault:1.0.0
docker push ghcr.io/IL_TUO_UTENTE/kitvault:1.0.0
```

Il registry non è necessario: ZimaOS può costruire l'immagine localmente dal `Dockerfile`. Con GHCR è possibile distribuire l'immagine già pronta e usare solo `image:` nel compose.

---

## Primo accesso

1. Apri KitVault da un dispositivo nella stessa rete locale.
2. Inserisci nome utente (3–40 caratteri) e una password di almeno 10 caratteri.
3. Se richiesto, inserisci il token di configurazione impostato in `KITVAULT_SETUP_TOKEN`.
4. Dopo la creazione dell'account verrai autenticato e potrai iniziare a inserire magliette.

Per motivi di sicurezza il setup remoto senza token è bloccato. Se hai già completato il setup, l'endpoint non può essere riutilizzato. Per reimpostare l'account occorre intervenire sul database (operazione sconsigliata) o ripristinare un backup.

---

## Installazione locale per sviluppo

```bash
npm ci
npm run dev
```

- Frontend Vite: `http://localhost:5173`
- Backend API: `http://localhost:8080`
- Database e upload in `.data/` (creati automaticamente)
- Vite inoltra `/api` e `/media` al backend.

Build di produzione locale:

```bash
npm run build
NODE_ENV=production npm start
# http://localhost:8080 — il backend serve frontend/dist
```

Seed sintetico opzionale (non eseguito automaticamente in produzione):

```bash
# 20, 100, 1000 o 5000 magliette
npm run seed -- --count 1000

# Directory dati e credenziali esplicite
npm run seed -- --count 5000 --data-dir ./.data-demo --user admin --password 'PasswordDemo123!'
```

Se non viene fornita una password, il seed ne genera una casuale e la stampa a terminale. I dati dimostrativi non vengono mai inseriti automaticamente nell'installazione di produzione.

---

## Installazione su ZimaOS

### Opzione A — build locale tramite terminale (consigliata se non usi un registry)

```bash
# 1. Cartella persistente e permessi
sudo mkdir -p /DATA/AppData/KitVault/data
sudo chown -R 1000:1000 /DATA/AppData/KitVault

# 2. Sorgenti in una cartella separata
sudo mkdir -p /DATA/AppData/KitVault/src
cd /DATA/AppData/KitVault/src
# copia qui il repository (git clone, upload, ecc.)

# 3. Configurazione
cp .env.example .env
nano .env
# KITVAULT_DATA_DIR=/DATA/AppData/KitVault/data
# KITVAULT_PORT=3080
# KITVAULT_UID=1000
# KITVAULT_GID=1000

# 4. Avvio
docker compose up -d --build
docker compose ps
```

Apri `http://IP-ZIMAOS:3080`.

### Opzione B — immagine GHCR + compose senza build

Su un computer con Docker:

```bash
docker build -t kitvault:1.0.0 .
docker tag kitvault:1.0.0 ghcr.io/TUO_UTENTE/kitvault:1.0.0
docker push ghcr.io/TUO_UTENTE/kitvault:1.0.0
```

Su ZimaOS crea `/DATA/AppData/KitVault/docker-compose.yml`:

```yaml
services:
  kitvault:
    image: ghcr.io/TUO_UTENTE/kitvault:1.0.0
    container_name: kitvault
    restart: unless-stopped
    user: '1000:1000'
    ports:
      - '3080:8080'
    environment:
      NODE_ENV: production
      DATA_DIR: /data
      PORT: 8080
      TZ: Europe/Rome
      COOKIE_SECURE: 'false'
      KITVAULT_SETUP_TOKEN: ''
    volumes:
      - /DATA/AppData/KitVault/data:/data
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
      interval: 30s
      timeout: 5s
      start_period: 20s
      retries: 3
```

```bash
cd /DATA/AppData/KitVault
sudo chown -R 1000:1000 data
docker compose up -d
```

### Opzione C — importazione dall'interfaccia grafica ZimaOS

Nelle versioni di ZimaOS che offrono “Installazione personalizzata”, “Importa Docker Compose” o un editor Compose nell'app Docker:

1. Crea/incolla il contenuto di `compose.yaml` (oppure il compose ridotto dell'Opzione B).
2. Imposta il volume host su `/DATA/AppData/KitVault/data`.
3. Imposta la porta host `3080` e mantieni la porta container `8080`.
4. Aggiungi le variabili d'ambiente desiderate.
5. Avvia il progetto e controlla i log.
6. Se l'interfaccia non consente il bind della cartella perché i permessi sono di root, esegui una volta `sudo chown -R 1000:1000 /DATA/AppData/KitVault` e riavvia.

Le etichette dell'interfaccia possono variare tra versioni di ZimaOS: in assenza dell'importazione Compose, usa il terminale.

### Opzione D — sorgenti locali sul ZimaCube, senza GitHub né registry

Per aggiornare un'installazione ZimaOS senza pubblicare codice online si può costruire l'immagine `amd64` direttamente sul server e importare un compose che usa solo l'immagine locale:

```bash
# Sul PC: archivio sorgenti senza node_modules/dist/dati (tar GNU o bsdtar con --no-xattrs)
COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata -czf kitvault-src.tar.gz \
  --exclude='node_modules' --exclude='dist' --exclude='.data' --exclude='.e2e-data' \
  package.json package-lock.json tsconfig.base.json Dockerfile .dockerignore \
  shared backend frontend

# Trasferimento via SSH e build sul ZimaCube (amd64 nativo)
ssh utente@IP-ZIMAOS 'rm -rf /DATA/AppData/KitVault/src && mkdir -p /DATA/AppData/KitVault/src && tar -xzf - -C /DATA/AppData/KitVault/src' < kitvault-src.tar.gz
ssh utente@IP-ZIMAOS 'cd /DATA/AppData/KitVault/src && DOCKER_BUILDKIT=0 docker build --platform linux/amd64 -t kitvault:local .'
```

Poi importa nella UI ZimaOS il file [`compose.zimaos.yaml`](compose.zimaos.yaml), che usa:

- immagine locale `kitvault:local` (nessun `build:` né pull remoto);
- porta host `3088` → `8080` (modificala se occupata);
- volume `/DATA/AppData/KitVault/data:/data`;
- utente `999:1000` coerente con l'utente di ZimaOS (verifica UID/GID sul tuo host);
- `COOKIE_SECURE=false`, `TRUST_PROXY=false` per accesso diretto in LAN, senza Tailscale né Cloudflare.

Il container risultante mantiene il volume dati anche se lo stack viene ricreato dalla UI. Su ZimaOS il plugin Compose può risiedere in `/usr/lib/docker/cli-plugins/docker-compose` e non essere esposto come `docker compose`: la UI ZimaOS gestisce l'app Compose, mentre per build e diagnostica Docker basta il client `docker`.

### Permessi volume

KitVault applica automaticamente permessi owner-only: directory dati, database, upload, backup e tmp a `700`; database (inclusi WAL/SHM), fotografie, loghi, backup ZIP e temporanei a `600`. All'avvio corregge anche i dati esistenti creati da versioni precedenti. Il processo del container deve però essere proprietario del volume host: il default è UID/GID **1000** (`KITVAULT_UID`/`KITVAULT_GID`), mentre su ZimaOS il target usa `999:1000` (vedi `compose.zimaos.yaml`). Se vedi errori `EACCES`/`SQLITE_CANTOPEN` o di `chmod`:

```bash
# Sostituisci 999:1000 con l'UID/GID configurato per il container
sudo chown -R 999:1000 /DATA/AppData/KitVault/data
```

Se il tuo host usa un altro UID/GID, imposta `KITVAULT_UID` e `KITVAULT_GID` nel `.env` e applica lo stesso proprietario alla cartella. Non usare `chmod 777` come soluzione permanente. Per verificare che nessun dato sia leggibile da altri utenti:

```bash
find /DATA/AppData/KitVault/data -xdev -perm /077 -print   # nessun output atteso
```

Dettagli e verifica dall'interno del container in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Accesso da iPhone, Tailscale e HTTPS

Il funzionamento ordinario non richiede Internet. Tailscale è utile per raggiungere il server da fuori casa senza esporlo pubblicamente.

### Accesso in rete locale

Semplicemente `http://IP-SERVER:3080`. Funziona per navigare e inserire dati, ma **non** per installare la PWA o usare alcune API della fotocamera su iPhone: Safari richiede un contesto sicuro (HTTPS), con l'eccezione di `localhost`.

### Tailscale Serve (HTTPS nel tailnet)

Con Tailscale installato sull'host o su un dispositivo della rete:

```bash
tailscale up
tailscale serve --bg http://127.0.0.1:3080
tailscale serve status
```

Tailscale espone KitVault su un URL HTTPS del tipo `https://nome-macchina.tailnet-xxxx.ts.net`. Aggiorna la configurazione:

```env
COOKIE_SECURE=true
TRUST_PROXY=true
KITVAULT_SETUP_TOKEN=...   # solo se devi fare il setup da remoto
```

Poi imposta nelle Impostazioni di KitVault → Preferenze → **URL pubblico per QR code** lo stesso URL HTTPS, così i QR stampati apriranno l'indirizzo raggiungibile da iPhone.

Riavvia il container dopo aver cambiato le variabili d'ambiente. Usa ACL Tailscale per limitare l'accesso. **Non usare Tailscale Funnel** per esporre KitVault su Internet.

### Reverse proxy con HTTPS (Caddy)

Esempio Caddy sulla stessa rete:

```caddyfile
kitvault.example.local {
    reverse_proxy 127.0.0.1:3080
    encode gzip
}
```

Per un certificato pubblico serve un dominio e una validazione DNS/HTTP; per un certificato locale si può usare la CA interna di Caddy, ma iPhone deve considerarla attendibile (profilo CA installato e fidato). In alternativa, Tailscale fornisce un certificato già valido.

Configurazione KitVault corrispondente:

```env
COOKIE_SECURE=true
TRUST_PROXY=true
```

Note:

- `COOKIE_SECURE=true` senza HTTPS impedisce il login.
- Se il reverse proxy non inoltra correttamente gli header, imposta `TRUST_PROXY=false` e assicurati che il proxy invii `Host` e `X-Forwarded-Proto`.
- Non esporre la porta 3080 direttamente su Internet.

---

## Installazione PWA su iPhone

1. Assicurati di aprire KitVault tramite **HTTPS** (Tailscale è la via più semplice) e che il server sia raggiungibile.
2. In Safari tocca **Condividi** → **Aggiungi alla schermata Home**.
3. Apri l'icona KitVault dalla Home: partirà in modalità standalone.
4. Al primo accesso inserisci le credenziali; la sessione resta valida per 30 giorni.

Il service worker mette in cache le risorse statiche e mostra una pagina di fallback se il server locale non è raggiungibile. La lettura e la modifica dei dati richiedono il server: non è implementata una sincronizzazione offline.

I media protetti non usano la cache HTTP del browser (`Cache-Control: private, no-store`); le varianti derivate visitate possono restare nella cache PWA `kitvault-media` mentre la sessione è attiva e vengono eliminate su logout, sessione scaduta (401) e cambio password, insieme a `Clear-Site-Data: "cache"` lato server. Gli originali non entrano mai nella cache del service worker. Su **dispositivi condivisi** fai logout, chiudi le schede e, se necessario, cancella i dati del sito/browser (o usa un profilo dedicato) per rimuovere eventuali copie residue gestite dal browser o da versioni precedenti; `Clear-Site-Data` e la PWA richiedono HTTPS (o loopback).

Su desktop (Chrome/Edge) usa l'icona di installazione nella barra degli indirizzi, disponibile solo su HTTPS o `localhost`.

---

## Configurazione

Tutte le variabili possono essere impostate in `.env` o nell'ambiente del container.

| Variabile                       | Default                              | Descrizione                                                                                                            |
| ------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `KITVAULT_PORT`                 | `3080`                               | Porta host pubblicata da Compose.                                                                                      |
| `KITVAULT_DATA_DIR`             | `./data`                             | Cartella host montata su `/data`. ZimaOS: `/DATA/AppData/KitVault/data`.                                               |
| `KITVAULT_UID` / `KITVAULT_GID` | `1000`                               | Utente/gruppo con cui gira il container.                                                                               |
| `TZ`                            | `Europe/Rome`                        | Fuso orario per log e timestamp visualizzati.                                                                          |
| `DATA_DIR`                      | `/data`                              | Percorso dati **dentro** il container. Non cambiarlo con i volumi standard.                                            |
| `DB_PATH`                       | `$DATA_DIR/database/kitvault.sqlite` | Percorso database (override avanzato).                                                                                 |
| `UPLOADS_DIR`                   | `$DATA_DIR/uploads`                  | Fotografie.                                                                                                            |
| `BACKUPS_DIR`                   | `$DATA_DIR/backups`                  | Backup salvati sul server.                                                                                             |
| `TMP_DIR`                       | `$DATA_DIR/tmp`                      | File temporanei di elaborazione.                                                                                       |
| `FRONTEND_DIR`                  | `/app/frontend`                      | Build statica servita dal backend.                                                                                     |
| `COOKIE_SECURE`                 | `false`                              | `true` dietro HTTPS.                                                                                                   |
| `KITVAULT_SETUP_TOKEN`          | vuoto                                | Token richiesto per il setup iniziale remoto. Rimuovilo dopo il setup.                                                 |
| `ALLOW_REMOTE_SETUP`            | `false`                              | Consente il setup senza token da IP non privati. Sconsigliato.                                                         |
| `MAX_UPLOAD_MB`                 | `25`                                 | Limite iniziale per fotografia (modificabile da UI).                                                                   |
| `KEEP_ORIGINALS`                | `false`                              | Conserva gli originali caricati (modificabile da UI).                                                                  |
| `SESSION_DAYS`                  | `30`                                 | Durata della sessione.                                                                                                 |
| `LOG_LEVEL`                     | `warn`                               | `debug`, `info`, `warn`, `error`. Default `warn` (nessun log richiesta); `info` registra solo metodo/path senza query e stato, senza IP, header o body. |
| `TRUST_PROXY`                   | `true`                               | Fidati di `X-Forwarded-*` se dietro proxy. Disattiva se esposto direttamente e non necessario.                         |
| `KITVAULT_NO_RESTART`           | `false`                              | Solo test/sviluppo: non terminare il processo dopo un ripristino.                                                      |
| `SEED_PASSWORD`                 | —                                    | Usata solo dal comando seed.                                                                                           |
| `NODE_ENV`                      | —                                    | `production` in Docker.                                                                                                |
| `API_FOOTBALL_BASE_URL`         | `https://v3.football.api-sports.io`  | Override test dell'endpoint API-Football; in produzione serve HTTPS, HTTP solo con `NODE_ENV=test` su loopback.        |
| `API_FOOTBALL_MEDIA_BASE_URL`   | `https://media.api-sports.io`        | Override test della base URL loghi API-Football; in produzione serve HTTPS, HTTP solo con `NODE_ENV=test` su loopback. |

Impostazioni modificabili dall'interfaccia (salvate nel database):

- Titolo della collezione.
- URL pubblico per QR code.
- Conservazione degli originali.
- Dimensione massima upload (1–100 MB).
- Formato predefinito etichette.
- Chiave API-Football opzionale (salvata lato server in `/data/secrets/api-football.key` con permessi `600`, fuori dal database e da backup/export; mai restituita dalla API).
- Tema chiaro/scuro/sistema (solo dispositivo).

> La modifica di `MAX_UPLOAD_MB` e `KEEP_ORIGINALS` dall'ambiente definisce il valore iniziale; l'interfaccia ha precedenza dopo il primo salvataggio.

---

## API-Football e privacy

L'integrazione con [API-Football](https://www.api-football.com/) è **opzionale e spenta per default**. Serve per cercare squadre e importarne nome e logo; l'inserimento manuale e tutto il resto dell'app funzionano senza chiave e senza Internet.

**Attivazione**

1. Apri **Impostazioni → Preferenze → API-Football (opzionale)**.
2. Inserisci la chiave API e premi **Salva chiave**.
3. Premi **Verifica connessione** per leggere piano e richieste residue.
4. Da **Squadre → Importa da API-Football** cerca per nome (min. 3 caratteri) oppure cerca un campionato e importa per campionato + stagione.

**Privacy e sicurezza**

- La chiave resta sul server: non viene mai restituita dalle API di KitVault, non viene mostrata dopo il salvataggio e non viene scritta nei log.
- La chiave è salvata fuori dal database in `/data/secrets/api-football.key` (file `600` in directory `700`, escluso da backup, export, `settings.json` e manifest). Le versioni precedenti al 16 dicembre 2026 la salvavano nella tabella `settings`: all'avvio la chiave viene migrata nel file e DB/WAL/pagine libere vengono bonificati, ma i backup già creati prima dell'aggiornamento possono ancora contenerla nel proprio `database.sqlite`. Il file segreto non è cifrato at-rest: protegge da backup/export ma resta leggibile a chi ha accesso allo stesso UID, a root o al disco.
- Le chiamate verso API-Football partono solo dal backend, solo dopo un'azione esplicita dell'utente e solo verso endpoint HTTPS (`https://v3.football.api-sports.io` e `https://media.api-sports.io` predefiniti) con header `x-apisports-key`. In produzione `http://` viene rifiutato; gli override di test sono ammessi solo con `NODE_ENV=test` e verso loopback.
- **Revoca o rotazione della chiave:** rimuovila con **Rimuovi chiave** in Impostazioni, revocala su API-Football, elimina i backup, le copie `*-pre-restore-*`, gli export e le copie host creati prima dell'aggiornamento o che possono contenerla; poi inserisci la nuova chiave e crea un nuovo backup.
- I loghi vengono scaricati dal server esclusivamente da `https://media.api-sports.io`, validati con Sharp e salvati in `uploads/teams/` come WebP. Il browser non contatta la CDN esterna e non c'è hotlink.
- Nessuna telemetria, nessun invio automatico di dati, nessuna chiamata in background.
- I loghi e i nomi importati restano nel tuo database e nei backup anche se in futuro rimuovi la chiave.

**Limiti dell'API esterna**

- `/teams` richiede almeno un parametro: KitVault supporta ricerca per nome (`search`, minimo 3 caratteri) e import per campionato + stagione.
- Il piano gratuito API-Football prevede 100 richieste al giorno, 10 al minuto e stagioni limitate; il piano e le stagioni disponibili dipendono dal tuo account.
- Errori di chiave non valida, piano non consentito, quota raggiunta, timeout o rete assente vengono mostrati in modo leggibile e non disconnettono la sessione locale.

---

## Volumi e dati persistenti

Con il compose predefinito:

```text
/DATA/AppData/KitVault/data (host)  →  /data (container)
├── database/
│   ├── kitvault.sqlite
│   ├── kitvault.sqlite-wal
│   └── kitvault.sqlite-shm
├── uploads/
│   ├── <id-maglietta>/
│   │   ├── <uuid>-display.webp
│   │   ├── <uuid>-thumb.webp
│   │   └── <uuid>-original.<ext>   (opzionale)
│   ├── locations/                  # foto posizioni
│   └── teams/                      # loghi squadre (WebP)
├── backups/
│   └── kitvault-backup-*.zip
├── secrets/
│   └── api-football.key            # chiave API-Football (600, esclusa da backup/export)
└── tmp/
```

- Non cancellare la cartella `/data` durante aggiornamenti o ricreazioni del container.
- Non modificare manualmente i file in `uploads` mentre l'app è in uso.
- Il database usa WAL: copiare solo il file `.sqlite` a caldo non è sufficiente. Usa il backup integrato.
- La build Docker non contiene dati. Un aggiornamento dell'immagine o la ricreazione del container non tocca il volume montato su `/data`.
- Lo schema corrente è **v2** (loghi e riferimenti esterni squadre); le migrazioni sono additive e applicate all'avvio. Prima di un aggiornamento importante crea sempre un backup verificato.
- La chiave API-Football è un segreto locale in `/data/secrets/api-football.key` (escluso da backup/export, ma non cifrato at-rest): non lasciarla in copie condivise o repository pubblici e ruota/elimina i backup storici che possono contenerla. Gli screenshot e le fixture del progetto usano solo valori sintetici.

---

## Backup e ripristino

### Dalla web app (consigliato)

1. **Impostazioni → Dati**.
2. **Scarica backup** per ottenere subito uno ZIP completo, oppure **Crea backup sul server** per conservarlo in `/data/backups`.
3. Per ripristinare: **Ripristina da backup** e scegli un file ZIP oppure un backup esistente.
4. Conferma esplicitamente. KitVault crea prima un backup preventivo, valida l'archivio, sostituisce database e fotografie e si riavvia.
5. Attendi il riavvio del container (Compose ha `restart: unless-stopped`; in locale potrebbe servire riavviare manualmente).

Il backup include:

- `database.sqlite` creato con l'API di backup di SQLite (snapshot consistente anche con app in esecuzione);
- `uploads/` con tutte le fotografie;
- `manifest.json` con versione app, versione schema, data e impostazioni;
- `settings.json`.

La chiave API-Football non è inclusa nel backup: vive in `/data/secrets/api-football.key` ed è esclusa anche da export e copie temporanee; `manifest.json` e `settings.json` riportano solo `apiFootballConfigured`. Il ripristino non modifica il file segreto corrente: se sposti il backup su un'altra installazione reinserisci la chiave. I backup storici creati prima del 16 dicembre 2026 possono contenere la vecchia chiave in `database.sqlite` (anche se rimossa dalla UI): conservali come segreti, ruota la chiave ed eliminali. Al ripristino di un backup storico i residui vengono bonificati all'avvio, ma il file ZIP originale resta segreto.

Il ripristino rifiuta path traversal, percorsi assoluti, symlink, file inattesi, archivi troppo grandi o privi del database. La versione schema del backup deve essere compatibile con l'app installata.

### Ripristino manuale (emergenza)

Con il container fermo:

```bash
docker compose down
sudo cp /DATA/AppData/KitVault/data/database/kitvault.sqlite /tmp/kitvault.sqlite.bak
# Ripristina un backup ZIP validato in una cartella temporanea
# e copia database.sqlite + uploads/ nelle rispettive destinazioni
docker compose up -d
```

Preferisci sempre il backup integrato: gestisce WAL, permessi e pulizia dei file.

---

## Aggiornamento

```bash
cd kitvault
docker compose down
# Esegui prima un backup dalla UI o dalla sezione Dati
git pull                # oppure aggiorna i sorgenti
docker compose build --pull
docker compose up -d
```

Con immagine GHCR:

```bash
docker compose pull
docker compose up -d
```

Le migrazioni vengono applicate automaticamente all'avvio. Le versioni di schema più recenti di quella supportata dall'app vengono rifiutate con un messaggio esplicito. Non effettuare downgrade senza un backup compatibile.

---

## Importazione ed esportazione

Dalla sezione **Impostazioni → Dati**:

- **Esporta CSV** — tutte le schede non eliminate, valori leggibili (etichette italiane, importi in euro con virgola), con BOM per Excel.
- **Esporta JSON** — struttura completa con posizioni, tag, patch e codici posizione.
- **Scarica modello CSV** — intestazioni vuote pronte da compilare.
- **Importa CSV/JSON** — anteprima, conteggio righe valide/errori/duplicati, scelta di saltare i duplicati, report dettagliato.

Note operative:

- Gli identificativi `KIT-xxxx` esistenti non vengono modificati né riutilizzati; il codice presente nell'export è informativo e viene ignorato in import.
- Le posizioni referenziate da un CSV devono esistere (per codice). Un JSON può includere un array `locations` e creare le posizioni mancanti.
- Le fotografie non sono incluse in CSV/JSON: per conservarle o trasferirle usa il backup ZIP.
- Le celle testuali esportate che iniziano con `=`, `+`, `-` o `@` vengono prefissate con apostrofo per mitigare CSV injection; l'importazione rimuove il prefisso.
- Massimo 25 MB e 20.000 righe per importazione.

---

## Sicurezza

Pur essendo pensata per un home server, KitVault implementa:

- Account amministratore creato al primo avvio, senza credenziali predefinite.
- Password con `scrypt` (salt casuale, parametri N=16384, r=8, p=1) e confronto timing-safe.
- Sessioni con token casuali memorizzati in forma hash nel database, cookie `HttpOnly`, `SameSite=Lax`, `Secure` automatico su HTTPS.
- Token CSRF per ogni richiesta mutante, controllo dell'origine e `SameSite`.
- Rate limiting del login (default 8 tentativi / 15 minuti per IP+utente).
- Setup iniziale limitato alla rete privata oppure protetto da `KITVAULT_SETUP_TOKEN`.
- Validazione server-side con Zod, query SQL parametrizzate, `foreign_keys`, transazioni.
- Upload validati tramite decodifica reale (Sharp) e limiti di dimensione, numero e pixel; SVG e formati non previsti rifiutati.
- Path traversal bloccato per file statici e archivi di backup; symlink rifiutati in ripristino; limiti di dimensione anche sui byte realmente estratti.
- Helmet/CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`, isolamento delle immagini.
- Media protetti serviti con `Cache-Control: private, no-store`; la cache PWA `kitvault-media` contiene solo varianti derivate (non gli originali) e viene rimossa su logout, 401/sessione scaduta e cambio password, insieme a `Clear-Site-Data: "cache"` su logout/cambio password/401.
- Nessun segreto hardcoded, nessuna telemetria e nessun servizio cloud obbligatorio. Integrazioni esterne solo opzionali e on-demand; chiavi API custodite lato server e mai restituite dalle API.
- Log minimizzati: `LOG_LEVEL=warn` per default (nessun log delle richieste normali); con `LOG_LEVEL=info` i log richiesta riportano solo metodo, path senza query, stato e durata, senza IP/porta remota, header, body, query di ricerca o risposte. Cookie, `authorization`, `set-cookie`, `x-setup-token`, `x-csrf-token`, `x-apisports-key` e header sensibili futuri vengono redatti come `[REDACTED]`; la retention Docker `json-file` è `10m × 3` file (circa 30 MB per container) e i log non sono salvati in `/data` né nei backup.
- Logo squadra e upload immagini validati con Sharp (PNG/JPEG/WebP; SVG rifiutato) e salvati come file casuali in `uploads/teams/`; nessun BLOB nel database.

Raccomandazioni:

- Non pubblicare la porta su Internet.
- Usa HTTPS per sessioni e PWA.
- Esegui il setup da locale o con token e poi rimuovi `KITVAULT_SETUP_TOKEN`.
- Mantieni backup regolari e aggiorna periodicamente l'immagine.
- Non impostare `ALLOW_REMOTE_SETUP=true` se non strettamente necessario.
- Se KitVault è esposto direttamente senza proxy, valuta `TRUST_PROXY=false`.
- Su dispositivi condivisi, dopo il logout pulisci anche i dati del sito/browser se necessario (o usa un profilo dedicato) e prediligi HTTPS per abilitare `Clear-Site-Data` e la PWA.

---

## Prestazioni

Misure effettuate il **28 novembre 2026** su Apple Silicon (macOS), build di produzione, **5.000 magliette** sintetiche, HTTP locale con 100 richieste per endpoint. Dettagli e metodologia in [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Le misure non sono state ripetute dopo le aggiunte del 15–16 dicembre 2026 (squadre/loghi e API-Football); le chiamate esterne API-Football sono solo su richiesta e non incidono sulle API ordinarie.

| Endpoint              |     p50 |     p95 |
| --------------------- | ------: | ------: |
| Galleria 48 schede    | 3,68 ms | 5,30 ms |
| Ricerca FTS “napoli”  | 1,87 ms | 2,44 ms |
| Ricerca FTS giocatore | 1,86 ms | 2,85 ms |
| Filtro preferiti      | 2,21 ms | 2,71 ms |
| Filtro posizione      | 3,74 ms | 4,42 ms |
| Dashboard             | 6,87 ms | 8,93 ms |
| Statistiche (brand)   | 4,95 ms | 5,50 ms |
| Opzioni autocomplete  | 5,88 ms | 6,26 ms |

Altri dati:

- Avvio applicazione (apertura DB + Fastify) con DB già popolato: **~88 ms** nel benchmark; container pronto in pochi secondi.
- RAM a riposo del container Docker (immagine finale, nessun carico): **~35–55 MiB** rilevati con `docker stats`. Dopo la prima elaborazione fotografica Sharp/libvips e il convertitore HEIC restano caricati e il consumo può salire a ~165 MiB, restando comunque contenuto.
- Dopo un carico HTTP intenso il processo Node può trattenere memoria (RSS ~350 MB in ambiente di test); il valore a riposo a freddo resta ben sotto i 150 MB richiesti. Non è stato osservato un crecimiento continuo del consumo.
- Immagine Docker: la dimensione dipende da piattaforma e builder. Misure rilevate: **~240 MiB** (`251.982.249` byte) su ZimaOS `linux/amd64` con legacy builder e **~356 MiB** (`373.132.365` byte) su Docker Desktop `linux/arm64`. Il target preferibile <300 MB è quindi rispettato sulla build `amd64` del ZimaOS, mentre la build locale ARM64 resta sopra la soglia; Node 22 Alpine, moduli nativi Sharp/better-sqlite3 e libheif/tzdata sono inclusi. Vedi limiti noti.

Ottimizzazioni implementate: WAL, indici, FTS5, paginazione server-side, thumbnail WebP, lazy loading immagini e pagine, debounce ricerca, cache HTTP immutable per asset con hash, cache-first PWA solo per media derivati (originali esclusi e cache rimossa su logout/401/cambio password), media protetti senza cache HTTP persistente, transazioni per operazioni massive, `sharp` caricato in modo lazy solo al primo upload, compressione HTTP, immagini a dimensione controllata.

---

## Comandi di sviluppo e testing

```bash
npm ci                  # installa tutte le workspace con lockfile unico
npm run dev             # backend :8080 + frontend :5173
npm run build           # shared + backend + frontend
npm start               # avvia backend compilato (serve frontend/dist)
npm run typecheck       # TypeScript su shared, backend, frontend
npm run lint            # ESLint 10
npm run format          # Prettier
npm run format:check    # verifica formattazione
npm test                # test integrazione backend (Vitest)
npm run test:e2e        # build + test Playwright desktop e mobile
npm run test:all        # backend + E2E
npm run seed -- --count 20|100|1000|5000
npm run bench -- --count 5000 --iterations 40
```

Per Playwright la prima volta:

```bash
npx playwright install chromium
```

I test E2E creano un'istanza isolata su `http://127.0.0.1:3100` con database in `.e2e-data/`, 20 magliette demo e un account `admin` con password `E2EPassword123!`. Il primo test collauda anche la schermata di setup iniziale. Non toccano i dati di produzione.

Risultati attuali (16/12/2026):

- **82 test backend** superati in 10 file (auth, CRUD, ID, validazione, ricerca, filtri, foto/EXIF, posizioni/cicli, spostamenti, cestino, import/export, backup/ripristino, permessi `700`/`600` di dati e backup, segreto API-Football/migrazione/HTTPS, log privacy senza query/IP/header/body, header `Clear-Site-Data`/`Cache-Control: private, no-store`, statistiche, persistenza, squadre/loghi, API-Football con server HTTP mock, migrazione v1→v2).
- **18 test E2E** superati su Chromium desktop (1440×1000) e iPhone 13 emulato, inclusi PWA, fallback offline, pulizia cache media su logout e sessione scaduta (media non disponibili offline), sidebar nella stampa etichette, inserimento rapido predefinito, logo manuale e flusso UI completo API-Football con mock locale.
- Lint, typecheck, build di produzione e test Docker/HEIC sul ZimaCube completati senza errori; validazione completa del dispositivo ancora da ripetere dopo l'ultimo aggiornamento.

---

## Struttura del repository

```text
KitVault/
├── .github/              # workflow CI, Dependabot, template issue e pull request
├── backend/              # Fastify, SQLite, servizi, route, test Vitest
│   ├── src/
│   │   ├── db/           # connessione, migrazioni v1/v2, FTS
│   │   ├── lib/          # auth, sicurezza, immagini/logo, utils
│   │   ├── routes/       # API HTTP (incluso football.ts)
│   │   ├── services/     # shirts, lookups, teams, football, api-football, backup…
│   │   ├── app.ts
│   │   ├── index.ts
│   │   ├── seed.ts
│   │   └── bench.ts
│   └── test/             # 82 test, inclusi permessi, segreto, log privacy, team e mock HTTP API-Football
├── frontend/             # React + Vite + Tailwind + PWA
│   ├── src/
│   │   ├── components/   # UI, layout, shirts, teams/FootballImportModal
│   │   ├── pages/
│   │   ├── lib/
│   │   ├── i18n/it.ts
│   │   └── sw.ts
│   └── public/
├── shared/               # tipi, enum, etichette, schemi Zod condivisi
├── tests/e2e/            # Playwright + server E2E isolato e mock API-Football
├── docs/                 # architettura, database, API, deploy, performance, roadmap
│   ├── screenshots/      # screenshot desktop e mobile
│   ├── SCREENSHOTS.md
│   └── ZIMAOS_TARGET.md
├── scripts/              # generazione icone
├── Dockerfile
├── compose.yaml          # Compose generico con build
├── compose.zimaos.yaml   # Compose ZimaOS con immagine locale
├── playwright.config.ts
├── eslint.config.js
├── CONTRIBUTING.md
├── SECURITY.md
├── CHANGELOG.md
├── .env.example
├── AGENTS.md
├── PIANO.md
├── TASKS.md
├── LICENSE
└── README.md
```

---

## Documentazione

- [Architettura](docs/ARCHITECTURE.md)
- [Database e schema v2](docs/DATABASE.md)
- [API](docs/API.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Prestazioni](docs/PERFORMANCE.md)
- [Screenshot](docs/SCREENSHOTS.md)
- [Roadmap](docs/ROADMAP.md)
- [Profilo ZimaOS di riferimento](docs/ZIMAOS_TARGET.md)
- [Piano operativo](PIANO.md)
- [Stato di lavoro](TASKS.md)
- [Contribuire](CONTRIBUTING.md)
- [Sicurezza](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [Linee guida agenti AI](AGENTS.md)

---

## Roadmap e visione futura

La **v1.0** è funzionalmente completa. Il **15–16 dicembre 2026** sono state aggiunte correzioni e integrazioni richieste dai test sul target: sidebar nella stampa etichette, inserimento rapido predefinito, squadre manuali con logo locale, integrazione opzionale API-Football con chiave gestita dalla UI.

Evoluzioni future documentate in [PIANO.md](PIANO.md) e [docs/ROADMAP.md](docs/ROADMAP.md), non ancora implementate:

- **App native standalone per macOS e Windows**, con dati salvati esclusivamente in locale e nessun server o Docker richiesto. Priorità a portabilità dei dati, migrazioni compatibili, backup/ripristino, firma/notarizzazione, assenza di telemetria e cancellazione sicura solo su richiesta esplicita.
- **Privacy delle API come principio permanente:** chiavi in portachiavi/credential manager di sistema nelle app native, nessuna chiave in chiaro nei backup, consenso esplicito prima di qualunque chiamata esterna, modalità offline completa.
- **Identificazione fotografica con AI opzionale:** collegamento a API compatibili OpenAI (endpoint e chiave configurabili dall'utente) oppure a un piccolo modello locale eseguito sul server/PC, per proporre da una foto anno/stagione, colori, squadra, sponsor, nome e numero del giocatore e altre caratteristiche. Le proposte AI saranno sempre modificabili e mai salvate automaticamente senza conferma; il modello locale sarà utilizzabile senza inviare immagini all'esterno.
- Le voci 1.1 già in roadmap: i18n inglese completa, drag & drop, unione duplicati, PDF catalogo, filtri preimpostati, backup pianificati e retention, scansione QR, riduzione immagine/distroless, metriche opzionali e altro ancora.

---

## Contribuire e sicurezza

- Leggi [CONTRIBUTING.md](CONTRIBUTING.md) per setup, test, migrazioni additive, convenzioni e privacy.
- Per vulnerabilità o segreti esposti usa una segnalazione privata (GitHub Security Advisory) come descritto in [SECURITY.md](SECURITY.md): non aprire issue pubbliche con credenziali o backup.
- Non inserire mai credenziali, chiavi API o dati personali in issue, PR, screenshot, log o fixture. Gli screenshot del repository usano solo dati sintetici.

---

## Troubleshooting

### Setup bloccato / “configurazione consentita solo dalla rete locale”

Connettiti dalla LAN oppure imposta `KITVAULT_SETUP_TOKEN` nel container e inserisci il token nella schermata di setup. Dopo il setup rimuovi la variabile.

### Errore di permessi su `/data`

Il container deve essere proprietario del volume host con l'UID/GID configurato (`1000:1000` di default, `999:1000` su ZimaOS). Sull'host:

```bash
sudo chown -R 999:1000 /DATA/AppData/KitVault/data
```

Allinea `KITVAULT_UID`/`KITVAULT_GID` al proprietario reale; KitVault crea e corregge automaticamente directory `700` e file `600`.

### Login bloccato

Dopo troppi tentativi errati il login è bloccato per 15 minuti (configurabile con `RATE_LIMIT_WINDOW_MS` e `RATE_LIMIT_MAX_ATTEMPTS`, avanzato). Attendi o riavvia il container per azzerare il contatore in memoria.

### Le immagini non si caricano

I file sono protetti da autenticazione: verifica di essere loggato. Controlla che il volume `uploads` sia presente e che i file esistano. I media non usano cache HTTP persistente; se dopo un aggiornamento o logout un'immagine resta visibile da una copia locale, ricarica la pagina e cancella i dati del sito/browser (su dispositivi condivisi fallo comunque dopo il logout).

### HEIC non supportato

L'immagine Docker ufficiale include `libheif-tools`/`heif-convert` ed è testata con file HEIC reali. In esecuzione locale su macOS il convertitore può non esserci: esporta la foto in JPEG oppure usa Docker.

### PWA non installabile o fotocamera non disponibile su iPhone

Serve HTTPS. `http://IP-LAN` non è un contesto sicuro per Safari. Usa Tailscale Serve o un reverse proxy HTTPS con certificato attendibile.

### Il QR apre l'indirizzo sbagliato

Imposta **URL pubblico per QR code** nelle preferenze con l'indirizzo effettivamente raggiungibile (Tailscale/HTTPS). Se vuoto viene usato l'host della richiesta.

### Il ripristino non riavvia KitVault in locale

In Docker Compose il riavvio è automatico. In `npm run dev` imposta `KITVAULT_NO_RESTART=1` per evitare l'uscita del processo e riavvia manualmente dopo il ripristino.

### Porta 3080 occupata

Cambia `KITVAULT_PORT` nel `.env` e ricrea il container. La porta interna resta 8080.

### API-Football non risponde o errore di chiave/quota

Verifica la chiave in **Impostazioni → Preferenze → API-Football** con “Verifica connessione”. L'API richiede almeno un filtro: nell'app puoi cercare per nome (min. 3 caratteri) o importare per campionato + stagione. Il piano gratuito ha limiti giornalieri e per minuto e stagioni limitate; gli errori di chiave non valida, piano non consentito, quota raggiunta o rete vengono mostrati nel dialogo di importazione senza disconnettere la sessione locale. I loghi vengono scaricati dal server, non dal browser.

### PWA con versione vecchia

Ricarica due volte, oppure cancella i dati del sito e reinstalla. Il service worker è configurato con `autoUpdate`, ma un vecchio worker può restare attivo fino alla chiusura di tutte le schede.

---

## Limiti noti e scelte consapevoli

- **Single user**: non ci sono registrazione pubblica, ruoli o multi-tenancy. L'app è pensata per un amministratore.
- **Nessuna modifica offline**: la PWA mostra una pagina di fallback e richiede il server per leggere/scrivere i dati.
- **Immagine Docker:** dimensione variabile tra piattaforme/builder — ~240 MiB sul ZimaCube (`linux/amd64`, legacy builder) e ~356 MiB su Docker Desktop (`linux/arm64`). Deriva dal runtime Node 22 Alpine, da Sharp e better-sqlite3 con i rispettivi binari nativi e dal supporto HEIC (`libheif-tools`, `tzdata`). Il funzionamento non ne è compromesso; restano possibili bundling/distroless (vedi roadmap).
- **HEIC dipende dal convertitore di sistema**: supportato e testato nell'immagine Docker; non garantito su tutti gli host di sviluppo.
- **5.000+ schede**: la UI usa paginazione server-side invece della virtualizzazione DOM perché il numero di elementi per pagina è limitato; con 5.000 schede le API misurate restano sotto 10 ms p95 in locale.
- **Import**: fino a 25 MB / 20.000 righe per operazione; le fotografie si trasferiscono solo tramite backup.
- **Ripristino**: richiede il riavvio dell'app per riaprire il database; il backup preventivo è sempre creato.
- **AI e app native non sono nella 1.0:** il riconoscimento fotografico con AI (API compatibili OpenAI o modello locale) e le app standalone macOS/Windows sono obiettivi futuri documentati in [PIANO.md](PIANO.md) e [docs/ROADMAP.md](docs/ROADMAP.md), non funzionalità già disponibili. Marketplace, scraping, aggiornamento automatico dei valori e social restano fuori scope.
- **API-Football** è opzionale: richiede connessione a Internet del server, una chiave dell'utente e rispetta i limiti del piano API-Football. La chiave è salvata in `/data/secrets/api-football.key` (fuori da DB e backup, ma non cifrata at-rest); non è necessaria per usare KitVault.
- **HTTPS/PWA** richiede una configurazione esterna (Tailscale o reverse proxy); HTTP in LAN resta utilizzabile per l'uso quotidiano ma non per installazione PWA/fotocamera su iOS.

---

## Licenza

MIT — vedi [LICENSE](LICENSE).
