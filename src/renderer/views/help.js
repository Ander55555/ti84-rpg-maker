// Guide: a short tour for beginners.
import { h, section } from '../ui.js';

export function render(app, main) {
  const go = (v, extra) => h('a', { href: '#', onclick: e => { e.preventDefault(); if (extra) Object.assign(app.viewState, extra); app.go(v); } }, '→');
  main.append(h('h1', {}, 'Guide'));
  main.append(h('p', { class: 'lead' }, 'Make a top-down adventure for the TI-84 Plus in five steps. Press F5 any time to play what you have.'));
  main.append(section('1. Name your game and pick how fighting works', h('p', {}, 'Game: the title, the logo, the program name players type, and real-time or turn-based combat. ', go('game'))));
  main.append(section('2. Draw your art', h('p', {}, 'Sprites & Tiles: tiles are 8×8 black-and-white squares for the ground and walls. Sprites are 8×8 (16×16 for bosses) and can have see-through parts. "Player & items" picks the hero\'s sprites. ', go('art'))));
  main.append(section('3. Build stages', h('p', {}, 'Stages → Tiles: choose up to 15 tiles and tick what each does (Wall, Mud, Ice, Hurts, Gate, Checkpoint…). Stages → Map: paint them, then Place things: the start, enemies, the boss, keys, characters. A screen is 12×7 tiles; walk off its edge to reach the next one, so exits between screens must line up. The list under the map says what still needs fixing. ', go('stages', { stageTab: 'map' }))));
  main.append(section('4. Write the words', h('p', {}, 'Dialogue: the story, messages and every character\'s lines, with a preview of the calculator screen. Characters are made in Stages → Characters. ', go('dialogue'))));
  main.append(section('5. Play and export', h('p', {}, 'Play runs the real game in a built-in calculator. Export writes the .8xp and .8xv files to send with TI Connect CE, or saves the whole project as one .zip. ', go('export'))));
  main.append(section('Limits of the calculator',
    h('ul', {},
      h('li', {}, 'The screen is 96×64 pixels, black and white. Text is capital letters, digits and . , ! ? \' - : / >'),
      h('li', {}, 'A stage: up to 15 tiles, 4 kinds of enemy, 1 boss, 32 screens and 3 KB. A screen: up to 7 things.'),
      h('li', {}, 'A game: up to 35 stages. The engine program must fit in 8 KB; art and text go in the data file.'))));
  main.append(section('For programmers', h('p', {}, 'Advanced shows the engine\'s Z80 source. Change any file for this game only, add your own, or write a new combat module. The README in the project\'s GitHub repository explains the file formats. ', go('advanced'))));
}
