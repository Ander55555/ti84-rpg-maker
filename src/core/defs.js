// Names and numbers shared by the editor, the packer and the engine.

export const TILE_FLAGS = { solid: 1, cut: 2, slow: 4, ice: 8, hurt: 16, door: 32, checkpoint: 64, switch: 128 };
export const TILE_FLAG_INFO = [
  ['solid', 'Wall', 'Blocks movement'],
  ['cut', 'Cuttable', 'The sword clears it (bushes). Sometimes drops a heart or gem'],
  ['slow', 'Mud', 'Half speed. Slow + Ice together makes a conveyor (direction from the slot number)'],
  ['ice', 'Ice', 'Slide until you hit something'],
  ['hurt', 'Hurts', 'Pit or lava: lose a heart and go back to where you came in'],
  ['door', 'Gate', 'Solid until opened with a key'],
  ['checkpoint', 'Checkpoint', 'Stone lantern: saves, refills hearts, respawn point'],
  ['switch', 'Switch', 'Hit it with the sword: swaps tile slots 14 and 15 (or lights a dark screen)'],
];
export const BEHAVIORS = { hop: 0, float: 1, walk: 2, charge: 3, turret: 4, teleport: 5, dive: 6 };
export const BEHAVIOR_INFO = {
  hop: 'Hops toward the player', float: 'Hovers and drifts diagonally', walk: 'Marches, turns at walls',
  charge: 'Wanders, rushes when lined up', turret: 'Stands still and fires', teleport: 'Appears, shoots, vanishes',
  dive: 'Floats, then dives at the player',
};
export const ENEMY_FLAGS = { armor: 1, fly: 2, shoot: 4 };
export const BOSS_FLAGS = { stun: 1, trail: 2, fly: 4 };
export const BOSS_PATTERNS = { stalk: 0, charge: 1, shoot: 2, ring: 3, hide: 4, summon: 5, leap: 6, wait: 7 };
export const WIND_DIRS = { down: 0, up: 1, left: 2, right: 3 };
export const THING_TYPES = { enemy1: 1, enemy2: 2, enemy3: 3, enemy4: 4, boss: 5, heart: 7, gem: 8, key: 9,
  vessel: 10, boulder: 14, stash: 15, npc: 16 };
export const THING_INFO = {
  enemy1: 'Enemy kind 1', enemy2: 'Enemy kind 2', enemy3: 'Enemy kind 3', enemy4: 'Enemy kind 4',
  boss: 'Boss (16x16, top-left)', key: 'Gate key', vessel: 'Heart vessel (+1 max heart)',
  stash: 'Gem stash', heart: 'Heart', gem: 'Gem', boulder: 'Rolling boulder', npc: 'Character / sign (talks)',
};
export const LIMITS = { stageBytes: 3072, thingsPerScreen: 7, maxScreens: 32, maxStages: 35, tilesPerStage: 15 };

// Engine sprites in the order data.inc lists them.
export const ENGINE_SPRITES = [
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ name: 'player_' + i, group: i === 0 ? 'player_gfx' : undefined })),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ name: 'sword_' + i, group: i === 0 ? 'sword_gfx' : undefined })),
  { name: 'shuri0' }, { name: 'shuri1' }, { name: 'puff' }, { name: 'heart' }, { name: 'gem' }, { name: 'key' },
  { name: 'vessel' }, { name: 'bell' }, { name: 'hud_full', outline: false }, { name: 'hud_empty', outline: false },
  { name: 'orb0' }, { name: 'orb1' }, { name: 'boulder0' }, { name: 'boulder1' }, { name: 'stash' },
];
export const ENGINE_SPRITE_INFO = {
  player_0: 'Player facing down (step 1)', player_1: 'Player facing down (step 2)',
  player_2: 'Player facing up (step 1)', player_3: 'Player facing up (step 2)',
  player_4: 'Player facing left (step 1)', player_5: 'Player facing left (step 2)',
  player_6: 'Player facing right (step 1)', player_7: 'Player facing right (step 2)',
  sword_0: 'Sword down', sword_1: 'Sword up', sword_2: 'Sword left', sword_3: 'Sword right',
  sword_4: 'Sword up-left', sword_5: 'Sword up-right', sword_6: 'Sword down-left', sword_7: 'Sword down-right',
  shuri0: 'Thrown weapon (frame 1)', shuri1: 'Thrown weapon (frame 2)', puff: 'Defeat puff', heart: 'Heart pickup',
  gem: 'Gem pickup', key: 'Key', vessel: 'Heart vessel', bell: 'Stage prize (dropped by the boss)',
  hud_full: 'HUD full heart', hud_empty: 'HUD empty heart', orb0: 'Enemy shot (frame 1)', orb1: 'Enemy shot (frame 2)',
  boulder0: 'Boulder (frame 1)', boulder1: 'Boulder (frame 2)', stash: 'Gem stash',
};

