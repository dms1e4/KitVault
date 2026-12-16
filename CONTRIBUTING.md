# Contribuire a KitVault

Grazie per voler contribuire. KitVault è un progetto **self-hosted, single-user e local-first**: ogni proposta deve rispettare i vincoli descritti in [AGENTS.md](AGENTS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e [PIANO.md](PIANO.md).

## Prima di iniziare

- Apri una issue per discutere modifiche grandi o cambi di schema.
- Non inserire mai credenziali, chiavi API, token di setup, backup o dati reali in issue, PR, screenshot, log o fixture.
- Per vulnerabilità usa il canale privato descritto in [SECURITY.md](SECURITY.md).
- Non fare push, deploy o pubblicazioni remote senza autorizzazione esplicita.

## Setup locale

```bash
npm ci
npm run dev        # API :8080 + frontend :5173
npm run build
npm start          # backend compilato con frontend in frontend/dist
```

La prima volta che esegui gli E2E:

```bash
npx playwright install chromium
```

Il test E2E usa un server e un database isolati in `.e2e-data/`; non usa i dati di produzione.

## Flusso di lavoro

1. Mantieni le modifiche piccole e focalizzate.
2. Aggiungi o aggiorna i test per il comportamento modificato.
3. Se tocchi lo schema, aggiungi una **nuova** migrazione additiva in `backend/src/db/migrations.ts`, aggiorna `SCHEMA_VERSION` in `shared/src/constants.ts` e testa migrazione, backup e ripristino.
4. Aggiorna la documentazione pertinente (`README.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/DEPLOYMENT.md`, `PIANO.md`, `TASKS.md`).
5. Prima di aprire la PR esegui:

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e   # se tocchi UI, PWA, auth, API o flussi principali
npm run build
```

## Convenzioni

- TypeScript strict, ESM; backend/shared con `NodeNext`, frontend con bundler Vite.
- Prettier: 120 colonne, apici singoli, trailing comma.
- Nomi DB in `snake_case`; JSON/DTO in `camelCase`.
- Route Fastify sottili, validazione Zod su ogni input, SQL sempre parametrizzato, servizi con `Db` esplicito.
- Errori applicativi con `AppError`; nessun segreto nei log.
- Frontend: React Query per i dati server, stato locale per la UI, filtri condivisibili nella URL, componenti riusabili da `components/ui`, stringhe italiane in `i18n/it.ts` quando possibile.
- Tailwind con i token del tema (`bg-card`, `text-muted`, `border-line`, `text-accent`).
- Nessun BLOB nel DB, nessuna CDN, nessuna telemetria, nessuna funzione fittizia.

## Integrazioni esterne e privacy

- Le integrazioni esterne sono **opzionali** e disattivate finché l'utente non le configura.
- Chiavi e segreti restano lato server, non vengono restituiti dalle API né scritti nei log.
- Le chiamate verso servizi esterni partono solo su azione esplicita dell'utente.
- Documenta sempre quali dati vengono inviati, dove vengono salvati e cosa finisce nei backup.

## Licenza

Contribuendo accetti che il codice venga distribuito con licenza MIT.
