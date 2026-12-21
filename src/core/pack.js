// Packs a project (see docs/project-format.md) into the bytes the engine
// reads: the stage AppVars, the engine's data.inc and config.inc, and the
// TI file wrappers (.8xp / .8xv).
import { tileBytes, spriteBytes, sprite16Bytes, enc, FONT, FONTORDER, bits, TEXT_W } from './art.js';
import { ENGINE_SPRITES, ENGINE_TEXTS, TILE_FLAGS, BEHAVIORS, ENEMY_FLAGS, BOSS_FLAGS,
  BOSS_PATTERNS, THING_TYPES, WIND_DIRS, LIMITS, MILESTONE_REWARDS, BATTLE_MENU, stageVarName, varNames } from './defs.js';

const BLANK_TILE = Array(8).fill('........');

export function flagBits(list, table) {
  let v = 0;
  for (const f of list || []) {
    const b = table[f];
    if (b === undefined) throw new Error(`unknown flag "${f}"`);
    v |= b;
  }
  return v;
}

function spriteArt(project, name, size = 8) {
  const s = project.sprites[name];
  if (!s) throw new Error(`missing sprite "${name}"`);
  if (s.size !== size) throw new Error(`sprite "${name}" should be ${size}x${size}`);
  return s.rows;
}

function tileArt(project, name) {
  if (name === 'blank') return BLANK_TILE;
  const t = project.tiles[name];
  if (!t) throw new Error(`missing tile art "${name}"`);
  return t;
}

// ---------------------------------------------------------------- stages
export class StageLayout {
  constructor(stage) {
    this.stage = stage;
    this.w = stage.w; this.h = stage.h; this.n = stage.w * stage.h;
    const grid = stage.map.map(row => [...row].map(c => parseInt(c, 16)));
    if (grid.length !== this.h * 7) throw new Error(`map should have ${this.h * 7} rows`);
    for (const r of grid) if (r.length !== this.w * 12) throw new Error(`map rows should be ${this.w * 12} wide`);
    this.grid = grid;
    this.flags = [];
    for (let i = 0; i < 15; i++) {
      const t = stage.tiles[i];
      this.flags.push(t ? flagBits(t.flags, TILE_FLAGS) : TILE_FLAGS.solid);
    }
    this.flags.push(TILE_FLAGS.solid);            // tile 15: off the screen
  }
  room(r) {
    const rx = r % this.w, ry = Math.floor(r / this.w);
    const g = [];
    for (let y = 0; y < 7; y++) g.push(this.grid[ry * 7 + y].slice(rx * 12, rx * 12 + 12));
    return g;
  }
  roomOf(x, y) { return Math.floor(y / 7) * this.w + Math.floor(x / 12); }
  passable(t) {
    const f = this.flags[t];
    return !(f & TILE_FLAGS.solid) || !!(f & TILE_FLAGS.door);
  }
  // Problems a maker should fix before the stage can be played.
  problems() {
    const out = [];
    const { w, h } = this;
    for (let r = 0; r < this.n; r++) {
      const rx = r % w, ry = Math.floor(r / w), g = this.room(r);
      for (let y = 0; y < 7; y++) {
        const a = this.passable(g[y][11]);
        if (rx === w - 1) { if (a) out.push(`screen ${r + 1}: the east edge is open (row ${y + 1})`); }
        else if (a !== this.passable(this.room(r + 1)[y][0]))
          out.push(`screens ${r + 1} and ${r + 2}: the east/west exits do not line up (row ${y + 1})`);
        if (rx === 0 && this.passable(g[y][0])) out.push(`screen ${r + 1}: the west edge is open (row ${y + 1})`);
      }
      for (let x = 0; x < 12; x++) {
        const a = this.passable(g[6][x]);
        if (ry === h - 1) { if (a) out.push(`screen ${r + 1}: the south edge is open (column ${x + 1})`); }
        else if (a !== this.passable(this.room(r + w)[0][x]))
          out.push(`screens ${r + 1} and ${r + w + 1}: the north/south exits do not line up (column ${x + 1})`);
        if (ry === 0 && this.passable(g[0][x])) out.push(`screen ${r + 1}: the north edge is open (column ${x + 1})`);
      }
    }
    return out;
  }
  props(r) {
    const g = this.room(r);
    let p = 0;
    if (g[0].some(t => this.passable(t))) p |= 1;
    if (g[6].some(t => this.passable(t))) p |= 2;
    if (g.some(row => this.passable(row[0]))) p |= 4;
    if (g.some(row => this.passable(row[11]))) p |= 8;
    if ((this.stage.dark || []).includes(r)) p |= 16;
    const wd = (this.stage.wind || {})[String(r)];
    if (wd) p |= 32 | (WIND_DIRS[wd] << 6);
    return p;
  }
}

