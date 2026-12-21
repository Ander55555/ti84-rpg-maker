// npm test: builds the starter game and a bigger game made from it, plays the starter
// game's stage in the emulator (real-time and turn-based) until the boss
// falls.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildProject } from '../src/core/build.js';
import { Calc, CPU_HZ } from '../src/emu/calc.js';
import { blankProject, addStarterStage } from '../src/core/templates.js';
import { varNames } from '../src/core/defs.js';
import { projectToZip, projectFromZip } from '../src/core/projectzip.js';
import { importCalcFiles } from '../src/core/importcalc.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const engine = {};
for (const f of fs.readdirSync(path.join(root, 'engine'))) engine[f] = fs.readFileSync(path.join(root, 'engine', f), 'utf8');
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed++; };

function boot(r, project, save) {
  const names = varNames(project);
  const appvars = r.files.filter(f => f.kind !== 'program').map(f => ({ name: f.name, data: r.bins[f.name], archived: true }));
  return new Calc({ program: r.bins[names.program], split: r.split, appvars, save, saveName: names.save });
}
const fresh = n => { const g = new Uint8Array(40); g[0] = 1; g[1] = n; g[2] = n - 1; g[3] = 3; g[9] = 0xFF; return g; };

// play the starter stage: walk right along the path to the boss, fight
async function playStarter(combat) {
  const p = blankProject({ combat });
  const r = await buildProject(p, engine);
  const c = boot(r, p, fresh(1));
  const S = r.syms, peek = n => c.mem[S[n]];
  const press = (k, t = 0.08) => { c.pressed.add(k); c.run(CPU_HZ * t); c.pressed.delete(k); c.run(CPU_HZ * 0.05); };
  c.run(CPU_HZ * 0.5);
  press('2nd');                       // PLAY
  for (let i = 0; i < 4; i++) press('2nd');   // stage intro
  c.mem[S.gs_keys] = 1;               // holds the key: the gate opens
  let battles = 0, seen = false;
  for (let step = 0; step < 900 && !c.exited; step++) {
    if (peek('gs_bells') >= 1) break;
    if (combat === 'turn' && peek('php') < 2) c.mem[S.php] = 3;      // keep the hero alive
    let dir = 'right';
    if (peek('gs_boss')) {               // boss beaten: go and get its prize
      for (let i = 0; i < 10; i++) if (c.mem[S.ents + i * 10] === 11) {
        const bx = c.mem[S.ents + i * 10 + 1], by = c.mem[S.ents + i * 10 + 2];
        dir = Math.abs(by - peek('py')) > 2 ? (by < peek('py') ? 'up' : 'down') : (bx < peek('px') ? 'left' : 'right');
      }
    }
    c.pressed.add(dir); c.run(CPU_HZ * 0.05); c.pressed.delete(dir);
    press('2nd');                     // swing / talk / confirm / FIGHT
    if (combat === 'turn') { const f = c.mem[S.bt_foe] | (c.mem[S.bt_foe + 1] << 8); if (f && !seen) { seen = true; battles++; } }
    if (combat !== 'turn' && peek('php') < 2) c.mem[S.php] = 3;
  }
  ok(!c.error, `${combat}: no crash ${c.error || ''}`);
  ok(peek('gs_bells') >= 1, `${combat}: the starter stage was cleared (bells ${peek('gs_bells')}, room ${peek('roomidx')})`);
  if (combat === 'turn') ok(battles > 0, 'turn: a battle happened');
  return c;
}

// a bigger game: nine stages made from the starter stage, each a little
// different (other tiles, the second boss, other foes, dark screens)
const STAGE_TILES = [['grass', 'tree', 'bush'], ['sand', 'rock', 'bush'], ['floor', 'wall', 'crate'], ['ice', 'pine', 'rock'],
  ['path', 'cavewall', 'rock'], ['flowers', 'fence', 'bush'], ['mud', 'tree', 'bush'], ['floor', 'cavewall', 'crate'], ['tallgrass', 'pine', 'bush']];
const nine = blankProject({ title: 'Test Quest', program: 'TQUEST', prefix: 'TQ' });
nine.stages = [];
STAGE_TILES.forEach(([ground, wall, cut], i) => {
  const st = addStarterStage(nine);
  st.tiles[0].art = ground; st.tiles[1].art = wall; st.tiles[2].art = cut;
  st.map = st.map.map((row, y) => y === 1 + (i % 5) ? row.slice(0, 7) + '2' + row.slice(8) : row);
  if (i % 2) { st.boss.art = ['slimeking0', 'slimeking1']; st.enemies[0].art = ['bat0', 'bat1']; st.enemies[0].behavior = 'float'; }
  if (i === 7) st.dark = [0];
});
const r1 = await buildProject(nine, engine);
ok(r1.files.length === 11, 'a nine-stage game builds (11 files)');
const c1 = boot(r1, nine, null);
c1.run(CPU_HZ);
ok(!c1.error && c1.pixels().some(v => v), 'the nine-stage game boots to its title screen');
for (const combat of ['realtime', 'turn']) await playStarter(combat);

// zip round trip
const p = blankProject();
p.engineOverrides = { 'combat_realtime.asm': engine['combat_realtime.asm'] + '\n; edited\n' };
const back = projectFromZip(projectToZip(p, r1.files));
ok(back.engineOverrides['combat_realtime.asm'].endsWith('; edited\n') && back.stages.length === 1, 'a project .zip keeps the game and edited engine code');

// import from calculator files
const files = r1.files.map(f => ({ name: f.file, bytes: f.bytes }));
const imp = importCalcFiles(files).project;
ok(imp.stages.length === 9 && JSON.stringify(imp.stages.map(s => s.map)) === JSON.stringify(nine.stages.map(s => s.map)), 'importing the calculator files gives back the nine maps');
const tileArt = pr => pr.stages.map(s => s.tiles.map(t => pr.tiles[t.art].join('')).join());
ok(JSON.stringify(tileArt(imp)) === JSON.stringify(tileArt(nine)), 'importing gives back the tile pictures');

// many stages
const big = blankProject();
for (let i = 2; i <= 12; i++) big.stages.push(JSON.parse(JSON.stringify(big.stages[0])));
const rb = await buildProject(big, engine);
ok(rb.files.some(f => f.name === 'RPGSTC'), 'stage 12 is named RPGSTC');
const cb = boot(rb, big, fresh(12));
cb.run(CPU_HZ * 0.5); cb.pressed.add('2nd'); cb.run(CPU_HZ * 0.1); cb.pressed.delete('2nd'); cb.run(CPU_HZ * 0.5);
ok(!cb.error && cb.mem[rb.syms.stg_num] === 12, 'stage 12 loads from its file');

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
