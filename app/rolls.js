// Lista dei rulli, nuovo rullo, scheda del rullo con frame passati, export e backup.

import { findLens, apertureOptions, formatEv } from './gear.js';
import { newRollId, makeRoll, suggestDevelopment, recentFilms, lastEiFor, recentLabs, makeBackup, mergeBackup, nextN, withLens } from './roll.js';
import { pref, setPref, askPersistence } from './store.js';
import { $, esc, isoLocal, ago, shortDate, hhmm, fmtShutter, fmtShutterHtml, devLabel, sheet, closeSheet, optGrid, armed, toast, shareFile } from './util.js';

const outline = (txt, cls = '') => `<svg class="mini-num ${cls}" viewBox="0 0 120 64" aria-hidden="true">${['l1', 'l2', 'l3', 'l4'].map((c) => `<text class="${c}" x="118" y="60" text-anchor="end">${esc(txt)}</text>`).join('')}</svg>`;

// ---------- lista ----------
export function homeView(app) {
  const open = app.rolls.filter((r) => r.status === 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const closed = app.rolls.filter((r) => r.status === 'closed').sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''));
  const lastBackup = pref('lastBackup');
  const exported = pref('exported', {});

  $('view').innerHTML = `
  <div class="page">
    <header class="page-head">
      <span class="brand">FilmLog</span>
      <button class="night" id="night" type="button" aria-label="Night mode">☾</button>
    </header>

    <h2 class="label">Loaded <span>${open.length}</span></h2>
    <div class="cards">
      ${open.map((r) => card(r)).join('') || '<p class="empty">No roll in the camera.</p>'}
    </div>
    <button class="new" id="new" type="button"><span>New roll</span><span class="plus">+</span></button>

    ${closed.length ? `<h2 class="label">Finished <span>${closed.length}</span></h2>
    <ul class="list">${closed.map((r) => `
      <li><button type="button" data-roll="${esc(r.id)}">
        <span class="l-id">${esc(r.id)}</span>
        <span class="l-film">${esc(r.film.name)} <em>EI ${r.ei}</em></span>
        <span class="l-meta">${r.frames.filter((f) => f.status === 'ok').length} fr · ${shortDate(r.finishedAt)}${exported[r.id] ? '' : ' · <b>not exported</b>'}</span>
      </button></li>`).join('')}</ul>` : ''}

    <footer class="foot">
      <button type="button" id="backup">Back up all rolls</button>
      <button type="button" id="restore">Restore</button>
      <p>${lastBackup ? `Last backup ${ago(Date.parse(lastBackup))}.` : 'Never backed up.'} Data lives only on this phone.</p>
      <input type="file" id="restore-file" accept="application/json,.json" hidden>
    </footer>
  </div>`;

  function card(r) {
    const shot = r.frames.length ? nextN(r) - 1 : 0;
    const last = r.frames.at(-1);
    return `<div class="card">
      <button class="card-main" type="button" data-shoot="${esc(r.id)}">
        <span class="c-id">${esc(r.id)}</span>
        <span class="c-film">${esc(r.film.name)}</span>
        <span class="c-meta">EI ${r.ei} · ${devLabel(r.development)}${last ? ` · last ${ago(Date.parse(last.takenAt))}` : ''}</span>
        ${outline(String(shot))}
        <span class="c-of">of ${r.film.exposures ?? 36}</span>
      </button>
      <button class="card-side" type="button" data-roll="${esc(r.id)}">Frames</button>
    </div>`;
  }

  document.querySelectorAll('[data-shoot]').forEach((b) => b.onclick = () => app.go(`#/shoot/${b.dataset.shoot}`));
  document.querySelectorAll('[data-roll]').forEach((b) => b.onclick = () => app.go(`#/roll/${b.dataset.roll}`));
  $('new').onclick = () => app.go('#/new');
  $('night').onclick = () => app.toggleNight();
  $('backup').onclick = () => backupAll(app);
  $('restore').onclick = () => $('restore-file').click();
  $('restore-file').onchange = (e) => restore(app, e.target.files[0]);
}

