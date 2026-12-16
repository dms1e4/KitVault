# Prestazioni e misurazioni

> Le cifre in questo documento sono **misurate**, non stime. Benchmark iniziale: 28 novembre 2026; aggiornamento misure immagine e test: 16 dicembre 2026. I benchmark delle API non sono stati ripetuti dopo l'aggiunta di squadre/loghi e API-Football (chiamate esterne solo on-demand); i test automatici sono ora 72 backend e 16 E2E. La verifica manuale dei permessi 700/600 sul target ZimaOS, con l'immagine aggiornata, non ha prodotto percorsi accessibili a gruppo/altri (16 dicembre 2026).

## 1. Obiettivi

| Obiettivo                                | Risultato                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| Avvio container in pochi secondi         | ✅ pochi secondi (Fastify+DB < 100 ms dopo il boot Node)                            |
| API ordinarie p95 < 100 ms in locale     | ✅ tutte le API misurate < 10 ms p95                                                |
| Ricerca e filtri percepiti immediati     | ✅ FTS5, 1–5 ms lato server                                                         |
| Navigazione fluida da smartphone         | ✅ paginazione, lazy loading, code splitting                                        |
| RAM a riposo preferibilmente < 150 MB    | ✅ ~35–55 MiB container Docker a freddo; ~165 MiB dopo la prima immagine            |
| Immagine Docker preferibilmente < 300 MB | ✅ ~240 MiB su ZimaOS amd64 (251.982.249 byte); ⚠️ ~356 MiB su Docker Desktop arm64 |
| 5.000 magliette                          | ✅ dataset di benchmark e seed                                                      |

## 2. Ambiente di misura

- Mac Apple Silicon (arm64), macOS 27.
- Build di produzione (`npm run build`), backend Node 24 locale per l'HTTP benchmark; container Node 22 Alpine per RAM/immagine.
- Database: SQLite WAL, 5.000 magliette sintetiche, 53 squadre, 17 posizioni, nessuna fotografia (le foto non incidono sulle query misurate).
- Rete locale, HTTP.
- 100 richieste per endpoint dopo 10 richieste di warm-up.
- Cookie di sessione valido; CSRF non necessario per le GET.

### Dataset

| Metrica             |                                                      Valore |
| ------------------- | ----------------------------------------------------------: |
| Magliette           |                                                       5.000 |
| Squadre             |                                                          53 |
| Posizioni           |                                                          17 |
| Dimensione database |                                                      4,7 MB |
| Tempo di seed       |                                                     ~113 ms |
| Build frontend      |                       1,2 MB (`dist`, 67 file precache PWA) |
| Bundle iniziale JS  | ~369 KB (116 KB gzip) + chunk condiviso ~62 KB (15 KB gzip) |

Il seed è riproducibile: `npm run bench` oppure `npm run seed -- --count 5000`.

## 3. Latenza API

HTTP locale, 100 campioni per endpoint, build di produzione.

| Endpoint                   |     avg |     p50 |         p95 |      max | Risposta |
| -------------------------- | ------: | ------: | ----------: | -------: | -------: |
| Galleria 48 schede         | 3,89 ms | 3,68 ms | **5,30 ms** |  7,25 ms |  30,0 KB |
| Ricerca FTS “napoli”       | 1,98 ms | 1,87 ms | **2,44 ms** |  4,79 ms |  29,3 KB |
| Ricerca FTS giocatore      | 1,99 ms | 1,86 ms | **2,85 ms** |  4,04 ms |  29,9 KB |
| Filtro preferiti           | 2,28 ms | 2,21 ms | **2,71 ms** |  4,62 ms |  29,4 KB |
| Filtro posizione (subtree) | 3,90 ms | 3,74 ms | **4,42 ms** |  7,81 ms |  30,1 KB |
| Senza posizione            | 2,12 ms | 2,02 ms | **2,72 ms** |  3,54 ms |  25,7 KB |
| Dettaglio maglietta        | 0,26 ms | 0,22 ms | **0,30 ms** |  2,31 ms |   0,9 KB |
| Dashboard                  | 7,22 ms | 6,87 ms | **8,93 ms** | 14,02 ms |   5,5 KB |
| Statistiche brand          | 5,08 ms | 4,95 ms | **5,50 ms** |  9,59 ms |   9,9 KB |
| Opzioni autocomplete       | 5,92 ms | 5,88 ms | **6,26 ms** |  6,49 ms |   5,9 KB |
| Albero posizioni           | 1,05 ms | 1,01 ms | **1,26 ms** |  1,98 ms |  21,8 KB |
| Cestino vuoto              | 1,08 ms | 0,99 ms | **1,48 ms** |  4,30 ms |   0,1 KB |

