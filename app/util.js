// Piccole utilità condivise: date, formati, pannelli dal basso, avvisi.

export const $ = (id) => document.getElementById(id);

export function isoLocal(d = new Date()) {
  const pad = (x) => String(Math.floor(Math.abs(x))).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? '+' : '-'}${pad(off / 60)}:${pad(off % 60)}`;
}

export function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

export function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
export const hhmm = (iso) => iso?.slice(11, 16) ?? '';

export function fmtShutter(s) {
  if (s == null) return '—';
  return s === 'AE' ? 'AE' : s === 'X' ? 'X 1/200' : s === 'B' ? 'B' : s.includes('/') ? s : `${s}″`;
}
export function fmtShutterHtml(s) {
  if (s === 'AE' || s === 'B') return s;
  if (s === 'X') return `X<small> 1/200</small>`;
  return s.includes('/') ? `<small>1/</small>${s.split('/')[1]}` : `${s}<small>″</small>`;
}

export function devLabel(dev) {
  if (!dev || dev.mode === 'normal') return 'Normal';
  return `${dev.mode === 'push' ? 'Push' : 'Pull'} ${dev.mode === 'push' ? '+' : '−'}${dev.stops}`;
}

// "Planar T* 35mm f/2" → ["Planar T*", "35mm F2"], come sulle scatole. Zoom: solo l'escursione.
export function splitLensName(name) {
  const i = name.search(/\d/);
  if (i < 0) return [name, ''];
  const spec = name.slice(i).replace(/ f\//, ' F').replace('-', '–');
  return [name.slice(0, i).trim(), /–/.test(spec) ? spec.replace(/ F.*/, '') : spec];
}

// ---------- pannello dal basso ----------
export function sheet(title, html, bind) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet').hidden = false; $('scrim').hidden = false;
  $('sheet-body').scrollTop = 0;
  bind?.($('sheet-body'));
}
export function closeSheet() { $('sheet').hidden = true; $('scrim').hidden = true; $('sheet-body').innerHTML = ''; }

export function optGrid(values, current, label, onPick, { cols = 4, extra = '', close = true } = {}) {
  const html = `<div class="grid cols-${cols}">${values.map((v, i) => `<button class="opt ${v === current ? 'sel' : ''}" data-i="${i}">${label(v)}</button>`).join('')}</div>${extra}`;
  const bind = (root) => root.querySelectorAll('.opt[data-i]').forEach((b) => b.onclick = () => { if (close) closeSheet(); onPick(values[+b.dataset.i]); });
  return [html, bind];
}

// Conferma senza dialoghi di sistema: il primo tap arma, il secondo conferma.
export function armed(button, label, action) {
  let t = 0;
  const orig = button.textContent;
  button.onclick = () => {
    if (Date.now() - t < 2500) { action(); return; }
    t = Date.now();
    button.textContent = label;
    button.classList.add('armed');
    setTimeout(() => { button.textContent = orig; button.classList.remove('armed'); }, 2500);
  };
}

// ---------- avviso in basso ----------
let toastTimer;
export function toast(text, { undo = null, ms = 4000 } = {}) {
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !undo;
  $('toast-undo').onclick = () => { hideToast(); undo?.(); };
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms);
}
export function hideToast() { $('toast').hidden = true; }

// ---------- condivisione file (share sheet di iOS) ----------
export async function shareFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  // Ripiego: download (su iPhone apre l'anteprima, da lì "Salva su File").
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
