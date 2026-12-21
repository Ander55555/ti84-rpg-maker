// Game: title, file names, combat style, rules, upgrades and the stage list.
import { h, field, section, numField, select, textField, toast, modal, clone } from '../ui.js';
import { RULES, MILESTONE_INFO, LIMITS, nameProblems, varNames, stageVarName } from '../../core/defs.js';
import { starterStage } from '../../core/templates.js';
import { logoBytes } from '../../core/pack.js';
import { LCD_BG, LCD_FG } from '../ui.js';

function logoPreview(text) {
  const c = document.createElement('canvas');
  c.width = 96 * 3; c.height = 14 * 3; c.className = 'pix lcd';
  const ctx = c.getContext('2d');
  ctx.fillStyle = LCD_BG; ctx.fillRect(0, 0, c.width, c.height);
  try {
    const b = logoBytes(text);
    ctx.fillStyle = LCD_FG;
    for (let y = 0; y < 12; y++) for (let x = 0; x < 96; x++) if (b[y * 12 + (x >> 3)] & (0x80 >> (x & 7))) ctx.fillRect(x * 3, (y + 1) * 3, 3, 3);
  } catch (e) { ctx.fillStyle = '#a33'; ctx.font = '14px sans-serif'; ctx.fillText(e.message, 6, 24); }
  return c;
}

