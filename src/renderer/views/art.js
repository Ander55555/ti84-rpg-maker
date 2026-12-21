// Sprites & Tiles: the pixel editor for the art library, and which art the
// engine uses for the player, the sword, pickups and the HUD.
import { h, section, field, artCanvas, toast, modal, clone, LCD_BG, LCD_FG, drawArt } from '../ui.js';
import { ENGINE_SPRITES, ENGINE_SPRITE_INFO } from '../../core/defs.js';
import { artPicker } from '../pickers.js';
import { mirror, vflip } from '../../core/art.js';

const KINDS = [['sprite', 'Sprites 8×8'], ['sprite16', 'Boss sprites 16×16'], ['tile', 'Tiles 8×8'], ['engine', 'Player & items']];

function names(p, kind) {
  if (kind === 'tile') return Object.keys(p.tiles).sort();
  return Object.keys(p.sprites).filter(k => p.sprites[k].size === (kind === 'sprite16' ? 16 : 8)).sort();
}
const getRows = (p, kind, n) => kind === 'tile' ? p.tiles[n] : p.sprites[n]?.rows;
function setRows(p, kind, n, rows) { if (kind === 'tile') p.tiles[n] = rows; else p.sprites[n].rows = rows; }

// where a piece of art is used, so renames and deletes are safe
function usages(p, kind, n) {
  const out = [];
  if (kind === 'tile') {
    p.stages.forEach((s, i) => s.tiles.forEach((t, j) => { if (t.art === n) out.push(`stage ${i + 1} tile slot ${j + 1}`); }));
  } else {
    for (const [k, v] of Object.entries(p.engineArt)) if (v === n) out.push(ENGINE_SPRITE_INFO[k] || k);
    p.stages.forEach((s, i) => {
      s.enemies.forEach((e, j) => { if (e.art.includes(n)) out.push(`stage ${i + 1} enemy ${j + 1}`); });
      if (s.boss.art.includes(n)) out.push(`stage ${i + 1} boss`);
      s.talkers.forEach(t => { if (t.art === n) out.push(`stage ${i + 1} character ${t.name}`); });
    });
  }
  return out;
}
function renameEverywhere(p, kind, from, to) {
  if (kind === 'tile') {
    p.tiles[to] = p.tiles[from]; delete p.tiles[from];
    p.stages.forEach(s => s.tiles.forEach(t => { if (t.art === from) t.art = to; }));
  } else {
    p.sprites[to] = p.sprites[from]; delete p.sprites[from];
    for (const k of Object.keys(p.engineArt)) if (p.engineArt[k] === from) p.engineArt[k] = to;
    p.stages.forEach(s => {
      s.enemies.forEach(e => { e.art = e.art.map(a => a === from ? to : a); });
      s.boss.art = s.boss.art.map(a => a === from ? to : a);
      s.talkers.forEach(t => { if (t.art === from) t.art = to; });
    });
  }
}

let clipboard = null;

