// Prova completa del logger nel browser: nuovo rullo, scatti, correzione, chiusura, export, backup e ripristino.
// Richiede: npm run serve in un altro terminale, Chrome in /usr/bin/google-chrome, playwright-core installato.
// L'export viene validato con tools/check-roll.mjs.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true,
  geolocation: { latitude: 45.4642, longitude: 9.19, accuracy: 9 }, permissions: ['geolocation'] });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('PAGE ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const shot = (n) => p.screenshot({ path: `/tmp/e-${n}.png` });
const c = async (sel) => { await p.click(sel); await p.waitForTimeout(120); };
await p.goto('http://localhost:5173/'); await p.waitForTimeout(600);
await shot('1-empty');
await c('#new'); await shot('2-new');
await c('[data-f="1"]');             // Portra 160
await c('[data-ei="320"]');           // push +1
await c('#lab-other'); await p.fill('#tx', 'Lab Milano'); await c('#txd');
await c('[data-start="0"]');
await shot('3-new-filled');
await c('#load'); await p.waitForTimeout(500);
console.log('url', p.url(), 'num', await p.textContent('#num text'));
await c('#a-burned');                 // frame 0 burned
for (let i = 0; i < 3; i++) await c('#shot');
await c('#lens'); await c('#t-focal'); await c('.opt[data-i="2"]'); // 70mm
await c('#t-flash'); await c('#a-note'); await p.fill('#pl', 'Navigli'); await p.fill('#nt', 'Ritratto'); await c('#ntd');
await c('#shot'); await c('#shot'); await shot('4-shoot');
console.log('prev', await p.textContent('#prev'));
// second roll open
await c('#roll'); await shot('5-roll');
await c('.fr[data-i="2"]'); await shot('6-edit');
await c('[data-ap="2.8"]'); await c('[data-sh="1/500"]'); await c('#sv');
await c('#back'); await c('#new'); await c('#load'); await p.waitForTimeout(300);
console.log('second roll inherited lens:', await p.textContent('#lens'), await p.textContent('#t-aperture .v'));
await c('#roll'); await c('#back'); await shot('7-home');
// finish first roll and export
await c('[data-roll$="R01"]');
await c('#close'); await shot('8-finished');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#ex')]);
await dl.saveAs('/tmp/exported.json');
await p.waitForTimeout(300); await shot('9-home2');
await c('#back').catch(()=>{});
const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#backup')]);
await dl2.saveAs('/tmp/backup.json');
// restore into fresh context
await p.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('filmlog'); q.onsuccess = q.onerror = q.onblocked = r; }));
await p.reload(); await p.waitForTimeout(600);
console.log('rolls after wipe:', await p.$$eval('.card, .list li', e => e.length));
await p.setInputFiles('#restore-file', '/tmp/backup.json'); await p.waitForTimeout(600);
console.log('rolls after restore:', await p.$$eval('.card, .list li', e => e.length), await p.textContent('#toast-text'));
await c('#night'); await shot('10-night-home');
console.log('errors', errs);
await b.close();