async function backupAll(app) {
  const now = isoLocal();
  const res = await shareFile(`filmlog-backup-${now.slice(0, 10)}.json`, JSON.stringify(makeBackup(app.rolls, now), null, 2));
  if (res !== 'cancelled') { setPref('lastBackup', new Date().toISOString()); toast(`${app.rolls.length} rolls in the backup`); app.refresh(); }
}

async function restore(app, file) {
  if (!file) return;
  try {
    const changed = mergeBackup(app.rolls, JSON.parse(await file.text()));
    for (const r of changed) await app.save(r, { touch: false });
    toast(changed.length ? `${changed.length} rolls restored` : 'Nothing new in this file');
    app.refresh();
  } catch (e) { toast(`Can't read this file: ${e.message}`, { ms: 6000 }); }
}

// ---------- nuovo rullo ----------
export function newRollView(app) {
  const { gear } = app;
  const films = recentFilms(gear, app.rolls);
  const labs = recentLabs(app.rolls);
  const f0 = films[0];
  const st = {
    film: f0, iso: f0.iso, ei: lastEiFor(app.rolls, f0.name) ?? f0.iso, exposures: f0.exposures ?? 36,
    lab: labs[0] ?? null, startAt: 1, dev: null, body: gear.bodies[0],
  };

  function render() {
    const dev = st.dev ?? suggestDevelopment(st.iso, st.ei);
    const eis = [...new Set([st.iso / 4, st.iso / 2, st.iso, st.iso * 2, st.iso * 4].map(Math.round).filter((x) => x >= 6))];
    $('view').innerHTML = `
    <div class="page">
      <header class="page-head"><button class="back" id="back" type="button">← Rolls</button><span class="brand">New roll</span></header>

      <h2 class="label">Film</h2>
      <div class="chips wrap">${films.slice(0, 8).map((f, i) => `<button class="chip ${f.name === st.film.name ? 'sel' : ''}" data-f="${i}">${esc(f.name)}</button>`).join('')}
        <button class="chip ghost" id="other">Other…</button></div>

      <div class="row2">
        <div><h2 class="label">ISO</h2><div class="big-val">${st.iso}</div></div>
        <div><h2 class="label">Exposures</h2><div class="seg">${[36, 24, 12].map((x) => `<button class="${x === st.exposures ? 'sel' : ''}" data-x="${x}">${x}</button>`).join('')}</div></div>
      </div>

      <h2 class="label">Rated at (EI)</h2>
      <div class="seg wide">${eis.map((e) => `<button class="${e === st.ei ? 'sel' : ''}" data-ei="${e}">${e}</button>`).join('')}</div>

      <h2 class="label">Development</h2>
      <div class="seg wide">${['normal', 'push', 'pull'].map((m) => `<button class="${m === dev.mode ? 'sel' : ''}" data-dev="${m}">${m === 'normal' ? 'Normal' : m === 'push' ? `Push${dev.mode === 'push' ? ` +${dev.stops}` : ''}` : `Pull${dev.mode === 'pull' ? ` −${dev.stops}` : ''}`}</button>`).join('')}</div>

      <h2 class="label">Lab</h2>
      <div class="chips wrap">${labs.map((l) => `<button class="chip ${l === st.lab ? 'sel' : ''}" data-lab="${esc(l)}">${esc(l)}</button>`).join('')}
        <button class="chip ghost" id="lab-other">${st.lab && !labs.includes(st.lab) ? esc(st.lab) : labs.length ? 'Other…' : 'Add lab…'}</button></div>

      <h2 class="label">First frame</h2>
      <div class="seg">${[0, 1].map((x) => `<button class="${x === st.startAt ? 'sel' : ''}" data-start="${x}">${x}</button>`).join('')}</div>

      <button class="shot load" id="load" type="button"><span class="shot-label">Load</span><span class="shot-next">${esc(newRollId(app.rolls, new Date()))}</span></button>
    </div>`;

    $('back').onclick = () => app.go('#/');
    document.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => {
      const f = films[+b.dataset.f];
      Object.assign(st, { film: f, iso: f.iso, ei: lastEiFor(app.rolls, f.name) ?? f.iso, exposures: f.exposures ?? st.exposures, dev: null });
      render();
    });
    document.querySelectorAll('[data-x]').forEach((b) => b.onclick = () => { st.exposures = +b.dataset.x; render(); });
    document.querySelectorAll('[data-ei]').forEach((b) => b.onclick = () => { st.ei = +b.dataset.ei; st.dev = null; render(); });
    document.querySelectorAll('[data-dev]').forEach((b) => b.onclick = () => pickDev(b.dataset.dev));
    document.querySelectorAll('[data-lab]').forEach((b) => b.onclick = () => { st.lab = st.lab === b.dataset.lab ? null : b.dataset.lab; render(); });
    document.querySelectorAll('[data-start]').forEach((b) => b.onclick = () => { st.startAt = +b.dataset.start; render(); });
    $('other').onclick = otherFilm;
    $('lab-other').onclick = () => textSheet('Lab', st.lab && !labs.includes(st.lab) ? st.lab : '', 'Lab name, or "home"', (v) => { st.lab = v || null; render(); });
    $('load').onclick = load;
  }

  function pickDev(mode) {
    if (mode === 'normal') { st.dev = { mode, stops: 0 }; return render(); }
    sheet(mode === 'push' ? 'Push by' : 'Pull by', ...optGrid([0.5, 1, 1.5, 2, 3], null, (v) => `${mode === 'push' ? '+' : '−'}${v}`, (v) => { st.dev = { mode, stops: v }; render(); }, { cols: 3 }));
  }

  function otherFilm() {
    sheet('Other film', `
      <label class="field"><span>Name</span><input id="fn" maxlength="40" placeholder="e.g. Kodak Ektar 100"></label>
      <label class="field"><span>ISO</span><input id="fi" inputmode="numeric" pattern="[0-9]*" maxlength="5" placeholder="100"></label>
      <button class="done" id="fd">Use this film</button>`, (root) => {
      root.querySelector('#fn').focus();
      root.querySelector('#fd').onclick = () => {
        const name = root.querySelector('#fn').value.trim(); const iso = parseInt(root.querySelector('#fi').value, 10);
        if (!name || !(iso > 0)) return toast('Name and ISO are needed');
        const f = { name, iso };
        films.unshift(f); Object.assign(st, { film: f, iso, ei: iso, dev: null });
        closeSheet(); render();
      };
    });
  }

  async function load() {
    const now = isoLocal();
    const roll = makeRoll({
      id: newRollId(app.rolls, new Date()), body: st.body,
      film: { name: st.film.name, iso: st.iso, process: st.film.process, exposures: st.exposures },
      ei: st.ei, development: st.dev ?? suggestDevelopment(st.iso, st.ei), lab: st.lab, now,
    });
    if (st.startAt !== 1) { const s = pref('startAt', {}); s[roll.id] = st.startAt; setPref('startAt', s); }
    await app.save(roll);
    askPersistence().then((r) => setPref('persistence', r));
    app.go(`#/shoot/${roll.id}`, { replace: true });
  }

  render();
}

