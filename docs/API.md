# API KitVault

## 1. Convenzioni

- Base URL: `/api`.
- Formato: JSON UTF-8, salvo upload multipart e download.
- Autenticazione: cookie di sessione `kitvault_session` (`HttpOnly`, `SameSite=Lax`).
- Mutazioni (`POST`, `PATCH`, `PUT`, `DELETE`) richiedono anche:
  - header `X-CSRF-Token` con il valore restituito da `GET /api/auth/me` o dal login;
  - `Origin` uguale all'host della richiesta, quando il browser lo invia.
- Array/oggetti come query string: usare parametri singoli; i filtri multipli (`kitType`, `size`, `status`) accettano valori separati da virgola.
- Date: `YYYY-MM-DD`; timestamp ISO 8601 UTC.
- Importi: **centesimi interi** (`purchasePriceCents`, `estimatedValueCents`). `null` significa dato mancante; `0` è un valore valido.
- Booleani “tri-state” (`customized`, `tagsPresent`): `true`, `false` o `null` (sconosciuto).
- Errori:

```json
{
  "error": "validation_error",
  "message": "Dettaglio leggibile",
  "details": {}
}
```

Codici HTTP usati: `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `413`, `415`, `429`, `500`.

## 2. Endpoint pubblici

| Metodo | Percorso            | Descrizione                                                                                                                               |
| ------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`       | Stato applicazione, database, versione, uptime, setup.                                                                                    |
| GET    | `/api/setup/status` | `{ setupComplete, requiresSetupToken, version }`.                                                                                         |
| POST   | `/api/setup`        | Crea il primo account. Body: `{ username, password, setupToken? }`. Consentito solo se non esistono utenti e da rete privata o con token. |
| POST   | `/api/auth/login`   | Body `{ username, password }`. Restituisce utente, `csrfToken`, versione e imposta il cookie. Rate limited.                               |

## 3. Autenticazione

| Metodo | Percorso             | Descrizione                                                                                             |
| ------ | -------------------- | ------------------------------------------------------------------------------------------------------- |
| GET    | `/api/auth/me`       | Utente corrente, `csrfToken`, versione/schema.                                                          |
| POST   | `/api/auth/logout`   | Elimina la sessione, cancella il cookie e invia `Clear-Site-Data: "cache"`.                             |
| POST   | `/api/auth/password` | Body `{ currentPassword, newPassword }`; invalida le altre sessioni e invia `Clear-Site-Data: "cache"`. |

Esempio setup:

```bash
curl -c cookies.txt -X POST http://localhost:8080/api/setup \
  -H 'Content-Type: application/json' \
  -H 'X-Setup-Token: token-se-configurato' \
  -d '{"username":"admin","password":"UnaPasswordLunga123!","setupToken":"token-se-configurato"}'
```

Login:

```bash
curl -c cookies.txt -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"UnaPasswordLunga123!"}'
```

Usare il cookie e il token CSRF restituito per le chiamate successive.

## 4. Magliette

| Metodo | Percorso                     | Descrizione                                                            |
| ------ | ---------------------------- | ---------------------------------------------------------------------- |
| GET    | `/api/shirts`                | Elenco paginato e filtrato (`ShirtSummary[]`).                         |
| POST   | `/api/shirts`                | Crea una scheda. Restituisce `{ shirt, duplicates }` con status 201.   |
| GET    | `/api/shirts/:id`            | Dettaglio completo (anche se nel cestino).                             |
| PATCH  | `/api/shirts/:id`            | Aggiorna **solo** i campi presenti nel body. `null` cancella un campo. |
| DELETE | `/api/shirts/:id`            | Sposta nel cestino. `?permanent=1` elimina definitivamente.            |
| POST   | `/api/shirts/:id/restore`    | Ripristina dal cestino.                                                |
| DELETE | `/api/shirts/:id/permanent`  | Eliminazione definitiva con file.                                      |
| POST   | `/api/shirts/:id/duplicate`  | Duplica scheda e fotografie con nuovo ID.                              |
| GET    | `/api/shirts/:id/duplicates` | Potenziali duplicati con motivi.                                       |
| GET    | `/api/shirts/:id/history`    | Storico posizioni. Query `limit`, `offset`.                            |
| POST   | `/api/shirts/:id/move`       | Body `{ locationId: number                                             | null, note? }`. |
| POST   | `/api/shirts/:id/favorite`   | Body `{ favorite: boolean }`.                                          |
| POST   | `/api/shirts/bulk`           | Azione massiva (vedi sotto).                                           |
| POST   | `/api/shirts/bulk/move`      | Body `{ shirtIds: number[], locationId }`.                             |
| GET    | `/api/shirts/options`        | Alias legacy di `/api/meta/options`.                                   |

