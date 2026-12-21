// The Debugger panel: pause, step, breakpoints on labels, the Z80
// registers, the engine's variables and a memory view.
import { h, toast } from '../ui.js';
import { CPU_HZ } from '../../emu/calc.js';
import * as playView from '../views/play.js';

const hex = (v, n = 4) => '$' + (v >>> 0).toString(16).toUpperCase().padStart(n, '0');

// variables of the engine worth watching (label: bytes)
const WATCH = [['px', 1], ['py', 1], ['php', 1], ['pinv', 1], ['roomidx', 1], ['stg_num', 1], ['gs_maxhp', 1], ['gs_gems', 2], ['gs_keys', 1], ['gs_bells', 1], ['gs_boss', 1], ['gs_swlv', 1], ['gs_shlv', 1]];

// nearest label at or below an address
function where(syms, a) {
  let best = null, bv = -1;
  for (const [k, v] of Object.entries(syms)) if (v <= a && v > bv && v >= 0x9D93 && v < 0xC000) { best = k; bv = v; }
  return best ? (a === bv ? best : `${best}+${a - bv}`) : '';
}

export function renderDebugger(app, box) {
  const run = playView.current();
  const vs = app.viewState;
  const regs = h('div', { class: 'regs mono' });
  const watch = h('table', { class: 'watch mono' });
  const mem = h('pre', { class: 'mem mono' });
  const state = h('span', { class: 'dbg-state' });
  const bpIn = h('input', { class: 'mono', placeholder: 'label, e.g. hurt_player', style: { width: '170px' } });
  const bps = h('div', { class: 'bplist' });
  const memIn = h('input', { class: 'mono', value: vs.memAt || 'gs', style: { width: '110px' }, title: 'A label or $address' });

  const calc = () => playView.current()?.calc;
  const syms = () => playView.current()?.syms || app.lastSyms || {};
  const addr = s => { s = s.trim(); if (/^\$[0-9a-f]+$/i.test(s)) return parseInt(s.slice(1), 16); return syms()[s]; };

  const fillBps = () => {
    bps.innerHTML = '';
    for (const b of app.breakpoints) bps.append(h('span', { class: 'bp' }, '● ' + b, h('button', { class: 'link', onclick: () => { app.toggleBreak(b); fillBps(); } }, ' ×')));
    if (!app.breakpoints.size) bps.append(h('span', { class: 'hint' }, 'No breakpoints. Add a label here or click a line number next to a label in Script.'));
  };
  const refresh = () => {
    const c = calc(), S = syms();
    if (!c) { state.textContent = 'Not running. Open ▶ Play to start the game.'; regs.textContent = ''; return; }
    state.textContent = c.exited ? (c.error ? 'Crashed: ' + c.error : 'Ended') : c.paused ? `Paused at ${hex(c.cpu.regs.pc)} ${where(S, c.cpu.regs.pc)}` : 'Running';
    state.className = 'dbg-state ' + (c.exited ? 'err' : c.paused ? 'paused' : 'ok');
    const r = c.cpu.regs;
    const pair = (hi, lo) => ((r[hi] << 8) | r[lo]);
    regs.textContent = [
      `PC ${hex(r.pc)}  ${where(S, r.pc)}`,
      `SP ${hex(r.sp)}   AF ${hex(pair('a', 'f'))}   BC ${hex(pair('b', 'c'))}`,
      `DE ${hex(pair('d', 'e'))}   HL ${hex(pair('h', 'l'))}   IX ${hex(r.ix)}   IY ${hex(r.iy)}`,
      `flags  S${(r.f >> 7) & 1} Z${(r.f >> 6) & 1} H${(r.f >> 4) & 1} P${(r.f >> 2) & 1} N${(r.f >> 1) & 1} C${r.f & 1}`,
    ].join('\n');
    watch.innerHTML = '';
    for (const [n, size] of WATCH) {
      const a = S[n];
      if (a === undefined) continue;
      const v = size === 2 ? c.mem[a] | (c.mem[a + 1] << 8) : c.mem[a];
      watch.append(h('tr', {}, h('td', {}, n), h('td', {}, String(v)), h('td', { class: 'hint' }, hex(a))));
    }
    const at = addr(memIn.value);
    if (at === undefined) { mem.textContent = 'unknown label'; return; }
    const lines = [];
    for (let row = 0; row < 6; row++) {
      const base = (at + row * 16) & 0xFFFF;
      const bytes = [...Array(16)].map((_, i) => c.mem[(base + i) & 0xFFFF]);
      lines.push(hex(base) + '  ' + bytes.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' '));
    }
    mem.textContent = lines.join('\n');
  };

  const syncBreaks = () => { const c = calc(); if (!c) return; c.breaks.clear(); for (const b of app.breakpoints) if (syms()[b] !== undefined) c.breaks.add(syms()[b]); };
  bpIn.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !bpIn.value.trim()) return;
    const n = bpIn.value.trim();
    if (Object.keys(syms()).length && syms()[n] === undefined) return toast('No label called ' + n + ' (build first)', 'error');
    if (!app.breakpoints.has(n)) app.toggleBreak(n);
    bpIn.value = ''; fillBps(); syncBreaks();
  });
  memIn.addEventListener('change', () => { vs.memAt = memIn.value; refresh(); });

  box.append(h('div', { class: 'dbg' },
    h('div', { class: 'dbg-col' },
      h('div', { class: 'toolrow' },
        h('button', { class: 'small', title: 'Pause or continue (F8)', onclick: () => { const c = calc(); if (!c) return; if (c.paused) c.resume(); else c.paused = true; refresh(); } }, '⏯ Pause / Continue'),
        h('button', { class: 'small', title: 'One instruction (F10)', onclick: () => { const c = calc(); if (!c) return; c.paused = true; c.step(); refresh(); } }, '↧ Step'),
        h('button', { class: 'small', title: 'Run 1/30 of a second, then pause', onclick: () => { const c = calc(); if (!c) return; c.resume(); c.run(CPU_HZ / 30); c.paused = true; refresh(); } }, '⇥ Run 1/30 s'),
        state),
      regs,
      h('div', { class: 'toolrow' }, h('b', {}, 'Breakpoints'), bpIn), bps),
    h('div', { class: 'dbg-col' }, h('b', {}, 'Engine variables'), watch),
    h('div', { class: 'dbg-col' }, h('div', { class: 'toolrow' }, h('b', {}, 'Memory at'), memIn), mem)));
  fillBps();
  refresh();
  syncBreaks();
  // refresh while the game runs
  let last = 0;
  app.onPlayFrame = r => {
    const now = performance.now();
    if (!box.isConnected) { app.onPlayFrame = null; return; }
    if (now - last < 200 && !r.calc.paused) return;
    last = now; refresh();
  };
}

export function syncBreakpoints(app) {
  const run = playView.current();
  if (!run) return;
  run.calc.breaks.clear();
  for (const b of app.breakpoints) if (run.syms[b] !== undefined) run.calc.breaks.add(run.syms[b]);
}
