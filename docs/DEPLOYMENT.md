# Deployment KitVault

## 1. Architettura di deploy

```text
Browser / iPhone
   │ HTTPS (Tailscale / reverse proxy) o HTTP LAN
   ▼
┌────────────────────────────────────────┐
│ Container kitvault (Node 22, non-root) │
│  Fastify :8080                         │
│   ├─ /api/*        API + auth          │
│   ├─ /media/*      foto protette       │
│   └─ /*            frontend compilato  │
│                                        │
│  /data  → volume persistente           │
│   ├─ database/kitvault.sqlite (WAL)    │
│   ├─ uploads/                          │
│   ├─ backups/                          │
│   ├─ secrets/api-football.key (600)    │
│   └─ tmp/                              │
└────────────────────────────────────────┘
```

Un solo container, un solo processo Node. `tini` come PID 1, utente `node` UID/GID 1000.

## 2. Immagine Docker

### Caratteristiche

- Multi-stage: build completa → sole dipendenze runtime backend → runtime Alpine.
- Frontend e backend compilati nello stage di build.
- Runtime con `node:22-alpine`, `tini`, `libheif-tools`, `ca-certificates`, `tzdata`.
- Utente non root.
- `/data` con directory create con mode `700` e proprietario `node`.
- Healthcheck `GET /api/health`.
- Immagine verificata: **~356 MiB** su Apple Silicon (`linux/arm64`, Docker Desktop) e **~240 MiB** (`251.982.249` byte) su ZimaOS `linux/amd64` con legacy builder. La dimensione varia con architettura/builder; dettagli in [PERFORMANCE.md](PERFORMANCE.md).

### Build

```bash
docker build -t kitvault:1.0.0 .
# oppure
docker compose build
```

Il build richiede accesso a npm al primo utilizzo (download dipendenze). In esercizio l'app non usa Internet.

### Pubblicazione facoltativa su GHCR

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u TUO_UTENTE --password-stdin
docker tag kitvault:1.0.0 ghcr.io/TUO_UTENTE/kitvault:1.0.0
docker tag kitvault:1.0.0 ghcr.io/TUO_UTENTE/kitvault:latest
docker push ghcr.io/TUO_UTENTE/kitvault:1.0.0
docker push ghcr.io/TUO_UTENTE/kitvault:latest
```

Poi usa `image:` nel compose al posto di `build:`. Non è necessario pubblicare nulla: il compose fornito costruisce in locale.

## 3. Docker Compose

`compose.yaml`:

```yaml
services:
  kitvault:
    build: .
    image: kitvault:local
    container_name: kitvault
    restart: unless-stopped
    user: "1000:1000"
    ports:
      - "3080:8080"
    environment:
      NODE_ENV: production
      DATA_DIR: /data
      TZ: Europe/Rome
      COOKIE_SECURE: "false"
      KITVAULT_SETUP_TOKEN: ""
      LOG_LEVEL: ${LOG_LEVEL:-warn}
      ...
    volumes:
      - "/DATA/AppData/KitVault/data:/data"
    healthcheck: ...
```

### Avvio

```bash
cp .env.example .env
# modifica KITVAULT_DATA_DIR, KITVAULT_PORT, eventuale token
docker compose up -d --build
docker compose ps
docker compose logs -f kitvault
```

Apri `http://IP-SERVER:3080`.

### Spegnimento e persistenza

```bash
docker compose down       # i dati restano nel volume host
docker compose down -v    # NON usarlo: rimuove volumi Docker (non il bind mount, ma è pericoloso)
```

Con il bind mount predefinito i dati sopravvivono sempre a `down`, rebuild e ricreazione del container.

## 4. ZimaOS

### 4.1 Preparazione cartelle

```bash
sudo mkdir -p /DATA/AppData/KitVault/data
sudo chown -R 1000:1000 /DATA/AppData/KitVault
```

Se usi il repository come contesto di build, tienilo in una cartella separata, ad esempio `/DATA/AppData/KitVault/src`, per non includere i dati nel contesto Docker.

### 4.2 Installazione da terminale

```bash
cd /DATA/AppData/KitVault/src
cp .env.example .env
nano .env
# KITVAULT_DATA_DIR=/DATA/AppData/KitVault/data
# KITVAULT_PORT=3080
# KITVAULT_UID=1000
# KITVAULT_GID=1000
# COOKIE_SECURE=false (diventa true con HTTPS)
# KITVAULT_SETUP_TOKEN=... (facoltativo)
docker compose up -d --build
```

### 4.3 Installazione da interfaccia grafica ZimaOS

