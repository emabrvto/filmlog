# FilmLog

Strumenti personali di Ema per la Contax G2 (35mm, nessun dato di scatto):
1. **Logger**: PWA su iPhone per annotare ogni scatto. Offline, dati solo sul telefono.
2. **Writer**: CLI sul Mac `filmlog write <cartella> --roll <file.json>` che scrive EXIF/XMP con exiftool, per un catalogo Capture One cercabile.

## Come lavorare con Ema
- Rispondere in italiano. Ema è creative director, non sviluppatore: scelte tecniche in due righe, sempre "cosa provare e come".
- Ordine delle tappe: 1 schema, 2 logger, 3 writer, 4 verifica in Capture One. Fermarsi a fine tappa.
- Mostrare la schermata di scatto e aspettare l'ok prima del resto del logger.
- Chiedere prima di installare software di sistema (exiftool) e chiedere la cartella di scansioni reale prima del writer.
- Se qualcosa non è verificato, dirlo. Se un requisito è una cattiva idea, dirlo e proporre l'alternativa.
- Git: un commit per ogni passo funzionante.

## Vincoli di prodotto
- Registrare un frame: massimo 3 tap e 3 secondi. Ogni frame eredita dal precedente.
- Interfaccia: tipografica, monocromatica, tema scuro, numeri grandi, tasti ampi, niente librerie di componenti.
- Attrezzatura = dati (`schema/gear.json`), mai codice.
- Writer: i pixel non si toccano. Solo metadati, 16 bit e ICC preservati, backup dei metadati, comando di annullamento, `--dry-run`.

## Struttura
- `schema/gear.json`: catalogo attrezzatura e scale diaframmi.
- `schema/roll.schema.json`: JSON Schema del rullo (versione 1). Cambi incompatibili → `schemaVersion` 2 + migrazione.
- `schema/examples/`: rulli di esempio.
- `shared/gear.js`: regole su lenti e diaframmi (apertura massima interpolata in stop, valori ammessi). Il writer Python dovrà replicarle: tenere i test allineati.
- `tools/check-roll.mjs`: valida un rullo (struttura + regole attrezzatura).
- `SCHEMA.md`: spiegazione in italiano dello schema e mappa campi → tag EXIF/XMP.
- `app/`: PWA del logger (HTML/CSS/JS senza framework). Font inclusi: Didact Gothic (numeri a contorno), Jost (testo), entrambi OFL.
  - `main.js` avvio e navigazione (#/, #/new, #/roll/<id>, #/shoot/<id>); `shoot.js` schermata di scatto; `rolls.js` lista, nuovo rullo, scheda rullo, correzione frame, export e backup; `gps.js` GPS acceso solo durante lo scatto; `store.js` archivio (IndexedDB per i rulli, localStorage per preferenze e bozze); `util.js`.
- `shared/roll.js`: regole sui rulli (id, eredità tra frame, sviluppo suggerito, backup e ripristino). Copiato in `dist/` insieme a `shared/gear.js`.
- `tools/build.mjs`: crea `dist/` (app + `shared/gear.js` + `schema/gear.json`, service worker con versione). Vercel pubblica `dist/` (vedi `vercel.json`).

## Comandi
- `npm install` (solo strumenti di sviluppo: ajv)
- `npm run check`: valida i rulli di esempio
- `node tools/check-roll.mjs <rullo.json>`: valida un rullo qualsiasi
- `npm test`: test di schema e regole
- `npm run serve`: build + server locale su http://localhost:5173
- `node tests/e2e.mjs`: prova completa nel browser (serve Chrome e playwright-core; vedi il file)

## Decisioni
- 2026-12-05: frame `n` da 0 a 99 (0 e 37+ ammessi). Compensazione salvata in terzi interi (`evThirds`). Data/ora sempre ISO 8601 con fuso.
- 2026-12-05: il rullo copia nomi di corpo e lente dal catalogo, per restare leggibile da solo.
- 2026-12-05: GPS con `gpsStatus` (ok/stale/missing). Il logger terrà il GPS acceso e userà l'ultima posizione buona, senza mai bloccare il salvataggio.
- 2026-12-05: writer senza copie dei TIFF (troppo pesanti). Backup dei metadati e verifica che l'impronta dei pixel resti identica.
- 2026-12-05: rinomina solo prima dell'import in Capture One (dopo romperebbe i collegamenti).
- 2026-12-05: diaframmi a stop interi per entrambe le lenti (confermato da Ema). App in inglese, risposte a Ema in italiano.
- 2026-12-05: riferimento grafico scelto da Ema: packaging storico Contax/Zeiss (blu notte, numeri a contorno doppio arancio/giallo, sans geometrica spaziata, dettagli rossi). Ispirarsi senza riprodurre loghi o marchi.

- 2026-12-05: numero del frame "tagliato" come sulle scatole (esce a destra e sul fondo; Ema lo ha chiesto). Colore caldo solo per numero del frame e tasto Shot; etichette in rosso piccolo. Modalità notte rosso su nero. Lente con 2 opzioni: un tap la cambia.

- 2026-12-05: Ema pensa di vendere FilmLog in futuro (App Store). Per ora resta uso personale e il piano non cambia, ma le scelte devono restare compatibili con un prodotto: attrezzatura solo come dati (poi modificabile dall'utente), JS senza dipendenze dal browser che impediscano un involucro nativo (Capacitor), nessun marchio o logo Contax/Zeiss nell'interfaccia (i nomi delle lenti sono dati dell'utente), solo font con licenza OFL o commerciale. Niente lavoro per lo Store finché Ema non lo chiede.
- 2026-12-05: il prodotto in vendita sarà solo iPhone (niente app Mac): l'iPhone creerà file .xmp accanto alle scansioni. Per la versione personale resta lo script Mac che scrive dentro i file. In tappa 4 provare anche se Capture One legge lente/diaframma/ISO da un .xmp accanto a una TIFF (non verificato).

- 2026-12-05: tempi manuali G2 = 4 s – 1/4000 a stop interi + B + X (manuale Kyocera); 16 s solo in AE. Il brief diceva 16 s anche in manuale: corretto.
- 2026-12-05: nessuna emoji nell'interfaccia (su iPhone sono a colori e rompono il monocromo).

## Dove vive il codice
GitHub privato `emabrvto/filmlog`, branch `main`. Copia dei file anche in `/mnt/project-files/filmlog/`.
Vercel: progetto `filmlog` nel team BRVTO, collegato a GitHub (push su main = deploy). Produzione: https://filmlog-ecru.vercel.app. Il connettore Vercel di Claude non crea progetti (403); il Mac di Ema ha Node + Vercel CLI autenticata, codice in ~/Developer/filmlog.
