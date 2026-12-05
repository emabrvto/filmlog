// FilmLog — schermata di scatto (prototipo della tappa 2a).
// Un rullo dimostrativo in memoria del telefono. Lista rulli, storico ed export arrivano nella tappa 2b.

import { findLens, apertureOptions, nearestAperture, clampFocal, formatEv } from './gear.js';

const gear = await (await fetch('gear.json')).json();
const body = gear.bodies[0];
const $ = (id) => document.getElementById(id);
const STORE = 'filmlog.proto.v1';
const STALE_MS = 2 * 60 * 1000;

// ---------- stato ----------

function demoRoll() {
  const lens = findLens(gear, 'planar-35-f2');
  const now = Date.now();
  const frames = [];
  for (let n = 1; n <= 12; n++) {
    frames.push(frame({ n, lens, focal: 35, fNumber: n < 7 ? 8 : 5.6, shutter: n < 7 ? '1/250' : 'AE', evThirds: 0, flash: false,
      takenAt: isoLocal(new Date(now - (13 - n) * 7 * 60000)), gps: null }));
  }
  return {
    schema: 'filmlog.roll', schemaVersion: 1, id: '2026-12-R03', status: 'open',
    createdAt: isoLocal(new Date(now - 2 * 3600000)), updatedAt: isoLocal(new Date()),
    camera: { bodyId: body.id, make: body.make, model: body.model },
    film: { name: 'Kodak Portra 400', iso: 400, process: 'C-41', exposures: 36 },
    ei: 800, loadedAt: isoLocal(new Date(now - 2 * 3600000)), finishedAt: null, lab: null,
    development: { mode: 'push', stops: 1 }, notes: null, frames,
  };
}

function frame({ n, lens, focal, fNumber, shutter, evThirds, flash, takenAt, gps, status = 'ok', note = null }) {
  return {
    n, status, lens: { id: lens.id, model: lens.exifLensModel }, focal, fNumber, shutter, evThirds, flash, takenAt,
    gps: gps ? { lat: gps.lat, lon: gps.lon, alt: gps.alt, accuracy: gps.accuracy, fixAt: gps.fixAt } : null,
    gpsStatus: gps ? gps.status : 'missing', place: null, note, editedAt: null,
  };
}

let roll = load() ?? demoRoll();
let draft = inherit(roll.frames.at(-1));
let lastFocal = {}; // ultima focale usata per lente
let undo = null;

function inherit(prev) {
  return { lensId: prev.lens.id, focal: prev.focal, fNumber: prev.fNumber, shutter: prev.shutter, evThirds: prev.evThirds, flash: prev.flash, note: null };
}
function nextN() { return (roll.frames.at(-1)?.n ?? 0) + 1; }
function save() { roll.updatedAt = isoLocal(new Date()); localStorage.setItem(STORE, JSON.stringify(roll)); }
function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }

// ---------- GPS: sempre acceso, mai bloccante ----------

let fix = null, gpsError = null;
if ('geolocation' in navigator) {
  navigator.geolocation.watchPosition(
    (p) => { fix = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), alt: p.coords.altitude == null ? null : Math.round(p.coords.altitude), accuracy: Math.round(p.coords.accuracy), at: p.timestamp }; gpsError = null; renderGps(); },
    (e) => { gpsError = e.code === 1 ? 'denied' : 'unavailable'; renderGps(); },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
} else gpsError = 'unavailable';
setInterval(renderGps, 15000);

function currentGps() {
  if (!fix) return null;
  const stale = Date.now() - fix.at > STALE_MS;
  return { ...fix, fixAt: isoLocal(new Date(fix.at)), status: stale ? 'stale' : 'ok' };
}

function renderGps() {
  const el = $('gps');
  const g = currentGps();
  el.className = 'gps';
  if (gpsError === 'denied') { el.textContent = 'GPS off'; el.classList.add('warn'); }
  else if (!g) { el.textContent = gpsError ? 'No GPS' : 'GPS …'; if (gpsError) el.classList.add('warn'); }
  else if (g.status === 'stale') { el.textContent = `GPS ${ago(fix.at)}`; el.classList.add('warn'); }
  else { el.textContent = `GPS ±${g.accuracy}m`; el.classList.add('ok'); }
}

