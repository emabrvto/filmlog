// GPS acceso solo sulla schermata di scatto: ogni frame prende l'ultima posizione buona.
// Non blocca mai il salvataggio.

import { isoLocal } from './util.js';
import { STALE_MS } from './roll.js';

let watchId = null, fix = null, error = null;
const listeners = new Set();

export function startGps() {
  if (watchId !== null || !('geolocation' in navigator)) { if (!('geolocation' in navigator)) error = 'unavailable'; return; }
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      fix = {
        lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6),
        alt: p.coords.altitude == null ? null : Math.round(p.coords.altitude),
        accuracy: Math.round(p.coords.accuracy), at: p.timestamp,
      };
      error = null; emit();
    },
    (e) => { error = e.code === 1 ? 'denied' : 'unavailable'; emit(); },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}

export function stopGps() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

export function currentGps() {
  if (!fix) return null;
  return { ...fix, fixAt: isoLocal(new Date(fix.at)), status: Date.now() - fix.at > STALE_MS ? 'stale' : 'ok' };
}

export function gpsState() { return { fix, error, gps: currentGps() }; }
export function onGps(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => fn()); }

// iOS sospende il GPS quando l'app va in background: lo riavviamo al ritorno.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (watchId !== null) { stopGps(); watchId = 'paused'; } }
  else if (watchId === 'paused') { watchId = null; startGps(); }
});
