// Builds tests/fixtures/oniblade.json and compares the bytes with an Oni build dir.
import fs from 'fs';
import { buildProject } from '../src/core/build.js';
const proj = JSON.parse(fs.readFileSync('tests/fixtures/oniblade.json', 'utf8'));
const eng = { 'engine.asm': fs.readFileSync('engine/engine.asm', 'utf8') };
const ref = process.argv[2];
const r = await buildProject(proj, eng);
console.log(r.report.join('\n'));
for (const f of r.files) {
  const want = fs.readFileSync(`${ref}/${f.file.replace(/^ONIBLADE/, 'ONIBLADE')}`);
  console.log(f.file, Buffer.compare(Buffer.from(f.bytes), want) === 0 ? 'same' : 'DIFFERENT');
}