Se la versione di ZimaOS dispone di “Installazione personalizzata” / importazione Compose:

1. Apri l'app Docker/App Store di ZimaOS.
2. Scegli l'installazione personalizzata o incolla il compose.
3. Configura:
   - immagine `kitvault:local` (se hai costruito l'immagine localmente) oppure `ghcr.io/TUO_UTENTE/kitvault:1.0.0`;
   - porta host `3080`;
   - volume host `/DATA/AppData/KitVault/data` → `/data`;
   - variabili d'ambiente rilevanti;
   - policy di riavvio `unless-stopped`.
4. Installa e apri i log per verificare l'healthcheck.
5. Se l'interfaccia non consente di costruire un Dockerfile, pubblica l'immagine su GHCR come descritto sopra e usa solo `image:`.

I nomi esatti dei menu variano tra versioni di ZimaOS; in caso di assenza dell'importazione, usa il terminale.

### 4.4 Permessi e UID/GID

KitVault applica permessi **owner-only** ai dati persistenti:

- directory `700`: `data`, `database`, `secrets`, `uploads`, `uploads/teams`, `uploads/locations`, `backups`, `tmp`, directory delle magliette e copie `*-pre-restore-*`;
- file `600`: `kitvault.sqlite`, `-wal`, `-shm`, `-journal`, fotografie e originali, loghi, foto posizioni, backup ZIP, download temporanei, archivi di ripristino estratti, copie pre-restore e il file segreto `secrets/api-football.key` (escluso da backup/export).

All'avvio il processo imposta `umask 077`, crea le directory mancanti (incluse `uploads/teams` e `uploads/locations`) e corregge ricorsivamente i permessi dei dati esistenti creati da versioni precedenti (tipicamente `755`/`644`), senza seguire symlink. Le nuove scritture usano mode espliciti anche per backup, download temporanei, restore e duplicati. Se `chmod` non è possibile (permessi insufficienti, volume in sola lettura o filesystem non supportato) l'avvio o l'operazione fallisce in modo esplicito invece di lasciare dati esposti.

Il processo del container deve essere **proprietario del volume host** e usare lo stesso UID/GID dell'host:

```bash
# Esempio ZimaOS con container 999:1000 (verifica prima il proprietario host)
stat -c '%u:%g %a %n' /DATA/AppData/KitVault/data
sudo chown -R 999:1000 /DATA/AppData/KitVault/data

# Esempio Docker Compose locale con UID/GID 1000
sudo chown -R 1000:1000 ./data
```

- Il valore predefinito di `KITVAULT_UID`/`KITVAULT_GID` è `1000:1000`; su ZimaOS il valore operativo del target è `999:1000` (vedi `compose.zimaos.yaml`). Se cambi utente, aggiorna `.env`/Compose **e** il proprietario del volume.
- La directory padre host (es. `/DATA/AppData/KitVault`) non è gestita dall'app e può restare `755`: la directory `data` a `700` impedisce comunque a terzi di attraversarla. Se la usi solo con l'utente del container puoi restringerla ulteriormente a `700`.
- Non usare `chmod 777` né gruppi condivisi come soluzione permanente.

Verifica dopo l'avvio (le copie pre-restore e i file creati successivamente devono rispettare gli stessi mode):

```bash
# Host: nessun file o directory con permessi di gruppo/altri (nessun output atteso)
find /DATA/AppData/KitVault/data -xdev -perm /077 -print

# Host: directory dati e database devono risultare 700 e 600
stat -c '%a %u:%g %n' /DATA/AppData/KitVault/data \
  /DATA/AppData/KitVault/data/database/kitvault.sqlite

# Container: stesso controllo dall'interno
docker exec kitvault sh -c "find /data -xdev -perm /077 -print"
```

Se `find` non restituisce nulla, nessun file dati o backup è leggibile da utenti diversi dal proprietario del container. Questi permessi proteggono da altri utenti/processi del volume host; utenti con lo stesso UID, `root` o accesso fisico al disco possono comunque leggere i file. Le copie dei backup esportate fuori dal server vanno protette separatamente (es. `chmod 600` e supporto cifrato).

### 4.5 Immagine locale e aggiornamento senza registry

Per deploy o aggiornamenti interamente locali (senza GitHub, registry o pull remoti) si può usare [`compose.zimaos.yaml`](../compose.zimaos.yaml):

1. Trasferisci i sorgenti sul ZimaCube escludendo `node_modules`, `dist`, `.data` e `.e2e-data` (tar con `--no-xattrs --no-mac-metadata` se parti da macOS).
2. Costruisci l'immagine nativa `amd64`:

   ```bash
   cd /DATA/AppData/KitVault/src
   DOCKER_BUILDKIT=0 docker build --platform linux/amd64 -t kitvault:local -t kitvault:local-YYYYMMDD .
   ```

   Su ZimaOS 1.8.1 con Docker 27.5.1 il plugin Compose può essere in `/usr/lib/docker/cli-plugins/docker-compose` (non elencato da `docker compose`): la build `docker` e la gestione tramite UI ZimaOS funzionano comunque. Su questo profilo una build `amd64` ha prodotto un'immagine da ~240 MiB.

3. Importa/aggiorna `compose.zimaos.yaml` dalla UI ZimaOS (porta 3088, volume `/DATA/AppData/KitVault/data:/data`, utente `999:1000` o UID/GID verificato). La UI crea un'app custom; non usare `docker compose down -v` e non rimuovere il volume dati.
4. Se l'app custom è già installata e si aggiorna solo l'immagine locale, ricrea il container preservando volume, ambiente ed etichette dell'app ZimaOS (`com.docker.compose.project`, `io.zimaos.app.id`). Verifica dopo l'avvio `/api/health`, `setupComplete`, `schemaVersion` e i log senza errori. La migrazione v2 è additiva e parte all'avvio.

### 4.6 API-Football opzionale su ZimaOS

L'app funziona in LAN senza Internet e senza API esterne. Solo se configuri la chiave da **Impostazioni → Preferenze → API-Football** e avvii una ricerca/import servono chiamate in uscita HTTPS dal container verso:

- `https://v3.football.api-sports.io` (metadati squadre/campionati/stato account);
- `https://media.api-sports.io` (download dei loghi, poi salvati in `uploads/teams/`).

La chiave è salvata fuori dal database in `/data/secrets/api-football.key` (file `600` in directory `700`), quindi **non** entra nei backup ZIP né negli export; `manifest.json` e `settings.json` contengono solo `apiFootballConfigured`. Il file non è cifrato at-rest: protegge da backup/copie condivise ma resta leggibile all'UID del container, a root o a chi accede al disco. All'avvio le installazioni con la vecchia `settings.apiFootballKey` vengono migrate nel file e DB/WAL/pagine libere vengono bonificati; i backup ZIP creati prima dell'aggiornamento possono ancora contenere la vecchia chiave nel `database.sqlite` e vanno eliminati dopo la rotazione.

In produzione `API_FOOTBALL_BASE_URL` e `API_FOOTBALL_MEDIA_BASE_URL` devono essere HTTPS; un override `http://` viene rifiutato all'avvio. Gli override HTTP sono consentiti solo con `NODE_ENV=test` e solo verso loopback (`localhost`/`127.0.0.1`/`::1`) per i test automatici. Nessun dato viene inviato se non dopo azione esplicita dell'utente.

**Revoca/rotazione della chiave:** in Impostazioni → Preferenze → API-Football premi **Rimuovi chiave** (il file locale viene sovrascritto e rimosso), revoca la chiave sul sito API-Football, elimina backup, copie `*-pre-restore-*`, export e copie host precedenti che possono contenerla, poi inserisci la nuova chiave e crea un nuovo backup.

## 5. HTTPS, Tailscale e accesso remoto

### 5.1 Perché serve HTTPS

- Service worker e installazione PWA richiedono un **contesto sicuro**.
- Safari su iPhone limita fotocamera e alcune API senza HTTPS.
- Cookie `Secure` funzionano solo su HTTPS.
- `Clear-Site-Data: "cache"` su logout/cambio password/401 è efficace solo in contesti sicuri (HTTPS o loopback); il client rimuove comunque la cache applicativa e i media non usano cache HTTP persistente.

L'uso in HTTP sulla LAN è possibile per la navigazione normale, ma non consigliato per l'installazione PWA. Su dispositivi condivisi, dopo il logout, valuta di cancellare anche i dati del sito/browser (o usa un profilo dedicato) per rimuovere eventuali copie residue gestite dal browser.

### 5.2 Tailscale Serve (consigliato)

Sull'host che raggiunge la porta 3080:

```bash
tailscale up
tailscale serve --bg http://127.0.0.1:3080
tailscale serve status
```

Ottieni un URL tipo `https://zimaos.tailnet-xxxx.ts.net`.

Aggiorna `.env`:

```env
COOKIE_SECURE=true
TRUST_PROXY=true
```

Poi in KitVault → Impostazioni → Preferenze imposta `publicBaseUrl` con lo stesso URL HTTPS. Riavvia il container.

Note:

- Non usare Funnel per esporre KitVault a Internet.
- Le ACL Tailscale devono consentire solo i tuoi dispositivi.
- Se Tailscale gira su un altro dispositivo della LAN, usa `tailscale serve http://IP-SERVER:3080`.
- Il certificato è gestito da Tailscale; non serve configurare Caddy.

### 5.3 Reverse proxy Caddy

```caddyfile
kitvault.example.com {
    encode gzip
    reverse_proxy 127.0.0.1:3080
}
```

Per HTTPS pubblico servono dominio e certificato validi (ACME). Per una CA interna, iPhone deve fidarsi della CA. Configura `COOKIE_SECURE=true` e `TRUST_PROXY=true`; se il proxy non invia gli header corretti, valuta `TRUST_PROXY=false`.

### 5.4 Nginx (esempio)

```nginx
server {
  listen 443 ssl;
  server_name kitvault.example.com;
  client_max_body_size 100M;

  location / {
    proxy_pass http://127.0.0.1:3080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 300s;
  }
}
```

Il ridimensionamento dei file avviene lato server; non servono timeout particolarmente lunghi per l'uso normale, ma un restore di backup può durare.

## 6. Configurazione

Vedi la tabella completa nel [README](../README.md#configurazione). Variabili più importanti:

```env
KITVAULT_PORT=3080
KITVAULT_DATA_DIR=/DATA/AppData/KitVault/data
KITVAULT_UID=1000
KITVAULT_GID=1000
TZ=Europe/Rome
COOKIE_SECURE=false
KITVAULT_SETUP_TOKEN=
ALLOW_REMOTE_SETUP=false
MAX_UPLOAD_MB=25
KEEP_ORIGINALS=false
SESSION_DAYS=30
LOG_LEVEL=warn
TRUST_PROXY=true
```

Per API-Football gli endpoint predefiniti sono già HTTPS; `API_FOOTBALL_BASE_URL` e `API_FOOTBALL_MEDIA_BASE_URL` sono override di test e in produzione accettano solo `https://`.

### Setup iniziale

- Da LAN: apri l'URL e crea l'account.
- Da remoto: imposta un token lungo e casuale, crea l'account, poi rimuovi il token e riavvia.
- Non esiste un account predefinito.

## 7. Backup operativo

### Dalla UI

1. Impostazioni → Dati.
2. Crea backup o scarica il backup completo (include database, fotografie, foto posizioni e loghi squadre in `uploads/teams/`).
3. Salva una copia dello ZIP **fuori dal server** (altro disco, NAS, cloud crittografato personale).
4. Conserva almeno un backup precedente a ogni aggiornamento.
5. La chiave API-Football è salvata in `/data/secrets/api-football.key` (escluso da backup/export) e non è contenuta nello ZIP; `settings.json` e manifest riportano solo il flag `apiFootballConfigured`. I backup creati prima del 16 dicembre 2026 possono invece contenere la vecchia chiave nel `database.sqlite`: proteggi quei file come segreti, ruota la chiave ed eliminali. Il ripristino non modifica il segreto corrente; su un'altra installazione reinserisci la chiave.

Sul server i backup sono creati con mode `600` in `backups/` (`700`); anche i download temporanei, gli archivi di ripristino estratti e le copie `*-pre-restore-*` restano `600` in directory `700` e vengono rimossi al termine delle operazioni temporanee. Le copie esportate fuori dal server non sono gestite dall'app: applica permessi ristretti o cifratura sul supporto di destinazione.

### Da terminale (copia di sicurezza del volume)

Con l'app ferma:

```bash
docker compose stop
sudo tar -czf /DATA/AppData/KitVault-backup-$(date +%F).tar.gz \
  -C /DATA/AppData/KitVault data
docker compose start
```

Questa copia è utile come ulteriore livello, ma il backup integrato è preferibile perché usa lo snapshot SQLite e gestisce WAL.

### Ripristino

Usa **Impostazioni → Dati → Ripristina**. Il sistema valida lo ZIP, crea un backup preventivo, sostituisce i dati e riavvia. In Docker Compose il riavvio è automatico.

## 8. Aggiornamento

```bash
docker compose down
# backup dalla UI prima di procedere
git pull
docker compose build --pull
docker compose up -d
docker compose logs -f kitvault
```

Con GHCR:

```bash
docker compose pull
docker compose up -d
```

- Le migrazioni girano all'avvio (schema corrente v2: loghi e riferimenti esterni squadre).
- Se lo schema del backup è più recente dell'app, il ripristino viene rifiutato.
- Un downgrade richiede un backup creato con la versione precedente.
- Su ZimaOS senza registry usa la build locale descritta in §4.5 e ricrea il container preservando il volume dati e le etichette dell'app custom. Non usare `docker compose down -v`.

## 9. Monitoraggio e manutenzione

```bash
docker compose ps
docker inspect --format '{{json .State.Health}}' kitvault
docker stats kitvault
docker compose logs --tail=200 kitvault
```

- Healthcheck: `/api/health` (DB, uptime, setup).
- Log strutturati JSON in produzione; default `LOG_LEVEL=warn` (le richieste normali non sono registrate). `LOG_LEVEL=info` abilita log richiesta minimizzati: metodo, path senza query string, stato e durata; non vengono registrati IP/porta remota, header (`cookie`, `authorization`, `set-cookie`, `x-setup-token`, `x-csrf-token`, `x-apisports-key` e futuri), body, query di ricerca né risposte. I valori sensibili eventualmente passati al logger sono redatti come `[REDACTED]`; non attivare `debug` in produzione se non per diagnosi temporanea. I path in `info` possono includere ID di risorsa.
- **Retention e accesso ai log:** il Compose fornito usa il driver Docker `json-file` con `max-size: 10m` e `max-file: 3` (al massimo circa 30 MB per container). KitVault non salva log in `/data` né nei backup. I log sono accessibili a chi ha accesso a Docker/host o al driver configurato: limita gli accessi, non inoltrarli a destinazioni non fidate e, se usi un driver o un aggregatore esterno, applica retention e redazione equivalenti. Prima di condividere output di `docker compose logs`, rimuovi token, chiavi, IP o dati personali residui.
- Manutenzione UI: ottimizza DB, compatta (`VACUUM`), ricostruisci FTS, pulisci file orfani.
- Esegui `VACUUM` raramente e dopo un backup.
- Controlla periodicamente lo spazio in `/DATA/AppData/KitVault`.

## 10. Troubleshooting deployment

| Sintomo                              | Causa / soluzione                                                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Container riavvia in loop            | `docker compose logs`; spesso permessi `/data` o porta occupata.                                                                         |
| `SQLITE_CANTOPEN` / `EACCES`         | `chown -R` dell'UID/GID del container sul volume host; verifica `KITVAULT_UID`/`KITVAULT_GID` e i mode `700`/`600`.                      |
| `Operation not permitted` su `chmod` | Il volume deve appartenere all'utente del container ed essere scrivibile; evita mount in sola lettura o filesystem senza permessi POSIX. |
| Healthcheck unhealthy                | Controlla log, DB corrotto o permessi; `/api/health` deve rispondere.                                                                    |
| Login non mantiene la sessione       | `COOKIE_SECURE=true` su HTTP; usa HTTPS o false in LAN.                                                                                  |
| Setup da remoto bloccato             | Usa token o completa da LAN.                                                                                                             |
| PWA non installabile                 | Serve HTTPS con certificato attendibile; verifica service worker.                                                                        |
| Fotocamera non disponibile           | HTTPS su iPhone; su desktop localhost.                                                                                                   |
| HEIC non supportato in locale        | Usa l'immagine Docker (include libheif) o converti in JPEG.                                                                              |
| QR non raggiungibile                 | Imposta URL pubblico corretto; verifica firewall/Tailscale.                                                                              |
| Ripristino non riavvia in dev        | Riavvia manualmente; `KITVAULT_NO_RESTART` disabilita l'uscita.                                                                          |
| Spazio esaurito                      | Controlla uploads/backups; l'originale è opzionale; elimina backup vecchi.                                                               |
| Build immagine fallisce              | Serve rete per npm; verifica spazio Docker; `docker builder prune` se necessario.                                                        |

## 11. Sicurezza operativa

- Non esporre la porta 3080 su Internet.
- Preferisci Tailscale o VPN.
- Rimuovi `KITVAULT_SETUP_TOKEN` dopo il setup.
- Imposta backup periodici e prova il ripristino almeno una volta.
- Applica aggiornamenti di sicurezza dell'immagine base periodicamente (`docker compose build --pull`).
- Con `COOKIE_SECURE=true` assicurati che il proxy invii `X-Forwarded-Proto: https` o che KitVault veda direttamente HTTPS.
- Se KitVault è raggiungibile direttamente senza proxy, valuta `TRUST_PROXY=false` per non fidarti di header spoofabili.
- Verifica periodicamente i permessi del volume con i comandi di §4.4; dopo un ripristino controlla anche le directory `*-pre-restore-*` e i backup esportati.