function textSheet(title, value, placeholder, done) {
  sheet(title, `<label class="field"><input id="tx" maxlength="60" placeholder="${esc(placeholder)}" value="${esc(value)}"></label><button class="done" id="txd">Done</button>`, (root) => {
    const i = root.querySelector('#tx'); i.focus();
    root.querySelector('#txd').onclick = () => { closeSheet(); done(i.value.trim()); };
  });
}

// ---------- scheda del rullo ----------
export function rollView(app, roll) {
  const { gear } = app;
  const exp = roll.film.exposures ?? 36;
  const ok = roll.frames.filter((f) => f.status === 'ok').length;
  const noGps = roll.frames.filter((f) => f.status === 'ok' && f.gpsStatus === 'missing').length;

  $('view').innerHTML = `
  <div class="page">
    <header class="page-head"><button class="back" id="back" type="button">← Rolls</button><span class="brand">${esc(roll.id)}</span></header>

    <section class="roll-sum">
      <button class="rs-film" id="edit-roll" type="button">
        <span class="c-film">${esc(roll.film.name)}</span>
        <span class="c-meta">ISO ${roll.film.iso} · EI ${roll.ei} · ${devLabel(roll.development)}${roll.lab ? ` · ${esc(roll.lab)}` : ''}</span>
        <span class="c-meta">Loaded ${shortDate(roll.loadedAt)}${roll.finishedAt ? ` · finished ${shortDate(roll.finishedAt)}` : ''}${roll.notes ? ` · ${esc(roll.notes)}` : ''}</span>
        <span class="swap">Edit</span>
      </button>
      <div class="rs-count">${outline(String(ok))}<span class="c-of">frames of ${exp}${noGps ? ` · ${noGps} without GPS` : ''}</span></div>
    </section>

    <ol class="frames">${[...roll.frames].reverse().map((f, ri) => {
      const i = roll.frames.length - 1 - ri;
      return `<li><button type="button" data-i="${i}" class="fr ${f.status}">
        <span class="f-n">${f.n}</span>
        ${f.status === 'ok'
          ? `<span class="f-set">${f.focal}mm&ensp;f/${f.fNumber}&ensp;${fmtShutter(f.shutter)}${f.evThirds ? `&ensp;${formatEv(f.evThirds)}` : ''}${f.flash ? '&ensp;<em class="fl">flash</em>' : ''}</span>`
          : `<span class="f-set">${f.status}</span>`}
        <span class="f-time">${hhmm(f.takenAt)}<i class="dot ${f.gpsStatus}"></i></span>
        ${f.place || f.note ? `<span class="f-note">${esc([f.place, f.note].filter(Boolean).join(' · '))}</span>` : ''}
      </button></li>`;
    }).join('') || '<li class="empty">No frames yet.</li>'}</ol>

    <div class="actions">
      ${roll.status === 'open' ? '<button class="shot" id="cont" type="button"><span class="shot-label">Shoot</span><span class="shot-next">→ ' + nextN(roll, pref('startAt', {})[roll.id] ?? 1) + '</span></button>' : ''}
      <button class="done" id="export" type="button">Export roll (JSON)</button>
      ${roll.status === 'open' ? '<button class="done" id="close" type="button">Finish roll</button>' : '<button class="done" id="reopen" type="button">Reopen roll</button>'}
      <button class="danger" id="delete" type="button">Delete roll</button>
    </div>
  </div>`;

  $('back').onclick = () => app.go('#/');
  $('cont') && ($('cont').onclick = () => app.go(`#/shoot/${roll.id}`));
  $('export').onclick = () => exportRoll(app, roll);
  $('close') && ($('close').onclick = () => finishRoll(app, roll));
  $('reopen') && ($('reopen').onclick = async () => { roll.status = 'open'; roll.finishedAt = null; await app.save(roll); app.refresh(); });
  armed($('delete'), 'Tap again to delete', async () => { await app.remove(roll.id); toast(`${roll.id} deleted`); app.go('#/', { replace: true }); });
  $('edit-roll').onclick = () => editRoll(app, roll);
  document.querySelectorAll('.fr[data-i]').forEach((b) => b.onclick = () => editFrame(app, roll, +b.dataset.i));
}

