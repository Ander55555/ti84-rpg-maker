// Stages: the map painter, the stage's tiles, enemies and boss, talking
// characters, texts and settings.
import { h, field, section, numField, select, textField, toast, modal, clone, drawArt, LCD_BG, LCD_FG } from '../ui.js';
import { artPicker, libArt } from '../pickers.js';
import { TILE_FLAG_INFO, BEHAVIORS, BEHAVIOR_INFO, ENEMY_FLAGS, BOSS_FLAGS, BOSS_PATTERNS, THING_INFO, LIMITS, WIND_DIRS, stageVarName } from '../../core/defs.js';
import { StageLayout, packStage } from '../../core/pack.js';
import { defaultEnemyArt } from '../../core/templates.js';

const TABS = [['map', 'Map'], ['tiles', 'Tiles'], ['enemies', 'Enemies & boss'], ['talk', 'Characters'], ['text', 'Stage text'], ['settings', 'Size & settings']];
const SPEED = [[0, 'Fast (every frame)'], [1, 'Normal'], [3, 'Slow'], [7, 'Very slow']];
const PATTERN_INFO = {
  stalk: 'Walk toward the player (value: frames)', charge: 'Shake, then charge in a line', shoot: 'Fire shots at the player (value: how many)',
  ring: 'Fire a ring of 8 shots', hide: 'Vanish and reappear elsewhere (value: frames hidden)', summon: 'Call in enemies (of the kind set below)',
  leap: 'Jump onto the player\'s spot', wait: 'Stand still (value: frames)',
};

export function render(app, main) {
  const p = app.project;
  const si = Math.min(app.stageIndex, p.stages.length - 1);
  app.stageIndex = si;
  const st = p.stages[si];
  const tab = app.viewState.stageTab || 'map';
  main.append(h('div', { class: 'stagehead' },
    h('h1', {}, 'Stage ', select(p.stages.map((s, i) => [i, `${i + 1}. ${s.name}`]), si, v => app.go('stages', { stageIndex: Number(v) }), { class: 'stagesel' })),
    h('span', { class: 'mono hint' }, stageVarName(p, si + 1) + '.8xv')));
  main.append(h('div', { class: 'tabs' }, TABS.map(([id, label]) =>
    h('button', { class: 'tab' + (tab === id ? ' on' : ''), onclick: () => { app.viewState.stageTab = id; app.render(); } }, label))));
  const body = h('div', { class: 'tabbody' });
  main.append(body);
  ({ map: mapTab, tiles: tilesTab, enemies: enemiesTab, talk: talkTab, text: textTab, settings: settingsTab })[tab](app, body, st, si);
}

// ------------------------------------------------------------------ map
function thingArt(p, st, t) {
  const sp = n => p.sprites[n]?.rows;
  if (t.type.startsWith('enemy')) { const e = st.enemies[Number(t.type.slice(5)) - 1]; return e ? sp(e.art[0]) : null; }
  if (t.type === 'boss') return sp(st.boss?.art?.[0]);
  if (t.type === 'npc') return sp(st.talkers[t.talker | 0]?.art);
  const map = { key: 'key', vessel: 'vessel', stash: 'stash', heart: 'heart', gem: 'gem', boulder: 'boulder0' };
  return sp(p.engineArt[map[t.type]]);
}

