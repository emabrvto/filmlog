# Schema dati FilmLog (versione 1)

Due tipi di file:

- **`schema/gear.json`**: il catalogo dell'attrezzatura (corpi, lenti, flash, pellicole usate di frequente). Per aggiungere una lente basta aggiungere un blocco qui, senza toccare il codice.
- **Un file per rullo**, es. `2026-12-R03.json`. Lo produce il logger, lo legge il writer. La struttura completa è in `schema/roll.schema.json`; un esempio completo è in `schema/examples/2026-12-R03.json`.

## Rullo

| Campo | Esempio | Note |
|---|---|---|
| `id` | `2026-12-R03` | anno-mese-R e numero progressivo nel mese |
| `status` | `open` / `closed` | più rulli possono essere aperti insieme |
| `camera` | Contax G2 | copiato dal catalogo, così il file si legge da solo |
| `film.name`, `film.iso` | Kodak Portra 400, 400 | ISO nominale |
| `film.process` | C-41 / E-6 / B&W | |
| `film.exposures` | 36 | pose nominali |
| `ei` | 800 | l'ISO a cui l'hai esposta. Va in EXIF come ISO |
| `loadedAt`, `finishedAt` | data e ora | `finishedAt` vuoto finché il rullo è aperto |
| `lab` | testo libero | anche "casa" |
| `development` | push, 1 | `normal`/`push`/`pull` e quanti stop (anche mezzi) |
| `notes` | testo | |

## Frame

| Campo | Esempio | Note |
|---|---|---|
| `n` | 1 | ammessi anche 0 e oltre le pose nominali (37, 38) |
| `status` | `ok` / `blank` / `burned` | vuoto o bruciato |
| `lens` | id + nome EXIF | copiati dal catalogo |
| `focal` | 50 | mm; per la Vario-Sonnar 35/50/70 o valore libero |
| `fNumber` | 4.3 | solo valori possibili per lente e focale (vedi sotto) |
| `shutter` | `1/125`, `2`, `AE`, `X`, `B` | AE = automatico, non scritto in EXIF; X = sincro 1/200 |
| `evThirds` | -2 | compensazione in terzi: -2 = −2/3 EV |
| `flash` | true / false | |
| `takenAt` | `2026-12-05T10:12:03+01:00` | sempre con fuso orario |
| `gps` | lat, lon, alt, precisione, ora del fix | `null` se non disponibile |
| `gpsStatus` | `ok` / `stale` / `missing` | stale = posizione più vecchia di 2 minuti |
| `place` | Piazza del Duomo | opzionale |
| `note` | testo breve | |
| `editedAt` | data e ora | se il frame è stato corretto dopo |

## Diaframmi possibili

Calcolati dai dati del catalogo, mai scritti a mano. Il primo valore è sempre "tutta apertura".

- **Planar 35/2**: f/2 … f/16.
- **Vario-Sonnar 35-70**: a 35mm da f/3.5, a 70mm da f/5.6, in mezzo interpolato (a 50mm da f/4.3), fino a f/22.

La scala (stop interi, mezzi o terzi) è un'impostazione per lente. Entrambe le lenti sono a **stop interi** (confermato da Ema).

## Dove finisce ogni dato nel file scansione (da verificare in Capture One, tappa 4)

| Dato | Tag |
|---|---|
| corpo | `Make` = Contax, `Model` = G2 |
| lente | `LensModel` (+ `XMP-aux:Lens`) |
| focale | `FocalLength`, `FocalLengthIn35mmFormat` |
| diaframma | `FNumber` |
| tempo | `ExposureTime` (non scritto se AE o B; X = 1/200) |
| ISO | `ISO` = EI |
| compensazione | `ExposureCompensation` |
| flash | `Flash` (scattato / non scattato) |
| data e ora | `DateTimeOriginal` + `OffsetTimeOriginal` |
| GPS | `GPSLatitude`, `GPSLongitude`, `GPSAltitude` |
| pellicola, sviluppo, luogo, note | XMP `Description` e keyword (es. `Kodak Portra 400`, `EI 800`, `Push +1`) |

I frame `blank` non vengono abbinati a nessun file.

## Catalogo attrezzatura (in costruzione)

Un database di corpi e lenti da cui l'utente sceglie la propria attrezzatura. Corpi e lenti hanno **la stessa forma di `gear.json`**: scegliere un pezzo dal catalogo significa copiarlo nella propria borsa. Attrezzatura personalizzata = stesso formato, scritto dall'utente.

- `catalog/mounts.json`: gli innesti (Contax G, Leica M, Nikon F…).
- `catalog/systems/<innesto>.json`: un file per sistema, con corpi, lenti e fonti.
- `schema/catalog.schema.json`: la struttura. `npm run catalog` la controlla.

Campi in più rispetto a `gear.json`:

| Campo | Note |
|---|---|
| `type`, `format` | tipo di corpo (slr, rangefinder, compact…) e formato (135, 120-6x6…) |
| `mount: "fixed"` + `fixedLens` | compatte e corpi a ottica fissa |
| `bodyNotes` | lenti non o parzialmente compatibili con un corpo (es. zoom G su G1) |
| `status` | `verified` (fonte primaria: manuale o costruttore), `sourced` (solo fonti secondarie), `unverified`, `conflict` (fonti in disaccordo, spiegato in `statusNote`) |
| `sources` | rimandi alle fonti del file, ognuna con titolo, link e tipo |

Regola sulle fonti: i dati vengono da manuali e schede dei costruttori, citati. Siti e database di terzi (Wikipedia, camera-wiki, lens-db, lensfun) servono solo a controllare singoli valori, non si copiano in blocco (licenze e diritto sui database UE, per un prodotto in vendita).