### Query di `GET /api/shirts`

| Parametro                                                                  | Valori / note                                                                                               |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `page`, `pageSize`                                                         | default 1, 48 (max 200).                                                                                    |
| `sort`                                                                     | `code`, `team`, `season`, `purchase_date`, `created_at`, `purchase_price`, `estimated_value`, `updated_at`. |
| `dir`                                                                      | `asc`, `desc`.                                                                                              |
| `view`                                                                     | `active` (default), `trash`, `all`.                                                                         |
| `q`                                                                        | Ricerca FTS su tutti i campi indicizzati; supporta prefissi.                                                |
| `favorite`                                                                 | `1`/`0`.                                                                                                    |
| `category`                                                                 | `club`, `national`, `other`.                                                                                |
| `kitType`                                                                  | lista separata da virgole.                                                                                  |
| `size`                                                                     | lista separata da virgole.                                                                                  |
| `status`                                                                   | lista separata da virgole: `in_collection`, `for_sale`, `to_gift`, `sold`, `gifted`.                        |
| `authenticity`, `version`, `condition`, `modelFit`, `personalFit`, `usage` | enum puntuali.                                                                                              |
| `teamId`, `countryId`, `leagueId`, `brandId`, `locationId`                 | ID numerici. `locationId` include i discendenti salvo `includeDescendantLocations=0`.                       |
| `team`, `season`                                                           | match esatto case-insensitive.                                                                              |
| `purchaseYear`                                                             | es. `2024`.                                                                                                 |
| `minPrice`, `maxPrice`, `minValue`, `maxValue`                             | centesimi.                                                                                                  |
| `tag`                                                                      | nome tag esatto.                                                                                            |
| `hasPhotos`                                                                | `1`/`0`.                                                                                                    |
| `hasLocation`                                                              | `1`/`0`.                                                                                                    |
| `archives`                                                                 | `include`, `only` (per vendute/regalate).                                                                   |
| `createdFrom`, `createdTo`                                                 | date `YYYY-MM-DD`.                                                                                          |

Le schede vendute/regalate sono escluse di default dalla vista attiva; `archives=include` le include, `archives=only` mostra solo quelle. Se si passa esplicitamente `status`, l'esclusione automatica non si applica.

Risposta:

```json
{
  "items": [ { "id": 1, "code": "KIT-0001", "team": "Napoli", "primaryPhoto": { ... }, ... } ],
  "total": 120,
  "page": 1,
  "pageSize": 48,
  "totalPages": 3
}
```

### Body di creazione / modifica

Tutti i campi sono opzionali; i nomi sono camelCase:

```json
{
  "team": "Napoli",
  "category": "club",
  "country": "Italia",
  "league": "Serie A",
  "season": "2022/23",
  "kitType": "home",
  "brand": "EA7",
  "size": "L",
  "sizeCustom": null,
  "modelFit": "regular",
  "personalFit": "correct",
  "chestWidthCm": 55.5,
  "lengthCm": 72,
  "customized": true,
  "playerName": "Diego Armando Maradona",
  "number": "10",
  "sponsor": "Lete",
  "patches": ["Scudetto", "Champions League"],
  "authenticity": "original",
  "version": "stadium_fan",
  "productCode": "EA7-123",
  "condition": "excellent",
  "tagsPresent": false,
  "purchasePriceCents": 8990,
  "estimatedValueCents": 15000,
  "purchaseDate": "2023-05-12",
  "source": "Negozio ufficiale",
  "usage": "occasional",
  "favorite": true,
  "status": "in_collection",
  "locationId": 3,
  "tags": ["Vintage", "Serie A"],
  "notes": "Testo libero"
}
```

Note:

- Lookup testuali (`team`, `country`, `league`, `brand`) vengono creati se non esistono.
- `patches` e `tags` sono array di stringhe; i duplicati case-insensitive vengono eliminati.
- In `PATCH` solo le chiavi presenti vengono aggiornate.
- La risposta di create/update contiene anche i duplicati potenziali, senza bloccare l'operazione.

### Azioni massive

`POST /api/shirts/bulk`

