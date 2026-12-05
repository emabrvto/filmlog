// FilmLog — avvio e navigazione tra le schermate (#/ lista, #/new, #/roll/<id>, #/shoot/<id>).

import { allRolls, putRoll, deleteRoll, pref, setPref } from './store.js';
import { isoLocal, closeSheet, hideToast, $ } from './util.js';
import { homeView, newRollView, rollView } from './rolls.js';
import { shootView } from './shoot.js';

const app = {
  gear: await (await fetch('gear.json')).json(),
  rolls: [],
  async save(roll, { touch = true } = {}) {
    if (touch) roll.updatedAt = isoLocal();
    await putRoll(roll);
    const i = app.rolls.findIndex((r) => r.id === roll.id);
    if (i >= 0) app.rolls[i] = roll; else app.rolls.push(roll);
  },
  async remove(id) { await deleteRoll(id); app.rolls = app.rolls.filter((r) => r.id !== id); },
  go(hash, { replace = false } = {}) {
    if (replace) history.replaceState(null, '', hash); else history.pushState(null, '', hash);
    route();
  },
  refresh() { route(); },
  toggleNight() {
    const on = document.documentElement.classList.toggle('night-mode');
    setPref('night', on || null);
  },
};

if (pref('night')) document.documentElement.classList.add('night-mode');

let cleanup = null;
function route() {
  cleanup?.(); cleanup = null;
  closeSheet(); hideToast();
  const [, view, id] = (location.hash || '#/').split('/');
  const roll = id && app.rolls.find((r) => r.id === decodeURIComponent(id));
  if (view === 'new') return newRollView(app);
  if (view === 'roll' && roll) return rollView(app, roll);
  if (view === 'shoot' && roll && roll.status === 'open') { cleanup = shootView(app, roll); return; }
  homeView(app);
}

addEventListener('popstate', route);
$('scrim').onclick = closeSheet;
$('sheet-close').onclick = closeSheet;

app.rolls = await allRolls();
// All'avvio, se c'è un solo rullo aperto, si va dritti alla schermata di scatto.
const open = app.rolls.filter((r) => r.status === 'open');
if ((location.hash || '#/') === '#/' && open.length === 1 && !sessionStorage.getItem('filmlog.started')) {
  history.replaceState(null, '', '#/');
  history.pushState(null, '', `#/shoot/${open[0].id}`);
}
sessionStorage.setItem('filmlog.started', '1');
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