export function render(app, main) {
  const p = app.project, vs = app.viewState;
  vs.artKind = vs.artKind || 'sprite';
  const kind = vs.artKind;
  main.append(h('h1', {}, 'Sprites & Tiles'));
  main.append(h('div', { class: 'tabs' }, KINDS.map(([id, label]) =>
    h('button', { class: 'tab' + (kind === id ? ' on' : ''), onclick: () => { vs.artKind = id; vs.artSel = null; app.render(); } }, label))));
  if (kind === 'engine') return engineArt(app, main);

  const list = names(p, kind);
  if (!vs.artSel || !getRows(p, kind, vs.artSel)) vs.artSel = list[0];
  const sel = vs.artSel;
  const size = kind === 'sprite16' ? 16 : 8;

  // ---- library
  const lib = h('div', { class: 'artlib' });
  for (const n of list) lib.append(h('button', { class: 'pickitem' + (n === sel ? ' on' : ''), title: n, onclick: () => { vs.artSel = n; app.render(); } },
    artCanvas(getRows(p, kind, n), size === 16 ? 2 : 4), h('span', {}, n)));
  const newArt = async (copyFrom) => {
    const inp = h('input', { value: copyFrom ? copyFrom + '_copy' : (kind === 'tile' ? 'newtile' : 'newsprite') });
    const nm = await modal(copyFrom ? 'Copy art' : 'New ' + (kind === 'tile' ? 'tile' : 'sprite'), field('Name', inp), [['Create', () => inp.value.trim(), 'primary'], ['Cancel', null]]);
    if (!nm) return;
    if ((kind === 'tile' ? p.tiles : p.sprites)[nm]) return toast('That name is taken', 'error');
    const rows = copyFrom ? clone(getRows(p, kind, copyFrom)) : Array(size).fill('.'.repeat(size));
    app.change(pp => { if (kind === 'tile') pp.tiles[nm] = rows.map(r => r.replace(/o/g, '.')); else pp.sprites[nm] = { size, rows }; });
    vs.artSel = nm; app.render();
  };

  const editor = sel ? pixelEditor(app, kind, sel, size) : h('p', {}, 'No art yet.');
  const used = sel ? usages(p, kind, sel) : [];
  main.append(h('div', { class: 'artlayout' },
    h('div', { class: 'card artlibcard' },
      h('div', { class: 'rowhead' }, h('b', {}, `${list.length} ${kind === 'tile' ? 'tiles' : 'sprites'}`), h('div', { class: 'grow' }),
        h('button', { class: 'small primary', onclick: () => newArt(null) }, '+ New')),
      lib),
    h('div', { class: 'card' },
      sel ? h('div', { class: 'rowhead' },
        h('h3', {}, sel), h('div', { class: 'grow' }),
        h('button', { class: 'small', onclick: () => newArt(sel) }, 'Duplicate'),
        h('button', { class: 'small', onclick: async () => {
          const inp = h('input', { value: sel });
          const nm = await modal('Rename', field('New name', inp), [['Rename', () => inp.value.trim(), 'primary'], ['Cancel', null]]);
          if (!nm || nm === sel) return;
          if ((kind === 'tile' ? p.tiles : p.sprites)[nm]) return toast('That name is taken', 'error');
          app.change(pp => renameEverywhere(pp, kind, sel, nm));
          vs.artSel = nm; app.render();
        } }, 'Rename'),
        h('button', { class: 'small danger', onclick: async () => {
          if (used.length) return toast(`Still used by: ${used.slice(0, 4).join(', ')}${used.length > 4 ? '…' : ''}`, 'error', 6000);
          app.change(pp => { if (kind === 'tile') delete pp.tiles[sel]; else delete pp.sprites[sel]; });
          vs.artSel = null; app.render();
        } }, 'Delete')) : null,
      editor,
      sel ? h('p', { class: 'hint' }, used.length ? 'Used by: ' + used.join(', ') : 'Not used anywhere yet.') : null)));
}

