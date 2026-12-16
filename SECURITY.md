# Sicurezza

## Segnalare una vulnerabilità

Non aprire una issue pubblica per vulnerabilità, credenziali esposte o problemi che possano causare perdita di dati.

Usa **Security → Report a vulnerability** (GitHub Security Advisory privato) nel repository. Includi:

- versione KitVault e schema (`/api/health` o Impostazioni → Informazioni);
- ambiente (Docker, ZimaOS, sviluppo locale) e configurazione proxy/HTTPS rilevante;
- passi di riproduzione e impatto;
- eventuali log ripuliti da credenziali, chiavi, IP pubblici, nomi o dati personali.

## Versioni supportate

| Versione | Supporto sicurezza |
| -------- | ------------------ |
| 1.0.x    | Sì                 |

## Modello di sicurezza e raccomandazioni

- KitVault è pensato per un singolo utente in rete locale fidata. Non esporre direttamente la porta del container su Internet.
- Per l'accesso remoto usa VPN (es. Tailscale) o un reverse proxy HTTPS con autenticazione e certificati validi.
- Al primo avvio non esistono credenziali predefinite. Se il setup è remoto, imposta `KITVAULT_SETUP_TOKEN`, completa l'account e rimuovi il token.
- Cookie di sessione `HttpOnly`, `SameSite=Lax`, `Secure` su HTTPS; token CSRF sulle mutazioni; rate limiting del login.
- Backup e chiavi API possono contenere dati sensibili: conserva i backup in modo protetto e non condividerli.
- La chiave API-Football, se configurata dalla UI, è salvata fuori dal database in `/data/secrets/api-football.key` (file `600` in directory `700`), esclusa da backup, export, `settings.json` e manifest; non viene mai restituita dalle API né scritta nei log. Non è cifrata at-rest: chi ha accesso allo stesso UID, a root o al disco può leggerla. In produzione gli endpoint API-Football richiedono HTTPS; gli override HTTP sono ammessi solo con `NODE_ENV=test` verso loopback.
- I backup creati prima del 16 dicembre 2026 possono contenere la vecchia chiave API-Football nel `database.sqlite` dello ZIP (anche se rimossa dalla UI): vanno considerati segreti, eliminati dopo la rotazione e non condivisi. All'avvio successivo all'aggiornamento o al ripristino di un backup storico la chiave viene migrata nel file segreto e DB/WAL/pagine libere vengono bonificati, ma i file ZIP storici non vengono riscritti.
- **Revoca o rotazione della chiave API-Football:** usa **Rimuovi chiave** in Impostazioni → Preferenze → API-Football, revoca la chiave sul sito API-Football, elimina backup/copie `*-pre-restore-*`/export e copie host che possono contenerla, poi inserisci la nuova chiave e crea un nuovo backup. I backup completi contengono comunque fotografie e dati personali e vanno protetti anche dopo questa modifica.
- **Log e privacy:** il livello predefinito è `LOG_LEVEL=warn`, quindi le richieste normali non vengono registrate. Se abiliti `LOG_LEVEL=info` o `debug` per una diagnosi temporanea, i log richiesta contengono solo metodo, path senza query string, stato e durata: non includono IP/porta remota, header, body, query di ricerca (nomi squadre/giocatori, filtri) né risposte. I path possono comunque contenere ID di risorsa e messaggi di errore applicativi: evita `debug` in produzione e non lasciare livelli verbosi attivi. Se un oggetto raw viene passato al logger, tutti gli header vengono redatti come `[REDACTED]` (inclusi `cookie`, `authorization`, `set-cookie`, `x-setup-token`, `x-csrf-token`, `x-apisports-key` e header sensibili futuri), insieme ai campi `password`, `token` e `apiFootballKey`; non loggare body, contenuti delle schede o risposte sensibili.
- **Retention e accesso ai log:** KitVault non scrive log in `/data`, non li include nei backup e non li invia altrove. Con il Compose fornito il driver Docker `json-file` applica rotazione `max-size: 10m` e `max-file: 3` (circa 30 MB massimi per container); i file sono leggibili da chi accede al container/host o al driver configurato. Limita gli accessi, non inoltrare i log a destinazioni non fidate e, se usi un driver o un aggregatore esterno, applica retention e redazione equivalenti. Prima di condividere diagnostiche oscura token, chiavi, IP e dati personali residui.
- Non condividere screenshot, log o backup con credenziali, chiavi API o dati personali non oscurati.
- I media protetti (`/media/*`, inclusi gli originali) rispondono con `Cache-Control: private, no-store` e non vengono conservati nella cache HTTP del browser. La cache PWA `kitvault-media` contiene solo varianti derivate (thumbnail, display, loghi e foto posizioni), non gli originali, e viene rimossa su logout, 401/sessione scaduta e cambio password tramite `caches.delete` e messaggio al service worker; mentre la sessione è attiva quelle immagini derivate possono restare leggibili offline dal service worker (max 80 elementi, 30 giorni) finché la cache non viene svuotata o scade.
- Logout, cambio password e risposte 401 inviano `Clear-Site-Data: "cache"` per eliminare anche la cache HTTP del browser. L'header è efficace nei browser che lo supportano e in contesti sicuri (HTTPS o loopback); per questo il client rimuove comunque la cache applicativa e i media non usano cache HTTP.
- **Dispositivi condivisi:** dopo l'uso su un browser/profilo condiviso fai logout, chiudi le schede e, per maggiore sicurezza, cancella i dati del sito/browser (impostazioni del browser → dati di navigazione/sito) o usa un profilo dedicato. Il logout rimuove sessione, cache applicativa e media ma non può garantire la cancellazione di copie residue gestite dal browser, di versioni precedenti dell'app o di altri siti nello stesso profilo; usa HTTPS per abilitare `Clear-Site-Data` e la PWA.
- KitVault applica permessi owner-only ai dati locali: directory `700` (dati, database, secrets, upload, loghi, foto posizioni, backup, tmp e copie pre-restore) e file `600` (database e sidecar WAL/SHM/journal, fotografie e originali, backup ZIP, file segreto API-Football, temporanei ed estratti di ripristino). All'avvio imposta `umask 077` e corregge anche i dati esistenti creati da versioni precedenti; se `chmod` fallisce l'operazione fallisce esplicitamente.
- Il container deve girare non root con un UID/GID proprietario del volume host (`KITVAULT_UID`/`KITVAULT_GID`, su ZimaOS `999:1000`, default `1000:1000`); non usare `chmod 777`. Le copie dei backup esportate fuori dal server vanno protette separatamente. I permessi locali non proteggono da `root`, processi con lo stesso UID o accesso fisico al disco.
- Verifica i permessi dopo deploy e ripristino con i comandi in `docs/DEPLOYMENT.md` §4.4; usa utente non root, permessi mirati sul volume e mai `chmod 777`.