function sortedThings(stage, L) {
  return [...(stage.things || [])].map(t => ({ ...t, room: L.roomOf(t.x, t.y) }))
    .sort((a, b) => a.room - b.room || a.y - b.y || a.x - b.x);
}

// The talking things (NPCs and signs) of a stage, in the order of their ids.
export function stageTalkers(stage) {
  return stage.talkers || [];
}

export function packStage(project, stage, num, engine = {}) {
  const L = new StageLayout(stage);
  const probs = L.problems();
  if (probs.length) throw new Error(probs[0]);
  const sec = [];
  // rooms: 42 bytes of tile pairs + 1 props byte
  const rooms = [];
  for (let r = 0; r < L.n; r++) {
    const flat = L.room(r).flat();
    for (let j = 0; j < 84; j += 2) rooms.push((flat[j] << 4) | flat[j + 1]);
    rooms.push(L.props(r));
  }
  sec.push(rooms);
  // things per room
  const things = sortedThings(stage, L);
  let start = stage.start, bossRoom = null;
  const ents = [];
  for (let r = 0; r < L.n; r++) {
    const list = things.filter(t => t.room === r);
    if (list.length > LIMITS.thingsPerScreen)
      throw new Error(`screen ${r + 1} has ${list.length} things (at most ${LIMITS.thingsPerScreen})`);
    ents.push(list.length);
    for (const t of list) {
      let code = THING_TYPES[t.type];
      if (t.type === 'npc') {
        const id = t.talker | 0;
        if (!stageTalkers(stage)[id]) throw new Error(`a character on screen ${r + 1} has no dialogue`);
        code = THING_TYPES.npc + id;
      }
      if (code === undefined) throw new Error(`unknown thing "${t.type}"`);
      if (t.type === 'boss') {
        if (bossRoom !== null) throw new Error('a stage can only have one boss');
        bossRoom = r;
      }
      ents.push(code, t.x % 12, t.y % 7);
    }
  }
  if (!start) throw new Error('the stage has no start point');
  if (bossRoom === null) throw new Error('the stage has no boss');
  sec.push(ents);
  // tile art and flags
  const tg = [];
  for (let i = 0; i < 16; i++) tg.push(...tileBytes(i < 15 && stage.tiles[i] ? tileArt(project, stage.tiles[i].art) : BLANK_TILE));
  sec.push(tg);
  sec.push(L.flags);
  // enemy art: 4 kinds x 2 frames
  const eg = [];
  const en = stage.enemies || [];
  if (en.length > 4) throw new Error('a stage can have at most 4 kinds of enemy');
  for (const e of en) {
    eg.push(...spriteBytes(spriteArt(project, e.art[0])), ...spriteBytes(spriteArt(project, e.art[1])));
  }
  while (eg.length < 128) eg.push(0);
  sec.push(eg);
  const b = stage.boss;
  sec.push([...sprite16Bytes(spriteArt(project, b.art[0], 16)), ...sprite16Bytes(spriteArt(project, b.art[1], 16))]);
  const scr = [...b.scripts];
  if (!scr.length) throw new Error('the boss needs at least one attack script');
  while (scr.length < 3) scr.push(scr[scr.length - 1]);
  for (const s of scr.slice(0, 3)) {
    const bb = [];
    for (const [p, v] of s) {
      if (BOSS_PATTERNS[p] === undefined) throw new Error(`unknown boss move "${p}"`);
      bb.push(BOSS_PATTERNS[p], v & 0xFF);
    }
    sec.push([...bb, 0xFF]);
  }
  sec.push(enc(stage.name, 22, 7, 'the stage name'));
  sec.push(enc(stage.intro, TEXT_W, 7, 'the stage intro'));
  sec.push(enc(stage.bossText, TEXT_W, 7, 'the boss text'));
  sec.push(enc(stage.clear, TEXT_W, 7, 'the stage clear text'));
  {
    // talkers: count, then per talker: 16 bytes art, pages, texts
    const tk = stageTalkers(stage);
    const tb = [tk.length];
    for (const t of tk) {
      tb.push(...spriteBytes(spriteArt(project, t.art)));
      const pages = t.pages.length ? t.pages : [''];
      tb.push(pages.length);
      pages.forEach((p, i) => tb.push(...enc(p, TEXT_W, 7, `dialogue page ${i + 1} of ${t.name || 'a character'}`)));
    }
    sec.push(tb);
  }
  // header
  const SH = 68;
  const hd = Array(SH).fill(0);
  hd[0] = 'O'.charCodeAt(0);
  hd[1] = num;
  hd[2] = L.w; hd[3] = L.h; hd[4] = L.n;
  const sr = L.roomOf(start.x, start.y);
  hd[5] = sr; hd[6] = (start.x % 12) * 8; hd[7] = (start.y % 7) * 8 + 8;
  hd[8] = bossRoom;
  hd[9] = stage.shut;
  if (!(L.flags[hd[9]] & TILE_FLAGS.solid)) throw new Error('the boss gate tile must be solid');
  hd[10] = stage.pulse || 0;
  hd[11] = b.hp;
  hd[12] = b.phase2 || 0;
  hd[13] = b.phase3 || 0;
  hd[14] = flagBits(b.flags, BOSS_FLAGS);
  hd[15] = b.summon ?? 1;
  hd[16] = b.speed ?? 1;
  const stepx = Math.min(22, Math.floor(88 / L.w)), stepy = Math.min(15, Math.floor(44 / L.h));
  hd[17] = Math.floor((96 - (L.w * stepx - 4)) / 2);
  hd[18] = 10 + Math.floor((44 - (L.h * stepy - 4)) / 2);
  hd[19] = stepx; hd[20] = stepy; hd[21] = stepx - 4; hd[22] = stepy - 4;
  en.forEach((e, i) => {
    if (BEHAVIORS[e.behavior] === undefined) throw new Error(`unknown behavior "${e.behavior}"`);
    hd.splice(24 + i * 4, 4, BEHAVIORS[e.behavior], e.hp, e.speed || 0, flagBits(e.flags, ENEMY_FLAGS));
  });
  let off = SH;
  const nptr = 14;
  if (sec.length !== nptr) throw new Error('internal: section count');
  const body = [];
  sec.forEach((s, i) => {
    hd[40 + i * 2] = off & 0xFF; hd[41 + i * 2] = off >> 8;
    body.push(...s); off += s.length;
  });
  const data = Uint8Array.from([...hd, ...body]);
  if (data.length > LIMITS.stageBytes) throw new Error(`the stage is ${data.length} bytes (at most ${LIMITS.stageBytes})`);
  return data;
}