// ---------- azioni ----------

function commit(status = 'ok') {
  const lens = findLens(gear, draft.lensId);
  const f = frame({ n: nextN(), lens, focal: draft.focal, fNumber: draft.fNumber, shutter: draft.shutter, evThirds: draft.evThirds,
    flash: draft.flash, takenAt: isoLocal(new Date()), gps: currentGps(), status, note: draft.note });
  roll.frames.push(f);
  undo = { n: f.n, draft: { ...draft } };
  draft.note = null;
  save();
  const label = status === 'ok' ? `Frame ${f.n} saved` : `Frame ${f.n} marked ${status}`;
  toast(f.gpsStatus === 'missing' ? `${label} · no GPS` : label);
  render(true);
}

function undoLast() {
  if (!undo || roll.frames.at(-1)?.n !== undo.n) return;
  roll.frames.pop();
  draft = undo.draft; undo = null;
  save(); hideToast(); render(true);
}

function setLens(id) {
  if (id === draft.lensId) return;
  lastFocal[draft.lensId] = draft.focal;
  const lens = findLens(gear, id);
  draft.lensId = id;
  draft.focal = clampFocal(lens, lastFocal[id] ?? lens.focal.presets[0]);
  draft.fNumber = nearestAperture(gear, lens, draft.focal, draft.fNumber);
  render();
}

function setFocal(fl) {
  const lens = findLens(gear, draft.lensId);
  draft.focal = clampFocal(lens, fl);
  draft.fNumber = nearestAperture(gear, lens, draft.focal, draft.fNumber);
  render();
}

// Passo singolo con uno swipe orizzontale sui riquadri diaframma e tempo.
function step(kind, dir) {
  const list = kind === 'aperture' ? apertureOptions(gear, findLens(gear, draft.lensId), draft.focal) : shutterList();
  const cur = kind === 'aperture' ? draft.fNumber : draft.shutter;
  const i = list.indexOf(cur);
  const j = Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + dir));
  if (kind === 'aperture') draft.fNumber = list[j]; else draft.shutter = list[j];
  render();
}

function shutterList() { return ['AE', ...[...body.shutter.manual].reverse(), 'X', 'B']; }

// ---------- disegno ----------

function render(bump = false) {
  const lens = findLens(gear, draft.lensId);
  const n = nextN();
  const exp = roll.film.exposures;

  $('roll').innerHTML = `<b>${roll.id.slice(-3)}</b> &nbsp;${esc(roll.film.name)}<br>EI ${roll.ei}${roll.development.mode !== 'normal' ? ` · ${roll.development.mode} ${roll.development.stops > 0 ? '+' : ''}${roll.development.stops}` : ''}`;

  drawNumber(n);
  if (bump) { const s = $('num'); s.classList.remove('bump'); void s.getBoundingClientRect(); s.classList.add('bump'); }
  $('of').innerHTML = n > exp ? `<b>+${n - exp}</b>over ${exp}` : `<b>${exp - n + 1}</b>left`;

  const p = roll.frames.at(-1);
  $('prev').innerHTML = p
    ? `<b>${p.n}</b>&ensp;${p.status !== 'ok' ? p.status : `${p.focal}mm&ensp;f/${p.fNumber}&ensp;${fmtShutter(p.shutter)}`}&ensp;${p.takenAt.slice(11, 16)}`
    : 'First frame';

  const many = gear.lenses.length > 1;
  const [series, spec] = splitLensName(lens.name);
  $('lens').innerHTML = `<span class="maker">${esc(series)}</span><span class="model">${esc(spec)}</span>${many ? '<span class="swap">Change</span>' : ''}`;

  tile('t-aperture', `<small>f/</small>${draft.fNumber}`);
  tile('t-shutter', fmtShutterHtml(draft.shutter));
  const fixed = lens.focal.min === lens.focal.max;
  tile('t-focal', `${draft.focal}<small>mm</small>`, { fixed });
  tile('t-ev', formatEv(draft.evThirds), { off: draft.evThirds === 0 });
  tile('t-flash', draft.flash ? 'On' : 'Off', { off: !draft.flash });

  $('a-note').classList.toggle('on', !!draft.note);
  $('a-note').textContent = draft.note ? 'Note •' : 'Note';
  $('shot-next').textContent = `→ ${n + 1}`;
  renderGps();
}