## Dipendenze e segnalazioni automatiche

Il repository esegue lint, typecheck, test backend, build ed E2E in CI e mantiene gli aggiornamenti delle dipendenze tramite Dependabot. Le dipendenze di runtime sono minime; Sharp e better-sqlite3 includono moduli nativi.

### Stato advisory (16 dicembre 2026)

L'audit `npm audit` sul commit `35e4ff4` di `main` segnala **14 advisory** (3 critical, 3 high, 8 moderate); limitato alle dipendenze runtime (`npm audit --omit=dev`) sono **9** (1 critical, 3 high, 5 moderate). Interessano tra le altre `@fastify/static`, `sharp`, `zod`, `csv-parse`, `archiver`, `cross-spawn`, `glob`/`minimatch`/`readdir-glob` a runtime e `vitest`/`tinypool`/`@vitest/mocker`, `vite-plugin-pwa`/`workbox-build` negli strumenti di sviluppo. La remediation è tracciata nella issue [#50](https://github.com/dms1e4/KitVault/issues/50) e in `PIANO.md` §3.10.

Non eseguire `npm audit fix --force` né downgrade non verificati: aggiornamenti e override vanno testati su backup/ripristino, import/export, foto/HEIC/EXIF, validazione Zod, PWA e, se cambiano moduli nativi o static, sull'immagine Docker. Finché la issue #50 non è chiusa, mantieni KitVault sulla rete locale fidata e non esporlo direttamente a Internet; segnala eventuali vulnerabilità specifiche dell'app con il canale privato descritto sopra.