async function exportRoll(app, roll) {
  const res = await shareFile(`${roll.id}.json`, JSON.stringify(roll, null, 2));
  if (res !== 'cancelled') { setExported(roll.id); toast(res === 'shared' ? 'Roll exported' : 'Roll saved'); }
}
function setExported(id) { const e = pref('exported', {}); e[id] = new Date().toISOString(); setPref('exported', e); }

async function finishRoll(app, roll) {
  roll.status = 'closed'; roll.finishedAt = isoLocal();
  await app.save(roll);
  sheet(`${roll.id} finished`, `
    <p class="lead">${roll.frames.filter((f) => f.status === 'ok').length} frames. Export it now: the data lives only on this phone until you do.</p>
    <button class="shot" id="ex" type="button"><span class="shot-label">Export</span><span class="shot-next">${esc(roll.id)}.json</span></button>
    <button class="done" id="later" type="button">Later</button>`, (root) => {
    root.querySelector('#ex').onclick = async () => { closeSheet(); await exportRoll(app, roll); app.refresh(); };
    root.querySelector('#later').onclick = () => { closeSheet(); app.refresh(); };
  });
}

function editRoll(app, roll) {
  const labs = recentLabs(app.rolls);
  const st = { ei: roll.ei, dev: { ...roll.development }, lab: roll.lab, notes: roll.notes ?? '' };
  function render() {
    sheet(`${roll.id} · ${roll.film.name}`, `
      <h2 class="label">EI</h2>
      <div class="seg wide">${[roll.film.iso / 2, roll.film.iso, roll.film.iso * 2, roll.film.iso * 4].map(Math.round).map((e) => `<button class="${e === st.ei ? 'sel' : ''}" data-ei="${e}">${e}</button>`).join('')}</div>
      <h2 class="label">Development</h2>
      <div class="seg wide">${[['normal', 0], ['push', 1], ['push', 2], ['pull', 1]].map(([m, s]) => `<button class="${m === st.dev.mode && (m === 'normal' || s === st.dev.stops) ? 'sel' : ''}" data-m="${m}" data-s="${s}">${m === 'normal' ? 'Normal' : `${m === 'push' ? '+' : '−'}${s}`}</button>`).join('')}</div>
      <label class="field"><span>Lab</span><input id="lab" maxlength="60" value="${esc(st.lab ?? '')}" list="labs" placeholder="Lab, or home"></label>
      <datalist id="labs">${labs.map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      <label class="field"><span>Notes</span><textarea class="note" id="nts" maxlength="300">${esc(st.notes)}</textarea></label>
      <button class="done" id="sv">Save</button>`, (root) => {
      const keep = () => { st.lab = root.querySelector('#lab').value; st.notes = root.querySelector('#nts').value; };
      root.querySelectorAll('[data-ei]').forEach((b) => b.onclick = () => { keep(); st.ei = +b.dataset.ei; st.dev = suggestDevelopment(roll.film.iso, st.ei); render(); });
      root.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { keep(); st.dev = { mode: b.dataset.m, stops: b.dataset.m === 'normal' ? 0 : +b.dataset.s }; render(); });
      root.querySelector('#sv').onclick = async () => {
        keep();
        Object.assign(roll, { ei: st.ei, development: st.dev, lab: st.lab.trim() || null, notes: st.notes.trim() || null });
        closeSheet(); await app.save(roll); app.refresh();
      };
    });
  }
  render();
}

