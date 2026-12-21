// Advanced mode: an editor laid out like a game engine. Scene and
// FileSystem docks on the left, the workspace in the middle (2D map,
// Script, Art, Text, Play, Project, Export, Help), the Inspector on the
// right, and Output / Debugger / Problems along the bottom.
import { h, select, toast, modal } from '../ui.js';
import { THING_INFO } from '../../core/defs.js';
import { StageLayout, packStage } from '../../core/pack.js';
import { buildProject } from '../../core/build.js';
import { engineFeatures, genConfigInc, genNamesInc } from '../../core/config.js';
import { genDataInc } from '../../core/pack.js';
import { addStarterStage } from '../../core/templates.js';
import { mapTab } from '../views/stage.js';
import * as artView from '../views/art.js';
import * as dialogueView from '../views/dialogue.js';
import * as playView from '../views/play.js';
import * as exportView from '../views/export.js';
import * as gameView from '../views/game.js';
import * as helpView from '../views/help.js';
import { renderInspector } from './inspector.js';
import { codeEditor, fileLabels } from './codeedit.js';
import { renderDebugger } from './debugger.js';

export const WORKSPACES = [
  ['stages', '2D'], ['advanced', 'Script'], ['art', 'Art'], ['dialogue', 'Text'],
  ['play', '▶ Play'], ['game', 'Project'], ['export', 'Export'], ['help', 'Help'],
];
const GENERATED = ['config.inc', 'names.inc', 'data.inc'];

export function renderPro(app, root) {
  const vs = app.viewState;
  if (!WORKSPACES.some(w => w[0] === app.view)) app.view = 'stages';
  root.innerHTML = '';
  const scene = h('div', { class: 'dock-body tree' });
  const files = h('div', { class: 'dock-body tree' });
  const insp = h('div', { class: 'dock-body insp' });
  const center = h('div', { class: 'ws-body' });
  const bottom = h('div', { class: 'bp-body' });
  app.proParts = { scene, files, insp, center, bottom };

  const wsbar = h('div', { class: 'ws-bar' }, WORKSPACES.map(([id, label]) =>
    h('button', { class: 'ws-tab' + (app.view === id ? ' on' : ''), onclick: () => app.go(id) }, label)));
  vs.bottomTab = vs.bottomTab || 'output';
  const bpbar = h('div', { class: 'bp-bar' },
    [['output', 'Output'], ['debugger', 'Debugger'], ['problems', 'Problems']].map(([id, label]) =>
      h('button', { class: 'bp-tab' + (vs.bottomTab === id ? ' on' : ''), onclick: () => { vs.bottomTab = id; renderBottom(app); bpbar.querySelectorAll('.bp-tab').forEach(b => b.classList.toggle('on', b.textContent === label)); } }, label)),
    h('div', { class: 'grow' }),
    h('button', { class: 'small', title: 'Assemble the engine and pack every stage (Ctrl+B)', onclick: () => checkBuild(app) }, '⚒ Build'));

  root.append(h('div', { class: 'pro' },
    h('div', { class: 'dock left' },
      h('div', { class: 'dock-panel' }, h('div', { class: 'dock-title' }, 'Scene'), scene),
      h('div', { class: 'dock-panel' }, h('div', { class: 'dock-title' }, 'FileSystem'), files)),
    h('div', { class: 'midcol' },
      h('div', { class: 'ws' }, wsbar, center),
      h('div', { class: 'bp' }, bpbar, bottom)),
    h('div', { class: 'dock right' },
      h('div', { class: 'dock-panel grow1' }, h('div', { class: 'dock-title' }, 'Inspector'), insp))));

  renderCenter(app);
  renderDocks(app);
  renderBottom(app);
}

// the docks only (after a selection change, so the map keeps its state)
export function renderDocks(app) {
  const { scene, files, insp } = app.proParts;
  scene.innerHTML = ''; files.innerHTML = ''; insp.innerHTML = '';
  renderScene(app, scene);
  renderFiles(app, files);
  try { renderInspector(app, insp); } catch (e) { console.error(e); insp.append(h('div', { class: 'err' }, e.message)); }
}

function node(label, { icon = '', on = false, depth = 0, onclick, extra, title } = {}) {
  return h('div', { class: 'tn' + (on ? ' on' : ''), style: { paddingLeft: (6 + depth * 14) + 'px' }, onclick, title },
    h('span', { class: 'ico' }, icon), h('span', { class: 'tl' }, label), extra || null);
}
const same = (a, b) => a && b && a.kind === b.kind && a.i === b.i && a.file === b.file;