function pixelEditor(app, kind, name, size) {
  const p = app.project;
  const isTile = kind === 'tile';
  const vs = app.viewState;
  vs.pen = vs.pen || 'X';
  if (isTile && vs.pen === 'o') vs.pen = '.';
  const S = size === 16 ? 22 : 36;
  let rows = clone(getRows(p, kind, name));
  const cv = document.createElement('canvas');
  cv.width = cv.height = size * S; cv.className = 'pixeled';
  const ctx = cv.getContext('2d');
  const prev = h('div', { class: 'artprev' });
  const draw = () => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const c = rows[y][x];
      ctx.fillStyle = c === 'X' ? LCD_FG : c === 'o' || isTile ? LCD_BG : ((x + y) % 2 ? '#e8ecdf' : '#d7ddca');
      ctx.fillRect(x * S, y * S, S, S);
      if (c === 'o' && !isTile) { ctx.fillStyle = '#ffffff55'; ctx.fillRect(x * S + S / 3, y * S + S / 3, S / 3, S / 3); }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let i = 1; i < size; i++) {
      ctx.lineWidth = i % 8 === 0 ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(i * S + 0.5, 0); ctx.lineTo(i * S + 0.5, size * S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * S + 0.5); ctx.lineTo(size * S, i * S + 0.5); ctx.stroke();
    }
    prev.innerHTML = '';
    // on the calculator: over plain ground and over a busy tile
    for (const ground of ['plain', 'busy']) {
      const c = document.createElement('canvas'); c.width = c.height = size * 3 + 24; c.className = 'pix lcd';
      const g = c.getContext('2d');
      g.fillStyle = LCD_BG; g.fillRect(0, 0, c.width, c.height);
      if (ground === 'busy') for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (((x + y) / 3) % 2 === 0) { g.fillStyle = LCD_FG; g.fillRect(x, y, 3, 3); }
      if (!isTile) {
        // the engine draws a white outline around sprites
        const m = rows.map(r => [...r].map(ch => ch !== '.'));
        g.fillStyle = LCD_BG;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          let any = false;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (m[y + dy]?.[x + dx]) any = true;
          if (any) g.fillRect(12 + x * 3, 12 + y * 3, 3, 3);
        }
      }
      drawArt(g, rows, 12, 12, 3, { bg: isTile ? LCD_BG : null });
      prev.append(c);
    }
    if (isTile) {
      const c = document.createElement('canvas'); c.width = c.height = 8 * 3 * 3; c.className = 'pix lcd';
      const g = c.getContext('2d');
      for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 3; tx++) drawArt(g, rows, tx * 24, ty * 24, 3, { bg: LCD_BG });
      prev.append(c);
    }
  };
  const commit = () => app.change(pp => setRows(pp, kind, name, clone(rows)));
  let down = false, pen = null;
  const pos = e => {
    const r = cv.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / r.width * size), y: Math.floor((e.clientY - r.top) / r.height * size) };
  };
  const paint = e => {
    const { x, y } = pos(e);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    if (rows[y][x] === pen) return;
    rows[y] = rows[y].slice(0, x) + pen + rows[y].slice(x + 1);
    draw();
  };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => { down = true; pen = e.button === 2 ? (isTile ? '.' : '.') : vs.pen; paint(e); });
  cv.addEventListener('mousemove', e => { if (down) paint(e); });
  cv.addEventListener('mouseup', () => { if (down) { down = false; commit(); } });
  cv.addEventListener('mouseleave', () => { if (down) { down = false; commit(); } });
  const op = fn => { rows = fn(rows); draw(); commit(); };
  const pens = isTile ? [['X', 'Black'], ['.', 'White']] : [['X', 'Black'], ['o', 'White (solid)'], ['.', 'See-through']];
  const penRow = h('div', { class: 'toolrow' }, pens.map(([c, label]) =>
    h('button', { class: 'tool' + (vs.pen === c ? ' on' : ''), onclick: () => { vs.pen = c; app.render(); } },
      h('span', { class: 'swatch s' + (c === '.' ? 'clear' : c === 'o' ? 'white' : 'black') }), label)));
  const tools = h('div', { class: 'toolrow' },
    h('button', { class: 'small', onclick: () => op(r => mirror(r)) }, '⇋ Flip'),
    h('button', { class: 'small', onclick: () => op(r => vflip(r)) }, '⇵ Flip'),
    h('button', { class: 'small', onclick: () => op(r => r.map((_, y) => r.map(row => row[y]).reverse().join(''))) }, '↻ Rotate'),
    h('button', { class: 'small', onclick: () => op(r => r.map(row => row.slice(1) + row[0])) }, '← Shift'),
    h('button', { class: 'small', onclick: () => op(r => r.map(row => row[row.length - 1] + row.slice(0, -1))) }, '→ Shift'),
    h('button', { class: 'small', onclick: () => op(r => [...r.slice(1), r[0]]) }, '↑ Shift'),
    h('button', { class: 'small', onclick: () => op(r => [r[r.length - 1], ...r.slice(0, -1)]) }, '↓ Shift'),
    h('button', { class: 'small', onclick: () => op(r => r.map(row => [...row].map(c => c === 'X' ? (isTile ? '.' : 'o') : c === 'o' || (isTile && c === '.') ? 'X' : c).join(''))) }, 'Invert'),
    h('button', { class: 'small', onclick: () => { clipboard = { size, rows: clone(rows) }; toast('Copied'); } }, 'Copy'),
    h('button', { class: 'small', disabled: !clipboard || clipboard.size !== size, onclick: () => op(() => clone(clipboard.rows).map(r => isTile ? r.replace(/o/g, '.') : r)) }, 'Paste'),
    h('button', { class: 'small', onclick: () => op(r => r.map(row => '.'.repeat(row.length))) }, 'Clear'));
  draw();
  return h('div', { class: 'pixwrap' },
    penRow,
    h('div', { class: 'pixrow' }, cv, h('div', {}, h('div', { class: 'hint' }, 'On the calculator:'), prev)),
    tools,
    h('p', { class: 'hint' }, isTile ? 'Tiles are black and white. Left-click draws with the chosen color, right-click draws white.'
      : 'Left-click draws with the chosen color, right-click erases (see-through). Use White (solid) for eyes and faces. The engine draws a thin white outline around every sprite so it stays readable over busy ground.'));
}

function engineArt(app, main) {
  const p = app.project;
  main.append(h('p', { class: 'lead' }, 'The art the engine itself uses. Each slot points at a sprite in your library. Draw or change sprites in the Sprites tab, then pick them here.'));
  const groups = [
    ['The player', ENGINE_SPRITES.filter(s => s.name.startsWith('player'))],
    ['Sword swing', ENGINE_SPRITES.filter(s => s.name.startsWith('sword'))],
    ['Pickups, shots and HUD', ENGINE_SPRITES.filter(s => !s.name.startsWith('player') && !s.name.startsWith('sword'))],
  ];
  for (const [title, list] of groups) {
    const grid = h('div', { class: 'enginegrid' });
    for (const s of list) {
      grid.append(h('div', { class: 'card inner' },
        h('div', { class: 'small' }, ENGINE_SPRITE_INFO[s.name] || s.name),
        artPicker(app, 'sprite', p.engineArt[s.name], v => app.change(pp => { pp.engineArt[s.name] = v; }, { rerender: true }), { scale: 4 })));
    }
    main.append(section(title, grid));
  }
}
