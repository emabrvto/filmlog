import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newRollId, suggestDevelopment, makeRoll, makeFrame, nextN, inheritDraft, mergeBackup, makeBackup, withLens } from '../shared/roll.js';
import { checkRoll } from '../tools/check-roll.mjs';

const gear = JSON.parse(fs.readFileSync(new URL('../schema/gear.json', import.meta.url)));
const now = '2026-12-05T10:00:00+01:00';

test('id leggibile, progressivo nel mese', () => {
  const d = new Date(2026, 11, 5);
  assert.equal(newRollId([], d), '2026-12-R01');
  assert.equal(newRollId([{ id: '2026-12-R01' }, { id: '2026-12-R07' }, { id: '2026-11-R09' }], d), '2026-12-R08');
});

test('sviluppo suggerito da EI', () => {
  assert.deepEqual(suggestDevelopment(400, 400), { mode: 'normal', stops: 0 });
  assert.deepEqual(suggestDevelopment(400, 1600), { mode: 'push', stops: 2 });
  assert.deepEqual(suggestDevelopment(400, 200), { mode: 'pull', stops: 1 });
});

test('un rullo creato dal logger è valido per lo schema', () => {
  const roll = makeRoll({ id: '2026-12-R01', body: gear.bodies[0], film: { name: 'Kodak Portra 400', iso: 400, process: 'C-41', exposures: 36 }, ei: 800, development: suggestDevelopment(400, 800), now });
  let draft = inheritDraft(gear, roll, []);
  roll.frames.push(makeFrame(gear, { n: nextN(roll, 0), draft, takenAt: now, gps: null, status: 'burned' }));
  draft = withLens(gear, draft, 'vario-sonnar-35-70', 50);
  roll.frames.push(makeFrame(gear, { n: nextN(roll), draft, takenAt: now, gps: { lat: 45.1, lon: 9.2, alt: null, accuracy: 10, fixAt: now, status: 'stale' } }));
  assert.deepEqual(checkRoll(roll), []);
  assert.deepEqual(roll.frames.map((f) => f.n), [0, 1]);
  assert.equal(roll.frames[1].fNumber, 8);
});

test('cambiare lente corregge il diaframma impossibile', () => {
  const d = withLens(gear, { lensId: 'planar-35-f2', focal: 35, fNumber: 2 }, 'vario-sonnar-35-70', 70);
  assert.equal(d.fNumber, 5.6);
});

test('un rullo vuoto eredita dall\'ultimo scatto di qualsiasi rullo', () => {
  const old = JSON.parse(fs.readFileSync(new URL('../schema/examples/2026-12-R03.json', import.meta.url)));
  const empty = { frames: [] };
  assert.equal(inheritDraft(gear, empty, [old]).lensId, 'vario-sonnar-35-70');
  assert.equal(inheritDraft(gear, empty, []).shutter, 'AE');
});

test('ripristino: tiene la versione più recente, rifiuta file estranei', () => {
  const a = { schema: 'filmlog.roll', schemaVersion: 1, id: 'X', updatedAt: '2026-12-01T00:00:00Z' };
  const b = { ...a, updatedAt: '2026-12-02T00:00:00Z' };
  assert.equal(mergeBackup([a], makeBackup([b], now)).length, 1);
  assert.equal(mergeBackup([b], makeBackup([a], now)).length, 0);
  assert.equal(mergeBackup([], a).length, 1);
  assert.throws(() => mergeBackup([], { hello: 1 }));
});