function renderScene(app, box) {
  const p = app.project, st = app.stage(), si = app.stageIndex, sel = app.sel || { kind: 'stage' };
  const pick = (s, ws) => () => { if (ws && app.view !== ws) { app.sel = s; app.go(ws); } else app.select(s); };
  box.append(h('div', { class: 'tree-tools' },
    select(p.stages.map((s, i) => [i, `${i + 1}. ${s.name}`]), si, v => { app.sel = null; app.go(app.view, { stageIndex: Number(v) }); }),
    h('button', { class: 'small', title: 'Add a stage', onclick: () => { app.change(pp => { addStarterStage(pp); }); app.sel = null; app.go('stages', { stageIndex: p.stages.length - 1 }); } }, '+')));
  box.append(node(`Stage ${si + 1}`, { icon: '◆', on: sel.kind === 'stage', onclick: pick({ kind: 'stage' }, 'stages') }));
  box.append(node(`TileMap  ${st.w}×${st.h} screens`, { icon: '▦', depth: 1, on: sel.kind === 'cell', onclick: pick({ kind: 'stage' }, 'stages') }));
  box.append(node('Tiles', { icon: '▤', depth: 1, on: sel.kind === 'tiles', onclick: pick({ kind: 'tiles' }) }));
  st.tiles.forEach((t, i) => box.append(node(`${i + 1}: ${t.art}${t.flags.length ? '  [' + t.flags.join(',') + ']' : ''}`, { depth: 2, on: same(sel, { kind: 'tile', i }), onclick: pick({ kind: 'tile', i }) })));
  if (st.start) box.append(node('Player start', { icon: '⌂', depth: 1, on: sel.kind === 'start', onclick: pick({ kind: 'start' }, 'stages') }));
  box.append(node(`Things (${st.things.length})`, { icon: '★', depth: 1 }));
  st.things.forEach((t, i) => {
    let name = THING_INFO[t.type] || t.type;
    if (t.type.startsWith('enemy')) name = st.enemies[Number(t.type.slice(5)) - 1]?.name || name;
    if (t.type === 'boss') name = 'Boss ' + (st.boss?.name || '');
    if (t.type === 'npc') name = st.talkers[t.talker | 0]?.name || name;
    box.append(node(`${name}  (${t.x},${t.y})`, { depth: 2, on: same(sel, { kind: 'thing', i }), onclick: pick({ kind: 'thing', i }, 'stages') }));
  });
  box.append(node(`Enemies & boss`, { icon: '☠', depth: 1, on: sel.kind === 'enemies', onclick: pick({ kind: 'enemies' }) }));
  box.append(node(`Characters (${st.talkers.length})`, { icon: '💬', depth: 1, on: sel.kind === 'talkers', onclick: pick({ kind: 'talkers' }) }));
  box.append(node('Stage text', { icon: '✉', depth: 1, on: sel.kind === 'texts', onclick: pick({ kind: 'texts' }) }));
}

function renderFiles(app, box) {
  const p = app.project, sel = app.sel || {}, vs = app.viewState;
  const all = app.engine();
  box.append(node('res://', { icon: '📁' }));
  box.append(node('project.t84rpg', { icon: '⚙', depth: 1, title: 'Project settings: names, combat, rules, upgrades', on: app.view === 'game', onclick: () => app.go('game') }));
  box.append(node('stages/', { icon: '📁', depth: 1 }));
  p.stages.forEach((s, i) => box.append(node(`stage${i + 1}.stage`, { icon: '◆', depth: 2, title: s.name, on: app.view === 'stages' && i === app.stageIndex,
    onclick: () => { app.sel = null; app.go('stages', { stageIndex: i }); } })));
  box.append(node('art/', { icon: '📁', depth: 1, on: app.view === 'art', onclick: () => app.go('art') }));
  for (const [k, label] of [['sprite', 'sprites 8×8'], ['sprite16', 'bosses 16×16'], ['tile', 'tiles'], ['engine', 'player & items']]) {
    box.append(node(label, { icon: '🖼', depth: 2, on: app.view === 'art' && vs.artKind === k, onclick: () => { vs.artKind = k; vs.artSel = null; app.go('art'); } }));
  }
  box.append(node('text/dialogue', { icon: '✉', depth: 1, on: app.view === 'dialogue', onclick: () => app.go('dialogue') }));
  box.append(node('engine/', { icon: '📁', depth: 1 }));
  for (const f of Object.keys(all).sort((a, b) => (a === 'engine.asm' ? -1 : b === 'engine.asm' ? 1 : a.localeCompare(b)))) {
    const changed = p.engineOverrides?.[f] !== undefined;
    box.append(node(f, { icon: '📄', depth: 2, on: app.view === 'advanced' && vs.scriptFile === f,
      extra: changed ? h('span', { class: 'badge' }, app.engineFiles[f] ? '●' : 'new') : null,
      onclick: () => openScript(app, f) }));
  }
  box.append(node('generated/', { icon: '📁', depth: 1, title: 'Made for each build from the project. Read only.' }));
  for (const f of GENERATED) box.append(node(f, { icon: '📄', depth: 2, on: app.view === 'advanced' && vs.scriptFile === f, onclick: () => openScript(app, f) }));
}

