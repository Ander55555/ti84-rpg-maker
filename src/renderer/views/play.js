// Play: build the game and run it in the built-in emulator.
import { h, section, select, toast, LCD_BG, LCD_FG } from '../ui.js';
import { buildProject } from '../../core/build.js';
import { Calc, CPU_HZ } from '../../emu/calc.js';
import { varNames } from '../../core/defs.js';

// PC keys -> calculator keys
export const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftLeft: '2nd', ShiftRight: '2nd', KeyZ: '2nd', Space: '2nd',
  ControlLeft: 'alpha', KeyX: 'alpha', AltLeft: 'alpha',
  KeyM: 'mode', Tab: 'mode', KeyG: 'graph', Enter: 'enter', NumpadEnter: 'enter',
  Escape: 'clear', Backspace: 'clear', Delete: 'del',
  Digit0: 'k0', Digit1: 'k1', Digit2: 'k2', Digit3: 'k3', Digit4: 'k4', Digit5: 'k5', Digit6: 'k6', Digit7: 'k7', Digit8: 'k8', Digit9: 'k9',
};
const PAD = [['yequ', 'Y='], ['window', 'WINDOW'], ['zoom', 'ZOOM'], ['trace', 'TRACE'], ['graph', 'GRAPH'],
  ['2nd', '2ND'], ['mode', 'MODE'], ['del', 'DEL'], ['alpha', 'ALPHA'], ['enter', 'ENTER'], ['clear', 'CLEAR']];

let run = null;      // the running session

export function stop() {
  if (!run) return;
  cancelAnimationFrame(run.raf);
  window.removeEventListener('keydown', run.kd, true);
  window.removeEventListener('keyup', run.ku, true);
  window.removeEventListener('blur', run.blur);
  run = null;
}

export function freshSave(project, n) {
  const g = new Uint8Array(40);
  g[0] = 1; g[1] = n; g[2] = n - 1;
  g[3] = project.rules.startHearts ?? 3;
  g[9] = 0xFF;
  return g;
}

export const current = () => run;