```json
{ "action": "update", "ids": [1,2,3], "fields": { "status": "for_sale", "brand": "Macron" } }
{ "action": "move", "ids": [1,2], "locationId": 4 }
{ "action": "status", "ids": [1,2], "status": "to_gift" }
{ "action": "trash", "ids": [1,2] }
{ "action": "restore", "ids": [1,2] }
{ "action": "delete", "ids": [1,2] }
```

`fields` accetta gli stessi campi della creazione (anche location, gestita con storico). La risposta è `{ updated, skipped }`.

## 5. Fotografie

| Metodo | Percorso                         | Descrizione                                                                           |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------- |
| GET    | `/api/shirts/:id/photos`         | Elenco foto ordinate.                                                                 |
| POST   | `/api/shirts/:id/photos`         | Multipart: `file` singolo, campi `kind`, `isPrimary` (`1`/`0`). Max 20 per maglietta. |
| PATCH  | `/api/photos/:id`                | Body `{ kind?, isPrimary?, sortOrder? }`.                                             |
| DELETE | `/api/photos/:id`                | Elimina file e record; promuove una nuova principale.                                 |
| POST   | `/api/photos/:id/rotate`         | Rotazione fisica di 90°.                                                              |
| POST   | `/api/shirts/:id/photos/reorder` | Body `{ ids: number[] }`.                                                             |

Formati accettati: JPEG, PNG, WebP; HEIC/HEIF se `heif-convert` è disponibile (immagine Docker). Limite per file: impostazione `maxUploadMb` (default 25). I file sono serviti da `/media/...` con autenticazione.

```bash
curl -b cookies.txt -H "X-CSRF-Token: $CSRF" \
  -F 'file=@fronte.jpg;type=image/jpeg' -F 'kind=front' -F 'isPrimary=1' \
  http://localhost:8080/api/shirts/1/photos
```

## 6. Posizioni fisiche

| Metodo | Percorso                      | Descrizione                                                                   |
| ------ | ----------------------------- | ----------------------------------------------------------------------------- |
| GET    | `/api/locations`              | `{ items: albero, flat:LocationDto[], total, unpositioned }`.                 |
| POST   | `/api/locations`              | Body `{ name, code?, parentId?, type, description?, capacity?, sortOrder? }`. |
| GET    | `/api/locations/:id`          | `{ location, history }`.                                                      |
| PATCH  | `/api/locations/:id`          | Aggiornamento parziale; cicli rifiutati con 400.                              |
| DELETE | `/api/locations/:id`          | Elimina posizione; figli → radici; magliette → senza posizione con storico.   |
| GET    | `/api/locations/history`      | Query `locationId?`, `shirtId?`, `limit`, `offset`.                           |
| GET    | `/api/locations/:id/history`  | Storico della posizione e discendenti.                                        |
| POST   | `/api/locations/move-shirts`  | Body `{ shirtIds, locationId, note? }`.                                       |
| POST   | `/api/locations/:id/photo`    | Multipart `file`.                                                             |
| DELETE | `/api/locations/:id/photo`    | Rimuove la foto.                                                              |
| GET    | `/api/locations/:id/contents` | Magliette contenute (query `descendants=0` per sole dirette).                 |
| PUT    | `/api/locations/:id/reorder`  | Body `{ orderedIds }` per i figli.                                            |

La risposta LocationDto include `path`, `depth`, `directShirtCount`, `shirtCount` (subtree), `occupancy` percentuale, `children` e `photoUrl`.

## 7. Metadati, squadre, tag

