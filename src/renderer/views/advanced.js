// Advanced: the engine's source, editable per project, and the raw project.
import { h, section, toast, modal } from '../ui.js';
import { buildProject } from '../../core/build.js';
import { genConfigInc, genNamesInc, engineFeatures } from '../../core/config.js';
import { genDataInc } from '../../core/pack.js';

const ABOUT = {
  'engine.asm': 'The core engine: title screen, walking, rooms, enemies on the field, drawing, text, files and saving.',
  'combat_realtime.asm': 'Real-time combat: what happens when a sword or thrown weapon hits (he_one) and the boss\'s moves (ai_boss).',
  'combat_turn.asm': 'Turn-based combat: the battle screen and its menu (battle), first strikes (he_one), and a boss that waits (ai_boss).',
};

export function render(app, main) {
  const p = app.project, vs = app.viewState;
  const files = app.engine();
  const names = Object.keys(app.engineFiles).sort((a, b) => (a === 'engine.asm' ? -1 : b === 'engine.asm' ? 1 : a.localeCompare(b)));
  const extra = Object.keys(p.engineOverrides || {}).filter(n => !app.engineFiles[n]);
  const all = [...names, ...extra];
  vs.advFile = vs.advFile && all.includes(vs.advFile) ? vs.advFile : 'combat_' + (p.game.combat === 'turn' ? 'turn' : 'realtime') + '.asm';
  const cur = vs.advFile;
  main.append(h('h1', {}, 'Advanced'));
  main.append(h('p', { class: 'lead' }, 'For programmers: the engine is Z80 assembly, and every file of it can be changed for this game only. Your changes are saved in the project (and in its .zip), and the built-in engine stays as it was. The editor assembles it with pasmo every time you play or export.'));

  const out = h('pre', { class: 'report' });
  const ta = h('textarea', { class: 'code', spellcheck: 'false', wrap: 'off' });
  ta.value = files[cur] ?? '';
  const changed = n => p.engineOverrides?.[n] !== undefined;
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('\t', s, ta.selectionEnd, 'end'); }
  });
  ta.addEventListener('change', () => {
    app.change(pp => {
      if (ta.value === app.engineFiles[cur]) delete pp.engineOverrides[cur];
      else pp.engineOverrides[cur] = ta.value;
    });
    fileList();
  });
  const list = h('div', { class: 'filelist' });
  const fileList = () => {
    list.innerHTML = '';
    for (const n of all) list.append(h('button', { class: 'file' + (n === cur ? ' on' : ''), onclick: () => { vs.advFile = n; app.render(); } },
      n, changed(n) ? h('span', { class: 'badge' }, app.engineFiles[n] ? 'changed' : 'yours') : null));
    list.append(h('button', { class: 'small', onclick: async () => {
      const inp = h('input', { value: 'my_combat.asm' });
      const nm = await modal('New engine file', h('div', {}, inp, h('p', { class: 'hint' }, 'Then include it from engine.asm (for example: include "my_combat.asm"), or point config at it.')),
        [['Create', () => inp.value.trim(), 'primary'], ['Cancel', null]]);
      if (!nm || !/^[A-Za-z0-9_.-]+\.(asm|inc)$/.test(nm)) return nm && toast('Use a name like my_code.asm', 'error');
      app.change(pp => { pp.engineOverrides[nm] = '; ' + nm + '\n'; });
      vs.advFile = nm; app.render();
    } }, '+ New file'));
  };
  fileList();

  main.append(h('div', { class: 'advlayout' },
    h('div', { class: 'card' }, h('b', {}, 'Engine files'), list,
      h('p', { class: 'hint' }, 'Made for each build (read only): config.inc (rules and choices), names.inc (file names), data.inc (art and text).'),
      h('div', { class: 'toolrow col' },
        ['config.inc', 'names.inc', 'data.inc'].map(g => h('button', { class: 'small', onclick: () => {
          try {
            const feat = engineFeatures(p);
            const txt = g === 'config.inc' ? genConfigInc(p, feat) : g === 'names.inc' ? genNamesInc(p) : genDataInc(p, feat);
            modal(g, h('pre', { class: 'code view' }, txt));
          } catch (e) { toast(e.message, 'error'); }
        } }, 'View ' + g)))),
    h('div', { class: 'card' },
      h('div', { class: 'rowhead' }, h('h3', { class: 'mono' }, cur), h('div', { class: 'grow' }),
        h('button', { class: 'small', onclick: async () => {
          ta.dispatchEvent(new Event('change'));
          out.textContent = 'Assembling…';
          try { const r = await buildProject(app.project, app.engine()); out.textContent = '✓ Assembled.\n' + r.report.join('\n'); }
          catch (e) { out.textContent = e.message; }
        } }, 'Check (assemble)'),
        changed(cur) && app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => {
          app.change(pp => { delete pp.engineOverrides[cur]; }, { rerender: true }); toast('Back to the built-in ' + cur);
        } }, 'Undo my changes to this file') : null,
        changed(cur) && !app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => {
          app.change(pp => { delete pp.engineOverrides[cur]; }, { rerender: true });
        } }, 'Delete file') : null),
      ABOUT[cur] ? h('p', { class: 'hint' }, ABOUT[cur]) : null,
      ta, out)));

  main.append(section('How the engine fits together',
    h('ul', {},
      h('li', {}, 'engine.asm includes config.inc first. COMBAT_TURN in it picks combat_turn.asm or combat_realtime.asm (near code_end).'),
      h('li', {}, 'A combat module provides he_one (a foe was struck), ai_boss (the boss, each frame) and, for turn-based, battle. To write your own, copy one of them, change it, and change the IF near code_end in engine.asm to include yours.'),
      h('li', {}, 'Code must end below $C000 (the calculator will not run code above it) and the program part must stay under 8 KB for Asm(. Check shows how much room is left.'),
      h('li', {}, 'Each stage file has a 68-byte header (see the RAM layout at the top of engine.asm) and 14 sections; the editor packs it from your maps.'),
      h('li', {}, 'Free RAM for your module: mod_ram (32 bytes). The engine\'s own variables are listed under ; ---- RAM layout.'))));

  const raw = h('textarea', { class: 'code small', spellcheck: 'false' });
  raw.value = JSON.stringify(p, null, 1);
  main.append(section('Project data (JSON)',
    h('p', { class: 'hint' }, 'Everything about the game as text. Edit with care; Apply checks it first.'),
    raw,
    h('button', { onclick: () => {
      try {
        const np = JSON.parse(raw.value);
        if (!np.game || !np.stages) throw new Error('needs game and stages');
        app.change(pp => { Object.keys(pp).forEach(k => delete pp[k]); Object.assign(pp, np); }, { rerender: true });
        toast('Applied');
      } catch (e) { toast('Not applied: ' + e.message, 'error', 6000); }
    } }, 'Apply')));
}