// "Planar T* 35mm f/2" → ["Planar T*", "35mm F2"], come sulle scatole.
function splitLensName(name) {
  const i = name.search(/\d/);
  if (i < 0) return [name, ''];
  const spec = name.slice(i).replace(/ f\//, ' F').replace('-', '–');
  return [name.slice(0, i).trim(), /–/.test(spec) ? spec.replace(/ F.*/, '') : spec]; // zoom: solo l'escursione
}

// Numero del frame "tagliato" come sulle scatole: esce dal bordo destro e dal fondo.
// Il riquadro è misurato in pixel, così il taglio resta uguale su ogni iPhone.
function drawNumber(n) {
  const box = $('crop').getBoundingClientRect();
  const W = Math.round(box.width), H = Math.round(box.height);
  if (!W || !H) return;
  const fs = Math.min(H * 1.32, W * 1.05);
  const x = W + fs * 0.07;       // esce a destra
  const y = H + fs * 0.1;        // il fondo è tagliato dal filetto
  const svg = $('num');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const k = fs / 330;            // spessori delle linee proporzionali alla cifra
  svg.style.setProperty('--k', k);
  svg.innerHTML = ['l1', 'l2', 'l3', 'l4'].map((c) => `<text class="${c}" x="${x}" y="${y}" text-anchor="end" font-size="${fs}">${n}</text>`).join('');
}
addEventListener('resize', () => drawNumber(nextN()));

function tile(id, html, { off = false, fixed = false } = {}) {
  const el = $(id);
  el.querySelector('.v').innerHTML = html;
  el.classList.toggle('off', off);
  el.classList.toggle('fixed', fixed);
}

function fmtShutter(s) { return s === 'AE' ? 'AE' : s === 'X' ? 'X 1/200' : s === 'B' ? 'B' : s.includes('/') ? s : `${s}″`; }
function fmtShutterHtml(s) {
  if (s === 'AE' || s === 'B') return s;
  if (s === 'X') return `X<small> 1/200</small>`;
  return s.includes('/') ? `<small>1/</small>${s.split('/')[1]}` : `${s}<small>″</small>`;
}

// ---------- pannelli di scelta ----------

function sheet(title, html, bind) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet').hidden = false; $('scrim').hidden = false;
  bind?.($('sheet-body'));
}
function closeSheet() { $('sheet').hidden = true; $('scrim').hidden = true; }

function optGrid(values, current, label, onPick, cols = 4, extra = '') {
  const html = `<div class="grid ${cols === 3 ? 'cols-3' : ''}">${values.map((v, i) => `<button class="opt ${v === current ? 'sel' : ''}" data-i="${i}">${label(v)}</button>`).join('')}</div>${extra}`;
  return [html, (root) => root.querySelectorAll('.opt[data-i]').forEach((b) => b.onclick = () => { onPick(values[+b.dataset.i]); closeSheet(); render(); })];
}

