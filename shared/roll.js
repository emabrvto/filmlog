// Regole sui rulli, senza interfaccia: creazione, numerazione, eredità tra frame, backup.
// Usate dal logger e dai test (node).

import { findLens, nearestAperture, clampFocal } from './gear.js';

export const SCHEMA = 'filmlog.roll';
export const SCHEMA_VERSION = 1;
export const STALE_MS = 2 * 60 * 1000;

// Id leggibile: 2026-12-R03 = terzo rullo caricato a dicembre 2026.
export function newRollId(rolls, date) {
  const prefix = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-R`;
  const used = rolls.map((r) => r.id).filter((id) => id.startsWith(prefix)).map((id) => +id.slice(prefix.length));
  return prefix + String((used.length ? Math.max(...used) : 0) + 1).padStart(2, '0');
}

// Sviluppo suggerito dalla differenza tra EI e ISO, arrotondato a mezzo stop.
export function suggestDevelopment(iso, ei) {
  const stops = Math.round(Math.log2(ei / iso) * 2) / 2;
  if (stops === 0) return { mode: 'normal', stops: 0 };
  return { mode: stops > 0 ? 'push' : 'pull', stops: Math.abs(stops) };
}

export function makeRoll({ id, body, film, ei, development, lab = null, notes = null, now }) {
  return {
    schema: SCHEMA, schemaVersion: SCHEMA_VERSION, id, status: 'open',
    createdAt: now, updatedAt: now,
    camera: { bodyId: body.id, make: body.make, model: body.model },
    film: { name: film.name, iso: film.iso, ...(film.process ? { process: film.process } : {}), exposures: film.exposures ?? 36 },
    ei, loadedAt: now, finishedAt: null, lab, development, notes, frames: [],
  };
}

export function makeFrame(gear, { n, draft, takenAt, gps, status = 'ok' }) {
  const lens = findLens(gear, draft.lensId);
  return {
    n, status, lens: { id: lens.id, model: lens.exifLensModel },
    focal: draft.focal, fNumber: draft.fNumber, shutter: draft.shutter, evThirds: draft.evThirds, flash: draft.flash,
    takenAt,
    gps: gps ? { lat: gps.lat, lon: gps.lon, alt: gps.alt ?? null, accuracy: gps.accuracy, fixAt: gps.fixAt } : null,
    gpsStatus: gps ? gps.status : 'missing',
    place: draft.place ?? null, note: draft.note ?? null, editedAt: null,
  };
}

// Prossimo numero: dopo l'ultimo frame, oppure il primo scelto alla creazione (0 o 1).
export function nextN(roll, startAt = 1) {
  return roll.frames.length ? Math.max(...roll.frames.map((f) => f.n)) + 1 : startAt;
}

// Il nuovo frame eredita tutto dal precedente; un rullo vuoto eredita dall'ultimo scatto di qualsiasi rullo.
export function inheritDraft(gear, roll, allRolls = []) {
  let prev = roll.frames.at(-1);
  if (!prev) {
    prev = allRolls.flatMap((r) => r.frames).sort((a, b) => a.takenAt.localeCompare(b.takenAt)).at(-1);
  }
  if (prev && gear.lenses.some((l) => l.id === prev.lens.id)) {
    return { lensId: prev.lens.id, focal: prev.focal, fNumber: prev.fNumber, shutter: prev.shutter, evThirds: prev.evThirds, flash: prev.flash, place: null, note: null };
  }
  const lens = gear.lenses[0];
  const focal = lens.focal.presets[0];
  return { lensId: lens.id, focal, fNumber: nearestAperture(gear, lens, focal, 8), shutter: 'AE', evThirds: 0, flash: false, place: null, note: null };
}

// Applica un cambio di lente o focale tenendo il diaframma valido.
export function withLens(gear, draft, lensId, focal) {
  const lens = findLens(gear, lensId);
  const fl = clampFocal(lens, focal ?? lens.focal.presets[0]);
  return { ...draft, lensId, focal: fl, fNumber: nearestAperture(gear, lens, fl, draft.fNumber) };
}

// Pellicole recenti (dalla più recente) seguite da quelle del catalogo, senza doppioni.
export function recentFilms(gear, rolls) {
  const seen = new Set(); const out = [];
  const add = (f) => { if (!seen.has(f.name)) { seen.add(f.name); out.push({ name: f.name, iso: f.iso, process: f.process, exposures: f.exposures }); } };
  [...rolls].sort((a, b) => b.loadedAt.localeCompare(a.loadedAt)).forEach((r) => add({ ...r.film, lastEi: r.ei }));
  gear.films.forEach(add);
  return out;
}

export function lastEiFor(rolls, filmName) {
  return [...rolls].sort((a, b) => b.loadedAt.localeCompare(a.loadedAt)).find((r) => r.film.name === filmName)?.ei ?? null;
}

export function recentLabs(rolls) {
  return [...new Set([...rolls].sort((a, b) => b.loadedAt.localeCompare(a.loadedAt)).map((r) => r.lab).filter(Boolean))].slice(0, 6);
}

// ---------- backup ----------
export function makeBackup(rolls, now) {
  return { schema: 'filmlog.backup', schemaVersion: 1, exportedAt: now, rolls };
}

// Unisce un backup: per ogni rullo tiene la versione aggiornata più di recente.
export function mergeBackup(existing, backup) {
  const list = backup?.schema === 'filmlog.backup' ? backup.rolls : backup?.schema === SCHEMA ? [backup] : null;
  if (!list) throw new Error('Not a FilmLog file');
  const byId = new Map(existing.map((r) => [r.id, r]));
  const changed = [];
  for (const r of list) {
    if (r.schema !== SCHEMA || r.schemaVersion > SCHEMA_VERSION) continue;
    const cur = byId.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) changed.push(r);
  }
  return changed;
}
