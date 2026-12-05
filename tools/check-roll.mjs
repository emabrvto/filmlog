// Controlla uno o più file rullo: struttura (roll.schema.json) e regole dell'attrezzatura (gear.json).
// Uso: node tools/check-roll.mjs <rullo.json> [...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { findLens, isValidAperture, apertureOptions } from '../shared/gear.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'schema/roll.schema.json')));
const gear = JSON.parse(fs.readFileSync(path.join(root, 'schema/gear.json')));
const validate = new Ajv2020({ allErrors: true }).compile(schema);

export function checkRoll(roll) {
  const errors = [];
  if (!validate(roll)) for (const e of validate.errors) errors.push(`struttura ${e.instancePath || '/'}: ${e.message}`);
  const seen = new Set();
  for (const f of roll.frames ?? []) {
    const where = `frame ${f.n}`;
    if (seen.has(f.n)) errors.push(`${where}: numero ripetuto`);
    seen.add(f.n);
    let lens;
    try { lens = findLens(gear, f.lens?.id); } catch (e) { errors.push(`${where}: ${e.message}`); continue; }
    if (f.focal < lens.focal.min || f.focal > lens.focal.max) errors.push(`${where}: focale ${f.focal} fuori dal range di ${lens.name}`);
    else if (!isValidAperture(gear, lens, f.focal, f.fNumber))
      errors.push(`${where}: f/${f.fNumber} impossibile con ${lens.name} a ${f.focal}mm (valori: ${apertureOptions(gear, lens, f.focal).join(', ')})`);
    if ((f.gps === null) !== (f.gpsStatus === 'missing')) errors.push(`${where}: gps e gpsStatus non coerenti`);
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0;
  for (const file of process.argv.slice(2)) {
    const errs = checkRoll(JSON.parse(fs.readFileSync(file)));
    console.log(errs.length ? `✗ ${file}\n  ${errs.join('\n  ')}` : `✓ ${file}`);
    bad += errs.length ? 1 : 0;
  }
  process.exit(bad ? 1 : 0);
}
