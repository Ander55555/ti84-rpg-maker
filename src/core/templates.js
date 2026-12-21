// New projects. A blank game gets the starter art library (drawn for the
// RPG maker, see starterart.js) and one small stage that already plays.
import { RULES, ENGINE_TEXTS, BATTLE_MENU } from './defs.js';
import { STARTER_TILES, STARTER_SPRITES, STARTER_ENGINE_ART } from './starterart.js';

export const FORMAT = 1;

export const GENERIC_TEXTS = {
  txt_title2: 'AN RPG ADVENTURE',
  txt_title3: '2ND: PLAY',
  txt_title4: 'MODE: NEW GAME',
  txt_title5: 'CLEAR: QUIT',
  txt_bells: 'PRIZES  /1',
  txt_gems: 'GEMS:',
  txt_intro1: 'LONG AGO, IN A LAND\nFAR AWAY...\n\nA HERO SET OUT TO\nWIN BACK WHAT WAS\nSTOLEN.',
  txt_intro2: 'BEAT EACH STAGE BOSS\nTO WIN ITS PRIZE.\n\nGEMS ARE YOUR SCORE.\nENOUGH GEMS EARN\nUPGRADES.',
  txt_intro3: 'ARROWS: WALK\n2ND: SWORD / TALK\nALPHA: THROW\nMODE: STATUS GRAPH: MAP\nENTER: PAUSE\nCLEAR: SAVE AND QUIT',
  txt_key: 'YOU FOUND A KEY!\n\nIT OPENS ONE GATE\nIN THIS STAGE.',
  txt_vessel: 'HEART VESSEL!\n\nYOUR LIFE GROWS BY\nONE HEART.',
  txt_stash: 'A GEM STASH!\n\nTEN GEMS ARE YOURS.',
  txt_shrine: 'CHECKPOINT\n\nLIFE RESTORED.\nGAME SAVED.',
  txt_over: 'YOU FELL...\n\nBUT A HERO RISES\nAGAIN.\n\nRETURN TO CHECKPOINT.',
  txt_ending1: 'THE LAST BOSS FALLS.\n\nPEACE RETURNS TO\nTHE LAND.',
  txt_ending2: 'THANK YOU FOR\nPLAYING!\n\n        THE END',
  txt_done: 'YOU BEAT THE GAME.\n\nPRESS MODE ON THE\nTITLE FOR A NEW GAME.',
  txt_missing: 'STAGE FILE MISSING.\n\nSEND ALL THE STAGE\nFILES TO THE\nCALCULATOR.\nARCHIVE IS FINE.',
  txt_lowram: 'NOT ENOUGH FREE RAM.\n\nTHE GAME NEEDS ABOUT\n3500 BYTES. ARCHIVE OR\nDELETE SOME PROGRAMS.',
  txt_unarc: 'THE SAVE IS IN\nARCHIVE. UNARCHIVE IT\nIN MEM, 2: MEM MGMT/\nDEL, THEN PLAY AGAIN.',
  txt_st_keys: 'KEYS:', txt_st_boss: 'BOSS:', txt_beaten: 'BEATEN', txt_awake: 'AWAKE',
  txt_st_gems: 'GEMS:', txt_st_next: 'NEXT', txt_st_katana: 'SWORD LV:', txt_st_shuri: 'THROW LV:',
  txt_press: '2ND >', txt_paused: 'PAUSED',
};

export const DEFAULT_MILESTONES = [
  { gems: 15, reward: 'sword', text: 'GEM MILESTONE!\n\nSHARP SWORD:\nYOUR SWORD NOW DEALS\n2 DAMAGE.' },
  { gems: 35, reward: 'heart', text: 'GEM MILESTONE!\n\nEXTRA HEART:\nYOUR LIFE GROWS BY\nONE HEART.' },
  { gems: 60, reward: 'throw', text: 'GEM MILESTONE!\n\nMAGIC SPARKS:\nFASTER, AND THEY CUT\nRIGHT THROUGH FOES.' },
];

export function defaultRules() {
  const r = {};
  for (const x of RULES) r[x.key] = x.def;
  return r;
}

