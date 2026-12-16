# Profilo del target ZimaOS per KitVault

> Rilevato il **15 dicembre 2026** via SSH in sola lettura sull'host
> `192.168.1.101`. Sono state raccolte solo informazioni di piattaforma,
> risorse, Docker, rete e stato del percorso dati. Nessuna credenziale, token,
> variabile d'ambiente o contenuto di database è riportato in questo documento.

## 1. Identità e ambiente

| Voce              | Valore rilevato                               |
| ----------------- | --------------------------------------------- |
| Hostname          | `ZimaOS`                                      |
| Indirizzo LAN     | `192.168.1.101/24` su `eth0` (DHCP)           |
| Hardware          | ZimaCube (IceWhale Technology)                |
| Architettura      | `amd64` / `x86_64`                            |
| Sistema operativo | ZimaOS v1.8.1 (build 2026-12-02 06:43:58 UTC) |
| Kernel            | Linux 6.18.9 `x86_64`                         |
| Fuso orario       | CET (`+0100`)                                 |
| Data rilevazione  | 2026-12-15 19:56 CET                          |

## 2. CPU, memoria e storage

- **CPU:** Intel Core i5-7400 @ 3.00 GHz, 4 core, 1 thread per core, 1 socket.
- **RAM:** 23 GiB totali, 6,1 GiB usati, 17 GiB disponibili.
- **Swap:** 7,8 GiB (quasi interamente libera).
- **Disco dati:** `/DATA` è montato da `/dev/sda8` (ext4, `rw`), 222 GB
  totali, 126 GB usati, **96 GB liberi** (57%).
- **Filesystem di sistema:** `/` è `/dev/sda5` in `squashfs` (`ro`); il 100%
  riportato da `df` è quello dell'immagine di sistema in sola lettura, non dello
  spazio dati scrivibile.
- **Altro storage:** array `md0` in RAID 1 da 465,6 GB montato in
  `/DATA/.media/Safe-Storage`; non fa parte del percorso dati KitVault.

## 3. Docker

| Voce                 | Valore rilevato                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Engine        | 27.5.1 (client e server)                                                                                                                             |
| Architettura Docker  | `x86_64`                                                                                                                                             |
| Storage driver       | `overlay2`                                                                                                                                           |
| Docker Root Dir      | `/var/lib/docker`                                                                                                                                    |
| Docker Compose       | plugin presente in `/usr/lib/docker/cli-plugins/docker-compose` (2.32.4), ma non esposto come `docker compose` via `PATH` e `docker-compose` assente |
| Docker Buildx        | plugin presente in `/usr/lib/docker/cli-plugins/docker-buildx`, ma non esposto come `docker buildx`                                                  |
| Directory plugin CLI | `/usr/local/lib/docker/cli-plugins` e `/usr/libexec/docker/cli-plugins` assenti; il plugin ZimaOS è in `/usr/lib/docker/cli-plugins`                 |

Note operative:

- I comandi Docker funzionano, ma il client segnala un warning non bloccante
  perché non può leggere `/DATA/.docker/config.json` (`permission denied`).
- L'utenza SSH operativa ha UID `999`, GID primario `1000` (gruppo `samba`) ed
  è nei gruppi `wheel` e `docker`; `sudo` senza password non è disponibile.
- Il plugin Compose è stato poi individuato in `/usr/lib/docker/cli-plugins/docker-compose` (2.32.4) e funziona invocato direttamente con `-f`; non è esposto come sottocomando `docker compose`. La UI ZimaOS gestisce l'app custom tramite il proprio servizio; per gli aggiornamenti immagine si può usare `docker build` e poi ricreare il container preservando etichette/app id.

## 4. Rete, porte e accesso remoto

- Interfaccia LAN: `192.168.1.101/24`; sono presenti anche bridge Docker e
  `virbr0` (`192.168.122.1/24`).
- Porte host in ascolto rilevanti: `22` (SSH), `80`, `443`, `3080` (**occupata
  da `llm-webui`**, mappata su `192.168.1.101:3080 -> 8080/tcp`), `7681`
  (terminale web), oltre alle porte di altri container già attivi.
- **Porta predefinita KitVault `3080`: non disponibile.** Porte candidate
  verificate come libere al momento della rilevazione: `3081`, `3082`, `3088`,
  `3089`, `3090`, `3091`, `3180`, `3181`.
- **Tailscale:** non installato; nessun endpoint HTTPS/VPN configurato per
  KitVault.
- Il traffico del terminale web su `7681` e della UI ZimaOS non è stato usato
  per salvare credenziali; per l'accesso remoto futuro va scelto un canale
  HTTPS attendibile (es. Tailscale Serve o reverse proxy dedicato).

## 5. Stato dell'installazione KitVault

- **Installazione nuova:** `/DATA/AppData/KitVault` e
  `/DATA/AppData/KitVault/data` non esistono.