function mapTab(app, body, st, si) {
  const p = app.project;
  const vs = app.viewState;
  vs.mapTool = vs.mapTool || 'tile';
  vs.slot = vs.slot ?? 0;
  vs.thing = vs.thing || 'enemy1';
  vs.zoom = vs.zoom || 3;
  const Z = vs.zoom * 8;
  const W = st.w * 12, H = st.h * 7;
  const cv = document.createElement('canvas');
  cv.width = W * Z; cv.height = H * Z; cv.className = 'mapcanvas';
  const ctx = cv.getContext('2d');
  const status = h('div', { class: 'status mono' }, ' ');
  const probBox = h('div', { class: 'problems' });

  const tileRows = i => libArt(p, 'tile', st.tiles[i]?.art || 'blank') || Array(8).fill('........');
  const draw = () => {
    ctx.fillStyle = LCD_BG; ctx.fillRect(0, 0, cv.width, cv.height);
    const cache = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = parseInt(st.map[y][x], 16);
      const rows = cache[t] || (cache[t] = tileRows(t));
      drawArt(ctx, rows, x * Z, y * Z, vs.zoom);
    }
    // dark screens and wind
    for (let r = 0; r < st.w * st.h; r++) {
      const rx = (r % st.w) * 12 * Z, ry = Math.floor(r / st.w) * 7 * Z;
      if (st.dark.includes(r)) { ctx.fillStyle = 'rgba(20,30,20,0.35)'; ctx.fillRect(rx, ry, 12 * Z, 7 * Z); }
      const wd = st.wind[String(r)];
      if (wd) { ctx.fillStyle = 'rgba(40,90,200,0.85)'; ctx.font = `${Z}px sans-serif`; ctx.fillText({ up: '↑', down: '↓', left: '←', right: '→' }[wd] + ' wind', rx + 4, ry + Z); }
    }
    // things
    for (const t of st.things) {
      const rows = thingArt(p, st, t);
      if (rows) {
        // a white halo, like the calculator draws
        drawArt(ctx, rows.map(r => r.replace(/X/g, 'o')), t.x * Z - 1, t.y * Z, vs.zoom);
        drawArt(ctx, rows, t.x * Z, t.y * Z, vs.zoom);
      } else { ctx.fillStyle = '#c33'; ctx.fillRect(t.x * Z + 4, t.y * Z + 4, Z - 8, Z - 8); }
      if (t.type === 'npc') { ctx.fillStyle = '#2a6'; ctx.font = `bold ${Math.max(9, Z / 2)}px sans-serif`; ctx.fillText('💬', t.x * Z + Z * 0.55, t.y * Z + Z * 0.4); }
    }
    if (st.start) {
      const pr = p.sprites[p.engineArt.player_0]?.rows;
      if (pr) drawArt(ctx, pr, st.start.x * Z, st.start.y * Z, vs.zoom);
      ctx.strokeStyle = '#2a6'; ctx.lineWidth = 2; ctx.strokeRect(st.start.x * Z + 1, st.start.y * Z + 1, Z - 2, Z - 2);
    }
    // grid
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 1;
    for (let x = 1; x < W; x++) { ctx.beginPath(); ctx.moveTo(x * Z + 0.5, 0); ctx.lineTo(x * Z + 0.5, H * Z); ctx.stroke(); }
    for (let y = 1; y < H; y++) { ctx.beginPath(); ctx.moveTo(0, y * Z + 0.5); ctx.lineTo(W * Z, y * Z + 0.5); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(200,40,40,0.7)'; ctx.lineWidth = 2;
    for (let x = 1; x < st.w; x++) { ctx.beginPath(); ctx.moveTo(x * 12 * Z, 0); ctx.lineTo(x * 12 * Z, H * Z); ctx.stroke(); }
    for (let y = 1; y < st.h; y++) { ctx.beginPath(); ctx.moveTo(0, y * 7 * Z); ctx.lineTo(W * Z, y * 7 * Z); ctx.stroke(); }
    ctx.fillStyle = 'rgba(200,40,40,0.8)'; ctx.font = '11px sans-serif';
    for (let r = 0; r < st.w * st.h; r++) ctx.fillText(String(r + 1), (r % st.w) * 12 * Z + 3, Math.floor(r / st.w) * 7 * Z + 12);
    // advanced mode: the selected thing or cell
    const sel = app.sel;
    let sp = null;
    if (sel?.kind === 'thing' && st.things[sel.i]) sp = st.things[sel.i];
    else if (sel?.kind === 'start' && st.start) sp = st.start;
    else if (sel?.kind === 'cell') sp = sel;
    if (sp) { ctx.strokeStyle = '#3d8fe0'; ctx.lineWidth = 3; ctx.strokeRect(sp.x * Z - 1, sp.y * Z - 1, Z + 2, Z + 2); }
  };
  const checkProblems = () => {
    probBox.innerHTML = '';
    const out = [];
    try { out.push(...new StageLayout(st).problems()); } catch (e) { out.push(e.message); }
    const L = new StageLayout(st);
    const counts = {};
    for (const t of st.things) { const r = L.roomOf(t.x, t.y); counts[r] = (counts[r] || 0) + 1; }
    for (const [r, n] of Object.entries(counts)) if (n > LIMITS.thingsPerScreen) out.push(`screen ${Number(r) + 1} has ${n} things; at most ${LIMITS.thingsPerScreen}`);
    if (!st.things.some(t => t.type === 'boss')) out.push('there is no boss yet (place one with Things → Boss)');
    if (!st.start) out.push('there is no start point');
    for (const t of st.things) if (t.type.startsWith('enemy') && !st.enemies[Number(t.type.slice(5)) - 1]) out.push(`an enemy of kind ${t.type.slice(5)} is placed, but that kind is not set up (Enemies & boss)`);
    try { packStage(p, st, si + 1); } catch (e) { if (!out.length) out.push(e.message); }
    if (!out.length) probBox.append(h('div', { class: 'ok' }, '✓ This stage is ready to play.'));
    else probBox.append(h('div', { class: 'err' }, h('b', {}, 'To fix before playing:'), h('ul', {}, out.slice(0, 12).map(x => h('li', {}, x)))));
  };

  // ---- painting
  let painting = false;
  const at = e => {
    const r = cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) * (cv.width / r.width) / Z), y = Math.floor((e.clientY - r.top) * (cv.height / r.height) / Z);
    return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
  };
  const setTile = (x, y, t) => {
    const row = st.map[y];
    if (parseInt(row[x], 16) === t) return false;
    st.map[y] = row.slice(0, x) + t.toString(16) + row.slice(x + 1);
    return true;
  };
  let dragFrom = null;
  const apply = (pos, e, first) => {
    if (!pos) return;
    const right = e.buttons === 2 || e.button === 2;
    if (vs.mapTool === 'select') {
      if (!first) return;
      const idx = st.things.findIndex(t => t.x === pos.x && t.y === pos.y);
      if (idx >= 0) { dragFrom = { kind: 'thing', i: idx, x: pos.x, y: pos.y }; app.select({ kind: 'thing', i: idx }); }
      else if (st.start && st.start.x === pos.x && st.start.y === pos.y) { dragFrom = { kind: 'start', x: pos.x, y: pos.y }; app.select({ kind: 'start' }); }
      else app.select({ kind: 'cell', x: pos.x, y: pos.y });
      draw();
      return;
    }
    if (vs.mapTool === 'tile') {
      if (right) { vs.slot = parseInt(st.map[pos.y][pos.x], 16); renderPalette(); return; }
      if (first) app.change(() => {});
      if (setTile(pos.x, pos.y, vs.slot)) draw();
    } else if (vs.mapTool === 'fill') {
      if (!first) return;
      app.change(() => {});
      const from = parseInt(st.map[pos.y][pos.x], 16);
      if (from === vs.slot) return;
      const q = [pos];
      while (q.length) {
        const { x, y } = q.pop();
        if (x < 0 || y < 0 || x >= W || y >= H || parseInt(st.map[y][x], 16) !== from) continue;
        setTile(x, y, vs.slot);
        q.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
      }
      draw();
    } else if (vs.mapTool === 'thing') {
      if (!first) return;
      const idx = st.things.findIndex(t => t.x === pos.x && t.y === pos.y);
      if (right) { if (idx >= 0) { app.change(() => { st.things.splice(idx, 1); }); draw(); } return; }
      app.change(() => {
        if (vs.thing === 'start') { st.start = { x: pos.x, y: pos.y }; return; }
        if (idx >= 0) st.things.splice(idx, 1);
        if (vs.thing === 'boss') st.things = st.things.filter(t => t.type !== 'boss');
        const t = { type: vs.thing.startsWith('npc') ? 'npc' : vs.thing, x: pos.x, y: pos.y };
        if (vs.thing.startsWith('npc')) t.talker = Number(vs.thing.slice(3));
        st.things.push(t);
      });
      draw();
    }
  };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => { painting = true; apply(at(e), e, true); });
  cv.addEventListener('mousemove', e => {
    const pos = at(e);
    if (pos) {
      const r = Math.floor(pos.y / 7) * st.w + Math.floor(pos.x / 12);
      const t = parseInt(st.map[pos.y][pos.x], 16);
      const thing = st.things.find(tt => tt.x === pos.x && tt.y === pos.y);
      status.textContent = `screen ${r + 1}  ·  tile ${pos.x % 12 + 1},${pos.y % 7 + 1}  ·  slot ${t + 1} (${st.tiles[t]?.art || 'empty'}${st.tiles[t]?.flags?.length ? ': ' + st.tiles[t].flags.join(', ') : ''})${thing ? '  ·  ' + (THING_INFO[thing.type] || thing.type) : ''}`;
    }
    if (painting && vs.mapTool === 'tile') apply(pos, e, false);
  });
  window.onmouseup = e => {
    if (dragFrom) {
      const pos = at(e), d = dragFrom; dragFrom = null;
      if (pos && (pos.x !== d.x || pos.y !== d.y) && !st.things.some(t => t.x === pos.x && t.y === pos.y)) {
        app.change(() => { const o = d.kind === 'thing' ? st.things[d.i] : st.start; o.x = pos.x; o.y = pos.y; });
        draw(); app.select(app.sel);
      }
    }
    if (painting) { painting = false; checkProblems(); app.setDirty(true); }
  };

  // ---- palette
  const pal = h('div', { class: 'palette' });
  const renderPalette = () => {
    pal.innerHTML = '';
    pal.append(h('div', { class: 'toolrow' },
      [...(app.mode === 'pro' ? [['select', '⌖ Select']] : []), ['tile', '✎ Paint tiles'], ['fill', '▧ Fill'], ['thing', '★ Place things']].map(([id, label]) =>
        h('button', { class: 'tool' + (vs.mapTool === id ? ' on' : ''), onclick: () => { vs.mapTool = id; renderPalette(); } }, label)),
      h('div', { class: 'grow' }),
      h('label', { class: 'hint' }, 'Zoom ', select([[2, '2×'], [3, '3×'], [4, '4×'], [5, '5×']], vs.zoom, v => { vs.zoom = Number(v); app.render(); }))));
    if (vs.mapTool === 'select') {
      pal.append(h('div', { class: 'hint' }, 'Click a thing, the start point or a tile to see it in the Inspector. Drag a thing to move it.'));
    } else if (vs.mapTool !== 'thing') {
      const slots = h('div', { class: 'slots' });
      for (let i = 0; i < 15; i++) {
        const t = st.tiles[i];
        if (!t) continue;
        const c = document.createElement('canvas'); c.width = c.height = 32; c.className = 'pix';
        drawArt(c.getContext('2d'), tileRows(i), 0, 0, 4, { bg: LCD_BG });
        slots.append(h('button', { class: 'slot' + (vs.slot === i ? ' on' : ''), title: `${i + 1}: ${t.art} ${t.flags.join(', ')}`, onclick: () => { vs.slot = i; renderPalette(); } },
          c, h('span', {}, i + 1), t.flags.includes('solid') ? h('i', { class: 'flag' }, '■') : null));
      }
      pal.append(slots, h('div', { class: 'hint' }, 'Left-drag paints. Right-click picks the tile under the mouse. Set up the tiles (art and properties like Wall) in the Tiles tab.'));
    } else {
      const things = h('div', { class: 'things' });
      const opts = [['start', 'Start point'], ...st.enemies.map((e, i) => [`enemy${i + 1}`, `${e.name || 'Enemy ' + (i + 1)}`]),
        ['boss', `Boss: ${st.boss?.name || ''}`], ['key', 'Gate key'], ['vessel', 'Heart vessel'], ['stash', 'Gem stash'], ['gem', 'Gem'], ['heart', 'Heart'], ['boulder', 'Boulder'],
        ...st.talkers.map((t, i) => [`npc${i}`, `💬 ${t.name || 'Character ' + (i + 1)}`])];
      for (const [id, label] of opts) {
        let rows;
        if (id === 'start') rows = p.sprites[p.engineArt.player_0]?.rows;
        else rows = thingArt(p, st, { type: id.startsWith('npc') ? 'npc' : id, talker: Number(id.slice(3)) });
        const c = document.createElement('canvas'); c.width = c.height = 24; c.className = 'pix';
        if (rows) drawArt(c.getContext('2d'), rows.length > 8 ? rows.filter((_, i) => i % 2 === 0).map(r => [...r].filter((_, i) => i % 2 === 0).join('')) : rows, 0, 0, 3, { bg: LCD_BG });
        things.append(h('button', { class: 'thingbtn' + (vs.thing === id ? ' on' : ''), onclick: () => { vs.thing = id; renderPalette(); } }, c, label));
      }
      pal.append(things, h('div', { class: 'hint' }, `Click to place, right-click to remove. At most ${LIMITS.thingsPerScreen} things on one screen. Add characters in the Characters tab.`));
    }
  };
  if (vs.mapTool === 'select' && app.mode !== 'pro') vs.mapTool = 'tile';
  renderPalette();
  draw();
  checkProblems();
  body.append(h('div', { class: 'mapwrap' }, pal, h('div', { class: 'mapscroll' }, cv), status, probBox));
}

