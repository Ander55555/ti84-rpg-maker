// A whole project in one .zip (or an unzipped folder of the same files):
//   project.json            the game (art, maps, text, settings)
//   engine/*.asm, *.inc     engine files the maker changed (their own code)
//   calculator/*.8xp/.8xv   the exported calculator files (if built)
//   README.txt              what this is
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';

const README = `This is a TI-84 RPG Maker project.

Open it in TI-84 RPG Maker (File > Open, pick this .zip or the folder it
unzips to) to keep working on it. Everything is here:

  project.json   the game: art, maps, characters, text and settings
  engine/        any engine or combat code you changed in Advanced
  calculator/    the files to send to the calculator (as last exported)

To play on a calculator, send everything in calculator/ with TI Connect CE
and run Asm(prgmNAME) from the catalog.
`;

export function projectToZip(project, calcFiles = []) {
  const files = {
    'project.json': strToU8(JSON.stringify({ ...project, engineOverrides: undefined }, null, 1)),
    'README.txt': strToU8(README),
  };
  for (const [name, text] of Object.entries(project.engineOverrides || {})) files['engine/' + name] = strToU8(text);
  for (const f of calcFiles) files['calculator/' + f.file] = f.bytes;
  return zipSync(files, { level: 6 });
}

// entries: { 'project.json': Uint8Array|string, 'engine/x.asm': ... }
export function projectFromEntries(entries) {
  const norm = {};
  for (const [k, v] of Object.entries(entries)) {
    // tolerate a top folder inside the zip (game/project.json)
    const parts = k.replace(/\\/g, '/').split('/').filter(Boolean);
    norm[parts.join('/')] = v;
  }
  const keys = Object.keys(norm);
  const pj = keys.find(k => k.split('/').pop() === 'project.json');
  if (!pj) throw new Error('no project.json in it');
  const base = pj.slice(0, -'project.json'.length);
  const text = v => typeof v === 'string' ? v : strFromU8(v);
  const project = JSON.parse(text(norm[pj]));
  project.engineOverrides = project.engineOverrides || {};
  for (const k of keys) {
    if (!k.startsWith(base + 'engine/')) continue;
    const name = k.slice((base + 'engine/').length);
    if (/^[^/]+\.(asm|inc)$/i.test(name)) project.engineOverrides[name] = text(norm[k]);
  }
  return project;
}

export function projectFromZip(bytes) {
  return projectFromEntries(unzipSync(bytes));
}

export function isZip(bytes) {
  return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4B;
}