- Nessun container KitVault presente tra quelli elencati da Docker.
- `/DATA/AppData` è `drwxrwxrwx root:root` ed è scrivibile dall'utenza SSH
  operativa; la directory dati andrà comunque creata e resa scrivibile
  dall'utente runtime del container.
- Il percorso persistente documentato
  `/DATA/AppData/KitVault/data` è sul filesystem `/DATA` con 96 GB liberi.

## 6. Implicazioni per la validazione sul target

1. **Immagine `linux/amd64` obbligatoria.** Il target è `x86_64`: l'immagine
   `linux/arm64` usata per lo smoke test locale non è eseguibile qui. La build
   va fatta per `linux/amd64` (su ZimaOS o cross-build su altro host con
   `--platform linux/amd64`), verificando i moduli nativi `better-sqlite3` e
   Sharp.
2. **Metodo di installazione da decidere.** Mancando `docker compose` e
   `docker-compose` da CLI, occorre verificare l'installazione tramite UI
   ZimaOS oppure predisporre Compose sul target prima di applicare il compose
   del progetto.
3. **Porta da cambiare.** Non usare `3080` (occupata da `llm-webui`); scegliere
   una porta libera verificata (es. `3088`) e aggiornare `KITVAULT_PORT` e
   l'URL pubblico dei QR.
4. **UID/GID del volume.** L'utenza SSH è UID `999`/GID `1000`, mentre
   `compose.yaml` usa per default `1000:1000`. In fase di installazione:
   impostare `KITVAULT_UID=999` e `KITVAULT_GID=1000`, oppure correggere
   proprietario del volume con `sudo` (`chown -R 1000:1000`). Non usare
   `chmod 777` come soluzione permanente.
5. **HTTPS/VPN ancora da configurare.** Tailscale non è presente; prima della
   verifica PWA/fotocamera iPhone serve un endpoint HTTPS attendibile e
   coerente con `COOKIE_SECURE` e `TRUST_PROXY` (il container, in questo
   profilo, non è ancora dietro un proxy Tailscale).
6. **Sicurezza delle prove.** Usare uno stack e una directory dati isolati per
   build, upload HEIC, backup e restore; non toccare i container e i dati già
   presenti sul ZimaCube.

## 7. Stato della raccolta Fase 1.1

| Attività                                              | Esito                                                                                                                                                                 |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modello/architettura CPU, RAM e spazio libero         | Rilevato: ZimaCube, amd64, i5-7400, 23 GiB RAM, 96 GB liberi su `/DATA`                                                                                               |
| Versione/build ZimaOS, Docker e Compose               | Rilevato: ZimaOS v1.8.1, Docker 27.5.1; plugin Compose 2.32.4 e Buildx presenti in `/usr/lib/docker/cli-plugins`, ma non esposti via `docker compose`/`docker buildx` |
| Percorso persistente, porta e metodo di installazione | Parziale: percorso default assente/disponibile, `3080` occupata, porte candidate libere; metodo installazione da verificare senza Compose CLI                         |
| Accesso HTTPS/VPN                                     | Da definire: Tailscale non installato, nessun endpoint KitVault configurato                                                                                           |
| Installazione nuova o esistente                       | Nuova: KitVault assente, nessun container o dato KitVault sul target                                                                                                  |

## 8. Preparazione e smoke test sul target (15 dicembre 2026)

### 8.1 Sorgenti e immagine

- Sorgenti trasferiti in `/DATA/AppData/KitVault/src` senza dipendenze locali,
  build o dati (118 file).
- Impronta degli input di build verificata identica tra PC e ZimaCube:
  `SHA-256 518d97029e60eadcf1543e432c50fb403b8ad577342601c42a60dbf504ca6308`.
- Immagine costruita direttamente sul ZimaCube, nativa `linux/amd64`, con
  `DOCKER_BUILDKIT=0 docker build --platform linux/amd64 -t kitvault:local -t
kitvault:local-20261215 .` (BuildKit/Buildx non sono installati sul target;
  il legacy builder segnala un warning di deprecazione non bloccante).
- Immagine risultante:
  `sha256:f99ab0c0ac6603bdd2eefae863abddb798c8bb08a998b30b649553c8b3b47024`,
  circa 240,2 MiB (251.900.650 byte), architettura `amd64`.
- Runtime verificato nel container: Node v22.24.0, `tini` 0.19.0,
  `heif-convert` 1.23.7; processo eseguito con UID/GID `999:1000`.

### 8.2 Compose e directory dati

- Compose target-specifico salvato in `/DATA/AppData/KitVault/compose.yaml`
  (copia di `compose.zimaos.yaml` nel progetto, stessi hash):
  `SHA-256 1bf6371aa42bafe56705bd9e10ae8b8ce242b3047ab7a3451f4e908f789001e2`.
- Configurazione: immagine locale `kitvault:local`, porta host `3088` → `8080`,
  volume `/DATA/AppData/KitVault/data:/data`, utente `999:1000`,
  `COOKIE_SECURE=false`, `TRUST_PROXY=false`, `restart: unless-stopped`.
