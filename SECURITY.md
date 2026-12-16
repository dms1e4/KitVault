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
- La chiave API-Football, se configurata dalla UI, è salvata nel database locale e inclusa nello snapshot SQLite dei backup completi. Non viene mai restituita dalle API né scritta nei log; non finisce in `settings.json`/manifest.
- I log sono strutturati e redigono cookie/header sensibili. Evita di attivare `LOG_LEVEL=debug` in produzione senza motivo.
- Non condividere screenshot, log o backup con credenziali, chiavi API o dati personali non oscurati.
- KitVault applica permessi owner-only ai dati locali: directory `700` (dati, database, upload, loghi, foto posizioni, backup, tmp e copie pre-restore) e file `600` (database e sidecar WAL/SHM/journal, fotografie e originali, backup ZIP, temporanei ed estratti di ripristino). All'avvio imposta `umask 077` e corregge anche i dati esistenti creati da versioni precedenti; se `chmod` fallisce l'operazione fallisce esplicitamente.
- Il container deve girare non root con un UID/GID proprietario del volume host (`KITVAULT_UID`/`KITVAULT_GID`, su ZimaOS `999:1000`, default `1000:1000`); non usare `chmod 777`. Le copie dei backup esportate fuori dal server vanno protette separatamente. I permessi locali non proteggono da `root`, processi con lo stesso UID o accesso fisico al disco.
- Verifica i permessi dopo deploy e ripristino con i comandi in `docs/DEPLOYMENT.md` §4.4; usa utente non root, permessi mirati sul volume e mai `chmod 777`.

## Dipendenze e segnalazioni automatiche

Il repository esegue lint, typecheck, test backend, build ed E2E in CI e mantiene gli aggiornamenti delle dipendenze tramite Dependabot. Le dipendenze di runtime sono minime; Sharp e better-sqlite3 includono moduli nativi.
