// The app shell: project state, undo, files, and the sidebar of views.
import { h, toast, modal, field } from './ui.js';
import { api, fromB64 } from './api.js';
import { projectFromZip, projectFromEntries, isZip, projectToZip } from '../core/projectzip.js';
import { blankProject, normalizeProject } from '../core/templates.js';
import { nameProblems } from '../core/defs.js';
import * as gameView from './views/game.js';
import * as stageView from './views/stage.js';
import * as artView from './views/art.js';
import * as dialogueView from './views/dialogue.js';
import * as playView from './views/play.js';
import * as exportView from './views/export.js';
import * as advancedView from './views/advanced.js';
import * as helpView from './views/help.js';
import { renderPro, renderDocks, renderBottom, checkBuild } from './pro/shell.js';
import { syncBreakpoints } from './pro/debugger.js';

const VIEWS = [
  ['game', 'Game', '⚙', gameView],
  ['stages', 'Stages', '▦', stageView],
  ['art', 'Sprites & Tiles', '✎', artView],
  ['dialogue', 'Dialogue', '✉', dialogueView],
  ['play', 'Play', '▶', playView],
  ['export', 'Export', '⇩', exportView],
  ['advanced', 'Advanced', '⌘', advancedView],
  ['help', 'Guide', '?', helpView],
];

