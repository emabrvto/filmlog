import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkCatalog, loadCatalog } from '../tools/check-catalog.mjs';
import { apertureOptions } from '../shared/gear.js';

const gear = JSON.parse(fs.readFileSync(new URL('../schema/gear.json', import.meta.url)));

test('il catalogo è valido', () => {
  const { files, mounts } = loadCatalog();
  assert.deepEqual(checkCatalog(files, mounts), []);
});

test('errori del catalogo vengono trovati', () => {
  const { files, mounts } = loadCatalog();
  const f = structuredClone(files.find((x) => x.data.system === 'contax-g'));
  f.data.lenses[0].status = 'verified'; f.data.lenses[0].sources = ['g1-faq']; // solo fonte secondaria
  f.data.lenses[1].mount = 'leica-m';                                           // innesto non dichiarato
  f.data.lenses.push(structuredClone(f.data.lenses[2]));                       // id duplicato
  assert.equal(checkCatalog([f], mounts).length, 3);
});

test('Hologon: diaframma fisso f/8', () => {
  const { files } = loadCatalog();
  const h = files[0].data.lenses.find((l) => l.id === 'contax-g-hologon-16-f8');
  assert.deepEqual(apertureOptions(gear, h, 16), [8]);
});
