// Schermata di scatto. Regola: un frame = al massimo 3 tap. Tutto viene ereditato dal frame precedente.

import { findLens, apertureOptions, formatEv } from './gear.js';
import { makeFrame, nextN, inheritDraft, withLens } from './roll.js';
import { startGps, stopGps, currentGps, gpsState, onGps } from './gps.js';
import { pref, setPref } from './store.js';
import { $, esc, isoLocal, ago, fmtShutter, fmtShutterHtml, splitLensName, devLabel, sheet, closeSheet, optGrid, toast, hideToast } from './util.js';

export function shootView(app, roll) {
  const { gear } = app;
  const body = gear.bodies.find((b) => b.id === roll.camera.bodyId) ?? gear.bodies[0];
  const drafts = pref('drafts', {});
  let draft = drafts[roll.id] ?? inheritDraft(gear, roll, app.rolls);
  const startAt = pref('startAt', {})[roll.id] ?? 1;

  $('view').innerHTML = `
  <div class="shoot">
    <header class="top">
      <button class="roll" id="roll" type="button"></button>
      <div class="top-right">
        <span class="gps" id="gps"></span>
        <button class="night" id="night" type="button" aria-label="Night mode">☾</button>
      </div>
    </header>
    <section class="hero">
      <div class="hero-crop" id="crop"><svg class="num" id="num" aria-hidden="true"></svg></div>
      <div class="prev"><span id="prev"></span><span class="of" id="of"></span></div>
    </section>
    <button class="lens" id="lens" type="button"></button>
    <section class="tiles">
      <button class="tile big" id="t-aperture" type="button"><span class="k">Aperture</span><span class="v"></span></button>
      <button class="tile big" id="t-shutter" type="button"><span class="k">Shutter</span><span class="v"></span></button>
      <button class="tile" id="t-focal" type="button"><span class="k">Focal</span><span class="v"></span></button>
      <button class="tile" id="t-ev" type="button"><span class="k">Comp</span><span class="v"></span></button>
      <button class="tile" id="t-flash" type="button"><span class="k">Flash</span><span class="v"></span></button>
    </section>
    <nav class="aux">
      <button type="button" id="a-blank">Blank</button>
      <button type="button" id="a-burned">Burned</button>
      <button type="button" id="a-note">Note</button>
    </nav>
    <button class="shot" id="shot" type="button"><span class="shot-label">Shot</span><span class="shot-next" id="shot-next"></span></button>
  </div>`;

  function keepDraft() { const d = pref('drafts', {}); d[roll.id] = draft; setPref('drafts', d); }

  async function commit(status = 'ok') {
    const n = nextN(roll, startAt);
    const f = makeFrame(gear, { n, draft, takenAt: isoLocal(), gps: currentGps(), status });
    roll.frames.push(f);
    const before = { ...draft };
    draft = { ...draft, note: null, place: draft.place }; // il luogo resta finché non lo cambi
    keepDraft();
    await app.save(roll);
    const label = status === 'ok' ? `Frame ${n} saved` : `Frame ${n} marked ${status}`;
    toast(f.gpsStatus === 'missing' ? `${label} · no GPS` : f.gpsStatus === 'stale' ? `${label} · old GPS` : label, {
      undo: async () => {
        if (roll.frames.at(-1)?.n !== n) return;
        roll.frames.pop(); draft = before; keepDraft();
        await app.save(roll); render(true);
      },
    });
    render(true);
  }

  function step(kind, dir) {
    const list = kind === 'aperture' ? apertureOptions(gear, findLens(gear, draft.lensId), draft.focal) : shutterList();
    const cur = kind === 'aperture' ? draft.fNumber : draft.shutter;
    const i = list.indexOf(cur);
    const j = Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + dir));
    draft = { ...draft, [kind === 'aperture' ? 'fNumber' : 'shutter']: list[j] };
    keepDraft(); render();
  }
  const shutterList = () => ['AE', ...[...body.shutter.manual].reverse(), 'X', 'B'];

  // ---------- disegno ----------
  function render(bump = false) {
    const lens = findLens(gear, draft.lensId);
    const n = nextN(roll, startAt);
    const exp = roll.film.exposures ?? 36;

    $('roll').innerHTML = `<b>${esc(roll.id.slice(-3))}</b>&nbsp; ${esc(roll.film.name)}<br>EI ${roll.ei}${roll.development.mode !== 'normal' ? ` · ${devLabel(roll.development)}` : ''}`;
    drawNumber(n, bump);
    $('of').innerHTML = n > exp ? `<b>+${n - exp}</b>over ${exp}` : `<b>${exp - n + 1}</b>left`;

    const p = roll.frames.at(-1);
    $('prev').innerHTML = p
      ? `<b>${p.n}</b>&ensp;${p.status !== 'ok' ? p.status : `${p.focal}mm&ensp;f/${p.fNumber}&ensp;${fmtShutter(p.shutter)}`}&ensp;${p.takenAt.slice(11, 16)}`
      : 'First frame';

    const [series, spec] = splitLensName(lens.name);
    $('lens').innerHTML = `<span class="maker">${esc(series)}</span><span class="model">${esc(spec)}</span>${gear.lenses.length > 1 ? '<span class="swap">Change</span>' : ''}`;

    tile('t-aperture', `<small>f/</small>${draft.fNumber}`);
    tile('t-shutter', fmtShutterHtml(draft.shutter));
    tile('t-focal', `${draft.focal}<small>mm</small>`, { fixed: lens.focal.min === lens.focal.max });
    tile('t-ev', formatEv(draft.evThirds), { off: draft.evThirds === 0 });
    tile('t-flash', draft.flash ? 'On' : 'Off', { off: !draft.flash });

    $('a-note').classList.toggle('on', !!(draft.note || draft.place));
    $('a-note').textContent = draft.note || draft.place ? 'Note •' : 'Note';
    $('shot-next').textContent = `→ ${n + 1}`;
    renderGps();
  }

  function tile(id, html, { off = false, fixed = false } = {}) {
    const el = $(id);
    el.querySelector('.v').innerHTML = html;
    el.classList.toggle('off', off);
    el.classList.toggle('fixed', fixed);
  }

  // Numero del frame "tagliato" come sulle scatole: esce dal bordo destro e dal fondo.
  function drawNumber(n, bump) {
    const crop = $('crop'); if (!crop) return;
    const box = crop.getBoundingClientRect();
    const W = Math.round(box.width), H = Math.round(box.height);
    if (!W || !H) return;
    const fs = Math.min(H * 1.32, W * 1.05);
    const svg = $('num');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.setProperty('--k', fs / 330);
    svg.innerHTML = ['l1', 'l2', 'l3', 'l4'].map((c) => `<text class="${c}" x="${W + fs * 0.07}" y="${H + fs * 0.1}" text-anchor="end" font-size="${fs}">${n}</text>`).join('');
    if (bump) { svg.classList.remove('bump'); void svg.getBoundingClientRect(); svg.classList.add('bump'); }
  }

  function renderGps() {
    const el = $('gps'); if (!el) return;
    const { error, gps, fix } = gpsState();
    el.className = 'gps';
    if (error === 'denied') { el.textContent = 'GPS off'; el.classList.add('warn'); }
    else if (!gps) { el.textContent = error ? 'No GPS' : 'GPS …'; if (error) el.classList.add('warn'); }
    else if (gps.status === 'stale') { el.textContent = `GPS ${ago(fix.at)}`; el.classList.add('warn'); }
    else { el.textContent = `GPS ±${gps.accuracy}m`; el.classList.add('ok'); }
  }

  // ---------- scelte ----------
  const set = (patch) => { draft = { ...draft, ...patch }; keepDraft(); render(); };

  function pickAperture() {
    const lens = findLens(gear, draft.lensId);
    sheet(`Aperture · ${lens.short} at ${draft.focal}mm`, ...optGrid(apertureOptions(gear, lens, draft.focal), draft.fNumber, (v) => `<small>f/</small>${v}`, (v) => set({ fNumber: v }),
      { extra: `<p class="hint">Only apertures this lens can set at ${draft.focal}mm. Swipe the tile to step one stop.</p>` }));
  }
  function pickShutter() {
    sheet('Shutter', ...optGrid(shutterList(), draft.shutter, (v) => (v === 'X' ? 'X' : fmtShutterHtml(v)), (v) => set({ shutter: v }),
      { extra: `<p class="hint">AE is not written to EXIF. X is flash sync, ${body.shutter.flashSync}.</p>` }));
  }
  function pickEv() {
    const vals = []; for (let t = body.exposureCompensation.maxThirds; t >= body.exposureCompensation.minThirds; t--) vals.push(t);
    sheet('Exposure compensation', ...optGrid(vals, draft.evThirds, formatEv, (v) => set({ evThirds: v })));
  }
  function pickFocal() {
    const lens = findLens(gear, draft.lensId);
    if (lens.focal.min === lens.focal.max) return;
    const [html, bind] = optGrid(lens.focal.presets, draft.focal, (v) => `${v}<small>mm</small>`, (v) => setFocal(v), { cols: 3 });
    sheet(`Focal length · ${lens.short}`, `${html}
      <input class="range" type="range" min="${lens.focal.min}" max="${lens.focal.max}" step="1" value="${draft.focal}" id="fr">
      <div class="range-val" id="frv">${draft.focal}mm</div><button class="done" id="frd">Use this</button>`, (root) => {
      bind(root);
      const r = root.querySelector('#fr');
      r.oninput = () => root.querySelector('#frv').textContent = `${r.value}mm`;
      root.querySelector('#frd').onclick = () => { closeSheet(); setFocal(+r.value); };
    });
  }
  function setFocal(fl) { draft = withLens(gear, draft, draft.lensId, fl); keepDraft(); render(); }

  const lastFocal = pref('lastFocal', {});
  function setLens(id) {
    if (id === draft.lensId) return;
    lastFocal[draft.lensId] = draft.focal; setPref('lastFocal', lastFocal);
    draft = withLens(gear, draft, id, lastFocal[id]); keepDraft(); render();
  }
  function pickLens() {
    if (gear.lenses.length === 2) return setLens(gear.lenses.find((l) => l.id !== draft.lensId).id);
    sheet('Lens', ...optGrid(gear.lenses.map((l) => l.id), draft.lensId, (id) => esc(findLens(gear, id).name), setLens, { cols: 1 }));
  }
  function editNote() {
    const places = [...new Set(app.rolls.flatMap((r) => r.frames.map((f) => f.place)).filter(Boolean))].slice(-6).reverse();
    sheet(`Frame ${nextN(roll, startAt)}`, `
      <label class="field"><span>Place</span><input id="pl" maxlength="60" placeholder="Optional" value="${esc(draft.place ?? '')}"></label>
      ${places.length ? `<div class="chips">${places.map((p) => `<button class="chip" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
      <label class="field"><span>Note</span><textarea class="note" id="nt" maxlength="140" placeholder="Short note">${esc(draft.note ?? '')}</textarea></label>
      <p class="hint">The place stays for the next frames until you change it. The note is for this frame only.</p>
      <button class="done" id="ntd">Done</button>`, (root) => {
      root.querySelectorAll('.chip').forEach((c) => c.onclick = () => root.querySelector('#pl').value = c.dataset.p);
      root.querySelector('#ntd').onclick = () => {
        set({ note: root.querySelector('#nt').value.trim() || null, place: root.querySelector('#pl').value.trim() || null });
        closeSheet();
      };
    });
  }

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
  $('t-flash').onclick = () => set({ flash: !draft.flash });
  $('roll').onclick = () => app.go(`#/roll/${roll.id}`);
  $('night').onclick = () => app.toggleNight();

  const off = onGps(renderGps);
  const timer = setInterval(renderGps, 15000);
  const onResize = () => drawNumber(nextN(roll, startAt));
  addEventListener('resize', onResize);
  startGps();
  render();

  return () => { off(); clearInterval(timer); removeEventListener('resize', onResize); stopGps(); hideToast(); };
}
