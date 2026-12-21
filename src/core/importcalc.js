// Import a game from its calculator files (.8xp program + .8xv AppVars),
// for games made with this engine or with Blade of the Nine Oni's.
// Stage files come back almost whole (maps, tiles, tile properties,
// enemies, boss, text, characters). The program is machine code, so the
// editor's own engine is used in its place; its art and text are read
// out of it where they can be found.
import { FONT, FONTORDER, bits, tileBytes, spriteBytes, sprite16Bytes } from './art.js';
import { TILE_FLAGS, BEHAVIORS, ENEMY_FLAGS, BOSS_FLAGS, BOSS_PATTERNS, THING_TYPES, WIND_DIRS, ENGINE_SPRITES, ENGINE_TEXTS } from './defs.js';
import { blankProject, normalizeProject } from './templates.js';
import { STARTER_TILES, STARTER_SPRITES } from './starterart.js';

const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const BEH = inv(BEHAVIORS), PAT = inv(BOSS_PATTERNS), WIND = inv(WIND_DIRS);
const TYPES = inv(THING_TYPES);
const flagList = (v, table) => Object.entries(table).filter(([, b]) => v & b).map(([k]) => k);

// The variable inside a .8xp/.8xv file -> { name, type, data }
export function readVarFile(bytes) {
  const sig = String.fromCharCode(...bytes.slice(0, 8));
  if (sig !== '**TI83F*') throw new Error('not a TI-83+/84+ file');
  const u16 = o => bytes[o] | (bytes[o + 1] << 8);
  const o = 55;
  const hl = u16(o);
  const type = bytes[o + 4];
  let name = '';
  for (let i = 0; i < 8; i++) { const c = bytes[o + 5 + i]; if (!c) break; name += String.fromCharCode(c); }
  const dataAt = o + 2 + hl + 2;
  const size = u16(dataAt);
  return { name, type, data: bytes.slice(dataAt + 2, dataAt + 2 + size) };
}

function text(bytes, at) {
  let s = '';
  for (let i = at; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0xFF) return { s, end: i + 1 };
    if (b === 0xFE) s += '\n';
    else if (b < FONTORDER.length) s += FONTORDER[b];
    else return null;
  }
  return null;
}

const rowsFromBits = (vals, w = 8, ch = 'X', off = '.') => vals.map(v => {
  let r = ''; for (let k = w - 1; k >= 0; k--) r += (v >> k) & 1 ? ch : off; return r;
});

// mask/image planes -> art rows. The mask was grown by a pixel (the halo),
// so shrink it back to guess the white-but-solid pixels.
function unhalo(mask, img, size) {
  const at = (y, x) => (y < 0 || x < 0 || y >= size || x >= size) ? true : !!mask[y][x];
  const rows = [];
  for (let y = 0; y < size; y++) {
    let r = '';
    for (let x = 0; x < size; x++) {
      if (img[y][x]) { r += 'X'; continue; }
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!at(y + dy, x + dx)) { all = false; break; }
      r += all ? 'o' : '.';
    }
    rows.push(r);
  }
  return rows;
}
const plane = vals => vals.map(v => Array.from({ length: 8 }, (_, k) => (v >> (7 - k)) & 1));
function sprite8(b, outline = true) {
  const m = plane(b.slice(0, 8)), im = plane(b.slice(8, 16));
  if (!outline) return im.map((r, y) => r.map((v, x) => v ? 'X' : m[y][x] ? 'o' : '.').join(''));
  return unhalo(m, im, 8);
}
function sprite16(b) {
  const m = Array.from({ length: 16 }, () => Array(16).fill(0)), im = Array.from({ length: 16 }, () => Array(16).fill(0));
  [[0, 0], [0, 8], [8, 0], [8, 8]].forEach(([ys, xs], q) => {
    const part = b.slice(q * 16, q * 16 + 16);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      m[ys + y][xs + x] = (part[y] >> (7 - x)) & 1;
      im[ys + y][xs + x] = (part[8 + y] >> (7 - x)) & 1;
    }
  });
  return unhalo(m, im, 16);
}

