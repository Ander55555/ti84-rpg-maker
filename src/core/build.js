// Export a project: generate the engine's include files, assemble it, pack
// the stages and wrap everything as TI-83+/84+ files.
import { assemble } from './asm.js';
import { genDataInc, packStage, makeVar } from './pack.js';
import { genConfigInc, genNamesInc, engineFeatures } from './config.js';
import { varNames, stageVarName, nameProblems } from './defs.js';

// Asm( refuses programs over 8 KB (internal size $2000, marker included).
export const ASM_LIMIT = 0x2000;
export const PROG_START = 0x9D93;

// engineFiles: { 'engine.asm': text, ... } (the engine sources, possibly a
// maker's own edited copies). Returns { files: [{name, file, bytes, kind}],
// bins: {...}, syms, report } or throws an Error with a readable message.
export async function buildProject(project, engineFiles, opts = {}) {
  const probs = nameProblems(project);
  if (probs.length) throw new Error(probs[0]);
  const feat = engineFeatures(project);
  const names = varNames(project);
  const title = project.game.title || names.program;
  const files = { ...engineFiles };
  files['data.inc'] = genDataInc(project, feat);
  files['config.inc'] = genConfigInc(project, feat);
  files['names.inc'] = genNamesInc(project);
  const res = await assemble(files, opts.main || 'engine.asm');
  if (!res.ok) throw new Error('The engine did not assemble:\n' + res.log);
  const { bin, syms } = res;
  const report = [];
  const ce = syms.code_end, split = syms.SPLIT, dataAt = syms.DATA_AT;
  const end = PROG_START + bin.length;
  report.push(`engine: ${bin.length} bytes, code ends at $${ce.toString(16).toUpperCase()}`);
  if (ce > 0xC000) throw new Error(`The engine code is too big: it ends at $${ce.toString(16)}, past $C000 (the calculator can't run code there). Remove features or shorten custom code.`);
  // Code may run on into the data part (it is copied in at start), but
  // the loader itself must sit in the program part.
  if ((syms.load_data_end || 0) > dataAt) throw new Error('The engine loader reaches past the split point: lower the code before load_data.');
  const prog = bin.slice(0, 2 + split), extra = bin.slice(2 + split);
  if (prog.length > ASM_LIMIT) throw new Error(`The program part is ${prog.length} bytes; Asm( runs at most ${ASM_LIMIT}.`);
  if (extra.length !== syms.DATA_LEN) throw new Error('internal: data length mismatch');
  if (end > 0xFFFF - 0x800) throw new Error('The engine and its data do not fit in RAM.');
  report.push(`program ${prog.length} bytes (limit ${ASM_LIMIT}), ${names.data} ${extra.length} bytes`);
  const out = [];
  const bins = { [names.program]: bin, [names.data]: extra };
  out.push({ name: names.program, file: names.program + '.8xp', kind: 'program', bytes: makeVar(prog, names.program, 0x06, false, title.slice(0, 42)) });
  out.push({ name: names.data, file: names.data + '.8xv', kind: 'data', bytes: makeVar(extra, names.data, 0x15, true, (title + ' art and text').slice(0, 42)) });
  project.stages.forEach((st, i) => {
    let sd;
    try { sd = packStage(project, st, i + 1, feat); }
    catch (e) { throw new Error(`Stage ${i + 1} (${st.name}): ${e.message}`); }
    const vn = stageVarName(project, i + 1);
    bins[vn] = sd;
    out.push({ name: vn, file: vn + '.8xv', kind: 'stage', bytes: makeVar(sd, vn, 0x15, true, (title + ' stage ' + (i + 1)).slice(0, 42)) });
    report.push(`stage ${i + 1}: ${sd.length} bytes`);
  });
  return { files: out, bins, syms, report, names, split };
}
