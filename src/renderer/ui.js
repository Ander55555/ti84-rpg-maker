// Small DOM helpers and calculator-look drawing shared by the views.
import { FONT, FONTORDER, textProblems, cleanText } from '../core/art.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const LCD_BG = '#c6d0b0', LCD_FG = '#1e2619', LCD_DIM = '#b3bd9e';

export function canvas(w, h, scale = 1, cls = 'pix') {
  const c = h_canvas(w * scale, h * scale);
  c.className = cls;
  return c;
}
function h_canvas(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }

// Draw sprite rows ('X' black, 'o' white, '.' clear) at x, y with scale.
export function drawArt(ctx, rows, x, y, s, { bg = null, clearColor = null } = {}) {
  rows.forEach((r, yy) => [...r].forEach((c, xx) => {
    let col = c === 'X' ? LCD_FG : c === 'o' ? LCD_BG : (clearColor || bg);
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect(x + xx * s, y + yy * s, s, s);
  }));
}

export function artCanvas(rows, scale = 3, opts = {}) {
  const w = rows[0]?.length || 8, hh = rows.length || 8;
  const c = h_canvas(w * scale, hh * scale);
  c.className = 'pix';
  const ctx = c.getContext('2d');
  if (opts.checker !== false) {
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#d3dcbf' : LCD_BG;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  drawArt(ctx, rows, 0, 0, scale);
  return c;
}

// The calculator's 3x5 font on a canvas, like a message box.
export function drawText(ctx, text, x, y, s = 2, color = LCD_FG) {
  let cx = x, cy = y;
  ctx.fillStyle = color;
  for (const ch of text) {
    if (ch === '\n') { cx = x; cy += 7 * s; continue; }
    const g = FONT[ch];
    if (g) g.forEach((row, gy) => [...row].forEach((c, gx) => { if (c === 'X') ctx.fillRect(cx + gx * s, cy + gy * s, s, s); }));
    cx += 4 * s;
  }
}

// A preview of a full-screen message box (96 x 64).
export function messagePreview(text, s = 2, { prompt = '2ND >' } = {}) {
  const c = h_canvas(96 * s, 64 * s);
  c.className = 'pix lcd';
  const ctx = c.getContext('2d');
  ctx.fillStyle = LCD_BG; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = LCD_FG;
  ctx.fillRect(0, 0, 96 * s, s); ctx.fillRect(0, 63 * s, 96 * s, s);
  ctx.fillRect(0, 0, s, 64 * s); ctx.fillRect(95 * s, 0, s, 64 * s);
  drawText(ctx, text, 3 * s, 4 * s, s);
  if (prompt) drawText(ctx, prompt, 66 * s, 55 * s, s);
  return c;
}

// A text box with live checks and a message-box preview.
export function textField({ value, onChange, maxw = 23, lines = 7, preview = true, rows, label, hint }) {
  const err = h('div', { class: 'err' });
  const prevWrap = h('div', { class: 'msgprev' });
  const ta = h(lines === 1 ? 'input' : 'textarea', { class: 'calctext', value, spellcheck: 'false', rows: rows || Math.min(lines, 7) });
  const check = () => {
    const p = textProblems(ta.value, maxw, lines);
    err.textContent = p.length ? '⚠ ' + p.join('; ') : '';
    ta.classList.toggle('bad', p.length > 0);
    if (preview) { prevWrap.innerHTML = ''; prevWrap.append(messagePreview(ta.value.split('\n').map(l => l.slice(0, 26)).join('\n'), 2)); }
  };
  ta.addEventListener('input', () => {
    const pos = ta.selectionStart;
    const cl = cleanText(ta.value);
    if (cl !== ta.value) { ta.value = cl; ta.selectionStart = ta.selectionEnd = pos; }
    check();
  });
  ta.addEventListener('change', () => onChange(ta.value));
  check();
  return h('div', { class: 'textfield' + (preview ? ' withprev' : '') },
    label ? h('label', {}, label, hint ? h('span', { class: 'hint' }, ' ' + hint) : null) : null,
    h('div', { class: 'tfrow' }, h('div', { class: 'tfcol' }, ta, err,
      h('div', { class: 'hint' }, `${maxw} characters a line, ${lines} line${lines > 1 ? 's' : ''}. Letters A-Z, digits and ${FONTORDER.slice(36).split('').join(' ')}`)),
    preview ? prevWrap : null));
}

export function numField({ value, min, max, onChange, step = 1, width = 70 }) {
  const i = h('input', { type: 'number', value, min, max, step, style: { width: width + 'px' } });
  i.addEventListener('change', () => {
    let v = Math.round(Number(i.value));
    if (Number.isNaN(v)) v = min;
    v = Math.max(min, Math.min(max, v));
    i.value = v;
    onChange(v);
  });
  return i;
}

export function select(options, value, onChange, attrs = {}) {
  const s = h('select', attrs, options.map(o => {
    const [v, label] = Array.isArray(o) ? o : [o, o];
    return h('option', { value: v, selected: String(v) === String(value) ? 'selected' : undefined }, label);
  }));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

export function field(label, control, hint) {
  return h('div', { class: 'field' }, h('label', {}, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
}

export function section(title, ...kids) {
  return h('section', { class: 'card' }, h('h3', {}, title), ...kids);
}

export function toast(msg, kind = 'info', ms = 3500) {
  const t = h('div', { class: 'toast ' + kind }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('gone'), ms);
  setTimeout(() => t.remove(), ms + 600);
}

export function modal(title, body, buttons = [['Close', null]]) {
  return new Promise(resolve => {
    const close = v => { back.remove(); resolve(v); };
    const back = h('div', { class: 'modalback', onclick: e => { if (e.target === back) close(null); } },
      h('div', { class: 'modal' }, h('h2', {}, title), body,
        h('div', { class: 'buttons' }, buttons.map(([label, val, cls]) =>
          h('button', { class: cls || '', onclick: () => close(typeof val === 'function' ? val() : val) }, label)))));
    document.body.append(back);
    const first = back.querySelector('input,textarea,select');
    if (first) first.focus();
  });
}

export function uid(prefix, taken) {
  let i = 1;
  while (taken[prefix + i]) i++;
  return prefix + i;
}

export const clone = o => JSON.parse(JSON.stringify(o));