export function openScript(app, file, line) {
  const vs = app.viewState;
  vs.scriptTabs = vs.scriptTabs || [];
  if (!vs.scriptTabs.includes(file)) vs.scriptTabs.push(file);
  vs.scriptFile = file;
  vs.scriptLine = line;
  app.sel = { kind: 'script', file, generated: GENERATED.includes(file) };
  app.go('advanced');
}

// ------------------------------------------------------------ center
function renderCenter(app) {
  const { center } = app.proParts;
  center.innerHTML = '';
  center.className = 'ws-body ws-' + app.view;
  const p = app.project, st = app.stage(), si = app.stageIndex;
  try {
    if (app.view === 'stages') { mapTab(app, center, st, si); }
    else if (app.view === 'advanced') scriptWorkspace(app, center);
    else if (app.view === 'art') artView.render(app, center);
    else if (app.view === 'dialogue') dialogueView.render(app, center);
    else if (app.view === 'play') playView.render(app, center, { compact: true });
    else if (app.view === 'game') gameView.render(app, center);
    else if (app.view === 'export') exportView.render(app, center);
    else if (app.view === 'help') helpView.render(app, center);
  } catch (e) { console.error(e); center.append(h('div', { class: 'card errbox' }, 'Something went wrong showing this: ' + e.message)); }
  void p;
}

function generated(app, f) {
  const p = app.project, feat = engineFeatures(p);
  try { return f === 'config.inc' ? genConfigInc(p, feat) : f === 'names.inc' ? genNamesInc(p) : genDataInc(p, feat); }
  catch (e) { return '; could not make ' + f + ': ' + e.message; }
}

function scriptWorkspace(app, box) {
  const p = app.project, vs = app.viewState;
  const all = app.engine();
  vs.scriptTabs = (vs.scriptTabs || []).filter(f => all[f] !== undefined || GENERATED.includes(f));
  if (!vs.scriptFile || !vs.scriptTabs.includes(vs.scriptFile)) {
    vs.scriptFile = 'combat_' + (p.game.combat === 'turn' ? 'turn' : 'realtime') + '.asm';
    if (!vs.scriptTabs.includes(vs.scriptFile)) vs.scriptTabs.push(vs.scriptFile);
  }
  const cur = vs.scriptFile, ro = GENERATED.includes(cur);
  const tabs = h('div', { class: 'ed-tabs' }, vs.scriptTabs.map(f => h('div', { class: 'ed-tab' + (f === cur ? ' on' : ''), onclick: () => openScript(app, f) },
    f + (p.engineOverrides?.[f] !== undefined && app.engineFiles[f] ? ' ●' : ''),
    h('span', { class: 'x', title: 'Close', onclick: e => { e.stopPropagation(); vs.scriptTabs = vs.scriptTabs.filter(x => x !== f); if (vs.scriptFile === f) vs.scriptFile = vs.scriptTabs[0]; app.render(); } }, '×'))));
  const text = ro ? generated(app, cur) : all[cur];
  const errLine = app.lastError?.file === cur ? app.lastError.line : undefined;
  let saveTimer = 0;
  const ed = codeEditor({
    value: text, readOnly: ro, errorLine: errLine,
    breakpoints: app.breakpoints,
    onToggleBreak: name => { app.toggleBreak(name); },
    gotoLine: vs.scriptLine,
    onChange: v => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        app.change(pp => { if (v === app.engineFiles[cur]) delete pp.engineOverrides[cur]; else pp.engineOverrides[cur] = v; });
      }, 400);
    },
  });
  vs.scriptLine = undefined;
  const outline = h('div', { class: 'ed-outline' }, h('div', { class: 'dock-title' }, 'Labels'));
  const fillOutline = () => {
    for (const l of fileLabels(ed.value())) outline.append(h('div', { class: 'tn' + (app.breakpoints.has(l.name) ? ' bp' : ''), onclick: () => ed.gotoLine(l.line) }, l.name));
  };
  fillOutline();
  const changed = p.engineOverrides?.[cur] !== undefined;
  const toolbar = h('div', { class: 'ed-toolbar' },
    h('button', { class: 'small', onclick: async () => {
      const inp = h('input', { value: 'my_code.asm' });
      const nm = await modal('New script', h('div', {}, inp,
        h('p', { class: 'hint' }, 'A new .asm or .inc file for this game. Include it from engine.asm, for example: include "my_code.asm". To write your own combat, copy combat_realtime.asm or combat_turn.asm into it and change the IF near code_end in engine.asm.')),
      [['Create', () => inp.value.trim(), 'primary'], ['Cancel', null]]);
      if (!nm) return;
      if (!/^[A-Za-z0-9_.-]+\.(asm|inc)$/.test(nm) || all[nm] !== undefined || GENERATED.includes(nm)) return toast('Use a new name like my_code.asm', 'error');
      app.change(pp => { pp.engineOverrides[nm] = `; ${nm}\n; Your own code. Include it from engine.asm.\n`; });
      openScript(app, nm);
    } }, '+ New script'),
    !ro && changed && app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => { app.change(pp => { delete pp.engineOverrides[cur]; }, { rerender: true }); toast('Back to the built-in ' + cur); } }, 'Revert to built-in') : null,
    !ro && changed && !app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => { app.change(pp => { delete pp.engineOverrides[cur]; }); vs.scriptTabs = vs.scriptTabs.filter(x => x !== cur); vs.scriptFile = null; app.render(); } }, 'Delete file') : null,
    h('div', { class: 'grow' }),
    ro ? h('span', { class: 'hint' }, 'Generated from the project for each build. Read only.') : h('span', { class: 'hint' }, 'Saved into the project as you type.'),
    h('button', { class: 'small primary', onclick: () => checkBuild(app) }, '⚒ Build  Ctrl+B'));
  box.append(tabs, toolbar, h('div', { class: 'ed-main' }, ed, outline));
}

