# Piano di prosecuzione KitVault

> **Scopo:** guidare il completamento operativo della v1.0, verificare KitVault
> sull'ambiente target ZimaOS e raccogliere tutte le evoluzioni candidate nella
> versione 1.1.
>
> **Regola di aggiornamento:** l'agente aggiorna questo file durante il lavoro,
> segnando le attività completate solo dopo aver raccolto evidenze ripetibili.
> Per ogni verifica annota data, ambiente/versioni, esito e riferimenti ai test
> o ai log pertinenti; registra anche blocchi, decisioni e attività successive.
> Non inserire credenziali, token o altri segreti.

## Stato iniziale

- **Fase:** v1.0 funzionalmente completa secondo `TASKS.md` e `docs/ROADMAP.md`;
  in questo piano è ancora da chiudere la verifica di rilascio sul target.
- **Check locali ripetuti il 15 dicembre 2026:** `npm run lint`,
  `npm run typecheck` e `npm test` superati; 55 test backend verdi.
- **Non ripetuti in questo check:** build di produzione, test Playwright E2E,
  build/avvio Docker.
- **ZimaOS reale:** funzionamento non ancora verificato da questo checkup. Prima
  di dichiararlo validato, identificare versione di ZimaOS, architettura CPU,
  Docker/Compose e hardware effettivamente provati.
- **Limiti noti documentati:** immagine Docker circa 356 MB; RAM a riposo circa
  35–55 MiB, che può salire dopo elaborazione immagini; HEIC dipende da
  `libheif-tools` incluso nell'immagine Docker.
- **Ambiente di lavoro:** non risultava disponibile metadato Git durante il
  checkup; prima di una release verificare repository, commit/tag e stato delle
  modifiche nell'ambiente effettivamente usato.
- **Aggiornamento verifica locale (15 dicembre 2026, sessione successiva):**
  build di produzione, E2E (15/15), build Docker `linux/arm64` e smoke test
  isolato superati; dettagli in Fase 0 e nel registro. Restano bloccati il
  congelamento di commit/tag (directory senza `.git`) e la prova su ZimaOS.

## Regole per l'agente

1. Leggere `AGENTS.md`, `TASKS.md`, `docs/ARCHITECTURE.md`,
   `docs/DEPLOYMENT.md` e la sezione pertinente di `docs/ROADMAP.md` prima di
   intervenire.
2. Procedere per fasi e non dichiarare “perfettamente funzionante” in assoluto:
   dichiarare invece le combinazioni ZimaOS/hardware/architettura provate e i
   criteri passati. Una prova su una macchina non dimostra compatibilità con
   tutte le versioni e tutti i dispositivi.
3. Non fare deploy remoto, pubblicare immagini o modificare dati reali senza
   autorizzazione esplicita. Per le prove distruttive usare una directory dati
   e uno stack isolati; mai usare o cancellare il volume di produzione.
4. Prima di prove di restore, upgrade o migrazione creare e verificare un backup
   separato. Non eseguire operazioni che cancellino dati senza consenso.
5. Non registrare segreti nei log, in questo file o nei comandi salvati.
   Preferire variabili protette e istruzioni che non stampino i valori.
6. Ogni modifica di prodotto deve includere test e aggiornare la documentazione
   pertinente (`TASKS.md`, README, API/database/deploy secondo il caso). Le
   evoluzioni della 1.1 restano candidate finché non vengono approvate e
   implementate; non esporre pulsanti o route placeholder.
7. Mantenere i vincoli del progetto: self-hosted, single-user, funzionamento
   senza servizi cloud obbligatori, migrazioni additive, backup compatibili,
   nessun BLOB nel database, CSRF sulle mutazioni e supporto a collezioni grandi.

## Fase 0 — Chiudere la verifica di rilascio v1.0

**Obiettivo:** verificare che il codice attuale sia riproducibilmente pronto a
essere eseguito e rilasciato, senza confondere le verifiche storiche con quelle
appena eseguite.

- [ ] Confermare repository, branch/commit, versione e assenza di modifiche
      inattese nell'ambiente di rilascio. **Bloccato il 15 dicembre 2026:** la
      directory non è un repository Git (`fatal: .git non è un repository Git`), quindi
      non è possibile identificare branch, commit, tag o modifiche inattese.
- [x] `npm run lint` — superato il 15 dicembre 2026 (0 errori, 0 warning).
- [x] `npm run typecheck` — superato il 15 dicembre 2026 su shared/backend/frontend
      (`tsc --noEmit`).
- [x] `npm test` — 55 test backend superati il 15 dicembre 2026 (6 file, 1,01 s).
- [x] `npm run build` — superato il 15 dicembre 2026 con Node v24.22.3/npm
      11.19.1 su macOS 27 arm64; nessun errore o warning di build.
- [x] `npm run test:e2e` — 15/15 test superati il 15 dicembre 2026 (27,1 s;
      setup, desktop e mobile su Chromium). Il server E2E usa `.e2e-data` con seed
      sintetico di 20 schede (`tests/e2e/server.mjs`); `.data` non è stato modificato.
- [ ] Build dell'immagine Docker da sorgenti puliti; registrare piattaforma,
      tag, digest se disponibile e dimensione. **Parziale 15 dicembre 2026:** build
      locale riuscita dalla directory corrente (provenienza pulita non verificabile
      senza Git) con `docker build --platform linux/arm64 -t kitvault:smoke-20261215 .`;
      immagine `sha256:d00300f7…`, `linux/arm64`, 373.132.365 byte (~355,9 MiB);
      `docker compose config --quiet` valido.
- [x] Avvio locale dell'immagine e verifica di healthcheck, setup iniziale,
      login/logout, sessione, CRUD, upload foto e HEIC, backup e ripristino su dati
      sintetici. **Superato il 15 dicembre 2026:** Docker Desktop 29.9.3, container
      isolato su directory temporanea, UID/GID 1000; 20/20 verifiche superate
      (healthcheck `healthy`, UI/manifest, setup con token, sessione e logout, CSRF,
      CRUD/FTS/cestino, JPEG e HEIC, media protetti, backup/download/ripristino con
      riavvio automatico e pre-backup conservato, persistenza dopo `docker restart`).
      HEIC generato localmente con `sips` dalla fixture di test.
- [x] Verificare che non esistano credenziali predefinite, che il setup sia
      limitato come documentato e che i segreti non compaiano in log o risposte.
      **Verificato il 15 dicembre 2026:** login pre-setup → 401; setup senza token o
      con token errato → 403; secondo setup → 409; token di setup, password e cookie
      assenti dai log; risposta utente senza hash password. La restrizione per IP
      non privati resta coperta dai test backend e non è stata riprodotta da una
      sorgente esterna in questo smoke locale.
- [x] Annotare risultati, commit/tag candidato, problemi residui e decisione:
      pronto per la prova ZimaOS oppure bloccato. **15 dicembre 2026:** verifica
      locale superata; decisione: prova ZimaOS **bloccata** finché non esistono un
      commit/tag identificabile e il profilo del target. Nessun problema tecnico
      bloccante emerso nella verifica locale.

**Criterio di uscita:** lint, typecheck, test backend, build, E2E e smoke test
Docker passano oppure ogni eccezione è esplicitamente documentata e accettata;
non ci sono problemi noti di perdita dati o di sicurezza che bloccano il
rilascio.

## Fase 1 — Verificare e validare ZimaOS

**Obiettivo:** dimostrare l'installazione e l'uso affidabile sull'hardware
target, non solo su Docker Desktop.

### 1.1 Raccogliere il profilo del target

- [x] Registrare modello/architettura CPU (ARM64 o AMD64), RAM e spazio libero.
      **15 dicembre 2026:** ZimaCube, `amd64`/`x86_64`, Intel Core i5-7400 (4 core),
      23 GiB RAM, 96 GB liberi su `/DATA` (ext4). Dettagli in
      [`docs/ZIMAOS_TARGET.md`](docs/ZIMAOS_TARGET.md).
- [x] Registrare versione/build ZimaOS, versione Docker Engine e Docker Compose.
      **15 dicembre 2026:** ZimaOS v1.8.1 (build 2026-12-02), kernel Linux 6.18.9,
      Docker Engine 27.5.1; `docker compose`, `docker-compose` e `docker buildx` non
      sono presenti sul target.
- [x] Confermare percorso persistente scelto (predefinito documentato:
      `/DATA/AppData/KitVault/data`), porta disponibile e metodo di installazione
      (Compose da terminale, UI ZimaOS o immagine pubblicata). **Confermato il 15
      dicembre 2026:** percorso `/DATA/AppData/KitVault/data` creato con UID/GID
      `999:1000`; porta `3088` scelta e verificata libera; Compose preparato in
      `/DATA/AppData/KitVault/compose.yaml` e in `compose.zimaos.yaml` per import
      dalla UI ZimaOS.
- [x] Definire come verrà fornito l'accesso HTTPS/VPN. Per iPhone/PWA usare
      HTTPS attendibile, preferibilmente Tailscale Serve; non esporre il servizio
      direttamente a Internet e non usare Tailscale Funnel. **Deciso il 15 dicembre
      2026:** fase corrente solo LAN su HTTP, senza Tailscale né Cloudflare; PWA e
      fotocamera iPhone non saranno testate finché non verrà attivato HTTPS.
- [x] Chiarire se il target è un'installazione nuova o contiene già dati.
      Non toccare un'installazione esistente prima di averne confermato backup,
      percorso dati e autorizzazione. **Verificato il 15 dicembre 2026:**
      installazione nuova; `/DATA/AppData/KitVault` e container KitVault assenti.

### 1.2 Compatibilità immagine e avvio

- [x] Verificare build dell'immagine per l'architettura del dispositivo ZimaOS.
      Se la build è fatta su un host diverso, verificare esplicitamente la
      piattaforma e i moduli nativi `better-sqlite3` e Sharp. **Superato il 15
      dicembre 2026:** immagine `kitvault:local` costruita direttamente sul
      ZimaCube (`linux/amd64`) da sorgenti con impronta SHA-256
      `518d9702…`; ID immagine
      `sha256:f99ab0c0ac6603bdd2eefae863abddb798c8bb08a998b30b649553c8b3b47024`,
      ~240,2 MiB. Build con legacy builder (`DOCKER_BUILDKIT=0`) perché Buildx non è
      installato; SQLite, Sharp e HEIC hanno funzionato nello smoke test.
- [x] Controllare che nell'immagine runtime siano presenti Node 22, `tini`,
      certificati CA, timezone e `libheif-tools`; provare a decodificare un file
      HEIC di test reale. **Verificato il 15 dicembre 2026:** Node v22.24.0,
      `tini` 0.19.0, `heif-convert` 1.23.7 e `tzdata` nell'immagine runtime; upload
      di un HEIC reale convertito in WebP e servito correttamente.