// Engine texts in the order data.inc lists them. w/lines: size limits.
export const ENGINE_TEXTS = [
  { key: 'txt_title2', label: 'Title: subtitle', lines: 1 },
  { key: 'txt_title3', label: 'Title: play line', lines: 1 },
  { key: 'txt_title4', label: 'Title: new game line', lines: 1 },
  { key: 'txt_title5', label: 'Title: quit line', lines: 1 },
  { key: 'txt_bells', label: 'Title: prizes counter', lines: 1 },
  { key: 'txt_gems', label: 'Title: gems counter', lines: 1 },
  { key: 'txt_intro1', label: 'Story page 1' },
  { key: 'txt_intro2', label: 'Story page 2' },
  { key: 'txt_intro3', label: 'Controls page' },
  { key: 'txt_key', label: 'Found a key' },
  { key: 'txt_vessel', label: 'Found a heart vessel' },
  { key: 'txt_stash', label: 'Found a gem stash' },
  { key: 'txt_shrine', label: 'Reached a checkpoint' },
  { key: 'txt_over', label: 'Game over' },
  { key: 'txt_ending1', label: 'Ending page 1' },
  { key: 'txt_ending2', label: 'Ending page 2' },
  { key: 'txt_done', label: 'Game already finished' },
  { key: 'txt_missing', label: 'Error: stage file missing' },
  { key: 'txt_lowram', label: 'Error: not enough RAM' },
  { key: 'txt_unarc', label: 'Error: save is archived' },
  { key: 'txt_st_keys', label: 'Status: keys', lines: 1 },
  { key: 'txt_st_boss', label: 'Status: boss', lines: 1 },
  { key: 'txt_beaten', label: 'Status: boss beaten', lines: 1 },
  { key: 'txt_awake', label: 'Status: boss awake', lines: 1 },
  { key: 'txt_st_gems', label: 'Status: gems', lines: 1 },
  { key: 'txt_st_next', label: 'Status: next upgrade', lines: 1 },
  { key: 'txt_st_katana', label: 'Status: sword level', lines: 1 },
  { key: 'txt_st_shuri', label: 'Status: thrown weapon level', lines: 1 },
  { key: 'txt_press', label: 'Message box: continue prompt', lines: 1 },
  { key: 'txt_paused', label: 'Pause screen', lines: 1 },
  // turn-based battles only
  { key: 'txt_b_foe', label: 'Battle: foe HP label', lines: 1, w: 10, combat: 'turn', def: 'FOE HP' },
  { key: 'txt_b_you', label: 'Battle: your HP label', lines: 1, w: 10, combat: 'turn', def: 'YOU' },
  { key: 'txt_b_hit', label: 'Battle: you hit (damage follows)', lines: 2, w: 20, combat: 'turn', def: 'YOU STRIKE FOR' },
  { key: 'txt_b_miss', label: 'Battle: you missed', lines: 2, w: 22, combat: 'turn', def: 'YOU MISSED!' },
  { key: 'txt_b_ouch', label: 'Battle: foe hits (damage follows)', lines: 2, w: 20, combat: 'turn', def: 'THE FOE HITS FOR' },
  { key: 'txt_b_fmiss', label: 'Battle: foe missed', lines: 2, w: 22, combat: 'turn', def: 'THE FOE MISSED!' },
  { key: 'txt_b_guard', label: 'Battle: you guard', lines: 2, w: 22, combat: 'turn', def: 'YOU RAISE YOUR GUARD.' },
  { key: 'txt_b_block', label: 'Battle: hit blocked', lines: 2, w: 22, combat: 'turn', def: 'BLOCKED!' },
  { key: 'txt_b_fled', label: 'Battle: ran away', lines: 2, w: 22, combat: 'turn', def: 'YOU GOT AWAY!' },
  { key: 'txt_b_nofl', label: 'Battle: could not run', lines: 2, w: 22, combat: 'turn', def: "YOU CAN'T GET AWAY!" },
  { key: 'txt_b_won', label: 'Battle: won', lines: 2, w: 22, combat: 'turn', def: 'VICTORY!' },
];
// The four battle menu choices (turn-based), at most 9 characters each.
export const BATTLE_MENU = [
  { key: 'menu_fight', label: 'Menu: fight', def: 'FIGHT' }, { key: 'menu_throw', label: 'Menu: throw', def: 'THROW' },
  { key: 'menu_guard', label: 'Menu: guard', def: 'GUARD' }, { key: 'menu_run', label: 'Menu: run', def: 'RUN' },
];