// ---------------------------------------------------------------- engine data
const db = vals => ' db ' + vals.map(v => '$' + (v & 0xFF).toString(16).toUpperCase().padStart(2, '0')).join(',');

export function logoBytes(text, scale = 2, spacing = 8, height = 12) {
  const w = 96;
  const img = Array.from({ length: height }, () => Array(w).fill(0));
  const total = text.length * spacing - (spacing - 3 * scale);
  const x0 = Math.floor((w - total) / 2);
  [...text].forEach((ch, i) => {
    const g = FONT[ch];
    if (!g) throw new Error(`the logo can't show "${ch}"`);
    g.forEach((row, gy) => [...row].forEach((c, gx) => {
      if (c !== 'X') return;
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const x = x0 + i * spacing + gx * scale + sx;
        if (x >= 0 && x < w) img[1 + gy * scale + sy][x] = 1;
      }
    }));
  });
  const out = [];
  for (const row of img) for (let b = 0; b < 12; b++) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | row[b * 8 + k];
    out.push(v);
  }
  return out;
}

export function genDataInc(project, engine = {}) {
  const lines = ['; ---- generated by the RPG maker, do not edit ----'];
  const ea = project.engineArt;
  for (const s of ENGINE_SPRITES) {
    if (s.group) lines.push(s.group + ':');
    const art = spriteArt(project, ea[s.name]);
    lines.push(s.name + ':');
    const b = spriteBytes(art, s.outline !== false);
    lines.push(db(b.slice(0, 8)), db(b.slice(8)));
  }
  lines.push('font:');
  for (const ch of FONTORDER) lines.push(db(FONT[ch].map(x => bits(x + '.....', 'X'))) + '   ; ' + JSON.stringify(ch));
  lines.push('');
  for (const t of ENGINE_TEXTS) {
    if (t.combat && t.combat !== engine.combat) continue;
    let v = project.texts[t.key] ?? t.def;
    if (v === undefined) throw new Error(`missing engine text ${t.key}`);
    if (t.key === 'txt_bells') v = v.replace(/\/\d+$/, '/' + project.stages.length);   // keep the total right
    lines.push(t.key + ':');
    lines.push(db(enc(v, t.w || TEXT_W, t.lines || 7, `the text "${t.label || t.key}"`)));
  }
  if (engine.combat === 'turn') {
    const m = BATTLE_MENU.map(b => {
      const v = project.texts[b.key] ?? b.def;
      if (v.length > 9) throw new Error(`the battle menu choice "${v}" is longer than 9 characters`);
      return v;
    });
    lines.push('txt_b_menu:', db(enc(m[0].padEnd(10) + m[1] + '\n' + m[2].padEnd(10) + m[3], 22, 2, 'the battle menu')));
  }
  // gem milestones: dw gems, db reward, dw message (same messages shared)
  const ms = project.milestones || [];
  const msgs = [];
  lines.push(`NMS equ ${ms.length}`, 'ms_tab:');
  let last = 0;
  ms.forEach((m, i) => {
    if (MILESTONE_REWARDS[m.reward] === undefined) throw new Error(`unknown upgrade "${m.reward}"`);
    if (!(m.gems > last && m.gems <= 999)) throw new Error('gem upgrades must come at rising gem totals, up to 999');
    last = m.gems;
    let k = msgs.indexOf(m.text);
    if (k < 0) { k = msgs.length; msgs.push(m.text); }
    lines.push(` dw ${m.gems}`, ` db ${MILESTONE_REWARDS[m.reward]}`, ` dw txt_ms${k}`);
  });
  msgs.forEach((t, k) => { lines.push(`txt_ms${k}:`, db(enc(t, TEXT_W, 7, `the upgrade message ${k + 1}`))); });
  lines.push('title_logo:');
  const lg = logoBytes(project.game.logo);
  for (let i = 0; i < lg.length; i += 12) lines.push(db(lg.slice(i, i + 12)));
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------- TI files
// Wrap variable bytes in the .8xp / .8xv file format.
export function makeVar(data, name, vtype, archived = false, comment = '') {
  const nm = new Uint8Array(8);
  for (let i = 0; i < Math.min(8, name.length); i++) nm[i] = name.charCodeAt(i);
  const body = [data.length & 0xFF, data.length >> 8, ...data];
  const entry = [0x0D, 0x00, body.length & 0xFF, body.length >> 8, vtype, ...nm,
    0x00, archived ? 0x80 : 0x00, body.length & 0xFF, body.length >> 8, ...body];
  const cm = new Uint8Array(42);
  for (let i = 0; i < Math.min(42, comment.length); i++) cm[i] = comment.charCodeAt(i) & 0x7F;
  const header = [...'**TI83F*'].map(c => c.charCodeAt(0)).concat([0x1A, 0x0A, 0x00], [...cm], [entry.length & 0xFF, entry.length >> 8]);
  let sum = 0;
  for (const b of entry) sum = (sum + b) & 0xFFFF;
  return Uint8Array.from([...header, ...entry, sum & 0xFF, sum >> 8]);
}

export { stageVarName, varNames };