// exact matches against the art library, by the bytes the art packs to
function libIndex(lib) {
  if (lib._index) return lib._index;
  const ix = { tile: new Map(), s8: new Map(), s16: new Map() };
  for (const [k, v] of Object.entries(lib.tiles)) { try { ix.tile.set(tileBytes(v).join(','), k); } catch { /* odd art */ } }
  for (const [k, v] of Object.entries(lib.sprites)) {
    try {
      if (v.size === 16) ix.s16.set(sprite16Bytes(v.rows).join(','), k);
      else { ix.s8.set(spriteBytes(v.rows).join(','), k); ix.s8.set('plain:' + spriteBytes(v.rows, false).join(','), k); }
    } catch { /* odd art */ }
  }
  Object.defineProperty(lib, '_index', { value: ix, enumerable: false });
  return ix;
}

export function decodeStage(d, lib, tag) {
  const u16 = o => d[o] | (d[o + 1] << 8);
  if (d[0] !== 'O'.charCodeAt(0)) throw new Error('not a stage file');
  const SH = u16(40);
  const nptr = (SH - 40) / 2;
  if (nptr !== 13 && nptr !== 14) throw new Error('unknown stage layout');
  const P = i => u16(40 + i * 2);
  const w = d[2], h = d[3], n = d[4];
  // tiles: art into the library (reusing identical art)
  const findOrAdd = (store, rows, base) => {
    const key = rows.join('/');
    for (const [k, v] of Object.entries(store)) if ((v.rows || v).join('/') === key) return k;
    let nm = base, i = 2;
    while (store[nm]) nm = base + '_' + i++;
    return nm;
  };
  const flags = Array.from(d.slice(P(3), P(3) + 16));
  const tiles = [];
  for (let i = 0; i < 15; i++) {
    const rows = rowsFromBits(Array.from(d.slice(P(2) + i * 8, P(2) + i * 8 + 8)));
    const blank = rows.every(r => r === '........') && flags[i] === TILE_FLAGS.solid;
    if (blank && i > 0) { tiles.push(null); continue; }
    const hit = libIndex(lib).tile.get(Array.from(d.slice(P(2) + i * 8, P(2) + i * 8 + 8)).join(','));
    const nm = hit || findOrAdd(lib.tiles, rows, `${tag}_tile${i + 1}`);
    if (!lib.tiles[nm]) lib.tiles[nm] = rows;
    tiles.push({ art: nm, flags: flagList(flags[i], TILE_FLAGS) });
  }
  while (tiles.length && tiles[tiles.length - 1] === null) tiles.pop();
  for (let i = 0; i < tiles.length; i++) if (!tiles[i]) tiles[i] = { art: 'blank', flags: ['solid'] };
  // rooms
  const map = Array.from({ length: h * 7 }, () => []);
  const dark = [], wind = {};
  for (let r = 0; r < n; r++) {
    const base = P(0) + r * 43;
    const rx = r % w, ry = Math.floor(r / w);
    for (let j = 0; j < 42; j++) {
      const b = d[base + j];
      for (const [k, t] of [[0, b >> 4], [1, b & 15]]) {
        const idx = j * 2 + k, y = Math.floor(idx / 12), x = idx % 12;
        map[ry * 7 + y][rx * 12 + x] = t.toString(16);
      }
    }
    const pr = d[base + 42];
    if (pr & 16) dark.push(r);
    if (pr & 32) wind[String(r)] = WIND[(pr >> 6) & 3];
  }
  // things
  const things = [];
  let q = P(1);
  let maxKind = 0;
  for (let r = 0; r < n; r++) {
    const cnt = d[q++];
    for (let k = 0; k < cnt; k++) {
      const t = d[q], x = d[q + 1], y = d[q + 2];
      q += 3;
      const gx = (r % w) * 12 + x, gy = Math.floor(r / w) * 7 + y;
      if (t >= THING_TYPES.npc) things.push({ type: 'npc', x: gx, y: gy, talker: t - THING_TYPES.npc });
      else if (TYPES[t]) things.push({ type: TYPES[t], x: gx, y: gy });
      if (t >= 1 && t <= 4) maxKind = Math.max(maxKind, t);
    }
  }
  // enemies
  const eg = P(4);
  for (let k = 0; k < 4; k++) if (d.slice(eg + k * 32, eg + k * 32 + 32).some(v => v)) maxKind = Math.max(maxKind, k + 1);
  const enemies = [];
  for (let k = 0; k < maxKind; k++) {
    const art = [0, 1].map(f => {
      const raw = Array.from(d.slice(eg + k * 32 + f * 16, eg + k * 32 + f * 16 + 16));
      const hit = libIndex(lib).s8.get(raw.join(','));
      if (hit) return hit;
      const rows = sprite8(raw);
      const nm = findOrAdd(lib.sprites, rows, `${tag}_enemy${k + 1}_${f}`);
      if (!lib.sprites[nm]) lib.sprites[nm] = { size: 8, rows };
      return nm;
    });
    const def = d.slice(24 + k * 4, 28 + k * 4);
    enemies.push({ name: `ENEMY ${k + 1}`, art, behavior: BEH[def[0]] || 'walk', hp: def[1] || 1, speed: def[2], flags: flagList(def[3], ENEMY_FLAGS) });
  }
  const bossArt = [0, 1].map(f => {
    const raw = Array.from(d.slice(P(5) + f * 64, P(5) + f * 64 + 64));
    const hit = libIndex(lib).s16.get(raw.join(','));
    if (hit) return hit;
    const rows = sprite16(raw);
    const nm = findOrAdd(lib.sprites, rows, `${tag}_boss_${f}`);
    if (!lib.sprites[nm]) lib.sprites[nm] = { size: 16, rows };
    return nm;
  });
  const scripts = [];
  for (let s = 0; s < 3; s++) {
    const out = [];
    for (let o = P(6 + s); d[o] !== 0xFF && o < d.length; o += 2) out.push([PAT[d[o]] || 'wait', d[o + 1]]);
    scripts.push(out);
  }
  while (scripts.length > 1 && JSON.stringify(scripts[scripts.length - 1]) === JSON.stringify(scripts[scripts.length - 2])) scripts.pop();
  const tx = i => (text(d, P(i)) || { s: '' }).s;
  // characters
  const talkers = [];
  if (nptr === 14) {
    let o = P(13);
    const cnt = d[o++];
    for (let i = 0; i < cnt; i++) {
      const raw = Array.from(d.slice(o, o + 16));
      const rows = sprite8(raw);
      o += 16;
      const nm = libIndex(lib).s8.get(raw.join(',')) || findOrAdd(lib.sprites, rows, `${tag}_char${i + 1}`);
      if (!lib.sprites[nm]) lib.sprites[nm] = { size: 8, rows };
      const pages = [];
      const np = d[o++];
      for (let k = 0; k < np; k++) { const t = text(d, o); if (!t) break; pages.push(t.s); o = t.end; }
      talkers.push({ name: `CHARACTER ${i + 1}`, art: nm, pages });
    }
  }
  return {
    num: d[1],
    stage: {
      name: tx(9), intro: tx(10), bossText: tx(11), clear: tx(12), w, h, tiles, shut: d[9], pulse: d[10], dark, wind,
      start: { x: (d[5] % w) * 12 + d[6] / 8, y: Math.floor(d[5] / w) * 7 + (d[7] - 8) / 8 },
      map: map.map(r => r.join('')), things, talkers, enemies,
      boss: { name: 'BOSS', art: bossArt, hp: d[11], phase2: d[12], phase3: d[13], flags: flagList(d[14], BOSS_FLAGS), summon: d[15], speed: d[16], scripts },
    },
  };
}