function pickAperture() {
  const lens = findLens(gear, draft.lensId);
  const vals = apertureOptions(gear, lens, draft.focal);
  sheet(`Aperture · ${lens.short} at ${draft.focal}mm`, ...optGrid(vals, draft.fNumber, (v) => `<small>f/</small>${v}`, (v) => draft.fNumber = v, 4,
    `<p class="hint">Only apertures this lens can set at ${draft.focal}mm. Swipe the tile left or right to step one stop.</p>`));
}
function pickShutter() {
  sheet('Shutter', ...optGrid(shutterList(), draft.shutter, (v) => v === 'X' ? 'X' : fmtShutterHtml(v), (v) => draft.shutter = v, 4,
    `<p class="hint">AE is not written to EXIF. X is flash sync, 1/200.</p>`));
}
function pickEv() {
  const vals = []; for (let t = body.exposureCompensation.maxThirds; t >= body.exposureCompensation.minThirds; t--) vals.push(t);
  sheet('Exposure compensation', ...optGrid(vals, draft.evThirds, formatEv, (v) => draft.evThirds = v, 4));
}
function pickFocal() {
  const lens = findLens(gear, draft.lensId);
  if (lens.focal.min === lens.focal.max) return;
  const [html, bind] = optGrid(lens.focal.presets, draft.focal, (v) => `${v}<small>mm</small>`, setFocal, 3);
  sheet(`Focal length · ${lens.short}`, `${html}
    <input class="range" type="range" min="${lens.focal.min}" max="${lens.focal.max}" step="1" value="${draft.focal}" id="fr">
    <div class="range-val" id="frv">${draft.focal}mm</div><button class="done" id="frd">Use this</button>`, (root) => {
    bind(root);
    const r = root.querySelector('#fr');
    r.oninput = () => root.querySelector('#frv').textContent = `${r.value}mm`;
    root.querySelector('#frd').onclick = () => { setFocal(+r.value); closeSheet(); };
  });
}
function pickLens() {
  if (gear.lenses.length === 2) return setLens(gear.lenses.find((l) => l.id !== draft.lensId).id); // 1 tap
  sheet('Lens', ...optGrid(gear.lenses.map((l) => l.id), draft.lensId, (id) => esc(findLens(gear, id).name), setLens, 3));
}
function editNote() {
  sheet(`Note · frame ${nextN()}`, `<textarea class="note" id="nt" maxlength="140" placeholder="Short note">${esc(draft.note ?? '')}</textarea><button class="done" id="ntd">Done</button>`, (root) => {
    const t = root.querySelector('#nt'); t.focus();
    root.querySelector('#ntd').onclick = () => { draft.note = t.value.trim() || null; closeSheet(); render(); };
  });
}

// ---------- toast ----------

let toastTimer;
function toast(text) {
  $('toast-text').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 4000);
}
function hideToast() { $('toast').hidden = true; }

// ---------- collegamenti ----------

function swipeable(el, kind, onTap) {
  let x0 = null, moved = false;
  el.addEventListener('pointerdown', (e) => { x0 = e.clientX; moved = false; });
  el.addEventListener('pointermove', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 28) { step(kind, e.clientX < x0 ? 1 : -1); x0 = e.clientX; moved = true; } });
  el.addEventListener('pointerup', () => { x0 = null; });
  el.addEventListener('click', () => { if (!moved) onTap(); });
}

$('shot').onclick = () => commit('ok');
$('a-blank').onclick = () => commit('blank');
$('a-burned').onclick = () => commit('burned');
$('a-note').onclick = editNote;
$('lens').onclick = pickLens;
swipeable($('t-aperture'), 'aperture', pickAperture);
swipeable($('t-shutter'), 'shutter', pickShutter);
$('t-focal').onclick = pickFocal;
$('t-ev').onclick = pickEv;
$('t-flash').onclick = () => { draft.flash = !draft.flash; render(); };
$('toast-undo').onclick = undoLast;
$('scrim').onclick = closeSheet;
$('sheet-close').onclick = closeSheet;
$('roll').onclick = () => { if (confirmReset()) { roll = demoRoll(); draft = inherit(roll.frames.at(-1)); save(); render(true); } };
$('night').onclick = () => { document.documentElement.classList.toggle('night-mode'); localStorage.setItem('filmlog.night', document.documentElement.classList.contains('night-mode') ? '1' : ''); };
if (localStorage.getItem('filmlog.night')) document.documentElement.classList.add('night-mode');

// Nel prototipo: due tap sul nome del rullo azzerano la demo (nessun dialogo di sistema).
let resetArmed = 0;
function confirmReset() { const now = Date.now(); if (now - resetArmed < 1500) return true; resetArmed = now; toast('Tap again to reset the demo roll'); return false; }

// ---------- utilità ----------

function isoLocal(d) {
  const pad = (x) => String(Math.floor(Math.abs(x))).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? '+' : '-'}${pad(off / 60)}:${pad(off % 60)}`;
}
function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
