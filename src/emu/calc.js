// A small TI-83+/84+ machine for testing games made with the RPG maker.
// Z80 core + LCD (ports 10h/11h) + keypad (port 01h) + Flash paging
// (port 06h). It has no TI ROM: the few OS calls the engine makes
// (rst 28h bcalls) are done here in JavaScript (finding, making and
// deleting AppVars, memory checks). AppVars can sit in RAM or in a fake
// Archive that the game reads through port 6, like on a real calculator.
import { Z80 } from 'z80-emulator';

export const OP1 = 0x8478;
export const CPU_HZ = 6_000_000;

// keypad: name -> [group mask, bit]
export const KEYS = {
  down: [0xFE, 0], left: [0xFE, 1], right: [0xFE, 2], up: [0xFE, 3],
  enter: [0xFD, 0], add: [0xFD, 1], sub: [0xFD, 2], mul: [0xFD, 3], div: [0xFD, 4], pow: [0xFD, 5], clear: [0xFD, 6],
  neg: [0xFB, 0], k3: [0xFB, 1], k6: [0xFB, 2], k9: [0xFB, 3], rparen: [0xFB, 4], tan: [0xFB, 5], vars: [0xFB, 6],
  dot: [0xF7, 0], k2: [0xF7, 1], k5: [0xF7, 2], k8: [0xF7, 3], lparen: [0xF7, 4], cos: [0xF7, 5], prgm: [0xF7, 6], stat: [0xF7, 7],
  k0: [0xEF, 0], k1: [0xEF, 1], k4: [0xEF, 2], k7: [0xEF, 3], comma: [0xEF, 4], sin: [0xEF, 5], apps: [0xEF, 6], xvar: [0xEF, 7],
  sto: [0xDF, 1], ln: [0xDF, 2], log: [0xDF, 3], sq: [0xDF, 4], inv: [0xDF, 5], math: [0xDF, 6], alpha: [0xDF, 7],
  graph: [0xBF, 0], trace: [0xBF, 1], zoom: [0xBF, 2], window: [0xBF, 3], yequ: [0xBF, 4], '2nd': [0xBF, 5], mode: [0xBF, 6], del: [0xBF, 7],
};

const BCALL = { ChkFindSym: 0x42F1, CreateAppVar: 0x4E6A, DelVarArc: 0x4FC6, MemChk: 0x42E5, InsertMem: 0x42F7,
  PutS: 0x450A, NewLine: 0x452E, GrBufClr: 0x4BD0, ClrLCDFull: 0x4540, HomeUp: 0x4558 };

export class Calc {
  // program: the engine binary as assembled (AsmPrgm marker first)
  // split: bytes of it Asm( copies (the rest comes from the data AppVar)
  // appvars: [{ name, data: Uint8Array, archived }]
  constructor({ program, split, appvars = [], save = null, saveName = null }) {
    this.mem = new Uint8Array(0x10000);
    this.flash = new Map();
    this.page = 0;
    this.vars = new Map();
    this.ramPtr = 0xD000;
    this.home = [];
    this.lcd = new Uint8Array(12 * 64);
    this.row = 0; this.col = 0; this.mask = 0xFF;
    this.pressed = new Set();
    this.exited = false;
    this.frames = 0;
    this.tStateCount = 0;
    this.onFrame = null;
    this.error = null;
    this.breaks = new Set();      // debugger breakpoints (addresses)
    this.paused = false;
    this.resumeOnce = false;
    if (save && saveName) this.alloc(saveName, save);
    this.makeArchive(appvars.filter(v => v.archived));
    for (const v of appvars.filter(v => !v.archived)) this.alloc(v.name, v.data);
    // Asm( copies the program part to $9D95; behind it is junk until
    // the game copies its data AppVar in.
    const prog = program.slice(0, 2 + split);
    this.mem.set(prog, 0x9D93);
    this.mem.fill(0xFF, 0x9D93 + prog.length, Math.min(0x10000, 0x9D93 + program.length));
    this.mem[0x89EC] = (split + 2) & 0xFF; this.mem[0x89ED] = (split + 2) >> 8;   // asm_prgm_size
    this.mem[0x0100] = 0x76;                                                      // exit trap: halt
    this.mem[0xFFF0] = 0x00; this.mem[0xFFF1] = 0x01;                             // ret -> 0100h
    this.cpu = new Z80(this);
    const r = this.cpu.regs;
    r.sp = 0xFFF0; r.iy = 0x89F0; r.pc = 0x9D95;
  }

  // ---- Hal
  readMemory(a) {
    if (a >= 0x4000 && a < 0x8000) {
      const p = this.flash.get(this.page);
      return p ? p[a - 0x4000] : 0xFF;
    }
    return this.mem[a];
  }
  writeMemory(a, v) {
    if (a < 0x8000) return;          // ROM / Flash: read only
    this.mem[a] = v;
  }
  contendMemory() {}
  contendPort() {}
  readPort(port) {
    port &= 0xFF;
    if (port === 0x06) return this.page;
    if (port === 0x01) {
      let v = 0xFF;
      for (const k of this.pressed) {
        const key = KEYS[k];
        if (key && ((~this.mask) & (~key[0]) & 0xFF)) v &= ~(1 << key[1]);
      }
      return v & 0xFF;
    }
    if (port === 0x10) return 0x00;    // LCD never busy
    return 0xFF;
  }
  writePort(port, val) {
    port &= 0xFF;
    if (port === 0x06) { this.page = val; return; }
    if (port === 0x01) { this.mask = val; return; }
    if (port === 0x10) {
      if (val >= 0x20 && val <= 0x2B) this.col = val - 0x20;
      else if (val >= 0x80 && val <= 0xBF) this.row = val - 0x80;
    } else if (port === 0x11) {
      this.lcd[this.row * 12 + this.col] = val;
      this.row = (this.row + 1) & 63;
      this.lcdDirty = true;
    }
  }