export function render(app, main) {
  const p = app.project, g = p.game;
  main.append(h('h1', {}, 'Game'));
  main.append(h('p', { class: 'lead' }, 'The big picture: what your game is called, how fighting works, the rules, and the order of its stages.'));

  // ---- identity
  const probs = nameProblems(p);
  const names = varNames(p);
  const logoWrap = h('div', {}, logoPreview(g.logo));
  main.append(section('Title and files',
    h('div', { class: 'grid2' },
      field('Game title', h('input', { value: g.title, onchange: e => app.change(pp => { pp.game.title = e.target.value; }, { rerender: true }) }), 'Shown in the editor and in the file comments.'),
      field('Author', h('input', { value: g.author || '', onchange: e => app.change(pp => { pp.game.author = e.target.value; }) })),
      field('Title screen logo', h('div', {},
        h('input', { value: g.logo, maxlength: 11, oninput: e => {
          e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9 !.,'\-:/?>]/g, '');
          logoWrap.innerHTML = ''; logoWrap.append(logoPreview(e.target.value));
        }, onchange: e => app.change(pp => { pp.game.logo = e.target.value; }) }), logoWrap),
      'Big letters on the title screen. About 11 characters fit.'),
      field('Program name', h('input', { value: g.program, maxlength: 8, class: 'mono', oninput: e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); },
        onchange: e => app.change(pp => { pp.game.program = e.target.value; }, { rerender: true }) }),
      `Players run it with Asm(prgm${g.program}). Up to 8 letters and digits.`),
      field('File prefix', h('input', { value: g.prefix, maxlength: 4, class: 'mono', oninput: e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); },
        onchange: e => app.change(pp => { pp.game.prefix = e.target.value; }, { rerender: true }) }),
      'Up to 4 letters. Names the data, stage and save files. Two games on one calculator need different prefixes.'),
      field('Files the game uses', h('div', { class: 'mono small' },
        `${names.program}.8xp (program), ${names.data}.8xv (art and text), ${stageVarName(p, 1)}${p.stages.length > 1 ? ' … ' + stageVarName(p, p.stages.length) : ''}.8xv (stages), and ${names.save} (the save, made on the calculator).`)),
    ),
    probs.length ? h('div', { class: 'err' }, '⚠ ' + probs.join(' ')) : null));

  // ---- combat
  const cs = g.combat;
  main.append(section('Combat style',
    h('div', { class: 'choice' },
      h('label', { class: 'opt' + (cs === 'realtime' ? ' on' : '') },
        h('input', { type: 'radio', name: 'combat', checked: cs === 'realtime', onchange: () => app.change(pp => { pp.game.combat = 'realtime'; }, { rerender: true }) }),
        h('b', {}, 'Real-time action'), h('div', { class: 'hint' }, 'Like Blade of the Nine Oni: 2ND swings the sword, ALPHA throws, enemies and bosses attack in real time with their own moves.')),
      h('label', { class: 'opt' + (cs === 'turn' ? ' on' : '') },
        h('input', { type: 'radio', name: 'combat', checked: cs === 'turn', onchange: () => app.change(pp => { pp.game.combat = 'turn'; }, { rerender: true }) }),
        h('b', {}, 'Turn-based battles'), h('div', { class: 'hint' }, 'Walk about as normal. Touching a foe (or hitting it first, for a free first strike) opens a battle screen: FIGHT, THROW, GUARD or RUN. Bosses fight a battle when their gate shuts.'))),
    h('p', { class: 'hint' }, 'Want different rules for fighting? The numbers below change the basics. In Advanced you can edit the combat code itself (combat_realtime.asm or combat_turn.asm), or write your own.')));

  // ---- rules
  const rules = h('div', { class: 'grid3' });
  for (const r of RULES) {
    if (cs === 'turn' && (r.key === 'knockback')) continue;
    rules.append(field(r.label, numField({ value: p.rules[r.key] ?? r.def, min: r.min, max: r.max,
      onChange: v => app.change(pp => { pp.rules[r.key] = v; }) }), `${r.min} to ${r.max}, default ${r.def}`));
  }
  main.append(section('Rules', rules,
    h('p', { class: 'hint' }, cs === 'turn' ? 'In turn-based battles: FIGHT deals the sword damage (missing 1 time in 8), THROW deals 1 + thrown weapon level and never misses, foes deal the enemy hit damage and miss 1 time in 4.' : 'The game runs at about 22 frames a second on a TI-84 Plus.')));

  // ---- milestones
  const ms = h('div', { class: 'list' });
  p.milestones.forEach((m, i) => {
    ms.append(h('div', { class: 'row card inner' },
      h('div', { class: 'rowhead' },
        field('At gems', numField({ value: m.gems, min: 1, max: 999, onChange: v => app.change(pp => { pp.milestones[i].gems = v; }) })),
        field('Reward', select(Object.entries(MILESTONE_INFO), m.reward, v => app.change(pp => { pp.milestones[i].reward = v; }))),
        h('div', { class: 'grow' }),
        h('button', { class: 'small', onclick: () => app.change(pp => { pp.milestones.splice(i, 1); }, { rerender: true }) }, 'Remove')),
      textField({ value: m.text, label: 'Message', onChange: v => app.change(pp => { pp.milestones[i].text = v; }) })));
  });
  main.append(section('Gem upgrades',
    h('p', { class: 'hint' }, 'Gems are a running score. Reaching each total gives a reward and shows its message. Totals must go up from one upgrade to the next.'),
    ms,
    h('button', { onclick: () => app.change(pp => {
      const last = pp.milestones[pp.milestones.length - 1];
      pp.milestones.push({ gems: last ? Math.min(999, last.gems + 30) : 15, reward: 'heart', text: 'GEM MILESTONE!\n\nEXTRA HEART!' });
    }, { rerender: true }) }, '+ Add upgrade')));

  // ---- stages
  const list = h('div', { class: 'stagelist' });
  p.stages.forEach((s, i) => {
    list.append(h('div', { class: 'stagerow' },
      h('span', { class: 'num' }, i + 1),
      h('span', { class: 'mono small' }, stageVarName(p, i + 1)),
      h('a', { href: '#', onclick: e => { e.preventDefault(); app.go('stages', { stageIndex: i }); } }, s.name),
      h('span', { class: 'hint' }, `${s.w}×${s.h} screens`),
      h('div', { class: 'grow' }),
      h('button', { class: 'small', disabled: i === 0, title: 'Move up', onclick: () => app.change(pp => { const [x] = pp.stages.splice(i, 1); pp.stages.splice(i - 1, 0, x); }, { rerender: true }) }, '↑'),
      h('button', { class: 'small', disabled: i === p.stages.length - 1, title: 'Move down', onclick: () => app.change(pp => { const [x] = pp.stages.splice(i, 1); pp.stages.splice(i + 1, 0, x); }, { rerender: true }) }, '↓'),
      h('button', { class: 'small', onclick: () => app.change(pp => { const c = clone(pp.stages[i]); c.name = c.name.slice(0, 17) + ' COPY'; pp.stages.splice(i + 1, 0, c); }, { rerender: true }) }, 'Duplicate'),
      h('button', { class: 'small danger', disabled: p.stages.length === 1, onclick: async () => {
        const ok = await modal('Delete stage?', h('p', {}, `Delete "${s.name}"? You can undo with Ctrl+Z.`), [['Delete', true, 'danger'], ['Cancel', false]]);
        if (ok) app.change(pp => { pp.stages.splice(i, 1); }, { rerender: true });
      } }, 'Delete')));
  });
  main.append(section(`Stages (${p.stages.length})`,
    h('p', { class: 'hint' }, `Players go through the stages in this order. Each one ends when its boss is beaten. Up to ${LIMITS.maxStages} stages.`),
    list,
    h('button', { disabled: p.stages.length >= LIMITS.maxStages, onclick: () => {
      app.change(pp => { pp.stages.push(starterStage(pp.stages.length + 1)); });
      if (!p.sprites.villager) app.change(pp => { pp.stages[pp.stages.length - 1].talkers[0].art = Object.keys(pp.sprites).find(k => pp.sprites[k].size === 8); });
      app.go('stages', { stageIndex: app.project.stages.length - 1 });
      toast('Added a starter stage. Change it to make it yours.');
    } }, '+ Add stage')));
}