// One stage, 2 x 1 screens: grass, trees, a lantern, a key gate, a boss arena.
export function starterStage(n = 1) {
  // tiles: 0 grass, 1 tree, 2 bush, 3 gate, 4 checkpoint, 5 path, 6 water
  const L = [
    '111111111111111111111111',
    '100000500001100000000001',
    '100200500003000000000001',
    '100000555553555550000001',
    '100200000043000000000001',
    '100000000001100000000001',
    '111111111111111111111111',
  ];
  return {
    name: `STAGE ${n}: GREEN FIELD`,
    intro: `STAGE ${n}: GREEN FIELD\n\nFIND THE KEY, OPEN\nTHE GATE AND BEAT\nTHE BOSS.`,
    bossText: 'THE GATE SLAMS SHUT!\n\nTHE BOSS AWAKENS...',
    clear: 'THE BOSS IS BEATEN.\n\nGAME SAVED.',
    w: 2, h: 1,
    tiles: [
      { art: 'grass', flags: [] }, { art: 'tree', flags: ['solid'] }, { art: 'bush', flags: ['solid', 'cut'] },
      { art: 'door', flags: ['solid', 'door'] }, { art: 'campfire', flags: ['checkpoint'] }, { art: 'path', flags: [] },
      { art: 'water', flags: ['solid'] },
    ],
    shut: 1, pulse: 0, dark: [], wind: {},
    start: { x: 2, y: 3 },
    map: L,
    things: [
      { type: 'enemy1', x: 8, y: 2 }, { type: 'key', x: 9, y: 5 }, { type: 'npc', x: 4, y: 1, talker: 0 },
      { type: 'boss', x: 20, y: 2 }, { type: 'gem', x: 6, y: 5 },
    ],
    talkers: [{ name: 'OLD MAN', art: 'villager', pages: ['HELLO, HERO!\n\nTHE KEY IS SOMEWHERE\nIN THIS FIELD.', 'PRESS ALPHA TO THROW\nMAGIC SPARKS AT FOES.'] }],
    enemies: [{ name: 'SLIME', art: ['slime0', 'slime1'], behavior: 'hop', hp: 2, speed: 0, flags: [] }],
    boss: { name: 'GOLEM', art: ['golem0', 'golem1'], hp: 6, phase2: 3, phase3: 0, flags: [], summon: 1, speed: 1,
      scripts: [[['stalk', 50], ['charge', 0]], [['stalk', 30], ['charge', 0], ['charge', 0]]] },
  };
}

export function blankProject(opts = {}) {
  const p = {
    format: FORMAT,
    game: { title: opts.title || 'My RPG', logo: (opts.logo || 'MY RPG').toUpperCase(), author: opts.author || '',
      program: opts.program || 'MYRPG', prefix: opts.prefix || 'RPG', combat: opts.combat || 'realtime' },
    sprites: JSON.parse(JSON.stringify(STARTER_SPRITES)),
    tiles: JSON.parse(JSON.stringify(STARTER_TILES)),
    engineArt: { ...STARTER_ENGINE_ART },
    texts: { ...GENERIC_TEXTS },
    milestones: JSON.parse(JSON.stringify(DEFAULT_MILESTONES)),
    rules: defaultRules(),
    stages: [starterStage(1)],
    engineOverrides: {},
  };
  for (const t of ENGINE_TEXTS) if (t.def !== undefined && p.texts[t.key] === undefined) p.texts[t.key] = t.def;
  for (const b of BATTLE_MENU) p.texts[b.key] = b.def;
  return p;
}

// Fill in anything an older or hand-made project file lacks.
export function normalizeProject(p) {
  p.format = p.format || FORMAT;
  p.game = { combat: 'realtime', logo: 'RPG', title: 'RPG', author: '', ...p.game };
  p.sprites = p.sprites || {};
  p.tiles = p.tiles || {};
  p.engineArt = p.engineArt || {};
  p.texts = { ...GENERIC_TEXTS, ...(p.texts || {}) };
  for (const t of ENGINE_TEXTS) if (t.def !== undefined && p.texts[t.key] === undefined) p.texts[t.key] = t.def;
  for (const b of BATTLE_MENU) if (p.texts[b.key] === undefined) p.texts[b.key] = b.def;
  p.milestones = p.milestones || [];
  p.rules = { ...defaultRules(), ...(p.rules || {}) };
  p.engineOverrides = p.engineOverrides || {};
  for (const s of p.stages || []) {
    s.things = s.things || []; s.talkers = s.talkers || []; s.enemies = s.enemies || [];
    s.dark = s.dark || []; s.wind = s.wind || {}; s.pulse = s.pulse || 0;
  }
  return p;
}

// Add a starter stage to any project, bringing along the starter art it
// uses when the project does not have pictures by those names.
export function addStarterStage(p) {
  const st = starterStage(p.stages.length + 1);
  for (const t of st.tiles) if (!p.tiles[t.art]) p.tiles[t.art] = [...STARTER_TILES[t.art]];
  const names = [...st.enemies.flatMap(e => e.art), ...st.boss.art, ...st.talkers.map(t => t.art)];
  for (const n of names) if (!p.sprites[n]) p.sprites[n] = JSON.parse(JSON.stringify(STARTER_SPRITES[n]));
  p.stages.push(st);
  return st;
}

// A pair of 8x8 pictures for a new enemy kind.
export function defaultEnemyArt(p) {
  if (p.sprites.slime0 && p.sprites.slime1) return ['slime0', 'slime1'];
  const small = Object.keys(p.sprites).filter(k => p.sprites[k].size === 8);
  return [small[0], small[1] || small[0]];
}
