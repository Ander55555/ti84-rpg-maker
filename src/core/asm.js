// The Z80 assembler: pasmo 0.5.3 compiled to WebAssembly (vendor/pasmo).
// assemble({ 'main.asm': text, 'data.inc': text }, 'main.asm') ->
//   { ok, bin: Uint8Array, syms: {name: value}, log }
let factoryPromise = null;

export function setPasmoFactory(f) { factoryPromise = Promise.resolve(f); }

async function factory() {
  if (!factoryPromise) {
    factoryPromise = import('../../vendor/pasmo/pasmo.mjs').then(m => m.default);
  }
  return factoryPromise;
}

export function parseSyms(text) {
  const syms = {};
  for (const l of text.split('\n')) {
    const m = /^(\S+)\s+EQU\s+0?([0-9A-Fa-f]+)H/.exec(l);
    if (m) syms[m[1]] = parseInt(m[2], 16);
  }
  return syms;
}

export async function assemble(files, main, opts = {}) {
  const create = await factory();
  let log = '';
  const P = await create({
    print: s => { log += s + '\n'; }, printErr: s => { log += s + '\n'; },
    ...(opts.wasmBinary ? { wasmBinary: opts.wasmBinary } : {}),
  });
  P.FS.mkdir('/src');
  for (const [name, text] of Object.entries(files)) P.FS.writeFile('/src/' + name, text);
  let rc;
  try { rc = P.callMain(['--bin', '-I', '/src', '/src/' + main, '/out.bin', '/out.sym']); }
  catch (e) { rc = typeof e === 'object' && 'status' in e ? e.status : -1; log += String(e && e.message || e); }
  if (rc !== 0) return { ok: false, log: log.trim() || 'assembly failed' };
  return { ok: true, bin: P.FS.readFile('/out.bin'), syms: parseSyms(P.FS.readFile('/out.sym', { encoding: 'utf8' })), log };
}
