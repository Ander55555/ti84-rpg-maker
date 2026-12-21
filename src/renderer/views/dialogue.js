// Dialogue: every piece of text in the game in one place.
import { h, section, textField } from '../ui.js';
import { ENGINE_TEXTS, BATTLE_MENU } from '../../core/defs.js';
import { textProblems } from '../../core/art.js';

const GROUPS = [
  ['Title screen', k => k.startsWith('txt_title') || k === 'txt_bells' || k === 'txt_gems'],
  ['Story and ending', k => /intro|ending|done/.test(k)],
  ['Messages during play', k => ['txt_key', 'txt_vessel', 'txt_stash', 'txt_shrine', 'txt_over', 'txt_press', 'txt_paused'].includes(k)],
  ['Status screen (MODE)', k => k.startsWith('txt_st_') || k === 'txt_beaten' || k === 'txt_awake'],
  ['Battle (turn-based games)', k => k.startsWith('txt_b_')],
  ['Errors on the calculator', k => ['txt_missing', 'txt_lowram', 'txt_unarc'].includes(k)],
];

export function render(app, main) {
  const p = app.project, vs = app.viewState;
  main.append(h('h1', {}, 'Dialogue'));
  main.append(h('p', { class: 'lead' }, 'All the words in your game. Each message box holds 7 lines of 23 characters in the calculator font (capital letters, digits and a few marks). The preview shows exactly how it will look.'));
  // problems summary
  const issues = [];
  for (const t of ENGINE_TEXTS) {
    if (t.combat && t.combat !== p.game.combat) continue;
    const pr = textProblems(p.texts[t.key] ?? t.def ?? '', t.w || 23, t.lines || 7);
    if (pr.length) issues.push(`${t.label}: ${pr[0]}`);
  }
  p.stages.forEach((s, i) => s.talkers.forEach(t => t.pages.forEach((pg, j) => {
    const pr = textProblems(pg); if (pr.length) issues.push(`Stage ${i + 1}, ${t.name} page ${j + 1}: ${pr[0]}`);
  })));
  if (issues.length) main.append(h('div', { class: 'card errbox' }, h('b', {}, `${issues.length} text${issues.length > 1 ? 's' : ''} to fix`), h('ul', {}, issues.slice(0, 10).map(x => h('li', {}, x)))));

  const filter = vs.dlgGroup || 'Story and ending';
  main.append(h('div', { class: 'tabs' }, [...GROUPS.map(g => g[0]), 'Characters', 'Stage texts', 'Upgrades'].map(g =>
    h('button', { class: 'tab' + (filter === g ? ' on' : ''), onclick: () => { vs.dlgGroup = g; app.render(); } }, g))));

  if (filter === 'Characters') {
    p.stages.forEach((s, i) => {
      if (!s.talkers.length) return;
      main.append(section(`Stage ${i + 1}: ${s.name}`, s.talkers.map((t, ti) => h('div', { class: 'card inner' },
        h('b', {}, t.name), ' ', h('a', { href: '#', onclick: e => { e.preventDefault(); vs.stageTab = 'talk'; app.go('stages', { stageIndex: i }); } }, 'edit art and pages'),
        t.pages.map((pg, pi) => textField({ value: pg, label: `Page ${pi + 1}`, onChange: v => app.change(pp => { pp.stages[i].talkers[ti].pages[pi] = v; }) }))))));
    });
    if (!p.stages.some(s => s.talkers.length)) main.append(h('p', {}, 'No characters yet. Add them in Stages → Characters.'));
    return;
  }
  if (filter === 'Stage texts') {
    p.stages.forEach((s, i) => {
      const S0 = fn => app.change(pp => fn(pp.stages[i]));
      main.append(section(`Stage ${i + 1}: ${s.name}`,
        textField({ value: s.intro, label: 'Stage start', onChange: v => S0(x => { x.intro = v; }) }),
        textField({ value: s.bossText, label: 'Boss gate shuts', onChange: v => S0(x => { x.bossText = v; }) }),
        textField({ value: s.clear, label: 'Boss beaten', onChange: v => S0(x => { x.clear = v; }) })));
    });
    return;
  }
  if (filter === 'Upgrades') {
    p.milestones.forEach((m, i) => main.append(section(`At ${m.gems} gems (${m.reward})`,
      textField({ value: m.text, onChange: v => app.change(pp => { pp.milestones[i].text = v; }) }))));
    return;
  }
  const g = GROUPS.find(x => x[0] === filter);
  if (filter.startsWith('Battle') && p.game.combat !== 'turn') main.append(h('p', { class: 'hint' }, 'These are only used when the game has turn-based combat (Game → Combat style).'));
  for (const t of ENGINE_TEXTS.filter(t => g[1](t.key))) {
    const one = (t.lines || 7) <= 2;
    main.append(h('div', { class: 'card inner' }, textField({
      value: p.texts[t.key] ?? t.def ?? '', label: t.label, maxw: t.w || 23, lines: t.lines || 7, preview: !one,
      hint: t.key === 'txt_bells' ? '(the number of prizes is drawn at the 8th character; "/N" is kept equal to the number of stages)' : '',
      onChange: v => app.change(pp => { pp.texts[t.key] = v; }) })));
  }
  if (filter.startsWith('Battle')) {
    main.append(section('Battle menu (up to 9 characters each)', BATTLE_MENU.map(b => h('div', { class: 'inline' }, textField({
      value: p.texts[b.key] ?? b.def, label: b.label, maxw: 9, lines: 1, preview: false,
      onChange: v => app.change(pp => { pp.texts[b.key] = v; }) })))));
  }
}
