// Archivio sul telefono. I rulli stanno in IndexedDB (più capiente e più stabile di localStorage);
// le piccole preferenze (bozze, ultimo laboratorio, notte) in localStorage.
// Tutto passa da qui: per un'app nativa basterà sostituire questo file.

const DB = 'filmlog';
const STORE = 'rolls';
let dbp;

function db() {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

function tx(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  }));
}

export const allRolls = () => tx('readonly', (s) => s.getAll());
export const getRoll = (id) => tx('readonly', (s) => s.get(id));
export const putRoll = (roll) => tx('readwrite', (s) => { s.put(roll); });
export const deleteRoll = (id) => tx('readwrite', (s) => { s.delete(id); });

// Chiede a iOS di non cancellare i dati quando manca spazio. Non garantito: lo verifichiamo sull'iPhone.
export async function askPersistence() {
  try {
    if (!navigator.storage?.persist) return 'unsupported';
    if (await navigator.storage.persisted()) return 'persisted';
    return (await navigator.storage.persist()) ? 'persisted' : 'denied';
  } catch { return 'unsupported'; }
}

// ---------- preferenze ----------
const PREFS = 'filmlog.prefs.v1';
const prefs = (() => { try { return JSON.parse(localStorage.getItem(PREFS)) ?? {}; } catch { return {}; } })();
export function pref(key, fallback = null) { return prefs[key] ?? fallback; }
export function setPref(key, value) {
  if (value === null || value === undefined) delete prefs[key]; else prefs[key] = value;
  localStorage.setItem(PREFS, JSON.stringify(prefs));
}