export const app = {
  project: null,
  path: null,
  dirty: false,
  view: 'game',
  stageIndex: 0,
  undoStack: [],
  redoStack: [],
  engineFiles: null,
  viewState: {},
  mode: 'simple',          // 'simple' or 'pro' (advanced mode)
  sel: null,               // advanced mode: what the Inspector shows
  breakpoints: new Set(),  // advanced mode: labels to stop at
  logLines: [],
  lastError: null,
  lastSyms: null,

  // Every edit goes through here: snapshot for undo, then apply.
  change(fn, { rerender = false } = {}) {
    this.undoStack.push(JSON.stringify(this.project));
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    fn(this.project);
    this.setDirty(true);
    if (rerender) this.render();
  },
  undo() {
    if (!this.undoStack.length) return toast('Nothing to undo');
    this.redoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.undoStack.pop());
    this.setDirty(true); this.render();
  },
  redo() {
    if (!this.redoStack.length) return toast('Nothing to redo');
    this.undoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.redoStack.pop());
    this.setDirty(true); this.render();
  },
  setDirty(v) {
    this.dirty = v;
    document.title = `${v ? '• ' : ''}${this.project?.game.title || 'Untitled'} — TI-84 RPG Maker`;
    const s = document.querySelector('#savestate');
    if (s) s.textContent = v ? 'Unsaved changes' : (this.path ? 'Saved' : '');
  },
  go(view, opts = {}) {
    if (this.view === 'play' && view !== 'play') playView.stop?.();
    this.view = view;
    Object.assign(this, opts);
    this.render();
  },
  stage() { return this.project.stages[Math.min(this.stageIndex, this.project.stages.length - 1)]; },

  // Engine sources: built in, with the project's own edits on top.
  engine() {
    return { ...this.engineFiles, ...(this.project.engineOverrides || {}) };
  },

  setMode(mode) {
    if (this.view === 'play') playView.stop?.();
    this.mode = mode;
    localStorage.setItem('t84rpg:mode', mode);
    document.body.classList.toggle('promode', mode === 'pro');
    document.querySelectorAll('.modesw button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    const body = document.querySelector('#body');
    body.innerHTML = '';
    if (mode !== 'pro') body.append(h('nav', { id: 'nav' }), h('main', { id: 'main' }));
    if (mode === 'pro' && ['game', 'stages'].includes(this.view)) { this.view = 'stages'; this.viewState.mapTool = 'select'; }
    this.render();
  },
  // advanced mode: show something in the Inspector without redrawing the map
  select(sel, full = false) {
    this.sel = sel;
    if (full) this.render(); else renderDocks(this);
  },
  log(text, kind = '') {
    const d = new Date();
    this.logLines.push({ text: String(text), kind, time: d.toTimeString().slice(0, 8) });
    if (this.logLines.length > 500) this.logLines.splice(0, 100);
    if (this.mode === 'pro' && this.viewState.bottomTab === 'output') renderBottom(this);
  },
  toggleBreak(name) {
    if (this.breakpoints.has(name)) this.breakpoints.delete(name); else this.breakpoints.add(name);
    localStorage.setItem('t84rpg:breakpoints', JSON.stringify([...this.breakpoints]));
    syncBreakpoints(this);
    if (this.mode === 'pro' && this.viewState.bottomTab === 'debugger') renderBottom(this);
  },

  render() {
    if (this.mode === 'pro') {
      renderPro(this, document.querySelector('#body'));
      document.querySelector('#gametitle').textContent = this.project.game.title;
      return;
    }
    const nav = document.querySelector('#nav');
    nav.innerHTML = '';
    for (const [id, label, icon] of VIEWS) {
      nav.append(h('button', { class: 'navbtn' + (this.view === id ? ' on' : ''), onclick: () => this.go(id) },
        h('span', { class: 'ico' }, icon), label));
    }
    const main = document.querySelector('#main');
    const keepScroll = main.scrollTop;
    main.innerHTML = '';
    const v = VIEWS.find(x => x[0] === this.view)[3];
    try { v.render(this, main); }
    catch (e) { console.error(e); main.append(h('div', { class: 'card errbox' }, 'Something went wrong showing this page: ' + e.message)); }
    if (this.sameView === this.view) main.scrollTop = keepScroll;
    this.sameView = this.view;
    document.querySelector('#gametitle').textContent = this.project.game.title;
  },

  async confirmDiscard() {
    if (!this.dirty) return true;
    const r = await api.ask({ message: 'Save changes to this game first?', detail: 'Your unsaved changes will be lost otherwise.', buttons: ['Save', "Don't save", 'Cancel'] });
    if (r === 0) return await this.save();
    return r === 1;
  },
  async newGame() {
    if (!(await this.confirmDiscard())) return;
    const body = h('div', { class: 'form' });
    let title = 'My RPG', combat = 'realtime';
    const t = h('input', { value: title, oninput: e => { title = e.target.value; } });
    body.append(
      field('Game title', t),
      field('Combat', h('div', { class: 'radios' },
        h('label', {}, h('input', { type: 'radio', name: 'cb', checked: true, onchange: () => { combat = 'realtime'; } }), ' Real-time action (swing the sword, dodge)'),
        h('label', {}, h('input', { type: 'radio', name: 'cb', onchange: () => { combat = 'turn'; } }), ' Turn-based battles (FIGHT / THROW / GUARD / RUN)'))),
    );
    const ok = await modal('New game', body, [['Create', true, 'primary'], ['Cancel', false]]);
    if (!ok) return;
    const prog = (title.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'MYRPG').replace(/^[0-9]+/, '').slice(0, 8) || 'MYRPG';
    const p = blankProject({ title, logo: title.toUpperCase().replace(/[^A-Z0-9 !.,'\-:/?]/g, '').slice(0, 11) || 'MY RPG',
      program: prog, prefix: prog.slice(0, 3) });
    p.game.combat = combat;
    this.load(p, null);
    toast('New game ready. Press F5 to play it.');
  },
  load(p, path) {
    this.project = normalizeProject(p);
    this.path = path;
    this.undoStack = []; this.redoStack = [];
    this.stageIndex = 0;
    this.setDirty(false);
    this.go('game');
  },
  async open() {
    if (!(await this.confirmDiscard())) return;
    const r = await api.openProject();
    if (!r) return;
    try {
      const bytes = fromB64(r.base64);
      const p = isZip(bytes) ? projectFromZip(bytes) : JSON.parse(new TextDecoder().decode(bytes));
      if (!p.stages || !p.game) throw new Error('it has no game in it');
      this.load(p, isZip(bytes) ? null : r.path);
      toast('Opened ' + r.path.split(/[\\/]/).pop() + (Object.keys(p.engineOverrides || {}).length ? ` (with ${Object.keys(p.engineOverrides).length} edited engine file(s))` : ''));
    } catch (e) { toast('That file is not a TI-84 RPG project: ' + e.message, 'error', 6000); }
  },
  async openFolder() {
    if (!(await this.confirmDiscard())) return;
    const r = await api.openFolder();
    if (!r) return;
    try { this.load(projectFromEntries(r.entries), null); toast('Opened the project folder ' + r.path.split(/[\\/]/).pop()); }
    catch (e) { toast('That folder is not a TI-84 RPG project: ' + e.message, 'error', 6000); }
  },
  async saveZip(calcFiles = []) {
    const bytes = projectToZip(this.project, calcFiles);
    const name = (this.project.game.program || 'game').toLowerCase() + '-project.zip';
    const p = await api.saveBytes({ bytes, suggested: name });
    if (p) toast('Saved the whole project to ' + String(p).split(/[\\/]/).pop());
    return p;
  },
  async save(saveAs = false) {
    const suggested = (this.project.game.program || 'game').toLowerCase() + '.t84rpg';
    const p = await api.saveProject({ path: this.path, text: JSON.stringify(this.project, null, 1), saveAs, suggested });
    if (!p) return false;
    this.path = p; this.setDirty(false);
    toast('Saved');
    return true;
  },
};

const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName);

async function boot() {
  document.body.append(
    h('div', { id: 'top' },
      h('div', { class: 'brand' }, h('span', { class: 'logo' }, 'TI-84'), ' RPG Maker'),
      h('div', { id: 'gametitle' }),
      h('div', { class: 'grow' }),
      h('span', { id: 'savestate' }),
      h('div', { class: 'modesw', title: 'Simple: forms and step-by-step pages. Advanced: an engine-style editor with docks, scripts and a debugger.' },
        h('button', { 'data-mode': 'simple', onclick: () => app.setMode('simple') }, 'Simple'),
        h('button', { 'data-mode': 'pro', onclick: () => app.setMode('pro') }, 'Advanced')),
      h('button', { onclick: () => app.newGame() }, 'New'),
      h('button', { onclick: () => app.open(), title: 'Open a .t84rpg project or a project .zip' }, 'Open'),
      h('button', { onclick: () => app.save() }, 'Save'),
      h('button', { class: 'primary', onclick: () => app.go('play') }, '▶ Play')),
    h('div', { id: 'body' }, h('nav', { id: 'nav' }), h('main', { id: 'main' })));
  app.engineFiles = await api.engineFiles();
  let start = null;
  try { const s = localStorage.getItem('t84rpg:autosave'); if (s) start = JSON.parse(s); } catch { /* ignore */ }
  if (start && start.project) {
    app.project = normalizeProject(start.project); app.path = start.path || null;
    app.setDirty(!!start.dirty);
  } else {
    app.project = blankProject();
    app.setDirty(false);
  }
  try { app.breakpoints = new Set(JSON.parse(localStorage.getItem('t84rpg:breakpoints') || '[]')); } catch { /* ignore */ }
  const mode = localStorage.getItem('t84rpg:mode');
  app.setMode(mode === 'pro' ? 'pro' : 'simple');
  if (!mode) chooseMode();
  // keep a copy of the work in progress so a crash loses nothing
  setInterval(() => {
    try { localStorage.setItem('t84rpg:autosave', JSON.stringify({ project: app.project, path: app.path, dirty: app.dirty })); } catch { /* full */ }
  }, 5000);
  api.onMenu(cmd => ({
    new: () => app.newGame(), open: () => app.open(), openFolder: () => app.openFolder(), saveZip: () => app.go('export'), save: () => app.save(), saveAs: () => app.save(true),
    export: () => app.go('export'), undo: () => (typing() ? document.execCommand('undo') : app.undo()), redo: () => (typing() ? document.execCommand('redo') : app.redo()), play: () => app.go('play'),
    help: () => app.go('help'), modeSimple: () => app.setMode('simple'), modePro: () => app.setMode('pro'),
  })[cmd]?.());
  api.onCloseRequest(async () => { if (await app.confirmDiscard()) api.confirmClose(); });
  document.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? app.redo() : app.undo(); }
    if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); app.redo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !api.native) { e.preventDefault(); app.save(); }
    if (e.key === 'F5' && !api.native) { e.preventDefault(); app.go('play'); }
    if (app.mode === 'pro' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); checkBuild(app); }
    if (app.mode === 'pro' && (e.key === 'F8' || e.key === 'F10')) {
      const c = playView.current()?.calc;
      if (c) { e.preventDefault(); if (e.key === 'F8') { if (c.paused) c.resume(); else c.paused = true; } else { c.paused = true; c.step(); } app.onPlayFrame?.(playView.current()); }
    }
  });
  window.app = app;
}

// First start: simple or advanced?
async function chooseMode() {
  const card = (mode, title, text) => h('button', { class: 'modecard', onclick: () => { app.setMode(mode); document.querySelector('.modalback')?.remove(); } },
    h('b', {}, title), h('span', {}, text));
  const body = h('div', { class: 'modecards' },
    card('simple', 'Simple', 'Pages and forms. Paint maps, draw sprites, write dialogue and press Play. No code needed. Best if you are new to making games.'),
    card('pro', 'Advanced', 'An engine-style editor: Scene, FileSystem and Inspector docks, a Z80 script editor with colours and breakpoints, a debugger and build output. For people who want to code.'));
  await modal('How do you want to work?', h('div', {}, body, h('p', { class: 'hint' }, 'You can switch any time with Simple / Advanced at the top, or in the View menu. Your game is the same in both.')), [['Decide later', true]]);
}

export { nameProblems };
boot();
