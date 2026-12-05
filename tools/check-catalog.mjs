// Controlla il catalogo attrezzatura: struttura (catalog.schema.json) e coerenza tra file.
// Uso: node tools/check-catalog.mjs   (controlla tutti i file in catalog/systems)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { apertureOptions } from '../shared/gear.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p)));
const gear = read('schema/gear.json');
const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(read('schema/catalog.schema.json'));

export function checkCatalog(files, mounts) {
  const errors = [];
  const mountIds = new Set(mounts.mounts.map((m) => m.id));
  const ids = new Map();
  const allBodies = new Set(files.flatMap(({ data }) => (data.bodies || []).map((b) => b.id)));
  for (const { name, data } of files) {
    const err = (m) => errors.push(`${name}: ${m}`);
    if (!validate(data)) for (const e of validate.errors) err(`struttura ${e.instancePath || '/'} ${e.message}`);
    if (!mountIds.has(data.system)) err(`sistema ${data.system} non in mounts.json`);
    const lenses = [...(data.lenses || []), ...(data.bodies || []).filter((b) => b.fixedLens).map((b) => b.fixedLens)];
    for (const item of [...(data.bodies || []), ...lenses]) {
      if (ids.has(item.id)) err(`id duplicato ${item.id} (anche in ${ids.get(item.id)})`);
      ids.set(item.id, name);
      for (const s of item.sources || []) if (!data.sources?.[s]) err(`${item.id}: fonte ${s} non definita`);
      if (item.status === 'verified' && !(item.sources || []).some((s) => ['manufacturer', 'manual'].includes(data.sources?.[s]?.kind)))
        err(`${item.id}: "verified" richiede una fonte primaria (manufacturer o manual)`);
      if (item.status === 'conflict' && !item.statusNote) err(`${item.id}: "conflict" richiede statusNote`);
    }
    for (const b of data.bodies || []) {
      if (b.mount !== 'fixed' && !mountIds.has(b.mount)) err(`${b.id}: innesto ${b.mount} sconosciuto`);
      if ((b.mount === 'fixed') !== Boolean(b.fixedLens)) err(`${b.id}: mount "fixed" e fixedLens vanno insieme`);
    }
    for (const l of lenses) {
      if (l.mount !== 'fixed' && !mountIds.has(l.mount)) err(`${l.id}: innesto ${l.mount} sconosciuto`);
      if (l.focal.min > l.focal.max || l.focal.presets.some((p) => p < l.focal.min || p > l.focal.max)) err(`${l.id}: focali incoerenti`);
      for (const n of l.bodyNotes || []) if (!allBodies.has(n.body)) err(`${l.id}: nota per corpo sconosciuto ${n.body}`);
      try {
        for (const f of l.focal.presets) if (!apertureOptions(gear, l, f).length) err(`${l.id}: nessun diaframma a ${f}mm`);
      } catch (e) { err(`${l.id}: ${e.message}`); }
    }
  }
  return errors;
}

export function loadCatalog() {
  const dir = path.join(root, 'catalog/systems');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ name: `catalog/systems/${f}`, data: read(`catalog/systems/${f}`) }));
  return { files, mounts: read('catalog/mounts.json') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { files, mounts } = loadCatalog();
  const errors = checkCatalog(files, mounts);
  const count = (k) => files.reduce((n, f) => n + (f.data[k] || []).length, 0);
  const byStatus = {};
  for (const { data } of files) for (const x of [...data.bodies, ...data.lenses]) byStatus[x.status] = (byStatus[x.status] || 0) + 1;
  console.log(`${files.length} sistemi, ${count('bodies')} corpi, ${count('lenses')} lenti. Stato: ${JSON.stringify(byStatus)}`);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Catalogo valido.');
}