// Oni's original text order (its data.inc), with the upgrade messages
const ONI_TEXTS = ['txt_title2', 'txt_title3', 'txt_title4', 'txt_title5', 'txt_bells', 'txt_gems', 'txt_intro1', 'txt_intro2', 'txt_intro3',
  'txt_key', 'txt_vessel', 'txt_stash', 'txt_shrine', 'txt_over', 'txt_ms0', 'txt_ms1', 'txt_ms2', 'txt_ms3', 'txt_ms4', 'txt_ending1', 'txt_ending2',
  'txt_done', 'txt_missing', 'txt_lowram', 'txt_unarc', 'txt_st_keys', 'txt_st_boss', 'txt_beaten', 'txt_awake', 'txt_st_gems', 'txt_st_next',
  'txt_st_katana', 'txt_st_shuri', 'txt_press', 'txt_paused'];

// program body + data AppVar -> engine sprites and texts, if found
function decodeEngine(full, project, lib, notes) {
  const fontBytes = [];
  for (const ch of FONTORDER) fontBytes.push(...FONT[ch].map(x => bits(x + '.....', 'X')));
  let at = -1;
  outer: for (let i = 0; i + fontBytes.length <= full.length; i++) {
    for (let j = 0; j < fontBytes.length; j++) if (full[i + j] !== fontBytes[j]) continue outer;
    at = i; break;
  }
  if (at < 0) { notes.push('The program\'s art and text could not be found, so the player sprites and messages are the editor\'s defaults.'); return; }
  const spStart = at - ENGINE_SPRITES.length * 16;
  if (spStart >= 0) {
    ENGINE_SPRITES.forEach((s, i) => {
      const raw = Array.from(full.slice(spStart + i * 16, spStart + i * 16 + 16));
      const hit = libIndex(lib).s8.get((s.outline === false ? 'plain:' : '') + raw.join(','));
      if (hit) { project.engineArt[s.name] = hit; return; }
      const rows = sprite8(raw, s.outline !== false);
      const nm = 'game_' + s.name;
      lib.sprites[nm] = { size: 8, rows };
      project.engineArt[s.name] = nm;
    });
  }
  // texts after the font
  const strings = [];
  let o = at + fontBytes.length;
  while (strings.length < 60) { const t = text(full, o); if (!t) break; strings.push(t.s); o = t.end; }
  if (strings.length >= ONI_TEXTS.length) {
    ONI_TEXTS.forEach((k, i) => { if (!k.startsWith('txt_ms')) project.texts[k] = strings[i]; });
    const ms = [(15), (35), (60), (90), (125), (165), (210)];
    const rw = [0, 1, 2, 1, 0, 1, 2];
    const tk = [0, 1, 2, 1, 3, 1, 4];
    project.milestones = ms.map((g, i) => ({ gems: g, reward: ['sword', 'heart', 'throw'][rw[i]], text: strings[14 + tk[i]] }));
    notes.push('Read the title, story, messages and upgrade texts from the program. The gem totals for upgrades are set to the Blade of the Nine Oni ones; check them under Game.');
  } else {
    const keys = ENGINE_TEXTS.filter(t => !t.combat).map(t => t.key);
    keys.forEach((k, i) => { if (strings[i] !== undefined) project.texts[k] = strings[i]; });
    notes.push('Read the messages from the program.');
  }
}