- [ ] Validare il Compose effettivo con `docker compose config` e controllare
      porta host → container `8080`, volume persistente → `/data`, policy
      `unless-stopped`, healthcheck e variabili d'ambiente. **Parziale 15 dicembre
      2026:** `compose.zimaos.yaml` validato con `docker compose config` sul PC;
      copia in `/DATA/AppData/KitVault/compose.yaml` con hash verificato. Sul target
      manca il plugin Compose: l'import e l'avvio effettivo dalla UI ZimaOS sono
      ancora da fare.
- [x] Verificare su ZimaOS che l'utente runtime UID/GID configurato possa
      scrivere in `/data/database`, `/data/uploads`, `/data/backups` e `/data/tmp`.
      Correggere ownership/UID/GID in modo mirato; non usare `chmod 777` come
      soluzione permanente. **Verificato il 15 dicembre 2026:** container di smoke
      con UID/GID `999:1000` ha creato e usato le quattro directory nel volume
      isolato; directory definitiva `/DATA/AppData/KitVault/data` creata con lo
      stesso proprietario.
- [x] Avviare uno stack isolato e controllare log, stato health, endpoint
      `/api/health`, risposta UI, creazione account iniziale e login. **Superato il
      15 dicembre 2026:** container isolato sulla porta `3188`, healthcheck
      `healthy`, UI/manifest, setup iniziale, login/logout e 19/19 verifiche smoke;
      log senza segreti né errori livello 50/60.
- [x] Provare arresto/riavvio e ricreazione/rebuild del container: account,
      database, foto e backup devono rimanere nel volume persistente. **Superato il
      15 dicembre 2026:** verificata persistenza di account, scheda, foto,
      impostazioni e backup dopo `docker restart` e dopo ricreazione del container
      sullo stesso volume isolato; il ripristino ha inoltre creato il pre-backup e
      riavviato automaticamente il container. Dati sintetici rimossi al termine.

### 1.3 Flussi reali e accesso mobile

- [ ] Su dati di prova, creare/modificare/cestinare/ripristinare una scheda e
      caricare più immagini, compreso HEIC. Verificare thumbnail, display,
      rotazione e accesso protetto alle immagini.
- [ ] Creare backup, scaricarlo e conservarne una copia fuori dal dispositivo.
      Ripristinare prima su un'istanza o un dataset di prova, verificando
      database, foto, impostazioni, riavvio del servizio e nuovo login.
- [ ] Provare accesso LAN; configurare HTTPS/VPN per PWA e fotocamera iPhone.
      Verificare cookie `Secure`, sessione, fotocamera, installazione PWA, QR con
      URL pubblico corretto e navigazione.
- [ ] Provare indisponibilità e successivo ripristino della rete: la UI offline
      deve mostrare il fallback previsto; non promettere lettura/modifica offline
      dei dati, che non è inclusa.
- [ ] Verificare dopo un aggiornamento dell'app che il volume persista e che le
      migrazioni siano applicate; effettuare prima un backup e predisporre un
      rollback documentato.
- [ ] Registrare versione ZimaOS, architettura, hardware, Compose usato, risultati,
      log anonimizzati e problemi. Non includere dati personali o credenziali.
- [ ] Aggiornare README e `docs/DEPLOYMENT.md` solo quando una procedura è stata
      effettivamente verificata; distinguere istruzioni verificate da quelle
      dipendenti dalla versione della UI ZimaOS.

**Criterio di uscita:** i test sopra passano sul dispositivo ZimaOS dichiarato;
persistenza, upload HEIC, backup/restore e accesso sicuro sono provati. In caso
di fallimento, la compatibilità rimane non validata e si registra un blocco
riproducibile con causa e passaggio successivo.

## Fase 2 — Rendere affidabile l'operatività v1.0

- [ ] Definire una procedura di backup prima di aggiornamenti e una frequenza
      manuale adeguata all'uso finché i backup pianificati non saranno implementati.
- [ ] Verificare che almeno una copia del backup sia conservata fuori dal disco
      del server; proteggere l'accesso alle copie e non inserire segreti nel piano.
- [ ] Eseguire periodicamente un restore di prova su ambiente isolato e annotare
      esito, durata, versione/schema e istruzioni di recupero.
- [ ] Controllare periodicamente healthcheck, log, spazio disco, directory
      `uploads` e `backups`, e corretto avvio dopo restart del server.
- [ ] Documentare aggiornamento e rollback: backup verificato, immagine/tag
      identificabile, applicazione migrazioni e percorso per tornare alla versione
      precedente senza sovrascrivere dati.
- [ ] Definire una gestione sicura di HTTPS, cookie, `TRUST_PROXY`, setup token
      (da rimuovere dopo il setup) e ACL VPN.
- [ ] Registrare eventuali incidenti o limiti operativi e aggiornare la
      procedura. Non eliminare automaticamente backup o file di restore finché
      regole e retention non sono esplicite e verificate.

**Criterio di uscita:** un operatore può aggiornare, controllare e ripristinare
KitVault sul target senza dipendere da passaggi non documentati o rischiare la
perdita dell'unica copia dei dati.

## Fase 3 — Pianificare e realizzare KitVault 1.1

Le voci seguenti provengono dalla roadmap. Le sezioni 3.1–3.4 sono il backlog
della 1.1; le sezioni 3.5–3.7 raccolgono obiettivi futuri (1.2/2.0) e vincoli
permanenti su dati persistenti, privacy delle API e riconoscimento fotografico.
Nessuna è automaticamente approvata per una release: prima dell'implementazione
definire ordine, criteri di accettazione, compatibilità mobile/ZimaOS e
dipendenze. Completare una voce significa includere codice, test, documentazione
e verifica di regressione.

### 3.0 Correzioni dai test utente e gestione squadre (15-16 dicembre 2026)

- [x] **Stampa etichette dentro la shell:** spostata la route `/stampa-etichette`
      dentro `AppShell`, rimossi header/logo autonomi, mantenuta barra laterale e
      navigazione mobile; in stampa vengono nascosti shell, drawer e controlli e
      vengono azzerati offset/padding, lasciando solo il foglio A4. Test E2E
      aggiornato con verifica sidebar attiva e `media print`.
- [x] **Inserimento rapido predefinito in Aggiungi maglietta:** la creazione
      parte sempre in modalità rapida (ignorando la vecchia preferenza
      `localStorage`); il pulsante con il fulmine mostra/nasconde i campi completi.
      La modifica di una scheda mostra sempre tutti i campi e non espone il toggle.
      Aggiornato il test E2E mobile.
- [x] **Squadre manuali con logo:** aggiunti `POST /api/meta/teams`, upload/
      sostituzione/rimozione logo con Sharp, rendering delle squadre senza magliette
      (`LEFT JOIN`), migrazione v2 additiva, backup/ripristino e pulizia orfani per
      `uploads/teams/`, UI “Nuova squadra” e modale rinomina con logo.
- [x] **Integrazione API-Football dalla UI:** chiave salvata lato server dalle
      Impostazioni (non restituita dalle API né scritta nei log), verifica
      connessione, ricerca squadre per nome (min. 3 caratteri), ricerca campionati,
      import per campionato + stagione con anteprima, deduplicazione per ID stabile,
      collegamento delle squadre manuali omonime e download locale dei loghi.
      Gestiti errori di autenticazione, piano, quota, rete, timeout e risposte non
      valide; nessun hotlink dei loghi. Test backend con server HTTP mock e test E2E
      del flusso completo tramite mock locale.

### 3.1 Qualità della vita e gestione collezione

- [ ] Internazionalizzazione completa: dizionario inglese, selettore lingua e
      migrazione delle stringhe inline.
- [ ] Drag & drop nativo per riordinare fotografie e posizioni.
- [ ] Modifica massiva dei campi residui, incluse misure, patch e tag.
- [ ] Unione di schede duplicate, incluse regole esplicite per foto, relazioni,
      storico e conflitti.
- [ ] Filtri preimpostati per tag e patch con conteggi.
- [ ] Esportazione PDF del catalogo o di una selezione.
- [ ] Layout etichette personalizzabile (dimensioni, margini e logo).
- [ ] Scansione QR tramite fotocamera con apertura diretta della scheda.
- [ ] Backup pianificati con retention configurabile.
- [ ] Pulizia controllata delle directory `*-pre-restore-*`, con protezioni per
      non rimuovere dati recenti, unici o ancora necessari al rollback.