| Metodo | Percorso                   | Descrizione                                                                                       |
| ------ | -------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/api/meta/options`        | Team, paesi, campionati, brand, tag, patch, stagioni, anni d'acquisto per autocomplete/filtri.    |
| GET    | `/api/meta/teams`          | Squadre (anche senza magliette) con logo, conteggi, preferite, nazionali, stagioni.               |
| POST   | `/api/meta/teams`          | Body `{ name }`; crea una squadra manuale, 409 se il nome esiste già.                             |
| PATCH  | `/api/meta/teams/:id`      | Body `{ name }`; aggiorna FTS e restituisce `{ ok, team }`.                                       |
| POST   | `/api/meta/teams/:id/logo` | Multipart `file` (PNG/JPEG/WebP); salva logo WebP in `uploads/teams/`, restituisce `{ logoUrl }`. |
| DELETE | `/api/meta/teams/:id/logo` | Rimuove il logo e il file associato.                                                              |
| GET    | `/api/meta/tags`           | Tag con conteggi.                                                                                 |
| PATCH  | `/api/meta/tags/:id`       | Rinomina tag e aggiorna FTS.                                                                      |
| DELETE | `/api/meta/tags/:id`       | Solo se non usato.                                                                                |

### 7.1 API-Football (opzionale)

Le chiamate al provider avvengono solo lato server verso endpoint HTTPS validati (`https://v3.football.api-sports.io` con header `x-apisports-key`); la chiave si configura dalle Impostazioni (`PATCH /api/settings` con `apiFootballKey`; `null` la rimuove), è salvata in `/data/secrets/api-football.key` (esclusa da backup/export) e non viene mai restituita. In produzione gli override `http://` sono rifiutati; HTTP è ammesso solo nei test su loopback. Senza chiave configurata gli endpoint rispondono `400 api_football_not_configured`. L'API `/teams` richiede almeno un parametro: sono supportate la ricerca per nome (min. 3 caratteri) e l'import per campionato + stagione. I loghi vengono scaricati esclusivamente da `https://media.api-sports.io` (stessa validazione HTTPS e allowlist di origine), validati con Sharp e salvati localmente in `uploads/teams/`; nessun hotlink.

| Metodo | Percorso                                     | Descrizione                                                                                                                                                                                   |
| ------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/meta/football/status`                  | Verifica connessione e restituisce piano, richieste correnti/limite giornaliero e scadenza account.                                                                                           |
| GET    | `/api/meta/football/teams/search?q=`         | Cerca squadre per nome (min. 3 caratteri); ogni candidato riporta `existingTeamId` e `linked`.                                                                                                |
| GET    | `/api/meta/football/leagues/search?q=`       | Cerca campionati per nome (min. 3 caratteri) con le stagioni disponibili.                                                                                                                     |
| GET    | `/api/meta/football/teams?leagueId=&season=` | Carica le squadre di un campionato/stagione.                                                                                                                                                  |
| POST   | `/api/meta/football/import`                  | Body `{ source: { type: 'search', query } \| { type: 'league', leagueId, season }, externalIds }`. Importa, collega squadre omonime manuali e scarica i loghi; restituisce conteggi e avvisi. |

Errori upstream mappati: `400 api_football_auth` (chiave non valida), `400 api_football_plan` (stagione/piano non consentiti), `429 api_football_rate_limit` (quota/rate limit), `502 api_football_unreachable`/`api_football_timeout`/`api_football_invalid_response`. I codici non usano `401` per non confondere la sessione locale.

## 8. Dashboard e statistiche

| Metodo | Percorso                   | Descrizione                                           |
| ------ | -------------------------- | ----------------------------------------------------- |
| GET    | `/api/dashboard`           | Conteggi, valori, salute collezione, schede recenti.  |
| GET    | `/api/stats?dimension=...` | Distribuzioni, crescita, occupazione, spesa per anno. |
| GET    | `/api/stats/dimensions`    | Elenco dimensioni disponibili.                        |

Dimensioni: `team`, `league`, `country`, `brand`, `season`, `size`, `personal_fit`, `authenticity`, `kit_type`, `status`, `category`, `version`, `condition`, `usage`, `model_fit`.

```json
{
  "total": 120,
  "dimension": "brand",
  "values": [{ "label": "Nike", "value": 40 }],
  "growth": [{ "month": "2024-01", "count": 3, "cumulative": 10, "spendCents": 25000 }],
  "occupancy": [{ "id": 2, "name": "Ripiano 01", "shirtCount": 12, "capacity": 20, "occupancy": 60 }],
  "spendByYear": [{ "year": 2023, "spendCents": 120000, "count": 14 }]
}
```

## 9. Viste salvate

| Metodo | Percorso               | Descrizione                                 |
| ------ | ---------------------- | ------------------------------------------- |
| GET    | `/api/saved-views`     | Elenco.                                     |
| POST   | `/api/saved-views`     | Body `{ name, query }` (oggetto o stringa). |
| PATCH  | `/api/saved-views/:id` | `{ name?, query? }`.                        |
| DELETE | `/api/saved-views/:id` | Elimina.                                    |

## 10. Import, export, backup

| Metodo | Percorso                          | Descrizione                                                                 |
| ------ | --------------------------------- | --------------------------------------------------------------------------- |
| GET    | `/api/export/csv`                 | CSV con BOM, tutte le schede non eliminate.                                 |
| GET    | `/api/export/json`                | JSON con `locations` e `shirts`.                                            |
| GET    | `/api/export/template.csv`        | Modello vuoto.                                                              |
| POST   | `/api/import/preview`             | Body `{ format:'csv'\|'json', content, skipDuplicates? }`.                  |
| POST   | `/api/import`                     | Stesso body; restituisce `{ created, skipped, errors, duplicateWarnings }`. |
| GET    | `/api/backups`                    | Elenco backup server.                                                       |
| POST   | `/api/backups`                    | Crea backup persistente.                                                    |
| GET    | `/api/backup/download`            | ZIP temporaneo completo.                                                    |
| GET    | `/api/backups/:fileName/download` | Scarica un backup esistente.                                                |
| DELETE | `/api/backups/:fileName`          | Elimina backup.                                                             |
| POST   | `/api/backup/restore`             | Multipart ZIP; valida, crea pre-backup, ripristina e riavvia.               |
| POST   | `/api/backup/restore-existing`    | Body `{ fileName }`; stesso flusso.                                         |

Limiti import: 25 MB di contenuto, 20.000 righe. Limite restore: 12 GB di archivio decompresso e 30.000 entry.

## 11. QR code

| Metodo | Percorso                                                        | Descrizione                    |
| ------ | --------------------------------------------------------------- | ------------------------------ |
| GET    | `/api/qr.svg?text=...&size=320`                                 | SVG generato localmente.       |
| GET    | `/api/qr.png?text=...&size=320`                                 | PNG.                           |
| GET    | `/api/qr/targets?mode=locations\|shirts&shirtIds=&locationIds=` | Target con URL pubblico.       |
| GET    | `/api/qr/targets/shirt/:id`                                     | URL e codice di una maglietta. |
| GET    | `/api/qr/targets/location/:id`                                  | URL e codice di una posizione. |

`size` tra 80 e 1024. Gli URL usano `publicBaseUrl` se configurato, altrimenti schema/host della richiesta.

## 12. Impostazioni e manutenzione

| Metodo | Percorso                    | Descrizione                                                                                                                                                             |
| ------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/settings`             | Impostazioni, versione, schema, spazio occupato. Include `apiFootballConfigured` (mai la chiave).                                                                       |
| PATCH  | `/api/settings`             | `{ collectionTitle?, publicBaseUrl?, keepOriginals?, maxUploadMb?, labelPreset?, apiFootballKey? }`; `apiFootballKey` scrive il file segreto locale, `null` lo rimuove. |
| POST   | `/api/settings/maintenance` | Body `{ action: 'optimize'\|'vacuum'\|'rebuild-fts'\|'clean-orphans' }`; `clean-orphans` pulisce anche i loghi in `uploads/teams/`.                                     |