- Configurazione validata localmente con
  `docker compose -f compose.zimaos.yaml config` e sul target con
  `/usr/lib/docker/cli-plugins/docker-compose -f /DATA/AppData/KitVault/compose.yaml config --quiet`.
- Directory dati definitiva `/DATA/AppData/KitVault/data` creata vuota e
  scrivibile dall'utente `999:1000`.

### 8.3 Smoke test isolato

Eseguito su `/DATA/AppData/KitVault-smoke/data` con container dedicato
`kitvault-smoke-20261215` sulla porta `192.168.1.101:3188`; **19/19 verifiche
superate**:

- healthcheck `healthy`, frontend/manifest serviti, nessuna credenziale
  predefinita, setup iniziale da LAN e non ripetibile;
- sessione, logout, login, CSRF, CRUD scheda, ricerca FTS, cestino/ripristino;
- upload JPEG e HEIC reale con conversione WebP, thumbnail e media protetti;
- backup, download ZIP, modifiche successive, ripristino con riavvio automatico
  e pre-backup conservato;
- persistenza di account, scheda, foto, impostazioni e backup dopo
  `docker restart` e dopo ricreazione del container;
- log senza password, cookie o errori livello 50/60.

Stack di smoke e dati sintetici sono stati rimossi al termine. Non è stato
avviato alcun container o account di produzione e non è stato toccato alcun
altro servizio del ZimaCube. Resta da importare `compose.yaml` dalla UI ZimaOS,
avviare lo stack definitivo e completare il setup dal browser LAN.

## 9. Aggiornamento dell'installazione di produzione (16 dicembre 2026)

L'installazione di produzione è stata importata dalla UI ZimaOS come app custom
`custom__m2q4in95`, container `kitvault`, porta host `3088`, volume persistente
`/DATA/AppData/KitVault/data`; il container gira con UID/GID `999:1000`.

### 9.1 Aggiornamento immagine

- Sorgenti aggiornati trasferiti in `/DATA/AppData/KitVault/src`; impronta
  `SHA-256 1dac5e649563344e7bb056265aab5f76c8d8791e876010b28a8fdb4cfef03126`
  identica tra PC e ZimaCube.
- Nuova immagine `kitvault:local` / `kitvault:local-20261216`:
  `sha256:015ab9370484abbd82c265c64a3e0b3fa7b43c07a427de942109758c6ea302d6`,
  `linux/amd64`, `251.982.249` byte (~240,3 MiB), costruita con
  `DOCKER_BUILDKIT=0 docker build`.
- Vecchia immagine di rollback conservata: `kitvault:local-20261215`
  (`sha256:f99ab0c0ac66…`).
- Il comando `casaos-cli app-management update app custom__m2q4in95 --force`
  non gestisce app custom locali (`not found in app store`): il container è
  stato ricreato preservando volume, porta, ambiente, policy di riavvio,
  sicurezza, logging ed etichette Compose/ZimaOS (`com.docker.compose.*`,
  `io.zimaos.app.id`).
- Verifica post-aggiornamento:
  - `/api/health`: `status=ok`, `database=ok`, `schemaVersion=2`,
    `setupComplete=true`;
  - container `healthy`, immagine `015ab9370484…`, avvio senza restart loop;
  - `casaos-cli app-management list apps`: `custom__m2q4in95 running`;
  - UI `/` HTTP 200; log senza errori di livello 50/60;
  - verifica read-only DB: `user_version=2`, dati esistenti presenti (account,
    schede), colonne `logo_filename`/`external_provider`/`external_id` create,
    chiave API-Football non ancora configurata;
  - nessun backup manuale richiesto dall'utente in questa fase; migrazione
    aggiuntiva applicata senza cancellare dati.

### 9.2 Verifica permessi F1 (16 dicembre 2026)

- Con l'immagine aggiornata e il container ricreato (UID/GID `999:1000`), il
  controllo `find /DATA/AppData/KitVault/data -xdev -perm /077 -print` non
  produce output: directory `700` e file `600` sul volume persistente.
- Il controllo eseguito prima dell'aggiornamento dell'immagine elencava ancora
  percorsi `755`/`644`; l'esito positivo è legato alla nuova immagine.
- Esito registrato in `PIANO.md`; issue #8 chiusa.

### 9.3 Pendenze

- Inserire la chiave reale API-Football dalla UI e premere **Verifica
  connessione** per validare il collegamento effettivo al provider (i test
  automatici usano un server HTTP mock che riproduce il contratto API-Football).
- Ripetere i flussi utente sul target con la nuova immagine (stampa etichette con
  sidebar, inserimento rapido, squadre/logo, import API-Football).
- Resta valida la scelta LAN-only: PWA/fotocamera iPhone richiedono in futuro
  HTTPS (es. Tailscale Serve o Cloudflare configurato consapevolmente).
