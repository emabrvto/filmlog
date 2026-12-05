import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkRoll } from '../tools/check-roll.mjs';
import { findLens, apertureOptions, maxApertureAt, formatEv } from '../shared/gear.js';

const gear = JSON.parse(fs.readFileSync(new URL('../schema/gear.json', import.meta.url)));
const example = () => JSON.parse(fs.readFileSync(new URL('../schema/examples/2026-12-R03.json', import.meta.url)));

test('il rullo di esempio è valido', () => assert.deepEqual(checkRoll(example()), []));

test('Vario-Sonnar: apertura massima interpolata', () => {
  const vs = findLens(gear, 'vario-sonnar-35-70');
  assert.equal(maxApertureAt(vs, 35), 3.5);
  assert.equal(maxApertureAt(vs, 70), 5.6);
  assert.equal(apertureOptions(gear, vs, 50)[0], 4.3);
  assert.equal(apertureOptions(gear, vs, 70).at(-1), 22);
});

test('Planar: f/2-f/16, niente f/22', () => {
  const p = findLens(gear, 'planar-35-f2');
  const o = apertureOptions(gear, p, 35);
  assert.equal(o[0], 2); assert.equal(o.at(-1), 16);
});

test('combinazioni impossibili vengono rifiutate', () => {
  const r = example();
  r.frames[1].fNumber = 22;              // Planar non arriva a f/22
  r.frames[3].fNumber = 3.5;             // f/3.5 impossibile a 50mm
  r.frames[2].lens.id = 'noctilux';      // lente sconosciuta
  r.frames[4].gpsStatus = 'ok';          // gps null ma stato ok
  assert.equal(checkRoll(r).length, 4);
});

test('id del rullo e shutter controllati', () => {
  const r = example(); r.id = 'rullo3'; r.frames[1].shutter = '1/250s';
  const e = checkRoll(r).join('\n');
  assert.match(e, /struttura \/id/); assert.match(e, /\/frames\/1\/shutter/);
});

test('compensazione in terzi', () => assert.equal(formatEv(-4), '−1 1/3'));