// ------------------------------------------------------------------ tiles
function tilesTab(app, body, st) {
  const p = app.project;
  body.append(h('p', { class: 'lead' }, 'A stage uses up to 15 tiles. Pick each slot\'s art and what it does. You can draw new tile art in Sprites & Tiles.'));
  const grid = h('div', { class: 'tilegrid' });
  for (let i = 0; i < 15; i++) {
    const t = st.tiles[i];
    const note = i === 11 || i === 12 ? 'Slots 12 and 13 swap places on the stage beat (set the beat in Size & settings): rising lava, timed gates.'
      : i === 13 || i === 14 ? 'Slots 14 and 15 swap when a Switch tile is hit: gates that open, bridges that appear.' : null;
    if (!t) {
      grid.append(h('div', { class: 'card inner tileslot empty' }, h('b', {}, `Slot ${i + 1}`), note ? h('div', { class: 'hint' }, note) : null,
        h('button', { onclick: () => app.change(pp => {
          const tl = pp.stages[app.stageIndex].tiles;
          while (tl.length < i) tl.push({ art: 'blank', flags: ['solid'] });
          tl[i] = { art: 'grass' in pp.tiles ? 'grass' : Object.keys(pp.tiles)[0], flags: [] };
        }, { rerender: true }) }, '+ Use this slot')));
      continue;
    }
    const flags = h('div', { class: 'flags' }, TILE_FLAG_INFO.map(([f, label, tip]) =>
      h('label', { title: tip, class: 'flag' + (t.flags.includes(f) ? ' on' : '') },
        h('input', { type: 'checkbox', checked: t.flags.includes(f), onchange: e => app.change(pp => {
          const tt = pp.stages[app.stageIndex].tiles[i];
          tt.flags = e.target.checked ? [...tt.flags, f] : tt.flags.filter(x => x !== f);
        }, { rerender: true }) }), ' ' + label)));
    grid.append(h('div', { class: 'card inner tileslot' },
      h('div', { class: 'rowhead' }, h('b', {}, `Slot ${i + 1}`), i === 0 ? h('span', { class: 'hint' }, ' (also the floor under things)') : null, h('div', { class: 'grow' }),
        i === st.tiles.length - 1 && i > 0 ? h('button', { class: 'small', onclick: () => app.change(pp => { pp.stages[app.stageIndex].tiles.pop(); }, { rerender: true }) }, 'Remove') : null),
      artPicker(app, 'tile', t.art, v => app.change(pp => { pp.stages[app.stageIndex].tiles[i].art = v; }, { rerender: true }), { allowBlank: true, scale: 5 }),
      h('button', { class: 'small link', onclick: () => app.go('art', { viewState: Object.assign(app.viewState, { artKind: 'tile', artSel: t.art }) }) }, 'Edit this art'),
      flags, note ? h('div', { class: 'hint' }, note) : null,
      t.flags.includes('ice') && t.flags.includes('slow') ? h('div', { class: 'hint' }, `Conveyor: pushes ${['down', 'up', 'left', 'right'][i & 3]} (from the slot number).`) : null));
  }
  body.append(grid);
  body.append(section('Boss gate', field('Tile that shuts the boss arena', select(st.tiles.map((t, i) => [i, `Slot ${i + 1}: ${t.art}`]), st.shut,
    v => app.change(pp => { pp.stages[app.stageIndex].shut = Number(v); })), 'Must be a Wall. When the player walks into the boss screen, every open edge turns into this tile until the boss is beaten.')));
}