  // ---- fake OS: variables
  alloc(name, data) {
    const addr = this.ramPtr;
    this.mem[addr] = data.length & 0xFF; this.mem[addr + 1] = data.length >> 8;
    this.mem.set(data, addr + 2);
    this.ramPtr += data.length + 2;
    this.vars.set(name, { addr, size: data.length });
    return addr;
  }
  makeArchive(list) {
    const page = 0x08, off = 0x3F00;          // the first entry crosses a page
    const flat = [];
    for (const v of list) {
      const pos = off + flat.length;
      const pg = page + Math.floor(pos / 0x4000), ad = 0x4000 + pos % 0x4000;
      const body = [v.data.length & 0xFF, v.data.length >> 8, ...v.data];
      const len = body.length + 7 + v.name.length;
      flat.push(0xFC, len & 0xFF, len >> 8, 0x15, 0, 0, 0, 0, 0, v.name.length, ...[...v.name].map(c => c.charCodeAt(0)), ...body);
      this.vars.set(v.name, { page: pg, faddr: ad, size: v.data.length });
    }
    flat.forEach((b, i) => {
      const pos = off + i, pg = page + Math.floor(pos / 0x4000);
      if (!this.flash.has(pg)) this.flash.set(pg, new Uint8Array(0x4000).fill(0xFF));
      this.flash.get(pg)[pos % 0x4000] = b;
    });
  }
  varBytes(name) {
    const v = this.vars.get(name);
    if (!v || v.addr === undefined) return null;
    return this.mem.slice(v.addr + 2, v.addr + 2 + v.size);
  }
  op1Name() {
    let s = '';
    for (let i = 0; i < 8; i++) { const c = this.mem[OP1 + 1 + i]; if (!c) break; s += String.fromCharCode(c); }
    return s;
  }
  setCarry(on) { const r = this.cpu.regs; r.f = on ? (r.f | 1) : (r.f & 0xFE); }
  bcall() {
    const r = this.cpu.regs, m = this.mem;
    const sp = r.sp;
    const ret = m[sp] | (m[sp + 1] << 8);
    const id = m[ret] | (m[ret + 1] << 8);
    r.sp = (sp + 2) & 0xFFFF;
    r.pc = (ret + 2) & 0xFFFF;
    switch (id) {
      case BCALL.ChkFindSym: {
        const v = this.vars.get(this.op1Name());
        if (!v) { this.setCarry(true); return; }
        r.hl = 0xFE00;
        if (v.addr !== undefined) { r.de = v.addr; r.b = 0; } else { r.de = v.faddr; r.b = v.page; }
        this.setCarry(false);
        return;
      }
      case BCALL.CreateAppVar: {
        const name = this.op1Name();
        if (this.vars.has(name)) throw new Error('CreateAppVar: ' + name + ' exists');
        r.de = this.alloc(name, new Uint8Array(r.hl));
        r.hl = 0xFE00;
        return;
      }
      case BCALL.DelVarArc:
        for (const [k, v] of this.vars) if (v.addr === r.de) this.vars.delete(k);
        return;
      case BCALL.MemChk: r.hl = 0xF000 - this.ramPtr; return;
      case BCALL.InsertMem: {
        const size = m[0x89EC] | (m[0x89ED] << 8);
        if (r.de !== 0x9D95 + size) throw new Error('InsertMem not right behind the program');
        return;
      }
      case BCALL.PutS: {
        let a = r.hl, t = '';
        while (m[a]) t += String.fromCharCode(m[a++]);
        this.home.push(t);
        return;
      }
      default: return;     // screen clears and the like: nothing to do
    }
  }

  // Run about t t-states. Returns false once the program has ended.
  // Run for t T-states. Stops early at a breakpoint (paused = true).
  run(t) {
    if (this.exited || this.paused) return !this.exited;
    const r = this.cpu.regs;
    const stop = this.tStateCount + t;
    const br = this.breaks;
    try {
      while (this.tStateCount < stop) {
        if (br.size && br.has(r.pc) && !this.resumeOnce) { this.paused = true; return true; }
        this.resumeOnce = false;
        if (!this.stepOne()) return false;
      }
    } catch (e) {
      this.error = e.message;
      this.exited = true;
      return false;
    }
    return true;
  }

  // One instruction (or one emulated OS call). false once the program ended.
  stepOne() {
    const cpu = this.cpu, pc = cpu.regs.pc;
    if (pc === 0x0028) { this.bcall(); this.tStateCount += 100; return true; }
    if (pc === 0x0100) { this.exited = true; return false; }
    if (pc < 0x4000 || (pc >= 0x8000 && pc < 0x9D93) || pc >= 0xC000) {
      throw new Error(`the program jumped to $${pc.toString(16).toUpperCase().padStart(4, '0')}, where a real calculator would crash`);
    }
    cpu.step();
    return true;
  }

  // Debugger: step one instruction while paused, or carry on.
  step() {
    if (this.exited) return false;
    try { return this.stepOne(); } catch (e) { this.error = e.message; this.exited = true; return false; }
  }
  resume() { if (this.paused) { this.paused = false; this.resumeOnce = true; } }

  // 96x64 pixels, 1 = black
  pixels() {
    const out = new Uint8Array(96 * 64);
    for (let y = 0; y < 64; y++) for (let bx = 0; bx < 12; bx++) {
      const v = this.lcd[y * 12 + bx];
      for (let k = 0; k < 8; k++) out[y * 96 + bx * 8 + k] = (v >> (7 - k)) & 1;
    }
    return out;
  }
}