- [ ] **Eliminazione delle squadre già aggiunte, manuali o importate da
      API-Football (issue [#51](https://github.com/dms1e4/KitVault/issues/51)):**
      dalla pagina Squadre ogni squadra esistente deve poter essere eliminata in
      modo chiaro e immediato, con azione visibile anche su mobile (non solo su
      hover o in menu nascosti), conferma esplicita e rimozione immediata
      dall'elenco. Le magliette collegate non vengono eliminate ma restano senza
      squadra (`shirts.team_id` → `NULL`, FTS risincronizzato) e il logo viene
      rimosso da `uploads/teams/`; l'operazione vale sia per le squadre manuali
      sia per quelle importate da API-Football. Verifica del 16 dicembre 2026:
      funzione non presente nel codice e non pianificata nelle issue esistenti.

### 3.2 Infrastruttura e affidabilità

- [ ] Ridurre la dimensione dell'immagine con bundling backend (es. esbuild),
      mantenendo moduli nativi e HEIC; misurare prima/dopo su ARM64 e AMD64.
- [ ] Valutare un'immagine distroless come variante, includendo e testando
      correttamente `libheif` e tutte le librerie native necessarie.
- [ ] Rendere configurabile lo storage fotografico su percorso esterno/NAS,
      mantenendo path sicuri, backup/restore coerenti e compatibilità con
      installazioni esistenti.
- [ ] Arricchire healthcheck con informazioni operative quali spazio disco e
      stato backup, senza esporre dati sensibili o rendere l'healthcheck fragile.
- [ ] Valutare metriche Prometheus opzionali e self-hosted, disattivate per
      default e senza telemetria esterna.
- [ ] Aggiungere una prova periodica di restore automatico su database
      temporaneo, con isolamento, cleanup sicuro, limiti di risorse e allarme in
      caso di errore.

### 3.3 Consultazione e mobile

- [ ] Cache offline in sola lettura delle schede visitate; definire scadenza,
      invalidazione, protezione dei dati locali e comportamento logout/dispositivo
      condiviso. Non introdurre sincronizzazione bidirezionale.
- [ ] Condivisione opt-in di una scheda tramite link firmato temporaneo, senza
      esporre l'intera app; definire revoca, scadenza, minimizzazione dei dati e
      minacce prima di implementare.
- [ ] Valutare QR firmati per consultazione senza login, con revisione di
      sicurezza e scelta esplicita di quali campi/foto sono visibili.
- [ ] Confronto affiancato di due magliette (misure e foto).
- [ ] Timeline visuale della collezione.
- [ ] Suggerimenti locali per completare campi basati sui dati esistenti, senza
      AI esterna e senza sovrascrivere dati senza conferma.

### 3.4 Regole di selezione e rilascio della 1.1

- [ ] Ordinare le voci per valore d'uso, rischio, complessità e impatto sul target
      ZimaOS; mantenere nel backlog quelle non selezionate.
- [ ] Per ogni feature approvata definire scenario d'uso, criteri verificabili,
      gestione errori, accessibilità/mobile e strategia di migrazione/rollback, se
      coinvolge dati o configurazione.
- [ ] Implementare una feature per volta, con test backend/frontend/E2E
      appropriati e documentazione aggiornata.
- [ ] Ripetere la verifica di rilascio e i test ZimaOS per la release candidata;
      non assumere compatibilità solo perché la v1.0 funzionava.
- [ ] Pubblicare la 1.1 solo dopo backup/restore verificati, note di rilascio,
      versione immagine identificabile e prova di upgrade/rollback.

### 3.5 App native standalone macOS e Windows (obiettivo futuro)

**Visione:** KitVault come applicazione desktop nativa per macOS e Windows che
salva tutti i dati in locale sul computer, **senza richiedere un server, Docker o
connessione a Internet**. Non è un obiettivo della 1.1 ed è da approvare e
progettare separatamente.

- [ ] Valutare stack e packaging (es. Tauri o Electron con core condiviso) per
      dimensione, sicurezza, integrazione con SQLite/Sharp nativi, accesso al
      filesystem, aggiornamenti e firma del codice.
- [ ] Condividere lo stesso modello dati e gli stessi servizi di dominio
      (`shared`, migrazioni additive, ID permanenti, ricerca FTS5, foto su
      filesystem, backup ZIP) senza forkare la logica di dominio.
- [ ] Scegliere e documentare la directory dati persistente per piattaforma
      (es. `Application Support` su macOS, `%LOCALAPPDATA%` su Windows), con
      percorso visibile all'utente, backup facilitato e disinstallazione che
      **non cancelli mai silenziosamente** database, foto o backup.
- [ ] Login locale opzionale o assenza di login per un'app single-user desktop;
      possibilità di importare direttamente un backup ZIP KitVault esistente.
- [ ] Garanzie di integrità e crash-safety: SQLite WAL, transazioni, scrittura
      atomica dei file, checkpoint, verifica all'avvio e recovery documentato.
- [ ] Firma/notarizzazione macOS, installer Windows firmato, aggiornamenti opt-in
      e verificati; nessuna telemetria, nessun crash reporting remoto.
- [ ] Testare aggiornamenti dell'app con migrazioni, rollback documentato,
      backup automatico consigliato e dataset da 5.000+ schede.

### 3.6 Dati persistenti e privacy delle API (vincoli permanenti)

**Dati persistenti — regole non negoziabili**

- [ ] I dati dell'utente sono la priorità: nessuna cancellazione silenziosa,
      nessun backup eliminato automaticamente senza retention esplicita e
      verificata, sempre un pre-backup prima di restore/migrazioni rischiose.
- [ ] Backup completi, ripristino validato e rollback documentato devono restare
      compatibili tra server, app native e versioni future; rifiutare archivi con
      schema più recente. Conservare l'integrità di `uploads/`, database e
      configurazioni (inclusi loghi e foto posizioni).
- [ ] Percorsi dati, formato backup, limiti (foto originali, upload, retention) e
      procedura di emergenza devono essere documentati e testati.
- [ ] Nessun dato in cache effimere o directory temporanee senza recupero; nessun
      BLOB nel database; WAL e checkpoint gestiti correttamente.

**Privacy delle API — regole non negoziabili**

- [ ] Chiavi e segreti mai in log, risposte API, screenshot, issue o backup non
      protetti. Sul server i segreti vanno esclusi dallo snapshot DB: dal 16
      dicembre 2026 la chiave API-Football vive in `/data/secrets/api-football.key`
      (`600` in directory `700`), esclusa da DB, backup, export e risposte; resta
      da valutare la cifratura at-rest. Nelle app native usare Portachiavi macOS /
      Windows Credential Manager.
- [ ] Ogni integrazione esterna è opt-in, disattivata per default, con elenco
      esplicito degli host contattati, dei dati inviati e pulsante di revoca della
      chiave. Nessuna chiamata in background, nessuna telemetria, nessun analytics.
- [ ] Timeout, limiti di dimensione, allowlist dei domini, validazione risposte,
      gestione errori/rate limit e redazione log per ogni provider.
- [ ] Log applicativi minimizzati: default `LOG_LEVEL=warn` (nessun log delle
      richieste normali); `info`/`debug` opt-in registrano solo metodo, path senza
      query, stato e durata, senza IP/porta remota, header, body, query di ricerca
      né risposte. Cookie, `authorization`, `set-cookie`, `x-setup-token`,
      `x-csrf-token`, `x-apisports-key` e header sensibili futuri sono redatti
      come `[REDACTED]` insieme a `password`, `token` e `apiFootballKey`.
      Retention e accesso documentati: nessun log in `/data` o backup, rotazione
      Docker `json-file` `10m` × 3 (circa 30 MB/container), accesso limitato a
      host/Docker e destinazioni fidate.
- [ ] Prima di qualunque invio esterno mostrare cosa verrà inviato e dove, e
      consentire una modalità completamente offline.

**Cache locale e dispositivi condivisi — regole non negoziabili**

- [ ] Le immagini protette non vanno conservate nella cache HTTP del browser:
      i media rispondono `Cache-Control: private, no-store` e gli originali non
      sono mai memorizzati nella cache PWA. La cache `kitvault-media` del
      service worker contiene solo varianti derivate (thumbnail, display, loghi
      e foto posizioni) e va rimossa su logout, 401/sessione scaduta e cambio
      password tramite `caches.delete` e messaggio al service worker; il server
      invia inoltre `Clear-Site-Data: "cache"` su logout, cambio password e 401.
      Su dispositivi condivisi, dopo il logout, può essere comunque necessario
      pulire i dati del sito/browser e chiudere le schede per eliminare copie
      residue gestite dal browser o da versioni precedenti.

**Esito della review privacy del 16 dicembre 2026**

Metodo: code review statica di backend, frontend/PWA, service worker, backup,
configurazione Docker/Compose, integrazione API-Football e documentazione; non è
un penetration test né una certificazione. Nessun problema critico rilevato in
autenticazione, CSRF, SQL injection, path traversal o validazione backup. I
rischi principali riguardano accesso locale ai dati, backup/segreto, cache PWA,
log e retention. **Alla review tutti i finding F1–F9 erano aperti e non
rimediati; lo stato aggiornato è tracciato in §3.8.**

- **F1 — Medio-Alta — Permessi permissivi su dati e backup.** Directory create
  con `mkdirSync` e file con umask di default (tipicamente 755/644; sul target
  `/DATA/AppData/KitVault` e `data` risultavano 755). Database, foto, backup e
  chiave possono essere leggibili da altri utenti/processi del volume host.
  Evidenza: `backend/src/config.ts`, `services/backup.ts`, `lib/images.ts`.
  Rimedio: creare directory con mode restrictivi (`700`/`750`), applicare umask
  o `chmod` mirato a DB/WAL/SHM/upload/backup, documentare verifica permessi sul
  target. Test: controllare i mode dei file creati da upload, backup e restore.
  **Stato 16 dicembre 2026:** rimedio implementato con directory `700` e file
  `600` (umask `077`, hardening all'avvio anche dei dati preesistenti, backup,
  download temporanei, restore e copie `*-pre-restore-*` inclusi); test dedicati
  in `backend/test/permissions.test.ts`. Verifica manuale completata sul target
  ZimaOS con l'immagine aggiornata: il comando
  `find /DATA/AppData/KitVault/data -xdev -perm /077 -print` non produce
  output; issue #8 chiusa.
- **F2 — Medio-Alta — Chiave API-Football in chiaro e backup.** La chiave è
  salvata in `settings.value` nel DB, quindi in chiaro in `database.sqlite`,
  WAL, backup ZIP, copie `*-pre-restore-*` e copie host; la rimozione dalla UI
  non elimina copie storiche né pagine libere/WAL. Non esiste cifratura at-rest
  per DB, upload o backup; `API_FOOTBALL_BASE_URL` non impone HTTPS se
  configurato con `http://`. Evidenza: `services/settings.ts`,
  `services/api-football.ts`, `services/backup.ts`, `config.ts`. Rimedio:
  valutare storage segreto fuori dal DB (file/chiave esclusa dai backup) o
  cifratura, validare HTTPS dell'endpoint in produzione, documentare che i
  backup contengono il segreto. Test: assenza della chiave da backup/export e
  rispetto dell'obbligo HTTPS.
  **Stato 16 dicembre 2026:** implementata la migrazione della chiave legacy da
  `settings` a `/data/secrets/api-football.key` (`600` in directory `700`,
  esclusa da backup/export), con bonifica `VACUUM`/checkpoint di DB, WAL e
  pagine libere e marcatore `apiFootballSecretStore`; `manifest.json` e
  `settings.json` espongono solo `apiFootballConfigured`. Validati gli endpoint
  in produzione (solo HTTPS, niente credenziali/query) e gli override di test
  solo su loopback; aggiornati UI, README, SECURITY, DATABASE, DEPLOYMENT,
  ARCHITECTURE, API e `.env.example`. I backup creati prima dell'aggiornamento
  possono ancora contenere la vecchia chiave nel `database.sqlite` e vanno
  eliminati dopo la rotazione. Test dedicati in `backend/test/secrets.test.ts`;
  verifica manuale sul target ZimaOS rimandata; issue #9 in review (aperta con
  label `in-review`) dal 16 dicembre 2026 su richiesta dell'utente per poter
  proseguire, da chiudere come Done o riaprire dopo la verifica sul target.
- **F3 — Medio — Cache media PWA non pulita al logout.** `kitvault-media` usa
  `CacheFirst` e sopravvive a logout/401: le foto protette già visitate possono
  essere servite offline sulla stessa installazione browser dopo il logout.
  Evidenza: `frontend/src/sw.ts`, `frontend/src/lib/auth.tsx`. Rimedio: pulire
  `kitvault-media` (e valutare `Clear-Site-Data: "cache"`/gestione cache HTTP
  privata) su logout, 401 e cambio password; evitare cache di originali.
  Test E2E: dopo logout un URL media già cacheato non deve essere disponibile
  offline; la cache deve risultare rimossa.
- **F4 — Medio — Log con IP e query personali.** A `LOG_LEVEL=info` Fastify/Pino
  registra `remoteAddress` e `req.url` completo: ricerche, nomi squadre/giocatori
  e ID finiscono nei log. La redazione copre `cookie`, `authorization` e
  `set-cookie`, ma non `x-setup-token`, `x-csrf-token` né `x-apisports-key`;
  manca una politica di retention dei log oltre alla rotazione Docker. Evidenza:
  `backend/src/app.ts`, `docs/DEPLOYMENT.md`. Rimedio: logging richieste
  minimizzato/disattivabile o con query/IP redatti, redazione header sensibili,
  default più prudente e retention documentata. Test: log senza token/header
  sensibili e senza query personali nel livello di default.
- **F5 — Medio — EXIF/GPS negli originali.** Con `KEEP_ORIGINALS=true` i file
  JPEG/PNG/WebP originali sono salvati raw senza rimozione metadati; display e
  thumbnail sono ricodificati, ma l'originale scaricabile può contenere
  EXIF/GPS. HEIC viene ricodificato. Evidenza: `backend/src/lib/images.ts`.
  Rimedio: rimuovere i metadati anche dagli originali oppure avvisare
  esplicitamente l'utente e documentare il comportamento. Test: originale senza
  EXIF/GPS quando previsto.
- **F6 — Medio — Retention di copie e backup.** Cestino soft-delete conserva
  foto/DB fino all'eliminazione definitiva; `uploads-pre-restore-*` e
  `db-pre-restore-*` non vengono mai puliti automaticamente; backup e copie non
  hanno retention e possono contenere vecchia chiave e vecchi dati. Evidenza:
  `backend/src/services/backup.ts`, `services/shirts.ts`, `routes/settings.ts`.
  Rimedio: retention esplicita e verificata, pulizia controllata delle copie
  pre-restore, documentazione dell'effetto della rimozione chiave/backup. Test:
  cleanup e conservazione dei backup necessari al rollback.
- **F7 — Medio-Basso — Fiducia nei forwarded headers.** `TRUST_PROXY` è `true`
  di default in `config.ts`/`compose.yaml`: senza proxy reale un client può
  falsificare `X-Forwarded-For/Proto`, influenzando rate limit, controllo IP
  privato del setup e cookie `Secure`. Inoltre `isSecureRequest` e
  `resolveBaseUrl` leggono `x-forwarded-proto/host` anche con
  `TRUST_PROXY=false`. Evidenza: `config.ts`, `lib/security.ts`,
  `services/settings.ts`. Rimedio: default `false`, documentare `true` solo
  dietro proxy fidato, rispettare il flag nella logica secure/base URL. Test con
  header spoofati.
- **F8 — Basso-Medio — Hardening API-Football.** Il timeout copre solo l'attesa
  degli header (`fetch`), non la lettura di `response.json()`/`arrayBuffer()`;
  le risposte JSON non hanno limite di dimensione; gli errori upstream (fino a
  300 caratteri) sono restituiti al client; chiave/URL base configurabili senza
  validazione dello schema. Evidenza: `services/api-football.ts`, `config.ts`.
  Rimedio: timeout su tutto il corpo, limite byte risposta, messaggi generici
  con dettaglio sicuro, validazione URL/HTTPS. Test: risposta lenta/enorme,
  errore upstream e URL non HTTPS.
- **F9 — Basso — Sessioni e metadati personali.** `sessions` conserva IP e
  user-agent; le sessioni scadute vengono eliminate solo al login/setup o quando
  validate, non periodicamente. Backup e snapshot possono conservare sessioni
  scadute. Evidenza: `lib/auth.ts`, `routes/auth.ts`. Rimedio: retention
  documentata e cleanup all'avvio/periodico. Test: sessioni scadute rimosse.

### 3.7 Riconoscimento fotografico con AI opzionale (obiettivo futuro)

**Visione:** collegare API compatibili OpenAI (endpoint, modello e chiave
configurabili dall'utente) **oppure** un piccolo modello AI eseguito in locale
sul server/app standalone; scattando o caricando una foto, l'AI propone
l'identificazione della maglietta e aiuta a catalogarla per anno/stagione, colori,
squadra, brand/sponsor, tipologia, caratteristiche visibili, nome e numero del
giocatore se presenti, patch e altri dettagli. L'approvazione del piano, la
scelta del modello/provider e la strategia di privacy sono preliminari
all'implementazione.

- [ ] **Modalità esterna opt-in (API compatibili OpenAI):** l'utente configura
      base URL, modello e chiave; nessuna richiesta parte finché non preme
      esplicitamente “Analizza foto” e accetta l'informativa su host/dati inviati.
- [ ] **Modalità locale:** modello di visione/OCR piccolo eseguito sul server o
      dentro l'app nativa, con download separato e opt-in, checksum, requisiti
      CPU/RAM/GPU dichiarati, fallback su CPU e piena funzionalità offline.
- [ ] **Suggerimenti, non salvataggi automatici:** mostrare i campi proposti con
      confidenza e fonte; l'utente rivede, corregge e conferma. Mai sovrascrivere
      dati esistenti senza conferma esplicita; mantenere traccia se il campo è
      stato accettato da un suggerimento AI.
- [ ] **Cosa proporre:** anno/stagione, colori dominanti e secondari, squadra,
      brand/sponsor, tipologia (home/away/third/…), nome e numero del giocatore se
      leggibili, patch/testi visibili, condizioni stimate solo come suggerimento.
- [ ] **Confini chiari:** l'AI non dichiara mai autenticità originale/copia né
      valore di mercato come fatto; resta uno strumento di supporto alla
      catalogazione con conferma umana.
- [ ] **Privacy dell'immagine:** prima dell'invio esterno rimuovere EXIF/GPS e
      ridimensionare la foto; inviare solo la foto selezionata, non l'intera
      scheda o l'archivio; per il modello locale nessuna immagine esce dal
      dispositivo. Log e cronologia non devono contenere segreti o immagini oltre
      il necessario.
- [ ] **Costi e robustezza:** limiti espliciti di richieste/costo per gli
      endpoint esterni, rate limit, timeout, gestione errori, fallback e
      disattivazione completa della funzione.
- [ ] **Test e misurazioni:** provider finto nei test automatici, test con
      immagini sintetiche per OCR/classificazione, verifica che non parta alcuna
      chiamata con funzione spenta, nessuna chiave in log/risposte/backup,
      impatto su immagine/app nativa e prestazioni su 5.000+ schede/dispositivi
      senza GPU.

### 3.8 Hardening privacy — piano di rimedio (review 16 dicembre 2026)

Ordine di priorità: **F1–F4 prima di considerare chiusa la fase privacy**, poi
F5–F9. Ogni voce è tracciata come issue GitHub: F1 [#8](https://github.com/dms1e4/KitVault/issues/8),
F2 [#9](https://github.com/dms1e4/KitVault/issues/9), F3 [#10](https://github.com/dms1e4/KitVault/issues/10),
F4 [#11](https://github.com/dms1e4/KitVault/issues/11), F5 [#12](https://github.com/dms1e4/KitVault/issues/12),
F6 [#13](https://github.com/dms1e4/KitVault/issues/13), F7 [#14](https://github.com/dms1e4/KitVault/issues/14),
F8 [#15](https://github.com/dms1e4/KitVault/issues/15), F9 [#16](https://github.com/dms1e4/KitVault/issues/16).
La chiusura richiede test automatici, verifica manuale sul target ZimaOS e
documentazione aggiornata.

- [x] **F1 — Permessi dati e backup:** implementare directory `700`/`750` e
      file `600`/`640` per DB, WAL/SHM, upload, TEMP e backup; rendere
      verificabile il rispetto dell'umask/`chmod` e aggiornare le istruzioni
      ZimaOS/Docker. Criterio di uscita: test sui mode e ispezione sul target.
      **Implementato e chiuso il 16 dicembre 2026:** scelti `700`/`600` con umask
      `077`; creazione/hardening di directory dati, database, upload,
      `uploads/teams`, `uploads/locations`, backup, tmp e copie pre-restore; test
      su upload/loghi/posizioni/duplicati, DB+WAL+SHM, backup, archivio estratto,
      download temporaneo e ripristino; Dockerfile crea `/data` con mode `700`;
      documentazione aggiornata. Verifica manuale sul target ZimaOS (UID/GID
      `999:1000`, immagine aggiornata): il comando
      `find /DATA/AppData/KitVault/data -xdev -perm /077 -print` non produce
      output; #8 chiusa.
- [ ] **F2 — Segreto API-Football e backup:** spostare la chiave fuori dallo
      snapshot DB (o proteggerla con cifratura/secret store), includere solo il
      flag `apiFootballConfigured` in export/backup, imporre HTTPS per endpoint
      e media in produzione; documentare chiaramente cosa resta nei backup
      storici. Criterio di uscita: test che la chiave non compare in backup,
      export, `settings.json`, manifest o risposte; controllo HTTPS.
      **Implementato il 16 dicembre 2026:** file segreto locale `600` in
      directory `700`, migrazione legacy con bonifica DB/WAL/pagine libere,
      esclusione da backup/export/risposte, validazione HTTPS in produzione e
      override HTTP solo test su loopback, procedura di revoca/rotazione in UI e
      documentazione aggiornata; test dedicati in `backend/test/secrets.test.ts`.
      **In review (issue aperta con label `in-review`) dal 16 dicembre 2026** su
      richiesta dell'utente per poter proseguire: la verifica manuale sul target
      ZimaOS resta rimandata e da registrare; chiudere come Done solo dopo la
      verifica (o riaprire/segnalare se dovesse fallire); i backup storici
      pre-aggiornamento restano segreti da eliminare dopo la rotazione.
- [ ] **F3 — Cache PWA:** rimuovere `kitvault-media` su logout, 401 e cambio
      password, valutare `Clear-Site-Data: "cache"` e la cache HTTP privata;
      non cachare gli originali. Criterio di uscita: test E2E che dopo logout
      non ci siano media serviti dalla cache offline.
      **Implementato il 16 dicembre 2026:** `kitvault-media` rimossa su logout,
      401 (bootstrap ed evento globale) e cambio password con `caches.delete` e
      messaggio al service worker (pulizia anche dei metadati Workbox);
      `Clear-Site-Data: "cache"` inviato su logout, cambio password e risposte
      401; media protetti serviti con `Cache-Control: private, no-store` e
      originali esclusi dalla strategia cache-first del service worker;
      documentazione aggiornata in README, SECURITY, ARCHITECTURE, API e TASKS.
      Verifica automatica: 78/78 test backend, 18/18 E2E (inclusi logout e
      sessione scaduta con cache rimossa e media non disponibili offline), lint,
      typecheck e build superati; verifica manuale sul target ZimaOS ancora da
      registrare.
- [ ] **F4 — Log privacy:** eliminare o minimizzare IP/query nei log richieste,
      redigere `x-setup-token`/`x-csrf-token`/header sensibili, definire
      `LOG_LEVEL` prudente e retention documentata. Criterio di uscita: test che
      i log di default non contengano token, chiavi o query personali.
      **Implementato il 16 dicembre 2026:** default `LOG_LEVEL=warn` in config,
      Compose, `.env.example` e documentazione (nessun log delle richieste
      normali); a `info`/`debug` il serializer richiesta registra solo metodo e
      path senza query (niente IP/porta, header o body) e il serializer `err`
      omette header/body; redazione wildcard di tutti gli header e dei campi
      `password`/`token`/`apiFootballKey`; test dedicati in
      `backend/test/logging.test.ts`; aggiornati `SECURITY.md`,
      `docs/DEPLOYMENT.md`, README, ARCHITECTURE, TASKS, CHANGELOG e questo
      piano. Verifica manuale sul target ZimaOS ancora da registrare.
- [ ] **F5 — EXIF/GPS originali:** rimuovere i metadati dagli originali o
      rendere il comportamento esplicito con avviso e documentazione; test su
      JPEG con EXIF/GPS.
- [ ] **F6 — Retention copie/backup:** definire retention sicura per backup e
      directory `*-pre-restore-*`, con conferma e protezione dei dati necessari
      al rollback; test di cleanup e ripristino.
- [ ] **F7 — Trust proxy:** portare `TRUST_PROXY` a `false` di default e
      rispettare il flag in `isSecureRequest`/`resolveBaseUrl`; documentare
      `true` solo dietro proxy fidato; test con header spoofati.
- [ ] **F8 — Hardening API-Football:** timeout sull'intero corpo, limite
      dimensione JSON, errori generici senza dettagli upstream sensibili,
      validazione HTTPS dell'endpoint; test lentezza/risposta enorme/URL insicuro.
- [ ] **F9 — Sessioni:** cleanup periodico/all'avvio delle sessioni scadute e
      retention documentata di IP/user-agent; test sulle sessioni scadute.
- [ ] **Documentazione e regressione:** aggiornare `SECURITY.md`, `README.md`,
      `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/DATABASE.md` e
      `TASKS.md` con stato dei rimedi, limiti residui (cifratura at-rest, backup
      storici, sicurezza host) e criteri di verifica. Eseguire
      `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` e
      verifiche sul target ZimaOS prima di chiudere la fase.

**Criterio di uscita della fase privacy:** F1–F9 chiusi o esplicitamente
accettati con motivazione e rischio documentato; nessuna regressione su
autenticazione/CSRF/backup; test privacy dedicati verdi e verbali ripetibili
allegati in `PIANO.md`. La review del 16 dicembre 2026 è solo il punto di
partenza: non dichiarare “privacy completa” finché i rimedi non sono verificati.

### 3.9 Bug noti e segnalazioni utente (16 dicembre 2026)

- [ ] **B1 — “Compatta database” e spazio occupato crescente (issue
      [#48](https://github.com/dms1e4/KitVault/issues/48)):** in Impostazioni →
      Manutenzione, ogni pressione di “Compatta database” aumenta il valore
      **Database** nella card **Spazio utilizzato**, fino a stabilizzarsi intorno
      a ~4,4–4,5 MB. Ipotesi da verificare: `storageSummary` somma
      `kitvault.sqlite` e `-wal`, mentre `VACUUM` in modalità WAL accumula pagine
      nel WAL senza `wal_checkpoint(TRUNCATE)`/limite esplicito; la soglia
      osservata coincide circa con l'autocheckpoint SQLite (1000 pagine). Rimedio:
      riprodurre e correggere il ciclo `VACUUM`/`optimize` con checkpoint e
      troncamento WAL sicuri, distinguere DB principale/WAL/spazio reale nella
      metrica e aggiornare la UI e i testi; aggiungere test backend con più
      compattazioni consecutive, verifica UI/E2E e aggiornare README,
      `docs/DATABASE.md`, `docs/API.md` se necessario, `TASKS.md` e questo piano.
- [ ] **B2 — Validazione rigorosa dei filtri Collezione (issue
      [#49](https://github.com/dms1e4/KitVault/issues/49)):** nella sezione
      Collezione → Filtri, alcuni campi non controllano il formato; in
      particolare **Stagione** è testo libero senza errore inline e la ricerca
      parte comunque (es. `ciao`), restituendo risultati vuoti/inattesi. Anche
      `purchaseYear` si affida solo a `min`/`max` HTML, `minPrice`/`maxPrice`
      ignorano silenziosamente input non parsabili e vari filtri stringa sono
      poco vincolati nello schema query/URL. Rimedio: definire formati canonici
      compatibili con i dati esistenti, validare lato frontend con messaggi
      inline e blocco dell’apply/ricerca, validare lato backend Zod/API con
      `400 validation_error` anche per URL/viste salvate, gestire filtri non
      validi già in URL e aggiungere test backend + E2E; aggiornare UI/i18n,
      docs API e questo piano.

### 3.10 Remediation advisory dipendenze (16 dicembre 2026)

- [ ] **A1 — Advisory npm su dipendenze esistenti (issue
      [#50](https://github.com/dms1e4/KitVault/issues/50)):** l’audit del
      16 dicembre 2026 sul commit `35e4ff4` di `main` rileva 14 advisory npm
      (3 critical, 3 high, 8 moderate); limitato alle dipendenze runtime
      (`npm audit --omit=dev`) sono 9 (1 critical, 3 high, 5 moderate).
      Interessano `@fastify/static`, `sharp`, `zod`, `csv-parse`, `archiver`,
      `cross-spawn`, `glob`/`minimatch`/`readdir-glob` a runtime e `vitest`,
      `tinypool`, `@vitest/mocker`, `vite-plugin-pwa`/`workbox-build` negli
      strumenti di sviluppo. Rimedio: aggiornamenti mirati e verificati (tra cui
      le migrazioni major `zod` 4.6.7, `csv-parse` 7.0.3, `vitest` 5.1.2,
      `sharp` 0.35.6, `@fastify/static` 11.0.0), senza `npm audit fix --force`
      né downgrade non verificati; test backend/E2E, Docker/HEIC se cambiano
      moduli nativi o static, report `npm audit` finale e aggiornamento della
      documentazione. Dettagli e criteri di chiusura nella issue #50; nessuna
      remediation è stata applicata in questa sessione.

## Fase 4 — Audit del programma futuro e ordine di esecuzione (16 dicembre 2026)

### 4.1 Esito dell'audit documentale

Perimetro: `PIANO.md`, `README.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`,
`SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/ZIMAOS_TARGET.md`, `TASKS.md` e
`AGENTS.md`. È un audit del **programma dichiarato nei documenti**, non una nuova
review del codice né un penetration test.

- Gli obiettivi futuri di README, ROADMAP e PIANO sono coerenti con i principi
  local-first, privacy, dati persistenti e nessuna dipendenza cloud obbligatoria.
- PIANO raggruppava sotto “Fase 3 / 1.1” anche voci che ROADMAP classifica come
  1.2 e 1.3: l'ordine operativo è stato normalizzato in ondate distinte
  (1.1 qualità della vita, 1.2 infrastruttura, 1.3 consultazione/mobile,
  2.0 app native, 2.1 privacy permanente, 2.2 AI opzionale).
- La voce §3.1 “pulizia controllata delle directory `*-pre-restore-*`” è coperta
  dal finding privacy F6 (#13): non è stata creata una issue duplicata.
- Le attività di §3.4 (criteri, una feature per volta, verifica release,
  backup/rollback, pubblicazione) sono tradotte nel gate verificabile #47 per la
  1.1; lo stesso schema va applicato manualmente alle ondate 1.2, 1.3 e 2.x.
- Le funzionalità che espongono dati, automatizzano backup o aggiungono
  integrazioni/AI dipendono esplicitamente dai finding privacy pertinenti
  (#8–#16). Nessuna issue futura può partire se una dipendenza dichiarata è
  ancora aperta.
- Al momento dell'audit tutte le 40 issue (#8–#16 privacy e #17–#47 obiettivi
  futuri) erano aperte e avevano in testa la sezione **“Controllo dipendenze
  obbligatorio”** con `Dipende da` e l'istruzione per l'agente di verificare le
  dipendenze prima di iniziare.
- Etichette create/usate per organizzare il backlog: `roadmap`, `ux`,
  `infrastructure`, `mobile`, `native`, `ai`, `security`, `release`, `privacy`,
  `enhancement`, `documentation`.
- L'audit non modifica lo stato dei finding privacy: al momento dell'audit
  F1–F9 erano aperti e non rimediati; lo stato corrente è tracciato in §3.8.

### 4.2 Mappa obiettivi → issue e ordine di esecuzione

**Blocco 0 — Privacy baseline (da completare per primo)**

1. #8 — F1 permessi restrittivi su database, upload e backup — **chiusa il 16
   dicembre 2026** (F1 completato)
2. #9 — F2 protezione chiave API-Football in DB, backup e configurazione —
   **in review dal 16 dicembre 2026** (issue aperta con label `in-review`;
   verifica manuale ZimaOS rimandata, prosecuzione autorizzata dall'utente)
3. #10 — F3 pulizia cache media PWA al logout — **implementato il 16 dicembre
   2026** (test automatici verdi; verifica manuale sul target ZimaOS da
   registrare)
4. #11 — F4 minimizzazione IP/query nei log — **implementato il 16 dicembre 2026**
   (test automatici verdi; verifica manuale sul target ZimaOS da registrare)
5. #12 — F5 EXIF/GPS negli originali fotografici
6. #13 — F6 retention per backup e copie pre-restore (copre anche la pulizia
   `*-pre-restore-*` di §3.1)
7. #14 — F7 `TRUST_PROXY=false` di default e forwarded header
8. #15 — F8 hardening chiamate API-Football
9. #16 — F9 retention e pulizia sessioni scadute

Regola: avviare prima #8→#11, poi #12→#16. Le funzionalità sotto possono essere
pianificate in parallelo solo se non dipendono da finding ancora aperti; nessuna
release 1.1 senza Blocco 0 chiuso.

**Blocco sicurezza dipendenze**

- #50 — Remediation degli advisory npm su dipendenze esistenti — **aperta il 16
  dicembre 2026** (audit runtime: 9 advisory; completo: 14). Da pianificare e
  completare prima della prossima release; non blocca la verifica manuale F4
  (#11) sul target ZimaOS.

**Ondata 1 — Release 1.1: qualità della vita**

1. #17 — Internazionalizzazione completa (cross-cutting: avviare presto, prima
   delle nuove schermate; nessuna dipendenza bloccante)
2. #18 — Filtri preimpostati tag/patch (nessuna dipendenza)
3. #19 — Drag & drop foto/posizioni (nessuna dipendenza)
4. #20 — Layout etichette personalizzabile (nessuna dipendenza)
5. #23 — Modifica massiva campi residui (nessuna dipendenza)
6. #24 — Unione schede duplicate (nessuna dipendenza)
7. #25 — Esportazione PDF catalogo/selezione (nessuna dipendenza)
8. #26 — Scansione QR con fotocamera (nessuna dipendenza; richiede HTTPS sul
   dispositivo per la fotocamera)
9. #34 — Backup pianificati con retention (#9, #13)
10. #47 — Gate release 1.1: dipende da #8–#16 e da #17, #18, #19, #20, #23,
    #24, #25, #26, #34. Non chiudere il gate con dipendenze aperte.

**Ondata 2 — Release 1.2: infrastruttura e affidabilità**

1. #28 — Bundling backend e misure ARM64/AMD64 (nessuna dipendenza)
2. #29 — Variante distroless (nessuna dipendenza bloccante; confronto consigliato
   dopo #28)
3. #30 — Storage fotografico esterno/NAS (#8)
4. #31 — Healthcheck arricchito (nessuna dipendenza)
5. #32 — Metriche Prometheus opzionali (nessuna dipendenza)
6. #33 — Test periodico automatico di restore (#8, #13)

**Ondata 3 — Release 1.3: consultazione e mobile**

1. #21 — Confronto affiancato di due magliette (nessuna dipendenza)
2. #22 — Timeline visuale della collezione (nessuna dipendenza)
3. #27 — Suggerimenti locali di completamento campi (nessuna dipendenza; prima
   dell'AI per riusare il pattern di conferma umana)
4. #35 — Cache offline in sola lettura (#10)
5. #36 — Condivisione opt-in con link firmato temporaneo (#8, #9, #10, #11, #12)
6. #37 — QR firmati per consultazione senza login (#36, #9, #11, #12)

**Ondata 4 — Release 2.0: app native standalone macOS/Windows**

1. #38 — Scelta stack e core condiviso (#8, #9)
2. #39 — Storage locale persistente, backup/import e ciclo di vita dati (#38,
   #8, #12, #13)
3. #40 — Integrità, crash-safety, migrazioni/rollback e test 5.000+ schede
   (#38, #39)
4. #41 — Packaging firmato, notarizzazione macOS, installer Windows e
   aggiornamenti opt-in (#38; può procedere in parallelo dopo #38)

**Ondata 5 — Release 2.1: privacy e dati persistenti**

- Riferimento permanente: §3.6 e finding #8–#16. Ogni nuova funzionalità (native,
  AI, condivisione, storage esterno) deve rispettare i criteri privacy e
  aggiungere dipendenze esplicite se tocca segreti, backup, log, cache o dati
  persistenti.

**Ondata 6 — Release 2.2: riconoscimento fotografico con AI opzionale**

1. #42 — Design privacy-first e scelta provider/modello (#8, #9, #11, #12, #15)
2. #43 — Modalità esterna API compatibili OpenAI (#42, #9, #11, #12, #15)
3. #44 — Modello locale piccolo (#42; può procedere in parallelo a #43 dopo #42)
4. #45 — UI analisi foto, revisione suggerimenti e conferma umana (#42, #43, #44)
5. #46 — Test privacy, sicurezza e prestazioni AI (#42, #43, #44, #45; va
   alimentata durante tutto il lavoro, non solo alla fine)

### 4.3 Come proseguire

1. Aprire le issue nell'ordine sopra e partire dal **Blocco 0** (#8→#16).
2. Per ogni issue, **prima di qualsiasi analisi o modifica**, controllare su
   GitHub lo stato di tutte le issue in `Dipende da` e delle loro dipendenze
   (`gh issue view <numero> --json state,title`). Se una dipendenza è aperta o
   non verificata, fermarsi, commentare la issue e non implementare.
3. Una feature per volta: leggere `AGENTS.md`, `PIANO.md` e la documentazione
   pertinente, implementare backend/frontend/test/documentazione, eseguire
   `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` (se UI,
   PWA, auth o flussi principali) e `npm run build`.
4. Aggiornare il Registro progressi e la checkbox/issue solo con evidenze
   ripetibili; registrare data, ambiente, esiti, blocchi e decisioni. Non
   inserire credenziali, chiavi o dati reali in issue, log o screenshot.
5. Non eseguire push, deploy o pubblicazioni remote senza autorizzazione
   esplicita. Non chiudere il gate #47 (o i gate equivalenti delle ondate
   successive) con dipendenze ancora aperte.
6. Se il perimetro cambia, aggiornare prima questo piano e le dipendenze delle
   issue, poi riprendere dall'ordine aggiornato.

**Criterio di uscita dell'audit:** tutte le issue hanno etichette, dipendenze
esplicite e intestazione di controllo; l'ordine è registrato qui; ogni release
futura parte solo dopo la chiusura delle dipendenze e con verifica privacy,
backup/restore e rollback documentati.

## Registro progressi

Aggiornare questa sezione a ogni sessione significativa.

| Data       | Fase/attività                                        | Esito ed evidenza                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Blocco/decisione                                                                                                                                                                                                                                                        | Prossima azione                                                                                                                                        |
| ---------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-15 | Check iniziale locale                                | Lint, typecheck e 55 test backend superati; E2E/build/Docker non ripetuti in questo check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Profilo e accesso al target ZimaOS da confermare                                                                                                                                                                                                                        | Chiudere Fase 0, poi raccogliere profilo ZimaOS                                                                                                        |
| 2026-12-15 | Fase 0 — verifica locale                             | Lint, typecheck, 55/55 test backend, build di produzione e 15/15 E2E superati (Node v24.22.3, npm 11.19.1, macOS 27 arm64); E2E su `.e2e-data` isolato, `.data` intatto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Directory priva di `.git`: commit/tag non identificabili; test Docker eseguiti su Docker Desktop locale, non ZimaOS                                                                                                                                                     | Ripetere la verifica su checkout Git pulito e congelare il candidato                                                                                   |
| 2026-12-15 | Fase 0 — build e smoke Docker                        | Immagine `linux/arm64` `kitvault:smoke-20261215` (~355,9 MiB); container isolato UID/GID 1000; 20/20 verifiche superate (healthcheck `healthy`, setup token, sessione/logout, CSRF, CRUD/FTS/cestino, JPEG+HEIC, media protetti, backup/download/ripristino con restart, pre-backup conservato, persistenza dopo `docker restart`); nessun segreto nei log                                                                                                                                                                                                                                                                                                                                                                                                             | Provenienza da sorgenti puliti e profilo ZimaOS non verificati                                                                                                                                                                                                          | Raccogliere profilo ZimaOS (versione, architettura, Compose, percorso persistente, HTTPS) e autorizzazione per stack isolato                           |
| 2026-12-15 | Fase 1.1 — profilo target ZimaOS                     | Raccolto via SSH in sola lettura e salvato in `docs/ZIMAOS_TARGET.md`: ZimaCube, ZimaOS v1.8.1, `amd64`, i5-7400, 23 GiB RAM, 96 GB liberi su `/DATA`, Docker 27.5.1, KitVault non installato                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Target `amd64` (serve build dedicata); `docker compose`, `docker-compose` e `buildx` assenti; porta `3080` occupata; Tailscale/HTTPS assente; UID/GID host `999:1000` da allineare                                                                                      | Decidere metodo di installazione, porta alternativa e HTTPS/VPN; poi preparare build `linux/amd64` e stack isolato                                     |
| 2026-12-15 | Fase 1.2 — build e smoke sul ZimaCube                | Sorgenti in `/DATA/AppData/KitVault/src` con impronta SHA-256 `518d9702…` identica al PC; immagine amd64 `kitvault:local` (`f99ab0c0…`, ~240,2 MiB) costruita sul target con legacy builder; Compose in `/DATA/AppData/KitVault/compose.yaml` (porta 3088, volume `/DATA/AppData/KitVault/data`); smoke isolato 19/19 con HEIC, backup/restore, restart e ricreazione; stack e dati sintetici rimossi                                                                                                                                                                                                                                                                                                                                                                  | Compose non ancora importato dalla UI ZimaOS; chiave Buildx/Compose CLI assente; niente HTTPS (scelta LAN-only)                                                                                                                                                         | Importare `compose.yaml` dalla UI, avviare sullo stack definitivo e completare il setup da LAN; poi verificare UI e flussi Fase 1.3                    |
| 2026-12-16 | Fase 3.0 — correzioni UI e squadre/API-Football      | Route stampa dentro `AppShell` con sidebar anche in stampa (solo etichette su `media print`); inserimento rapido predefinito in creazione e modifica sempre completa; squadre manuali con logo, migrazione schema v2 e backup/ripristino; chiave API-Football da Impostazioni con verifica connessione, ricerca per nome o campionato+stagione, import idempotente e loghi locali. 69 test backend e 16 E2E verdi                                                                                                                                                                                                                                                                                                                                                      | Distribuita sul ZimaCube il 16 dicembre 2026 (immagine `015ab9370484…`, schema v2 applicato, dati preservati, container healthy); chiave reale API-Football ancora da inserire e verificare in UI                                                                       | Inserire la chiave reale nella UI, verificare connessione/import e completare i test utente sul target                                                 |
| 2026-12-16 | Documentazione GitHub, screenshot e obiettivi futuri | README riorganizzato con obiettivo, privacy, anteprima, API-Football e roadmap; screenshot reali desktop/mobile in `docs/screenshots/`; `.github` (CI, Dependabot, template issue/PR), `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `.gitattributes`; aggiornati ARCHITECTURE, DATABASE, API, DEPLOYMENT, PERFORMANCE, ROADMAP, AGENTS, TASKS. Aggiunti a PIANO: app native macOS/Windows locali, dati persistenti e privacy API, AI fotografica opzionale                                                                                                                                                                                                                                                                                                        | App native e AI sono obiettivi futuri non implementati; preparazione repo GitHub locale, nessun push remoto effettuato                                                                                                                                                  | Rivedere la documentazione, inizializzare/pubblicare il repository GitHub solo dopo approvazione dell'utente                                           |
| 2026-12-16 | Review privacy totale                                | Code review statica di backend, frontend/PWA, service worker, backup, deploy e API-Football: 9 finding aperti F1–F9 (permessi dati, chiave in DB/backup, cache media PWA, log IP/query, EXIF originali, retention copie, trust proxy, hardening API-Football, sessioni). Punti solidi: auth/scrypt, CSRF, query parametrizzate, path/zip validation, CSP, nessuna telemetria, chiamate API solo server-side e chiave non esposta dalle API                                                                                                                                                                                                                                                                                                                             | Finding aperti e non rimediati; priorità F1–F4 prima di chiudere la fase privacy; issue GitHub create per la remediation                                                                                                                                                | Implementare i rimedi in §3.8 con test dedicati e verifica su ZimaOS; aggiornare documentazione e registro                                             |
| 2026-12-16 | Audit programma futuro e issue GitHub                | Audit dei documenti: allineate le ondate 1.1/1.2/1.3/2.0/2.1/2.2, eliminato duplicato pulizia pre-restore (già F6 #13), definite dipendenze esplicite. Create 31 nuove issue #17–#47 con etichette `roadmap` e di area; aggiornate #8–#16 con intestazione obbligatoria “Controllo dipendenze”. Aggiunta in PIANO la mappa obiettivi→issue e l'ordine di esecuzione                                                                                                                                                                                                                                                                                                                                                                                                    | Il programma futuro resta non implementato; tutte le 40 issue sono aperte. La sequenza parte dal Blocco 0 privacy (#8→#16) e prosegue per ondate fino ai gate di release                                                                                                | Iniziare da #8–#11 (F1–F4), poi #12–#16; per ogni issue verificare prima le dipendenze dichiarate e seguire §4.3                                       |
| 2026-12-16 | Privacy F1 (#8) — permessi restrittivi               | Controllo dipendenze: nessuna dipendenza bloccante, ordine di `PIANO.md` invariato. Implementati directory `700`/file `600` con umask `077`, hardening all'avvio (anche dati 755/644 esistenti, senza seguire symlink) e mode espliciti per upload, loghi, foto posizioni, duplicati, DB/WAL/SHM, backup, download temporanei, restore, archivio estratto e copie pre-restore; Dockerfile crea `/data` `700`. Aggiunti 3 test in `backend/test/permissions.test.ts`: lint, typecheck, build, 72/72 test backend (8 file) e 16/16 E2E superati; `.e2e-data` non contiene file/directory fuori da `600`/`700`                                                                                                                                                            | Docker e ispezione manuale sul target ZimaOS non rieseguiti in questa sessione; #8 resta aperto finché la verifica sul target non è registrata                                                                                                                          | Dopo l'aggiornamento sul ZimaCube (UID/GID `999:1000`), eseguire i controlli di `docs/DEPLOYMENT.md` §4.4, registrare l'esito e chiudere #8; poi F2 #9 |
| 2026-12-16 | Privacy F1 (#8) — verifica target e chiusura         | Verifica sul ZimaCube con immagine aggiornata e container ricreato (UID/GID `999:1000`): `find /DATA/AppData/KitVault/data -xdev -perm /077 -print` non produce output; directory `700` e file `600` confermati. Il primo controllo con l'immagine precedente mostrava ancora 755/644 ed è stato superato solo dopo l'aggiornamento dell'immagine. #8 aggiornata e chiusa con commento di evidenza; `PIANO.md`, `TASKS.md`, `docs/ZIMAOS_TARGET.md`, `AGENTS.md` e `docs/PERFORMANCE.md` allineati                                                                                                                                                                                                                                                                     | Nessun blocco; ordine del Blocco 0 invariato, prossima issue #9 (F2)                                                                                                                                                                                                    | Avviare #9 (F2 chiave API-Football e backup) dopo il controllo dipendenze                                                                              |
| 2026-12-16 | Privacy F2 (#9) — chiave API-Football e backup       | Controllo dipendenze: nessuna dipendenza bloccante (#8 chiusa), ordine di `PIANO.md` invariato. Chiave spostata da `settings` a `/data/secrets/api-football.key` (`600` in directory `700`) con migrazione legacy e bonifica `VACUUM`/checkpoint di DB/WAL/pagine libere; backup/export/`settings.json`/manifest/risposte espongono solo `apiFootballConfigured`; endpoint API-Football validati (HTTPS obbligatorio in produzione, override HTTP solo test su loopback) e UI aggiornata con avviso di revoca/rotazione. Aggiunti 6 test in `backend/test/secrets.test.ts`; lint, typecheck, build, 78/78 test backend (9 file) e 16/16 E2E superati; aggiornati README, SECURITY, DATABASE, DEPLOYMENT, ARCHITECTURE, API, `.env.example`, AGENTS e TASKS             | Test automatici verdi; verifica manuale sul target ZimaOS non eseguita in questa sessione, #9 resta aperta finché non registrata. I backup creati prima dell'aggiornamento possono contenere la vecchia chiave nel `database.sqlite`: vanno eliminati dopo la rotazione | Registrare verifica target ZimaOS e chiudere #9; poi proseguire con #10 (F3)                                                                           |
| 2026-12-16 | Privacy F2 (#9) — stato in review                    | Su richiesta dell'utente #9 è stata riportata allo stato **in review**: issue riaperta e mantenuta la label `in-review` (chiusura Done annullata), con commento di evidenza (implementazione F2, 78/78 test backend, 16/16 E2E). La verifica manuale sul target ZimaOS resta rimandata perché non eseguibile in questa sessione. Aggiornati `PIANO.md`, `TASKS.md` e `AGENTS.md` per distinguere lo stato in review dalla verifica sul target                                                                                                                                                                                                                                                                                                                          | Issue #9 aperta in review; proseguimento sulle issue successive autorizzato esplicitamente dall'utente; verifica manuale ZimaOS ancora da registrare                                                                                                                    | Proseguire con le issue successive (es. #10 F3) e chiudere #9 come Done solo dopo la verifica sul target                                               |
| 2026-12-16 | Segnalazione bug manutenzione — spazio database      | Aperta issue #48: in Impostazioni → Manutenzione, “Compatta database” fa crescere il valore “Database” di “Spazio utilizzato” a ogni pressione fino a ~4,4–4,5 MB, poi si stabilizza. Aggiunta §3.9 a `PIANO.md` con evidenza, ipotesi WAL/checkpoint e metrica `dbSize + walSize`, rimedi UI/backend e test richiesti                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Bug da investigare e correggere, non implementato in questa sessione                                                                                                                                                                                                    | Riprodurre con database di test, correggere `VACUUM`/checkpoint/WAL e metrica UI, aggiungere test e chiudere #48                                       |
| 2026-12-16 | Segnalazione bug filtri Collezione — validazione     | Aperta issue #49: in Collezione → Filtri il campo “Stagione” accetta testo libero senza errore e la ricerca parte ugualmente; evidenziati anche controlli mancanti su `purchaseYear`, prezzi e filtri stringa via URL/viste salvate. Aggiunta B2 in §3.9 con formati canonici, validazione frontend/backend, messaggi inline e test richiesti                                                                                                                                                                                                                                                                                                                                                                                                                          | Bug/UX da investigare e correggere, non implementato in questa sessione                                                                                                                                                                                                 | Definire formati validi, implementare validazione UI+API con errori chiari, aggiungere test backend/E2E e chiudere #49                                 |
| 2026-12-16 | Privacy F3 (#10) — cache media PWA                   | Controllo dipendenze: nessuna dipendenza bloccante, ordine di `PIANO.md` invariato. Aggiunta `clearMediaCache` (`caches.delete('kitvault-media')` + messaggio al service worker con pulizia metadati Workbox) invocata su logout, 401 (bootstrap e evento globale) e cambio password; `Clear-Site-Data: "cache"` su logout, cambio password e 401; media protetti con `Cache-Control: private, no-store`; originali esclusi dalla route cache-first del service worker. Aggiunti 2 test E2E (logout e sessione scaduta: cache rimossa e media non disponibile offline) e verifiche backend su header media e `Clear-Site-Data`; lint, typecheck, 78/78 test backend, 18/18 E2E e build superati; aggiornati README, SECURITY, ARCHITECTURE, API, TASKS, AGENTS e PIANO | Test automatici verdi; verifica manuale sul target ZimaOS non eseguita in questa sessione                                                                                                                                                                               | Registrare la verifica manuale sul target ZimaOS e chiudere #10; poi proseguire con #11 (F4)                                                           |
| 2026-12-16 | Privacy F4 (#11) — log privacy                       | Controllo dipendenze: nessuna dipendenza bloccante, ordine di `PIANO.md` invariato. Default `LOG_LEVEL=warn`; serializer richiesta con solo metodo/path senza query, niente IP/porta/header/body; serializer error senza header/body; redazione wildcard di tutti gli header e di `password`/`token`/`apiFootballKey`; retention e accesso documentati in SECURITY, DEPLOYMENT, README, ARCHITECTURE e PIANO. Aggiunti 4 test in `backend/test/logging.test.ts` (default prudente, warn senza log richiesta, info sanitizzato, redazione header futuri); lint, typecheck, 82/82 test backend (10 file), build ed E2E superati | Test automatici verdi; verifica manuale sul target ZimaOS non eseguita in questa sessione, #11 aperta fino alla registrazione sul target                                                                                                                                  | Registrare la verifica manuale sul target ZimaOS e chiudere #11; poi proseguire con #12 (F5)                                                           |
| 2026-12-16 | CI GitHub — indagine run falliti e rimedi            | Tutti i run CI fallivano dal commit iniziale, incluso l'ultimo su `main` (#49841644027), per due cause: (1) job quality, `npm run typecheck` non trovava `@kitvault/shared` perché `shared/dist` non esiste su checkout pulito; anche `npm test` isolato dipendeva da `dist`; (2) job E2E, `desktop.spec.ts` falliva in strict mode sul dettaglio perché `getByText('KIT-0022')` trovava sia breadcrumb sia badge. Rimedi: build prerequisito `@kitvault/shared` in `package.json` per `typecheck` e `test` e step esplicito in `.github/workflows/ci.yml`; selettore tabella limitato alla tabella e codice del dettaglio limitato a `Percorso`. Verifica locale dopo rimozione di `shared/dist`, `backend/dist` e `frontend/dist`: `npm run typecheck`, `npm run lint`, `npm test` (82/82), `npm run build` e `npm run test:e2e` (18/18) superati con Node v24.22.3/npm 11.19.1 su macOS 27 arm64 | Nessun difetto di prodotto: prerequisito di build e selettore E2E. Commit/push non eseguiti in questa sessione; i run Dependabot fallivano per le stesse cause e andranno rivalutati dopo il push su `main` | Committare/pubblicare le correzioni e verificare che i job GitHub `quality` ed `e2e` risultino verdi; poi riprendere la verifica F4 (#11) sul target ZimaOS |
| 2026-12-16 | PR Dependabot — verifica, correzioni, merge            | Verificate tutte le 7 PR aperte (check iniziali falliti per la base precedente alla riparazione CI); rebase su `main` e nuovi run verdi. #2 `actions/checkout` v4→v7 (merge `29d5456`), #1 `actions/setup-node` v4→v7 con conflitto `ci.yml` risolto mantenendo entrambe v7 (run `49861175141`, merge `2695be7`), #3 `postcss` 8.5.34→8.5.35 (merge `3ca2645`), #5 `dotenv` 17.4.2→18.0.10 con smoke caricamento `.env` (merge `a071c12`), #7 `concurrently` 9.2.5→10.1.0 con conflitto lock/package.json risolto rigenerando il lock e smoke `npm run dev` API+Vite (run `49861608378`, merge `78f82d7`). #4 `archiver` 7.0.1→8.0.0 e `@types/archiver` 6.0.4→8.0.0: migrati `backup.ts` e `data.test.ts` a `new ZipArchive(...)` (run `49860505592`, merge `72e294a`). #6 `@eslint/js` 9.39.5→10.0.1 richiedeva peer `eslint` ^10: aggiornato `eslint` 9.39.5→10.17.0 e corretti 7 errori delle nuove regole raccomandate (`cause` in permessi/segreto, assegnazioni ridondanti in API-Football/import-export/duplicazione), run `49860171796`, merge `abaf135`. Dopo tutti i merge: `npm ci` su `main`, lint, typecheck, 82/82 test backend, build e 18/18 E2E verdi (Node v24.22.3/npm 11.19.1, macOS 27 arm64) | Nessun test disabilitato; cambi di codice limitati agli adattamenti delle dipendenze (archiver v8 ESM, ESLint 10). Un run main intermedio è stato cancellato dalla concorrenza del workflow mentre arrivavano i merge; resta da confermare il run finale sul commit di documentazione | Verificare l'esito dei job GitHub sul commit finale; poi riprendere la verifica manuale F4 (#11) sul target ZimaOS |
| 2026-12-16 | Advisory dipendenze — issue #50                       | `npm audit` sul commit `35e4ff4` segnala 14 advisory (3 critical, 3 high, 8 moderate); `npm audit --omit=dev` 9 (1 critical, 3 high, 5 moderate). Pacchetti principali: runtime `@fastify/static`, `sharp`, `zod`, `csv-parse`, `archiver`, `cross-spawn`, `glob`/`minimatch`/`readdir-glob`; sviluppo `vitest`/`tinypool`/`@vitest/mocker`, `vite-plugin-pwa`/`workbox-build`. Aperta la issue #50 con label `security` e `dependencies`, piano e criteri di chiusura in §3.10; aggiornati `TASKS.md`, `SECURITY.md`, `AGENTS.md` e questo registro | Nessuna remediation applicata e nessun `npm audit fix --force` eseguito; rischio noto tracciato e da valutare prima della prossima release. Il fix proposto da audit per `archiver` sarebbe un downgrade a 7.0.1 da verificare, non da applicare automaticamente | Pianificare e implementare #50 per blocchi verificati (runtime prima, strumenti di sviluppo poi) con test backend/E2E, Docker/HEIC se cambiano moduli nativi/static e report audit finale |
| 2026-12-16 | Eliminazione squadre — piano e issue #51               | Verificato che l'eliminazione delle squadre non esiste nel codice (`backend/src/routes/meta.ts` senza `DELETE` team, `TeamsPage.tsx` senza azione, FK `shirts.team_id ON DELETE SET NULL` non usata) né nel backlog (#8–#50, PIANO/ROADMAP/TASKS). Aggiunta la voce in `PIANO.md` §3.1, `docs/ROADMAP.md` 1.1 e `TASKS.md`; aperta issue #51 con label `roadmap`, `enhancement`, `ux` con criteri di UX chiara/immediata, gestione magliette/FTS/logo e test | Funzionalità non implementata in questa sessione; nessuna migrazione o modifica di codice. Richiesta utente del 16 dicembre 2026 | Implementare #51 dopo controllo dipendenze: endpoint `DELETE /api/meta/teams/:id`, conferma/rimozione immediata in UI desktop e mobile, test backend/E2E e documentazione |

### Note operative e decisioni

- Annotare qui decisioni che cambiano l'ordine o il perimetro del piano,
  indicando data, motivazione e approvazione.
- Tenere separate le verifiche documentate storicamente da quelle rieseguite
  nell'ambiente corrente.
- **15 dicembre 2026:** percorsi persistenti ZimaOS allineati a
  `/DATA/AppData/KitVault/data` in `.env.example`, `README.md` e
  `docs/DEPLOYMENT.md` per coerenza con le istruzioni di installazione; nessuna
  procedura ZimaOS è stata dichiarata verificata in questa sessione.
- **15 dicembre 2026 — preparazione ZimaCube:** sorgenti, immagine `amd64`,
  Compose e directory dati pronti sul target; smoke isolato e persistenza
  superati. L'installazione definitiva resta da avviare dalla UI ZimaOS; la
  validazione completa del dispositivo non è ancora dichiarata.
- **16 dicembre 2026 — correzioni post-test:** implementate le richieste emerse
  dai test (sidebar in stampa etichette, inserimento rapido predefinito,
  squadre manuali con logo, integrazione API-Football con chiave in UI e verifica
  connessione). All'epoca la chiave era salvata nel database locale; dal
  successivo rimedio F2 vive in `/data/secrets/api-football.key` ed è esclusa da
  backup/export (i backup pre-aggiornamento che la contengono vanno eliminati
  dopo la rotazione). Lo stack sul ZimaCube è stato aggiornato con la
  nuova immagine (`015ab9370484…`, schema v2, dati preservati), portando
  l'immagine locale `amd64` a ~240 MiB; resta da inserire e provare la chiave
  API-Football reale dalla UI e ripetere i test utente sul target.
- **16 dicembre 2026 — preparazione GitHub e visione futura:** aggiunta la
  galleria screenshot, i file di repository GitHub e la documentazione completa;
  pianificati come obiettivi futuri (non implementati) le app native standalone
  macOS/Windows con dati locali, le regole permanenti su persistenza/privacy API
  e il riconoscimento fotografico opzionale con API compatibili OpenAI o modello
  locale. Repository Git locale inizializzato su branch `main` con commit
  iniziale; nessun remote aggiunto, nessun push o pubblicazione remota.
- **16 dicembre 2026 — review privacy:** completata la code review statica
  privacy su backend, frontend/PWA, service worker, backup, configurazione di
  deploy e API-Football; nessun penetration test. Sono emersi 9 finding aperti
  (F1–F9): nessun problema critico in autenticazione, CSRF, SQL injection o path
  traversal, ma rischi da rimediare su permessi locali, chiave in DB/backup,
  cache media PWA, log IP/query, EXIF originali, retention copie, trust proxy,
  hardening API-Football e sessioni. La remediation è tracciata in §3.8 e nelle
  issue GitHub; nessun rimedio è dichiarato chiuso finché non testato.
- **16 dicembre 2026 — audit del programma futuro:** verificati PIANO, README,
  ROADMAP, ARCHITECTURE, SECURITY, DEPLOYMENT, ZIMAOS_TARGET, TASKS e AGENTS.
  Gli obiettivi futuri sono stati trasformati in 31 issue GitHub (#17–#47) con
  etichette di area, criteri di accettazione, test e dipendenze esplicite;
  #8–#16 e tutte le nuove issue hanno in testa l'obbligo di controllo delle
  dipendenze. L'ordine di esecuzione (Blocco 0 privacy → ondate 1.1, 1.2, 1.3,
  2.0, 2.1, 2.2) e la procedura sono in §4. Nessuna funzionalità futura è stata
  implementata in questa sessione.
- **16 dicembre 2026 — F3 (#10) implementato, verifica target da registrare:**
  la cache PWA `kitvault-media` viene rimossa su logout, 401/sessione scaduta e
  cambio password tramite `caches.delete` e messaggio al service worker (con
  pulizia dei metadati Workbox); il server invia `Clear-Site-Data: "cache"` su
  logout, cambio password e 401, e i media protetti usano
  `Cache-Control: private, no-store`. La strategia cache-first del service
  worker copre solo le varianti derivate e esclude gli originali. Test E2E
  dedicati verificano logout e sessione scaduta con cache rimossa e media non
  disponibili offline; la verifica manuale sul target ZimaOS resta da registrare.
- **16 dicembre 2026 — F2 (#9) implementato e in review:** chiave
  API-Football spostata in `/data/secrets/api-football.key` (`600` in directory
  `700`) con migrazione legacy e bonifica DB/WAL/pagine libere;
  backup/export/risposte escludono il segreto e mostrano solo
  `apiFootballConfigured`; endpoint HTTPS obbligatori in produzione con override
  HTTP solo test su loopback; procedura di revoca/rotazione in UI e
  documentazione. Test dedicati in `backend/test/secrets.test.ts`. Su richiesta
  dell'utente la issue #9 è stata riaperta e mantenuta con label `in-review` in
  stato in review (non Done) per poter proseguire, senza dichiarare completata
  la verifica manuale sul target ZimaOS; chiudere come Done solo dopo la verifica
  o riaprire/segnalare se fallisce. I backup storici pre-aggiornamento possono
  contenere la vecchia chiave e vanno eliminati dopo la rotazione.
- **16 dicembre 2026 — F1 (#8) implementato e chiuso:** scelti permessi
  owner-only `700` per directory e `600` per file, con umask `077`, hardening
  ricorsivo all'avvio dei dati esistenti e copertura di upload, backup, download
  temporanei, restore e copie pre-restore. Test dedicati in
  `backend/test/permissions.test.ts`; documentazione aggiornata in PIANO,
  DEPLOYMENT, DATABASE, SECURITY, README, ZIMAOS_TARGET e TASKS. La verifica
  manuale sul ZimaCube con immagine aggiornata e UID/GID `999:1000` non ha
  rilevato percorsi con permessi di gruppo/altri; #8 è stata chiusa e l'ordine
  delle issue resta invariato (prossima #9, F2).
- **16 dicembre 2026 — CI GitHub riparata localmente:** i run fallivano
  dall'inizio per `shared/dist` assente prima di `typecheck`/`test` e per un
  selettore E2E ambiguo sul codice maglietta (breadcrumb più badge). Aggiunto
  il build di `@kitvault/shared` come prerequisito negli script root e nel
  workflow CI, e reso univoco il selettore E2E; verifica locale completa
  superata su checkout ripulito dalle build (`82/82` backend, `18/18` E2E).
  La conferma dei job GitHub resta da registrare dopo commit/push.
- **16 dicembre 2026 — verifiche e merge delle PR Dependabot:** dopo la
  riparazione CI le 7 PR aperte sono state rebasate e verificate; tutte hanno
  superato i job GitHub. Sono stati uniti gli aggiornamenti di
  `actions/checkout` e `actions/setup-node` a v7, `postcss` 8.5.35,
  `dotenv` 18.0.10, `concurrently` 10.1.0, `archiver`/`@types/archiver` 8.0.0
  e `@eslint/js` 10.0.1 insieme a `eslint` 10.17.0. Per compatibilità sono
  stati adattati `backup.ts`/`data.test.ts` all'API ESM `ZipArchive` e
  corrette le nuove regole ESLint 10 con `cause` sugli errori rilanciati e
  senza assegnazioni ridondanti. Dopo i merge, `npm ci` e la verifica completa
  su `main` (lint, typecheck, 82/82 test backend, build, 18/18 E2E) sono
  superati; restano documentati nei file `TASKS.md` e `CHANGELOG.md`.
- **16 dicembre 2026 — advisory dipendenze npm tracciati (issue #50):**
  `npm audit` sul commit `35e4ff4` segnala 14 advisory (3 critical, 3 high,
  8 moderate); `npm audit --omit=dev` ne segnala 9 (1 critical, 3 high,
  5 moderate) su dipendenze runtime come `@fastify/static`, `sharp`, `zod`,
  `csv-parse`, `archiver`, `cross-spawn`, `glob`/`minimatch`/`readdir-glob`.
  Aperta la issue #50 con etichette `security` e `dependencies`, con piano e
  criteri in §3.10 e stato in `SECURITY.md`, `TASKS.md` e `AGENTS.md`.
  Nessun aggiornamento forzato o downgrade non verificato è stato eseguito;
  la remediation è da pianificare prima della prossima release.
- **16 dicembre 2026 — eliminazione squadre richiesta (issue #51):**
  verificato che la funzione non è presente né pianificata; aggiunta la voce
  in §3.1, `docs/ROADMAP.md` 1.1 e `TASKS.md`, e creata la issue #51 con
  etichette `roadmap`, `enhancement` e `ux`. L'eliminazione dovrà essere
  chiara e immediata dalla pagina Squadre per squadre manuali e API-Football,
  preservando le magliette collegate senza squadra e rimuovendo il logo;
  nessuna implementazione eseguita in questa sessione.