// ------------------------------------------------------------------ enemies
function enemiesTab(app, body, st) {
  const S = fn => app.change(pp => fn(pp.stages[app.stageIndex]), { rerender: true });
  const S0 = fn => app.change(pp => fn(pp.stages[app.stageIndex]));
  const cards = h('div', { class: 'grid2' });
  st.enemies.forEach((e, i) => {
    cards.append(h('div', { class: 'card inner' },
      h('div', { class: 'rowhead' }, h('b', {}, `Enemy kind ${i + 1}`), h('div', { class: 'grow' }),
        h('button', { class: 'small danger', onclick: () => S(s => { s.enemies.splice(i, 1); s.things = s.things.filter(t => t.type !== `enemy${i + 1}`).map(t => {
          const k = t.type.startsWith('enemy') ? Number(t.type.slice(5)) : 0;
          return k > i + 1 ? { ...t, type: `enemy${k - 1}` } : t;
        }); }) }, 'Remove')),
      h('div', { class: 'grid2 tight' },
        field('Name', h('input', { value: e.name || '', onchange: ev => S0(s => { s.enemies[i].name = ev.target.value; }) }), 'For you; the turn-based battle shows "FOE".'),
        field('Frames', h('div', { class: 'artpair' },
          artPicker(app, 'sprite', e.art[0], v => S(s => { s.enemies[i].art[0] = v; })),
          artPicker(app, 'sprite', e.art[1], v => S(s => { s.enemies[i].art[1] = v; })))),
        field('Behavior', select(Object.keys(BEHAVIORS).map(b => [b, `${b}: ${BEHAVIOR_INFO[b]}`]), e.behavior, v => S0(s => { s.enemies[i].behavior = v; }))),
        field('Hit points', numField({ value: e.hp, min: 1, max: 99, onChange: v => S0(s => { s.enemies[i].hp = v; }) })),
        field('Speed', select(SPEED, e.speed || 0, v => S0(s => { s.enemies[i].speed = Number(v); }))),
        field('Extras', h('div', { class: 'flags' }, Object.keys(ENEMY_FLAGS).map(f => h('label', { class: 'flag' },
          h('input', { type: 'checkbox', checked: e.flags.includes(f), onchange: ev => S0(s => {
            const en = s.enemies[i]; en.flags = ev.target.checked ? [...en.flags, f] : en.flags.filter(x => x !== f);
          }) }), ' ', { armor: 'Armored front', fly: 'Flies over pits', shoot: 'Walkers shoot' }[f])))))));
  });
  body.append(section('Enemies (up to 4 kinds a stage)', cards,
    st.enemies.length < 4 ? h('button', { onclick: () => S(s => {
      const prev = s.enemies[s.enemies.length - 1];
      s.enemies.push(prev ? clone(prev) : { name: 'FOE', art: defaultEnemyArt(app.project), behavior: 'walk', hp: 2, speed: 1, flags: [] });
      s.enemies[s.enemies.length - 1].name = 'NEW FOE';
    }) }, '+ Add enemy kind') : null));

  const b = st.boss;
  const scripts = h('div', { class: 'scripts' });
  b.scripts.forEach((scr, pi) => {
    const rows = h('div', { class: 'moves' });
    scr.forEach(([pat, val], mi) => rows.append(h('div', { class: 'move' },
      select(Object.keys(BOSS_PATTERNS).map(k => [k, `${k}: ${PATTERN_INFO[k]}`]), pat, v => S0(s => { s.boss.scripts[pi][mi][0] = v; })),
      numField({ value: val, min: 0, max: 255, width: 60, onChange: v => S0(s => { s.boss.scripts[pi][mi][1] = v; }) }),
      h('button', { class: 'small', onclick: () => S(s => { s.boss.scripts[pi].splice(mi, 1); }) }, '✕'))));
    scripts.append(h('div', { class: 'card inner' },
      h('div', { class: 'rowhead' }, h('b', {}, `Phase ${pi + 1}`), h('span', { class: 'hint' }, pi === 0 ? ' from full health' : ` from ${pi === 1 ? b.phase2 : b.phase3} HP down`),
        h('div', { class: 'grow' }), pi > 0 ? h('button', { class: 'small', onclick: () => S(s => { s.boss.scripts.splice(pi, 1); }) }, 'Remove phase') : null),
      rows, h('button', { class: 'small', onclick: () => S(s => { s.boss.scripts[pi].push(['stalk', 40]); }) }, '+ Move')));
  });
  body.append(section('Boss',
    h('div', { class: 'grid2 tight' },
      field('Name', h('input', { value: b.name || '', onchange: ev => S0(s => { s.boss.name = ev.target.value; }) })),
      field('Frames (16×16)', h('div', { class: 'artpair' },
        artPicker(app, 'sprite16', b.art[0], v => S(s => { s.boss.art[0] = v; })),
        artPicker(app, 'sprite16', b.art[1], v => S(s => { s.boss.art[1] = v; })))),
      field('Hit points', numField({ value: b.hp, min: 1, max: 99, onChange: v => S0(s => { s.boss.hp = v; }) })),
      field('Phase 2 starts at HP', numField({ value: b.phase2 || 0, min: 0, max: 99, onChange: v => S0(s => { s.boss.phase2 = v; }) }), '0 = no phase 2'),
      field('Phase 3 starts at HP', numField({ value: b.phase3 || 0, min: 0, max: 99, onChange: v => S0(s => { s.boss.phase3 = v; }) }), '0 = no phase 3'),
      field('Speed', select([[0, 'Fast'], [1, 'Normal'], [3, 'Slow']], b.speed ?? 1, v => S0(s => { s.boss.speed = Number(v); }))),
      field('Summons enemy kind', select([1, 2, 3, 4].map(k => [k, `${k}: ${st.enemies[k - 1]?.name || '(not set up)'}`]), b.summon ?? 1, v => S0(s => { s.boss.summon = Number(v); }))),
      field('Extras', h('div', { class: 'flags' }, Object.keys(BOSS_FLAGS).map(f => h('label', { class: 'flag' },
        h('input', { type: 'checkbox', checked: b.flags.includes(f), onchange: ev => S0(s => {
          s.boss.flags = ev.target.checked ? [...s.boss.flags, f] : s.boss.flags.filter(x => x !== f);
        }) }), ' ', { stun: 'Only hurt while stunned (after a charge into a wall)', trail: 'Charges leave flames', fly: 'Flies over pits' }[f]))))),
    app.project.game.combat === 'turn' ? h('p', { class: 'hint' }, 'Turn-based games use only the boss art and hit points; the moves below are for real-time games.') : null,
    h('h4', {}, 'Moves (each phase repeats its list)'), scripts,
    b.scripts.length < 3 ? h('button', { onclick: () => S(s => { s.boss.scripts.push(clone(s.boss.scripts[s.boss.scripts.length - 1])); }) }, '+ Add phase') : null));
}