Tutti gli endpoint sono ampiamente sotto il target p95 di 100 ms.

### Avvio

- Benchmark interno: apertura DB + migrazioni + Fastify + `ready` su DB già popolato: **~88 ms**.
- Container Docker: avvio e healthcheck verde in pochi secondi (include boot Alpine e Node).
- Il controllo di coerenza FTS all'avvio è O(2) query di conteggio; la ricostruzione avviene solo se necessario.

## 4. Memoria

### A riposo

- Container Docker `kitvault:alpine` con 5.000 schede e nessun caricamento: **~35–55 MiB** (`docker stats --no-stream`; varia tra misurazioni a freddo).
- Dopo il primo upload/elaborazione immagine, Sharp/libvips e `heif-convert` sono caricati e il consumo può arrivare a **~165 MiB**, restando lontano dai limiti di un home server.
- Processo Node su host: ~99 MB RSS all'avvio con 5.000 schede.

Il target di 150 MB a riposo è rispettato a freddo. Dopo la prima elaborazione immagini il processo può superarlo mantenendo le librerie native in memoria; non è un leak e riavviando il container si torna al valore minimo.

### Sotto carico

- Dopo ~1.300 richieste HTTP il processo Node su host mostrava ~320 MB RSS; una prova di soak di altre 1.000 richieste lo ha portato a ~355 MB, con crescita lentissima e stabile.
- Il dato riflette l'allocazione V8 e le cache native che non vengono restituite subito al sistema operativo; **non è stato osservato un leak a crescita continua**.
- In un container con limiti di memoria Docker il valore può differire. Per un home server con 24 GB non è un problema; un limite `deploy.resources.limits.memory` non è impostato di default per evitare OOM durante import/restore.
- Le chiamate API-Football sono opzionali e partono solo su azione dell'utente; non sono incluse nei benchmark HTTP ordinari. La latenza dipende dalla rete verso il provider e non incide sulle API locali quando la funzione non è usata.

Non viene dichiarato un consumo sotto carico inferiore a 150 MB: il target riguarda la condizione a riposo ed è rispettato.

## 5. Immagine Docker

| Voce                    | Valore                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Immagine ZimaOS amd64   | `kitvault:local` ID `015ab9370484…`, build legacy `amd64`                                                   |
| Dimensione ZimaOS amd64 | **240,3 MiB** (`251.982.249` byte, `docker image inspect` 16/12/2026) — sotto il target preferibile <300 MB |
| Immagine locale arm64   | build Docker Desktop macOS arm64, ID `f99ab0c0ac66…` / `smoke-20261215`                                     |
| Dimensione arm64        | **~355,9 MiB** (`373.132.365` byte) — sopra il target preferibile                                           |
| Base                    | `node:22-alpine`                                                                                            |
| Runtime                 | non root (UID/GID 1000), tini, libheif-tools, tzdata                                                        |
| Dipendenze runtime      | solo backend + shared (React e dev deps esclusi)                                                            |

