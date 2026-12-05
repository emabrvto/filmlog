// Prepara la cartella dist/ pubblicata su Vercel: app + regole condivise + catalogo attrezzatura.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'app'), dist, { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'shared'))) fs.copyFileSync(path.join(root, 'shared', f), path.join(dist, f));
fs.copyFileSync(path.join(root, 'schema/gear.json'), path.join(dist, 'gear.json'));

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name !== 'sw.js' && !e.name.endsWith('.txt')) files.push(path.relative(dist, p));
  }
})(dist);
files.sort();
const hash = crypto.createHash('sha1');
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(dist, f)));
const version = 'filmlog-' + hash.digest('hex').slice(0, 10);
const sw = path.join(dist, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['./', ...files])));
console.log(`dist/ pronto: ${files.length} file, ${version}`);