// ------------------------------------------------------------------ characters
function talkTab(app, body, st) {
  const S = fn => app.change(pp => fn(pp.stages[app.stageIndex]), { rerender: true });
  const S0 = fn => app.change(pp => fn(pp.stages[app.stageIndex]));
  body.append(h('p', { class: 'lead' }, 'Characters and signs say something when the player stands next to them and presses 2ND. Each can say several pages. Place them on the map with Place things.'));
  st.talkers.forEach((t, i) => {
    const placed = st.things.filter(x => x.type === 'npc' && (x.talker | 0) === i).length;
    const pages = h('div', { class: 'pages' });
    t.pages.forEach((pg, pi) => pages.append(h('div', { class: 'page' },
      h('div', { class: 'rowhead' }, h('b', {}, `Page ${pi + 1}`), h('div', { class: 'grow' }),
        t.pages.length > 1 ? h('button', { class: 'small', onclick: () => S(s => { s.talkers[i].pages.splice(pi, 1); }) }, 'Remove page') : null),
      textField({ value: pg, onChange: v => S0(s => { s.talkers[i].pages[pi] = v; }) }))));
    body.append(h('div', { class: 'card' },
      h('div', { class: 'rowhead' },
        h('input', { class: 'h3input', value: t.name, onchange: e => S0(s => { s.talkers[i].name = e.target.value; }) }),
        artPicker(app, 'sprite', t.art, v => S(s => { s.talkers[i].art = v; })),
        h('span', { class: 'hint' }, placed ? `placed ${placed}× on the map` : 'not on the map yet'),
        h('div', { class: 'grow' }),
        h('button', { class: 'small', onclick: () => { app.viewState.stageTab = 'map'; app.viewState.mapTool = 'thing'; app.viewState.thing = 'npc' + i; app.render(); } }, 'Place on map'),
        h('button', { class: 'small danger', onclick: () => S(s => {
          s.talkers.splice(i, 1);
          s.things = s.things.filter(x => !(x.type === 'npc' && (x.talker | 0) === i)).map(x => x.type === 'npc' && x.talker > i ? { ...x, talker: x.talker - 1 } : x);
        }) }, 'Delete')),
      pages,
      h('button', { class: 'small', onclick: () => S(s => { s.talkers[i].pages.push(''); }) }, '+ Add page')));
  });
  body.append(h('button', { onclick: () => S(s => {
    const art = app.project.sprites.villager ? 'villager' : Object.keys(app.project.sprites).find(k => app.project.sprites[k].size === 8);
    s.talkers.push({ name: 'NEW CHARACTER', art, pages: ['HELLO!'] });
  }) }, '+ Add character or sign'));
}

