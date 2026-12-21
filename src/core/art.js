// Turning pixel art into calculator bytes, and the engine's 3x5 font.
// Sprite rows use 'X' = black, 'o' = white but opaque, '.' = see-through.
// Tile rows use 'X' = black, anything else = white.

export function bits(row, on) {
  let v = 0;
  for (const ch of row) v = ((v << 1) | (on.includes(ch) ? 1 : 0)) & 0xFF;
  return v;
}

export function checkRows(rows, w = 8, h = w) {
  if (!Array.isArray(rows) || rows.length !== h) throw new Error(`art needs ${h} rows`);
  for (const r of rows) if (r.length !== w) throw new Error(`art row "${r}" is not ${w} wide`);
  return rows;
}

// Grow a mask by one pixel in 8 directions: a white outline that keeps
// sprites readable over busy ground on the slow LCD.
export function halo(mask) {
  const out = [];
  for (let y = 0; y < 8; y++) {
    let v = 0;
    for (const dy of [-1, 0, 1]) {
      if (y + dy >= 0 && y + dy < 8) {
        const m = mask[y + dy];
        v |= m | ((m << 1) & 0xFF) | (m >> 1);
      }
    }
    out.push(v);
  }
  return out;
}

export function tileBytes(rows) {
  return checkRows(rows).map(r => bits(r, 'X'));
}

// 8 mask bytes (1 = opaque) then 8 image bytes (1 = black)
export function spriteBytes(rows, outline = true) {
  checkRows(rows);
  const mask = rows.map(r => bits(r, 'Xo'));
  return [...(outline ? halo(mask) : mask), ...rows.map(r => bits(r, 'X'))];
}

// 16x16: four 8x8 quarters (TL, TR, BL, BR), each mask then image.
// The mask is the shape grown by one pixel.
export function sprite16Bytes(rows) {
  checkRows(rows, 16);
  const solid = rows.map(r => [...r].map(c => c === 'X' || c === 'o'));
  const grown = [];
  for (let y = 0; y < 16; y++) {
    let s = '';
    for (let x = 0; x < 16; x++) {
      let any = false;
      for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < 16 && xx >= 0 && xx < 16 && solid[yy][xx]) any = true;
      }
      s += any ? 'o' : '.';
    }
    grown.push(s);
  }
  const out = [];
  for (const [ys, xs] of [[0, 0], [0, 8], [8, 0], [8, 8]]) {
    for (let y = ys; y < ys + 8; y++) out.push(bits(grown[y].slice(xs, xs + 8), 'o'));
    for (let y = ys; y < ys + 8; y++) out.push(bits(rows[y].slice(xs, xs + 8), 'X'));
  }
  return out;
}

export const mirror = rows => rows.map(r => [...r].reverse().join(''));
export const vflip = rows => [...rows].reverse();

export const FONT = {
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'], B: ['XX.', 'X.X', 'XX.', 'X.X', 'XX.'],
  C: ['.XX', 'X..', 'X..', 'X..', '.XX'], D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'],
  E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'], F: ['XXX', 'X..', 'XX.', 'X..', 'X..'],
  G: ['.XX', 'X..', 'X.X', 'X.X', '.XX'], H: ['X.X', 'X.X', 'XXX', 'X.X', 'X.X'],
  I: ['XXX', '.X.', '.X.', '.X.', 'XXX'], J: ['..X', '..X', '..X', 'X.X', '.X.'],
  K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'], L: ['X..', 'X..', 'X..', 'X..', 'XXX'],
  M: ['X.X', 'XXX', 'XXX', 'X.X', 'X.X'], N: ['XX.', 'X.X', 'X.X', 'X.X', 'X.X'],
  O: ['.X.', 'X.X', 'X.X', 'X.X', '.X.'], P: ['XX.', 'X.X', 'XX.', 'X..', 'X..'],
  Q: ['.X.', 'X.X', 'X.X', 'XX.', '.XX'], R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
  S: ['.XX', 'X..', '.X.', '..X', 'XX.'], T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'], V: ['X.X', 'X.X', 'X.X', 'X.X', '.X.'],
  W: ['X.X', 'X.X', 'XXX', 'XXX', 'X.X'], X: ['X.X', 'X.X', '.X.', 'X.X', 'X.X'],
  Y: ['X.X', 'X.X', '.X.', '.X.', '.X.'], Z: ['XXX', '..X', '.X.', 'X..', 'XXX'],
  0: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'], 1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  2: ['XX.', '..X', '.X.', 'X..', 'XXX'], 3: ['XX.', '..X', '.X.', '..X', 'XX.'],
  4: ['X.X', 'X.X', 'XXX', '..X', '..X'], 5: ['XXX', 'X..', 'XX.', '..X', 'XX.'],
  6: ['.XX', 'X..', 'XXX', 'X.X', 'XXX'], 7: ['XXX', '..X', '.X.', '.X.', '.X.'],
  8: ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'], 9: ['XXX', 'X.X', 'XXX', '..X', 'XX.'],
  ' ': ['...', '...', '...', '...', '...'], '!': ['.X.', '.X.', '.X.', '...', '.X.'],
  '.': ['...', '...', '...', '...', '.X.'], ',': ['...', '...', '...', '.X.', 'X..'],
  "'": ['.X.', '.X.', '...', '...', '...'], '-': ['...', '...', 'XXX', '...', '...'],
  ':': ['...', '.X.', '...', '.X.', '...'], '/': ['..X', '..X', '.X.', 'X..', 'X..'],
  '?': ['XX.', '..X', '.X.', '...', '.X.'], '>': ['X..', '.X.', '..X', '.X.', 'X..'],
};
export const FONTORDER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !.,'-:/?>";

// Text limits of the message box: 23 characters a line, 7 lines.
export const TEXT_W = 23, TEXT_LINES = 7;

// Make text fit the font: upper case, known characters only.
export function cleanText(text) {
  return String(text).toUpperCase().replace(/\r/g, '').replace(/[^\n A-Z0-9!.,'\-:/?>]/g, ' ');
}

export function textProblems(text, maxw = TEXT_W, maxlines = TEXT_LINES) {
  const out = [];
  const lines = String(text).split('\n');
  if (lines.length > maxlines) out.push(`has ${lines.length} lines (at most ${maxlines})`);
  lines.forEach((ln, i) => { if (ln.length > maxw) out.push(`line ${i + 1} is ${ln.length} characters long (at most ${maxw})`); });
  for (const ch of String(text)) if (ch !== '\n' && !FONTORDER.includes(ch)) { out.push(`the character "${ch}" is not in the font`); break; }
  return out;
}

export function enc(text, maxw = TEXT_W, maxlines = TEXT_LINES, what = 'text') {
  const p = textProblems(text, maxw, maxlines);
  if (p.length) throw new Error(`${what} ${p.join(', ')}`);
  const out = [];
  for (const ch of String(text)) out.push(ch === '\n' ? 0xFE : FONTORDER.indexOf(ch));
  out.push(0xFF);
  return out;
}

// Wrap words to the message box width (keeps existing line breaks).
export function wrapText(text, maxw = TEXT_W) {
  return String(text).split('\n').map(line => {
    const words = line.split(' ');
    const out = [];
    let cur = '';
    for (const w of words) {
      if (!cur.length) cur = w;
      else if ((cur + ' ' + w).length <= maxw) cur += ' ' + w;
      else { out.push(cur); cur = w; }
    }
    out.push(cur);
    return out.join('\n');
  }).join('\n');
}