export function stageChar(n) {
  if (n < 1 || n > LIMITS.maxStages) throw new Error(`stage number ${n} out of range`);
  return n <= 9 ? String(n) : String.fromCharCode(55 + n);    // 10 -> 'A'
}

export function varNames(project) {
  const p = project.game.prefix;
  return { program: project.game.program, data: p + 'DATA', save: p + 'SAVE', tmp: p + 'TMP', stage: p + 'ST' };
}
export const stageVarName = (project, n) => varNames(project).stage + stageChar(n);

export function nameProblems(project) {
  const out = [];
  const g = project.game;
  if (!/^[A-Z][A-Z0-9]{0,7}$/.test(g.program || '')) out.push('The program name must be 1-8 letters or digits, starting with a letter (A-Z, 0-9).');
  if (!/^[A-Z][A-Z0-9]{0,3}$/.test(g.prefix || '')) out.push('The file prefix must be 1-4 letters or digits, starting with a letter.');
  return out;
}

// Game rules a beginner can change (config.inc equates).
export const RULES = [
  { key: 'startHearts', eq: 'START_HP', label: 'Hearts at the start', min: 1, max: 9, def: 3 },
  { key: 'maxHearts', eq: 'MAX_HP', label: 'Most hearts the player can have', min: 1, max: 9, def: 9 },
  { key: 'stashGems', eq: 'STASH_GEMS', label: 'Gems in a gem stash', min: 1, max: 99, def: 10 },
  { key: 'touchDamage', eq: 'TOUCH_DMG', label: 'Hearts lost when an enemy or shot hits', min: 1, max: 9, def: 1 },
  { key: 'pitDamage', eq: 'PIT_DMG', label: 'Hearts lost falling in a pit or lava', min: 0, max: 9, def: 1 },
  { key: 'invincibleTime', eq: 'INV_TIME', label: 'Frames of safety after a hit', min: 1, max: 200, def: 40 },
  { key: 'knockback', eq: 'KNOCK_TIME', label: 'Knockback after a hit (frames)', min: 0, max: 30, def: 6 },
  { key: 'swordDamage', eq: 'SWORD_DMG', label: 'Sword damage at level 1', min: 1, max: 9, def: 1 },
  { key: 'throwRange', eq: 'THROW_RANGE', label: 'Thrown weapon range (frames)', min: 4, max: 120, def: 36 },
  { key: 'throwRangeUp', eq: 'THROW_RANGE2', label: 'Thrown weapon range after its upgrade', min: 4, max: 120, def: 30 },
];
export const MILESTONE_REWARDS = { sword: 0, heart: 1, throw: 2 };
export const MILESTONE_INFO = { sword: 'Sword level +1 (more damage)', heart: 'Extra heart', throw: 'Thrown weapon level +1 (1: faster and pierces, 2: two at once)' };