// ---------- correzione di un frame passato ----------
function editFrame(app, roll, i) {
  const { gear } = app;
  const f = roll.frames[i];
  let d = { lensId: f.lens.id, focal: f.focal, fNumber: f.fNumber, shutter: f.shutter, evThirds: f.evThirds, flash: f.flash, status: f.status, place: f.place ?? '', note: f.note ?? '' };
  const body = gear.bodies.find((b) => b.id === roll.camera.bodyId) ?? gear.bodies[0];
  const isLast = i === roll.frames.length - 1;

  function render() {
    const lens = findLens(gear, d.lensId);
    const aps = apertureOptions(gear, lens, d.focal);
    const shutters = ['AE', ...[...body.shutter.manual].reverse(), 'X', 'B'];
    const evs = []; for (let t = body.exposureCompensation.maxThirds; t >= body.exposureCompensation.minThirds; t--) evs.push(t);
    sheet(`Frame ${f.n} · ${hhmm(f.takenAt)}${f.gpsStatus === 'missing' ? ' · no GPS' : ''}`, `
      <div class="seg wide">${['ok', 'blank', 'burned'].map((s) => `<button class="${s === d.status ? 'sel' : ''}" data-st="${s}">${s === 'ok' ? 'OK' : s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      <h2 class="label">Lens</h2>
      <div class="seg wide">${gear.lenses.map((l) => `<button class="${l.id === d.lensId ? 'sel' : ''}" data-lens="${l.id}">${esc(l.short)}</button>`).join('')}</div>
      ${lens.focal.min !== lens.focal.max ? `<h2 class="label">Focal</h2><div class="seg wide">${lens.focal.presets.map((x) => `<button class="${x === d.focal ? 'sel' : ''}" data-fl="${x}">${x}</button>`).join('')}${lens.focal.presets.includes(d.focal) ? '' : `<button class="sel">${d.focal}</button>`}</div>` : ''}
      <h2 class="label">Aperture</h2>
      <div class="scroller">${aps.map((v) => `<button class="opt sm ${v === d.fNumber ? 'sel' : ''}" data-ap="${v}"><small>f/</small>${v}</button>`).join('')}</div>
      <h2 class="label">Shutter</h2>
      <div class="scroller">${shutters.map((v) => `<button class="opt sm ${v === d.shutter ? 'sel' : ''}" data-sh="${v}">${v === 'X' ? 'X' : fmtShutterHtml(v)}</button>`).join('')}</div>
      <h2 class="label">Comp · Flash</h2>
      <div class="scroller">${evs.map((v) => `<button class="opt sm ${v === d.evThirds ? 'sel' : ''}" data-ev="${v}">${formatEv(v)}</button>`).join('')}</div>
      <div class="seg wide">${[false, true].map((v) => `<button class="${v === d.flash ? 'sel' : ''}" data-fla="${v}">Flash ${v ? 'on' : 'off'}</button>`).join('')}</div>
      <label class="field"><span>Place</span><input id="pl" maxlength="60" value="${esc(d.place)}"></label>
      <label class="field"><span>Note</span><textarea class="note" id="nt" maxlength="140">${esc(d.note)}</textarea></label>
      <button class="done" id="sv">Save frame ${f.n}</button>
      ${isLast ? '<button class="danger" id="del">Delete frame</button>' : ''}`, (root) => {
      const keep = () => { d.place = root.querySelector('#pl').value; d.note = root.querySelector('#nt').value; };
      const on = (sel, fn) => root.querySelectorAll(sel).forEach((b) => b.onclick = () => { keep(); fn(b.dataset); render(); });
      on('[data-st]', (ds) => d.status = ds.st);
      on('[data-lens]', (ds) => { d = { ...d, ...withLens(gear, d, ds.lens) }; });
      on('[data-fl]', (ds) => { d = { ...d, ...withLens(gear, d, d.lensId, +ds.fl) }; });
      on('[data-ap]', (ds) => d.fNumber = +ds.ap);
      on('[data-sh]', (ds) => d.shutter = ds.sh);
      on('[data-ev]', (ds) => d.evThirds = +ds.ev);
      on('[data-fla]', (ds) => d.flash = ds.fla === 'true');
      root.querySelector('#sv').onclick = async () => {
        keep();
        const lensNow = findLens(gear, d.lensId);
        Object.assign(f, {
          status: d.status, lens: { id: lensNow.id, model: lensNow.exifLensModel }, focal: d.focal, fNumber: d.fNumber, shutter: d.shutter,
          evThirds: d.evThirds, flash: d.flash, place: d.place.trim() || null, note: d.note.trim() || null, editedAt: isoLocal(),
        });
        closeSheet(); await app.save(roll); toast(`Frame ${f.n} corrected`); app.refresh();
      };
      if (isLast) armed(root.querySelector('#del'), 'Tap again to delete', async () => { roll.frames.pop(); closeSheet(); await app.save(roll); toast(`Frame ${f.n} deleted`); app.refresh(); });
    });
    const sel = document.querySelectorAll('#sheet-body .scroller .sel');
    sel.forEach((s) => s.scrollIntoView({ inline: 'center', block: 'nearest' }));
  }
  render();
}