La dimensione varia con architettura e builder. Sulla build `amd64` del ZimaCube il target <300 MB è rispettato (~240 MiB); sulla build locale ARM64 con Docker Desktop restava ~356 MiB. I principali contributi sono il runtime Node (~120 MB di binario), i moduli nativi `better-sqlite3` e `sharp` con i rispettivi binari, e il supporto HEIC (`libheif-tools` + librerie). Restano possibili evoluzioni (distroless, bundling delle dipendenze JS) documentate nella roadmap.

## 6. Frontend

- Code splitting per pagina: dashboard, collezione, form, dettaglio, impostazioni, stampa, ecc.
- Immagini `loading="lazy"` + thumbnail WebP; la galleria non carica i display originali.
- Ricerca con debounce 300 ms; le richieste precedenti vengono sostituite dalla cache di React Query (`placeholderData`).
- Paginazione server-side (48 elementi), nessuna virtualizzazione DOM necessaria: il massimo renderizzato è 96 card.
- Asset statici con hash: cache immutable 1 anno. `index.html`, manifest e service worker: `no-cache`.
- Font locali (nessuna richiesta a CDN), icone SVG Lucide incluse nel bundle.
- Service worker: precache delle risorse statiche, navigazioni network-first, media cache-first con limite di 80 elementi / 30 giorni, pagina offline.

Non è stata eseguita una misura Lighthouse formale: non vengono dichiarati punteggi non verificati.

## 7. Ottimizzazioni implementate

Database:

- WAL, `busy_timeout`, `synchronous=NORMAL`;
- indici mirati su filtri e ordinamenti;
- FTS5 con tokenizer `unicode61` e ricerca per prefisso;
- prepared statement riutilizzati;
- paginazione SQL con `LIMIT/OFFSET`;
- aggregazioni SQL per dashboard/statistiche;
- transazioni per bulk/import;
- snapshot di backup non bloccante (`db.backup`).

Immagini:

- Sharp caricato in modo lazy al primo upload;
- thumbnail e display WebP con dimensioni massime;
- nessun BLOB, servizio statico con cache privata immutable;
- originali opzionali;
- HEIC convertito prima di Sharp solo quando necessario.

Frontend:

- route lazy e bundle condiviso;
- immagini lazy;
- debounce;
- query cache e invalidazione mirata;
- nessuna libreria di grafici pesante;
- tema senza ricalcolo di immagini.

Docker:

- multi-stage e runtime Alpine;
- solo dipendenze backend nel runtime;
- healthcheck leggero;
- utente non root.

## 8. Riproduzione

```bash
# Benchmark interno (seed + inject, senza rete)
npm run bench -- --count 5000 --iterations 40

# Test HTTP reale
npm run build
npm run seed -- --count 5000 --data-dir /tmp/kitvault-perf --user bench --password 'BenchPassword123!'
DATA_DIR=/tmp/kitvault-perf PORT=8098 NODE_ENV=production FRONTEND_DIR=$PWD/frontend/dist \
  LOG_LEVEL=warn node backend/dist/index.js
# In un secondo terminale: login e richieste con curl/fetch, poi docker stats se in container.

# Dimensione immagine
docker build -t kitvault:test .
docker image inspect kitvault:test --format '{{.Size}}'
docker run -d -p 3090:8080 -v kitvault-data:/data kitvault:test
docker stats --no-stream kitvault
```

## 9. Limiti delle misure

- I numeri si riferiscono a un host Apple Silicon; CPU/IO di ZimaOS possono differire.
- Le API sono misurate in HTTP locale, senza latenza Wi-Fi/Tailscale.
- Il dataset benchmark non contiene fotografie: la latenza delle API testuali non dipende dai file, ma il backup e l'occupazione disco sì.
- La RAM Docker è stata rilevata con `docker stats` su Docker Desktop (VM Linux), non su ZimaOS reale; il target è ampiamente rispettato.
- Non sono dichiarati tempi di rendering browser o punteggi Lighthouse non misurati.