## 13. File e frontend

- `GET /media/*` — fotografie, foto posizioni e loghi squadre (`/media/teams/<file>.webp`), protetti da sessione e serviti con `Cache-Control: private, no-store`; gli originali non sono memorizzati nella cache PWA e la cache `kitvault-media` viene rimossa su logout, 401 e cambio password. Le risposte 401 delle aree protette inviano `Clear-Site-Data: "cache"`.
- `GET /` e route SPA — frontend compilato servito dal backend; fallback `index.html`.
- Asset con hash in `/assets/*` — cache pubblica 1 anno.
- `GET /api/health` — healthcheck container, senza autenticazione.

## 14. Esempi rapidi

```bash
BASE=http://localhost:8080
# Login
curl -s -c /tmp/cookies -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"..."}' > /tmp/login.json
CSRF=$(node -e "console.log(require('/tmp/login.json').csrfToken)")

# Crea
curl -s -b /tmp/cookies -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -X POST $BASE/api/shirts -d '{"team":"Napoli","season":"2022/23"}'

# Cerca
curl -s -b /tmp/cookies "$BASE/api/shirts?q=napoli&pageSize=12"

# Sposta
curl -s -b /tmp/cookies -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -X POST $BASE/api/shirts/1/move -d '{"locationId":2}'
```

## 15. Compatibilità e versionamento

- Versione applicazione e schema sono esposte in `/api/health` e `/api/auth/me`.
- Non esiste ancora un versionamento dell'URL (`/v1`): l'app è monolitica e client/backend sono distribuiti insieme. Le modifiche incompatibili richiederanno una nuova versione schema e documentazione di migrazione.
- I backup con schema superiore a quello supportato vengono rifiutati per evitare corruzioni.