// library: art to match against by name (default: the starter art).
export function importCalcFiles(files, library = {}) {
  const vars = files.map(f => { try { return { ...readVarFile(f.bytes), file: f.name }; } catch (e) { return { error: e.message, file: f.name }; } });
  const notes = [];
  for (const v of vars) if (v.error) notes.push(`${v.file}: skipped (${v.error})`);
  const stages = [];
  const lib = { tiles: { ...STARTER_TILES, ...library.tiles }, sprites: { ...STARTER_SPRITES, ...library.sprites } };
  let prefix = null;
  for (const v of vars.filter(v => !v.error && v.type === 0x15)) {
    if (v.data[0] !== 'O'.charCodeAt(0)) continue;
    try {
      const r = decodeStage(v.data, lib, 'st' + v.data[1]);
      stages.push(r);
      const m = /^(.*)ST[0-9A-Z]$/.exec(v.name);
      if (m && !prefix) prefix = m[1];
    } catch (e) { notes.push(`${v.name}: not read (${e.message})`); }
  }
  if (!stages.length) throw new Error('none of the files is a stage file of this engine');
  stages.sort((a, b) => a.num - b.num);
  const prog = vars.find(v => !v.error && (v.type === 0x06 || v.type === 0x05));
  const project = blankProject({ program: prog?.name || 'GAME', prefix: (prefix || 'GAM').slice(0, 4), title: prog?.name || 'Imported game', logo: (prog?.name || 'GAME').slice(0, 11) });
  project.stages = stages.map(s => s.stage);
  project.tiles = lib.tiles; project.sprites = lib.sprites;
  if (prog) {
    const data = vars.find(v => !v.error && v.type === 0x15 && v.name === (prefix || '') + 'DATA') || vars.find(v => !v.error && v.type === 0x15 && /DATA$/.test(v.name));
    const body = prog.data.slice(2);              // after the AsmPrgm marker
    const full = new Uint8Array(body.length + (data ? data.data.length : 0));
    full.set(body); if (data) full.set(data.data, body.length);
    decodeEngine(full, project, project, notes);
    project.sprites = { ...project.sprites };
    if (!data) notes.push('No data file (…DATA.8xv) was picked, so some art and text may be missing.');
  } else notes.push('No program (.8xp) was picked, so the title, story and player art are the editor\'s defaults.');
  notes.push('Sprite outlines are guessed from the calculator data; touch up white (solid) pixels if something looks off.');
  return { project: normalizeProject(project), notes };
}