// opts.compact: no title, key list or build card (advanced mode shows those
// in its own panels).
export function render(app, main, opts = {}) {
  stop();
  const p = app.project, vs = app.viewState;
  vs.playFrom = vs.playFrom ?? 'title';
  vs.speed = vs.speed || 1;
  if (!opts.compact) main.append(h('h1', {}, 'Play'));
  const screen = document.createElement('canvas');
  screen.width = 96 * 5; screen.height = 64 * 5; screen.className = 'pix lcd screen';
  const info = h('div', { class: 'playinfo' });
  const report = h('pre', { class: 'report' });
  const msg = h('div', { class: 'playmsg' });
  const pad = h('div', { class: 'keypad' },
    h('div', { class: 'padrow' }, PAD.slice(0, 5).map(k => keyBtn(k))),
    h('div', { class: 'padmain' },
      h('div', { class: 'padcol' }, PAD.slice(5).map(k => keyBtn(k))),
      h('div', { class: 'dpad' }, keyBtn(['up', '▲'], 'up'), keyBtn(['left', '◀'], 'left'), keyBtn(['right', '▶'], 'right'), keyBtn(['down', '▼'], 'down'))));
  function keyBtn([k, label], cls = '') {
    const b = h('button', { class: 'key ' + cls }, label);
    const down = e => { e.preventDefault(); run?.calc.pressed.add(k); b.classList.add('on'); };
    const up = () => { run?.calc.pressed.delete(k); b.classList.remove('on'); };
    b.addEventListener('mousedown', down); b.addEventListener('mouseup', up); b.addEventListener('mouseleave', up);
    b.addEventListener('touchstart', down); b.addEventListener('touchend', up);
    return b;
  }
  const from = select([['title', 'Title screen (with the save below)'], ...p.stages.map((s, i) => [String(i + 1), `Stage ${i + 1}: ${s.name}`])], vs.playFrom,
    v => { vs.playFrom = v; start(); });
  const speed = select([[1, 'Normal speed (like a TI-84 Plus)'], [2, '2× speed'], [4, '4× speed'], [0.5, 'Half speed']], vs.speed, v => { vs.speed = Number(v); });
  const saveSel = select([['keep', 'Keep the save between runs'], ['fresh', 'No save (new player)']], vs.saveMode || 'keep', v => { vs.saveMode = v; });
  main.append(h('div', { class: 'playlayout' },
    h('div', { class: 'card calc' }, screen, msg, pad),
    h('div', {},
      section('Run',
        h('div', { class: 'toolrow' }, h('button', { class: 'primary', onclick: () => start() }, '↻ Restart'), from),
        h('div', { class: 'toolrow' }, speed, saveSel),
        info),
      opts.compact ? null : section('Keys',
        h('table', { class: 'keys' },
          [['Arrows', 'Arrows'], ['2ND', 'Shift, Z or Space'], ['ALPHA', 'Ctrl, X or Alt'], ['MODE', 'M or Tab'], ['GRAPH', 'G'], ['ENTER', 'Enter'], ['CLEAR', 'Esc or Backspace'], ['DEL', 'Delete']]
            .map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))),
        h('p', { class: 'hint' }, 'Click the screen first so the game gets your key presses.')),
      opts.compact ? null : section('Build', report))));

  const ctx = screen.getContext('2d');
  const img = ctx.createImageData(96, 64);
  const off = document.createElement('canvas'); off.width = 96; off.height = 64;
  const shade = new Float32Array(96 * 64);
  const paint = (calc) => {
    const px = calc.pixels();
    const fg = [0x1e, 0x26, 0x19], bg = [0xc6, 0xd0, 0xb0];
    for (let i = 0; i < px.length; i++) {
      shade[i] = shade[i] * 0.45 + px[i] * 0.55;        // the slow LCD's ghosting
      const t = shade[i];
      img.data[i * 4] = bg[0] + (fg[0] - bg[0]) * t;
      img.data[i * 4 + 1] = bg[1] + (fg[1] - bg[1]) * t;
      img.data[i * 4 + 2] = bg[2] + (fg[2] - bg[2]) * t;
      img.data[i * 4 + 3] = 255;
    }
    off.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, screen.width, screen.height);
  };

  async function start() {
    stop();
    msg.textContent = 'Building…'; msg.className = 'playmsg';
    report.textContent = '';
    let r;
    try { r = await buildProject(p, app.engine()); }
    catch (e) {
      app.log?.(e.message, 'error');
      msg.textContent = ''; msg.className = 'playmsg err';
      msg.append(h('b', {}, 'The game could not be built. '), e.message.split('\n').slice(0, 6).join('\n'));
      ctx.fillStyle = LCD_BG; ctx.fillRect(0, 0, screen.width, screen.height);
      return;
    }
    report.textContent = r.report.join('\n');
    app.log?.('Built: ' + r.report.join(' · '));
    const names = varNames(p);
    const appvars = r.files.filter(f => f.kind !== 'program').map(f => ({ name: f.name, data: r.bins[f.name], archived: true }));
    let save = null;
    if (vs.playFrom !== 'title') save = freshSave(p, Number(vs.playFrom));
    else if ((vs.saveMode || 'keep') === 'keep' && app.lastSave?.key === names.save) save = app.lastSave.bytes;
    const calc = new Calc({ program: r.bins[names.program], split: r.split, appvars, save, saveName: names.save });
    msg.textContent = '';
    run = { calc, raf: 0, last: performance.now(), syms: r.syms, build: r };
    for (const b of app.breakpoints || []) if (r.syms[b] !== undefined) calc.breaks.add(r.syms[b]);
    if (vs.playFrom !== 'title') {
      // skip the title: press 2ND (PLAY) once it is up
      calc.run(CPU_HZ * 0.4); calc.pressed.add('2nd'); calc.run(CPU_HZ * 0.1); calc.pressed.delete('2nd');
    }
    run.kd = e => {
      const k = KEYMAP[e.code];
      if (!k || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      e.preventDefault(); e.stopPropagation();
      calc.pressed.add(k);
    };
    run.ku = e => { const k = KEYMAP[e.code]; if (k) calc.pressed.delete(k); };
    run.blur = () => calc.pressed.clear();
    window.addEventListener('keydown', run.kd, true);
    window.addEventListener('keyup', run.ku, true);
    window.addEventListener('blur', run.blur);
    const frame = now => {
      if (!run || run.calc !== calc) return;
      const dt = Math.min(0.05, (now - run.last) / 1000);
      run.last = now;
      const alive = calc.paused ? true : calc.run(CPU_HZ * dt * vs.speed);
      paint(calc);
      app.onPlayFrame?.(run);
      const sv = calc.varBytes(names.save);
      if (sv) app.lastSave = { key: names.save, bytes: sv };
      if (!alive) {
        app.log?.(calc.error ? 'Crashed: ' + calc.error : 'The game ended.', calc.error ? 'error' : '');
        msg.className = 'playmsg ' + (calc.error ? 'err' : '');
        msg.textContent = calc.error ? 'The game crashed: ' + calc.error + '. On a real calculator this could clear its RAM. If you changed engine code, check it; otherwise please report it.'
          : 'The game ended.' + (calc.home.length ? ' It left this on the home screen: ' + calc.home.join(' / ') : '') + ' Press Restart to play again.';
        return;
      }
      run.raf = requestAnimationFrame(frame);
    };
    run.raf = requestAnimationFrame(frame);
    screen.focus();
    info.textContent = `${names.program}: ${r.bins[names.program].length} bytes (program ${r.split + 2}, data ${r.bins[names.data].length}).`;
  }
  screen.tabIndex = 0;
  start();
}
