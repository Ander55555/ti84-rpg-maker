// Pickers for art from the project's library.
import { h, artCanvas, modal } from './ui.js';

const BLANK = Array(8).fill('........');

export function libArt(project, kind, name) {
  if (kind === 'tile') return name === 'blank' ? BLANK : project.tiles[name];
  return project.sprites[name]?.rows;
}

// kind: 'sprite' (8x8), 'sprite16' (16x16) or 'tile'
export function artPicker(app, kind, value, onChange, { allowBlank = false, scale = 3 } = {}) {
  const p = app.project;
  const rows = libArt(p, kind === 'tile' ? 'tile' : 'sprite', value);
  const btn = h('button', { class: 'artpick', title: 'Choose art' },
    rows ? artCanvas(rows, kind === 'sprite16' ? Math.max(1, scale - 1) : scale) : h('span', { class: 'missing' }, '?'),
    h('span', { class: 'name' }, value || '(none)'));
  btn.addEventListener('click', async () => {
    const names = kind === 'tile' ? [...(allowBlank ? ['blank'] : []), ...Object.keys(p.tiles).sort()]
      : Object.keys(p.sprites).filter(k => p.sprites[k].size === (kind === 'sprite16' ? 16 : 8)).sort();
    let chosen = null;
    const filter = h('input', { placeholder: 'Filter…', class: 'filter' });
    const grid = h('div', { class: 'pickgrid' });
    const fill = () => {
      grid.innerHTML = '';
      const f = filter.value.toLowerCase();
      for (const n of names.filter(n => n.toLowerCase().includes(f))) {
        const r = libArt(p, kind === 'tile' ? 'tile' : 'sprite', n);
        grid.append(h('button', { class: 'pickitem' + (n === value ? ' on' : ''), title: n, onclick: () => { chosen = n; document.querySelector('.modalback .buttons button').click(); } },
          artCanvas(r, kind === 'sprite16' ? 2 : 4), h('span', {}, n)));
      }
    };
    filter.addEventListener('input', fill);
    fill();
    await modal(kind === 'tile' ? 'Choose a tile' : 'Choose a sprite', h('div', {}, filter, grid,
      h('p', { class: 'hint' }, 'Draw new art under Sprites & Tiles.')), [['Cancel', null]]);
    if (chosen && chosen !== value) onChange(chosen);
  });
  return btn;
}
