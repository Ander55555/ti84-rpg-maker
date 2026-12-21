// The Inspector dock: the properties of whatever is selected in the Scene
// dock, the FileSystem dock or on the map.
import { h, select, numField } from '../ui.js';
import { artPicker } from '../pickers.js';
import { TILE_FLAG_INFO, THING_INFO, THING_TYPES } from '../../core/defs.js';
import { tilesTab, enemiesTab, talkTab, textTab, settingsTab } from '../views/stage.js';
import * as gameView from '../views/game.js';

const prop = (label, control, hint) => h('div', { class: 'prop' }, h('label', {}, label), h('div', { class: 'pv' }, control), hint ? h('div', { class: 'hint pv2' }, hint) : null);

export function renderInspector(app, box) {
  const p = app.project, st = app.stage(), si = app.stageIndex;
  const sel = app.sel || { kind: 'stage' };
  const S = (fn, rerender = true) => app.change(pp => fn(pp.stages[si]), { rerender });
  const head = (icon, title, sub) => box.append(h('div', { class: 'insp-head' }, h('span', { class: 'ico' }, icon), h('b', {}, title), sub ? h('span', { class: 'hint' }, sub) : null));
  const body = h('div', { class: 'insp-body' });
  const add = body.append.bind(body);
  body.append = (...kids) => add(...kids.filter(k => k !== null && k !== undefined && k !== false));

  switch (sel.kind) {
    case 'thing': {
      const t = st.things[sel.i];
      if (!t) { app.sel = null; return renderInspector(app, box); }
      head('★', THING_INFO[t.type] || t.type, `things[${sel.i}]`);
      const types = Object.keys(THING_TYPES).filter(k => k !== 'npc' || st.talkers.length);
      body.append(
        prop('Type', select(types.map(k => [k, THING_INFO[k] || k]), t.type, v => S(s => { s.things[sel.i].type = v; if (v === 'npc') s.things[sel.i].talker = 0; }))),
        prop('X', numField({ value: t.x, min: 0, max: st.w * 12 - 1, onChange: v => S(s => { s.things[sel.i].x = v; }) }), `screen column ${t.x % 12 + 1}`),
        prop('Y', numField({ value: t.y, min: 0, max: st.h * 7 - 1, onChange: v => S(s => { s.things[sel.i].y = v; }) }), `screen row ${t.y % 7 + 1}`),
        t.type === 'npc' ? prop('Character', select(st.talkers.map((c, i) => [i, c.name]), t.talker | 0, v => S(s => { s.things[sel.i].talker = Number(v); }))) : null,
        h('div', { class: 'toolrow' },
          h('button', { class: 'small danger', onclick: () => { S(s => { s.things.splice(sel.i, 1); }, false); app.select(null, true); } }, 'Delete')));
      if (t.type.startsWith('enemy') || t.type === 'boss') body.append(h('h4', {}, 'Enemies & boss of this stage'), sub(enemiesTab));
      if (t.type === 'npc') body.append(h('h4', {}, 'Characters'), sub(talkTab));
      break;
    }
    case 'start':
      head('⌂', 'Player start');
      body.append(prop('X', numField({ value: st.start.x, min: 0, max: st.w * 12 - 1, onChange: v => S(s => { s.start.x = v; }) })),
        prop('Y', numField({ value: st.start.y, min: 0, max: st.h * 7 - 1, onChange: v => S(s => { s.start.y = v; }) })));
      break;
    case 'cell':
    case 'tile': {
      const i = sel.kind === 'cell' ? parseInt(st.map[sel.y][sel.x], 16) : sel.i;
      const t = st.tiles[i];
      head('▦', `Tile slot ${i + 1}`, sel.kind === 'cell' ? `at ${sel.x},${sel.y}` : '');
      if (!t) { body.append(h('p', { class: 'hint' }, 'This slot is not used.')); break; }
      body.append(
        prop('Art', artPicker(app, 'tile', t.art, v => S(s => { s.tiles[i].art = v; }), { allowBlank: true, scale: 4 })),
        prop('Properties', h('div', { class: 'flags col' }, TILE_FLAG_INFO.map(([f, label, tip]) =>
          h('label', { title: tip, class: 'flag' + (t.flags.includes(f) ? ' on' : '') },
            h('input', { type: 'checkbox', checked: t.flags.includes(f), onchange: e => S(s => {
              const tt = s.tiles[i]; tt.flags = e.target.checked ? [...tt.flags, f] : tt.flags.filter(x => x !== f);
            }) }), ' ' + label)))),
        h('div', { class: 'toolrow' }, h('button', { class: 'small', onclick: () => app.go('art', { viewState: Object.assign(app.viewState, { artKind: 'tile', artSel: t.art }) }) }, 'Edit art')));
      break;
    }
    case 'tiles': head('▦', 'Tiles', `${st.tiles.length} of 15 slots`); body.append(sub(tilesTab)); break;
    case 'enemies': head('☠', 'Enemies & boss'); body.append(sub(enemiesTab)); break;
    case 'talkers': head('💬', 'Characters'); body.append(sub(talkTab)); break;
    case 'texts': head('✉', 'Stage text'); body.append(sub(textTab)); break;
    case 'game': head('⚙', 'Project settings'); { const d = h('div'); gameView.render(app, d); body.append(d); } break;
    case 'script': {
      const all = app.engine();
      const text = all[sel.file] ?? '';
      const changed = p.engineOverrides?.[sel.file] !== undefined;
      head('📄', sel.file, app.engineFiles[sel.file] ? (changed ? 'changed in this project' : 'built in') : (sel.generated ? 'generated, read only' : 'your file'));
      body.append(prop('Lines', h('span', {}, String(text.split('\n').length))),
        prop('Size', h('span', {}, `${text.length} characters`)),
        h('p', { class: 'hint' }, 'Click a line number next to a label to stop the game there when you play (a breakpoint). The Debugger panel shows the registers and memory.'));
      break;
    }
    default: {
      head('◆', `Stage ${si + 1}`, st.name);
      body.append(sub(settingsTab));
    }
  }
  box.append(body);

  function sub(tab) { const d = h('div', { class: 'insp-sub' }); tab(app, d, st, si); return d; }
}

export { prop };