// ------------------------------------------------------------------ texts
function textTab(app, body, st) {
  const S0 = fn => app.change(pp => fn(pp.stages[app.stageIndex]));
  body.append(section('Stage name', textField({ value: st.name, maxw: 22, lines: 1, preview: false, onChange: v => S0(s => { s.name = v; }) }),
    h('p', { class: 'hint' }, 'Shown on the status screen (MODE).')));
  body.append(section('When the stage starts', textField({ value: st.intro, onChange: v => S0(s => { s.intro = v; }) })));
  body.append(section('When the boss gate shuts', textField({ value: st.bossText, onChange: v => S0(s => { s.bossText = v; }) })));
  body.append(section('When the boss is beaten', textField({ value: st.clear, onChange: v => S0(s => { s.clear = v; }) })));
}

// ------------------------------------------------------------------ settings
function resizeStage(s, w, h) {
  const oldW = s.w * 12, oldH = s.h * 7, W = w * 12, H = h * 7;
  const wall = Math.max(0, s.tiles.findIndex(t => t.flags.includes('solid') && !t.flags.includes('door')));
  const map = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      if (x < oldW && y < oldH) row += s.map[y][x];
      else {
        const lx = x % 12, ly = y % 7;
        row += (lx === 0 || lx === 11 || ly === 0 || ly === 6) ? wall.toString(16) : '0';
      }
    }
    map.push(row);
  }
  s.map = map;
  const n = w * h;
  s.things = s.things.filter(t => t.x < W && t.y < H);
  if (s.start && (s.start.x >= W || s.start.y >= H)) s.start = { x: 1, y: 1 };
  s.dark = s.dark.map(r => ({ r, x: r % s.w, y: Math.floor(r / s.w) })).filter(o => o.x < w && o.y < h).map(o => o.y * w + o.x);
  const wind = {};
  for (const [r, d] of Object.entries(s.wind)) { const x = r % s.w, y = Math.floor(r / s.w); if (x < w && y < h) wind[y * w + x] = d; }
  s.wind = wind;
  s.w = w; s.h = h;
  if (n > LIMITS.maxScreens) throw new Error('too many screens');
}

