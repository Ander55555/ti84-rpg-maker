// A code editor for Z80 assembly: line numbers, colours, error lines,
// breakpoints on labels, a label outline, find, and Tab / Shift+Tab.
// It is a textarea over a highlighted copy of the same text.
import { h } from '../ui.js';

const MNEMONICS = new Set(('adc add and bit call ccf cp cpd cpdr cpi cpir cpl daa dec di djnz ei ex exx halt im in inc ind indr ini inir ' +
  'jp jr ld ldd lddr ldi ldir neg nop or otdr otir out outd outi pop push res ret reti retn rl rla rlc rlca rld rr rra rrc rrca rrd rst ' +
  'sbc scf set sla sll sra srl sub xor').split(' '));
const DIRECTIVES = new Set(('equ db dw ds defb defw defs defm org include incbin if else endif ifdef ifndef macro endm rept endr ' +
  'public end proc endp local align').split(' '));
const REGS = new Set('a b c d e h l i r af bc de hl sp ix iy ixh ixl iyh iyl nz z nc po pe p m'.split(' '));

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function highlightLine(line) {
  let out = '', i = 0;
  // a label at the start of the line
  const lab = /^([A-Za-z_.][\w.]*)(:?)/.exec(line);
  if (lab && !/^\s/.test(line)) { out += `<span class="tk-label">${esc(lab[0])}</span>`; i = lab[0].length; }
  let first = true;
  while (i < line.length) {
    const rest = line.slice(i);
    let m;
    if (rest[0] === ';') { out += `<span class="tk-com">${esc(rest)}</span>`; break; }
    if ((m = /^"[^"]*"?|^'[^']*'?/.exec(rest))) { out += `<span class="tk-str">${esc(m[0])}</span>`; i += m[0].length; continue; }
    if ((m = /^(\$[0-9A-Fa-f]+|%[01]+|0x[0-9A-Fa-f]+|[0-9][0-9A-Fa-f]*[hH]\b|\d+)/.exec(rest))) { out += `<span class="tk-num">${esc(m[0])}</span>`; i += m[0].length; continue; }
    if ((m = /^[A-Za-z_.][\w.]*/.exec(rest))) {
      const w = m[0].toLowerCase();
      const cls = first && MNEMONICS.has(w) ? 'tk-op' : DIRECTIVES.has(w) ? 'tk-dir' : REGS.has(w) ? 'tk-reg' : 'tk-sym';
      out += `<span class="${cls}">${esc(m[0])}</span>`; i += m[0].length; first = false; continue;
    }
    out += esc(rest[0]); i++;
  }
  return out;
}

// labels defined in a file: [{ name, line }]
export function fileLabels(text) {
  const out = [];
  text.split('\n').forEach((l, n) => {
    const m = /^([A-Za-z_][\w.]*)(:|\s|$)/.exec(l);
    if (m && !/^\s*\S+\s+equ\b/i.test(l)) out.push({ name: m[1], line: n });
  });
  return out;
}

// opts: { value, readOnly, onChange(text), errorLine, breakpoints:Set, onToggleBreak(name), gotoLine }
export function codeEditor(opts) {
  const gutter = h('div', { class: 'ce-gutter' });
  const pre = h('pre', { class: 'ce-hl', 'aria-hidden': 'true' });
  const ta = h('textarea', { class: 'ce-text', spellcheck: 'false', wrap: 'off', autocapitalize: 'off' });
  ta.value = opts.value ?? '';
  ta.readOnly = !!opts.readOnly;
  const scroller = h('div', { class: 'ce-scroll' }, pre, ta);
  const findIn = h('input', { class: 'ce-find', placeholder: 'Find (Enter: next)' });
  const pos = h('span', { class: 'ce-pos' }, '');
  const bar = h('div', { class: 'ce-bar' }, findIn, h('div', { class: 'grow' }), pos);
  const el = h('div', { class: 'codeedit' }, bar, h('div', { class: 'ce-body' }, gutter, scroller));

  let labels = [];
  const paint = () => {
    const lines = ta.value.split('\n');
    labels = fileLabels(ta.value);
    const labelAt = new Map(labels.map(l => [l.line, l.name]));
    pre.innerHTML = lines.map((l, n) => `<div class="ce-line${n === opts.errorLine ? ' ce-err' : ''}">${highlightLine(l) || ' '}</div>`).join('');
    gutter.innerHTML = '';
    const frag = document.createDocumentFragment();
    lines.forEach((_, n) => {
      const name = labelAt.get(n);
      const bp = name && opts.breakpoints?.has(name);
      const d = document.createElement('div');
      d.className = 'ce-num' + (bp ? ' bp' : '') + (name ? ' haslabel' : '') + (n === opts.errorLine ? ' err' : '');
      d.textContent = n + 1;
      if (name) {
        d.title = `Click: ${bp ? 'remove the' : 'add a'} breakpoint at ${name}`;
        d.addEventListener('click', () => { opts.onToggleBreak?.(name); paint(); });
      }
      frag.append(d);
    });
    gutter.append(frag);
  };
  let pending = 0;
  ta.addEventListener('input', () => {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; paint(); });
    opts.onChange?.(ta.value);
  });
  ta.addEventListener('scroll', () => { pre.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`; gutter.scrollTop = ta.scrollTop; });
  const showPos = () => {
    const before = ta.value.slice(0, ta.selectionStart);
    const line = before.split('\n').length;
    pos.textContent = `Line ${line}, column ${before.length - before.lastIndexOf('\n')}`;
  };
  ta.addEventListener('keyup', showPos); ta.addEventListener('click', showPos);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab' && !ta.readOnly) {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd;
      if (s === en && !e.shiftKey) { ta.setRangeText('\t', s, en, 'end'); }
      else {
        // indent or unindent the selected lines
        const ls = ta.value.lastIndexOf('\n', s - 1) + 1;
        const block = ta.value.slice(ls, en);
        const nb = e.shiftKey ? block.replace(/^(\t| {1,8})/gm, '') : block.replace(/^/gm, '\t');
        ta.setRangeText(nb, ls, en, 'select');
      }
      ta.dispatchEvent(new Event('input'));
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); findIn.focus(); findIn.select(); }
  });
  findIn.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !findIn.value) return;
    const q = findIn.value.toLowerCase(), text = ta.value.toLowerCase();
    let at = text.indexOf(q, ta.selectionEnd);
    if (at < 0) at = text.indexOf(q);
    if (at >= 0) { ta.focus(); ta.setSelectionRange(at, at + q.length); scrollToOffset(at); showPos(); }
  });
  const scrollToOffset = off => {
    const line = ta.value.slice(0, off).split('\n').length - 1;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    ta.scrollTop = Math.max(0, line * lh - ta.clientHeight / 3);
  };
  el.gotoLine = n => {
    const lines = ta.value.split('\n');
    let off = 0;
    for (let i = 0; i < n && i < lines.length; i++) off += lines[i].length + 1;
    ta.focus(); ta.setSelectionRange(off, off + (lines[n]?.length || 0));
    scrollToOffset(off); showPos();
  };
  el.labels = () => labels;
  el.value = () => ta.value;
  el.textarea = ta;
  paint();
  if (opts.gotoLine !== undefined) requestAnimationFrame(() => el.gotoLine(opts.gotoLine));
  return el;
}
