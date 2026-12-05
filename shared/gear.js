// Regole dell'attrezzatura, lette da gear.json. Usate dal logger (e tradotte nel writer).
// Nessuna lente è scritta qui: tutto viene dai dati.

const EPS = 0.02; // tolleranza: 1/50 di stop

const stops = (f) => 2 * Math.log2(f); // f/1 = 0, f/1.4 = 1, f/2 = 2, ...
const fromStops = (s) => Math.pow(2, s / 2);

export function findLens(gear, id) {
  const lens = gear.lenses.find((l) => l.id === id);
  if (!lens) throw new Error(`Lente sconosciuta: ${id}`);
  return lens;
}

export function clampFocal(lens, focal) {
  return Math.min(lens.focal.max, Math.max(lens.focal.min, focal));
}

// Apertura massima alla focale data, interpolata in stop tra i punti noti.
export function maxApertureAt(lens, focal) {
  const pts = [...lens.maxAperture].sort((a, b) => a.focal - b.focal);
  const fl = clampFocal(lens, focal);
  if (pts.length === 1 || fl <= pts[0].focal) return pts[0].f;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (fl <= b.focal) {
      const t = (fl - a.focal) / (b.focal - a.focal);
      return fromStops(stops(a.f) + t * (stops(b.f) - stops(a.f)));
    }
  }
  return pts[pts.length - 1].f;
}

const round1 = (x) => Math.round(x * 10) / 10;

// Diaframmi selezionabili per lente e focale. Il primo è "tutta apertura".
export function apertureOptions(gear, lens, focal) {
  const scale = gear.apertureScales[lens.apertureStep] || gear.apertureScales.full;
  const wide = maxApertureAt(lens, focal);
  const wideStops = stops(wide);
  const opts = scale.filter((f) => f <= lens.minAperture + 1e-9 && stops(f) > wideStops + EPS);
  const wideRounded = round1(wide);
  // Se la tutta apertura coincide con un valore della scala, usa quello.
  const onScale = scale.find((f) => Math.abs(stops(f) - wideStops) <= EPS);
  return [onScale ?? wideRounded, ...opts];
}

// Riporta un diaframma a un valore valido per la nuova lente o focale (il più vicino in stop).
export function nearestAperture(gear, lens, focal, f) {
  const opts = apertureOptions(gear, lens, focal);
  return opts.reduce((best, o) => (Math.abs(stops(o) - stops(f)) < Math.abs(stops(best) - stops(f)) ? o : best), opts[0]);
}

export function isValidAperture(gear, lens, focal, f) {
  return apertureOptions(gear, lens, focal).some((o) => Math.abs(stops(o) - stops(f)) <= EPS);
}

export function formatEv(thirds) {
  if (thirds === 0) return "±0";
  const sign = thirds > 0 ? "+" : "−";
  const a = Math.abs(thirds), whole = Math.floor(a / 3), rest = a % 3;
  const frac = rest ? `${rest}/3` : "";
  return sign + (whole && frac ? `${whole} ${frac}` : whole ? `${whole}` : frac);
}
