// Build tests/fixtures/oniblade.json with the engine in engine/ into a copy of
// the Oni test harness (OUT/build), so its Python autoplayer can check it.
import fs from 'fs';
import path from 'path';
import { buildProject } from '../src/core/build.js';
const out = process.argv[2];
const proj = JSON.parse(fs.readFileSync(process.argv[3] || 'tests/fixtures/oniblade.json', 'utf8'));
const eng = {};
for (const f of fs.readdirSync('engine')) eng[f] = fs.readFileSync(path.join('engine', f), 'utf8');
const r = await buildProject(proj, eng);
console.log(r.report.join('\n'));
const b = path.join(out, 'build');
fs.mkdirSync(b, { recursive: true });
fs.writeFileSync(path.join(b, 'ONIBLADE.bin'), r.bins[r.names.program]);
fs.writeFileSync(path.join(b, 'ONIDATA.bin'), r.bins[r.names.data]);
let sym = '';
for (const [k, v] of Object.entries(r.syms)) sym += `${k}\tEQU 0${v.toString(16).toUpperCase()}H\n`;
fs.writeFileSync(path.join(b, 'ONIBLADE.sym'), sym);
for (const f of r.files) {
  fs.writeFileSync(path.join(b, f.file), f.bytes);
  if (f.kind === 'stage') fs.writeFileSync(path.join(b, f.name + '.bin'), r.bins[f.name]);
}