// ------------------------------------------------------------ bottom panel
export function renderBottom(app) {
  const { bottom } = app.proParts || {};
  if (!bottom) return;
  bottom.innerHTML = '';
  const tab = app.viewState.bottomTab;
  if (tab === 'output') {
    const out = h('div', { class: 'output mono' });
    for (const l of app.logLines.slice(-300)) {
      const m = /ERROR on line (\d+) of file (\S+)/.exec(l.text);
      out.append(h('div', { class: 'ol ' + (l.kind || ''), onclick: m ? () => openScript(app, m[2], Number(m[1]) - 1) : undefined },
        h('span', { class: 'ot' }, l.time + ' '), l.text));
    }
    if (!app.logLines.length) out.append(h('div', { class: 'hint' }, 'Build and play messages show up here. Click an error to jump to its line.'));
    bottom.append(out);
    requestAnimationFrame(() => { out.scrollTop = out.scrollHeight; });
  } else if (tab === 'problems') {
    const list = h('div', { class: 'output' });
    let n = 0;
    app.project.stages.forEach((st, i) => {
      const out = [];
      try { out.push(...new StageLayout(st).problems()); } catch (e) { out.push(e.message); }
      if (!st.things.some(t => t.type === 'boss')) out.push('there is no boss yet');
      try { packStage(app.project, st, i + 1); } catch (e) { out.push(e.message); }
      for (const x of out) { n++; list.append(h('div', { class: 'ol warn', onclick: () => { app.sel = null; app.go('stages', { stageIndex: i }); } }, `Stage ${i + 1} (${st.name}): ${x}`)); }
    });
    if (!n) list.append(h('div', { class: 'ol ok' }, '✓ No problems in any stage.'));
    bottom.append(list);
  } else renderDebugger(app, bottom);
}

export async function checkBuild(app) {
  app.log('Building…');
  try {
    const r = await buildProject(app.project, app.engine());
    app.lastError = null;
    app.log('✓ Built: ' + r.report.join(' · '), 'ok');
    app.lastSyms = r.syms;
  } catch (e) {
    const m = /ERROR on line (\d+) of file (\S+)/.exec(e.message);
    app.lastError = m ? { file: m[2], line: Number(m[1]) - 1 } : null;
    for (const l of e.message.split('\n')) app.log(l, 'error');
    app.viewState.bottomTab = 'output';
    if (app.view === 'advanced' && m) openScript(app, m[2], Number(m[1]) - 1);
    else app.render();
  }
}

export { renderCenter };