function settingsTab(app, body, st) {
  const S = fn => app.change(pp => fn(pp.stages[app.stageIndex]), { rerender: true });
  let nw = st.w, nh = st.h;
  body.append(section('Size',
    h('div', { class: 'rowhead' },
      field('Screens across', numField({ value: st.w, min: 1, max: 8, onChange: v => { nw = v; } })),
      field('Screens down', numField({ value: st.h, min: 1, max: 8, onChange: v => { nh = v; } })),
      h('button', { onclick: async () => {
        if (nw * nh > LIMITS.maxScreens) return toast(`At most ${LIMITS.maxScreens} screens in a stage`, 'error');
        if (nw < st.w || nh < st.h) {
          const ok = await modal('Make the stage smaller?', h('p', {}, 'Screens outside the new size are removed (Ctrl+Z undoes it).'), [['Resize', true, 'danger'], ['Cancel', false]]);
          if (!ok) return;
        }
        S(s => resizeStage(s, nw, nh));
      } }, 'Resize')),
    h('p', { class: 'hint' }, `A screen is 12 × 7 tiles, the whole calculator display. Up to ${LIMITS.maxScreens} screens; the stage file must stay under ${LIMITS.stageBytes} bytes. New screens get a wall border: open exits where you want them.`)));
  body.append(section('Stage beat',
    field('Beat', select([[0, 'Off'], [31, 'Fast'], [63, 'Medium'], [127, 'Slow']], st.pulse || 0, v => S(s => { s.pulse = Number(v); })),
      'Tile slots 12 and 13 swap on every beat (rising lava, timed gates).')));
  const n = st.w * st.h;
  const grid = h('div', { class: 'screengrid', style: { gridTemplateColumns: `repeat(${st.w}, 150px)` } });
  for (let r = 0; r < n; r++) {
    grid.append(h('div', { class: 'card inner screencell' }, h('b', {}, `Screen ${r + 1}`),
      h('label', { class: 'flag' }, h('input', { type: 'checkbox', checked: st.dark.includes(r), onchange: e => S(s => {
        s.dark = e.target.checked ? [...s.dark, r] : s.dark.filter(x => x !== r);
      }) }), ' Dark'),
      field('Wind', select([['', 'None'], ...Object.keys(WIND_DIRS).map(d => [d, d])], st.wind[String(r)] || '', v => S(s => {
        if (v) s.wind[String(r)] = v; else delete s.wind[String(r)];
      })))));
  }
  body.append(section('Screens', h('p', { class: 'hint' }, 'Dark screens show only a small window around the player until a Switch tile (a lamp) is hit there. Wind pushes the player on a beat.'), grid));
}

export { thingArt, mapTab, tilesTab, enemiesTab, talkTab, textTab, settingsTab, TABS };
