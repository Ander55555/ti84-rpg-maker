# TI-84 RPG Maker

A Windows app for making action RPGs that run on a real **TI-84 Plus** or
**TI-84 Plus Silver Edition** (monochrome screen). You draw the tiles and
sprites, paint the maps, write the dialogue, pick real-time or turn-based
combat, and press **Export**. The app hands you calculator files you send
with TI Connect: one program and a few AppVars, laid out exactly like the
game *Blade of the Nine Oni*, whose engine this app is built on.

It is meant for two kinds of people:

* **Beginners** never have to see assembly. Everything is forms, pickers and
  a pixel painter, every text box checks itself as you type, and a built-in
  calculator emulator lets you play your game before it goes on a calculator.
* **Pro developers** get the whole Z80 engine source inside each project.
  You can edit it, swap in your own combat module, add files, look at the
  generated include files and assemble from inside the app.

The first time it starts, the app asks which you want: **Simple** mode
(pages and forms) or **Advanced** mode (an editor laid out like a game
engine, with docks, a script editor and a debugger). Switch any time with
**Simple / Advanced** at the top of the window or in the **View** menu. The
game is the same in both.

---

## Contents

1. [Getting started](#getting-started)
2. [Making a game (beginner guide)](#making-a-game-beginner-guide)
3. [Advanced mode](#advanced-mode)
4. [Putting the game on a calculator](#putting-the-game-on-a-calculator)
5. [Saving, sharing and importing](#saving-sharing-and-importing)
6. [For developers: the engine](#for-developers-the-engine)
7. [File formats](#file-formats)
8. [Building the app from source](#building-the-app-from-source)
9. [Limits and known gaps](#limits-and-known-gaps)
10. [Credits and licences](#credits-and-licences)

---

## Getting started

### Install

Download the newest version from the
[Releases page](https://github.com/Labyrinth-Calculators/ti84-rpg-maker/releases):

* **TI-84 RPG Maker Setup <version>.exe** installs the app. This version
  **updates itself**: a few seconds after it starts it checks the Releases
  page, downloads a new version in the background and asks you to restart.
  **Help → Check for Updates…** checks right away.
* **TI-84 RPG Maker <version>.exe** (portable) and the **-win.zip** run
  without installing, but do not update themselves.

> **Windows may warn you the first time.** The app is not code-signed, so
> Windows SmartScreen can show "Windows protected your PC". Click
> **More info**, then **Run anyway**. You only need to do this once per
> version. Your browser may also ask whether to keep the download; choose
> **Keep**.

No other software is needed: the assembler and the emulator are built into
the app.

To build it yourself, see [Building the app from source](#building-the-app-from-source).

### Your first game in five minutes

1. **File → New Game…** Give it a title, a program name (up to 8 letters,
   this is what shows in the calculator's `PRGM` menu) and a short file
   prefix (up to 4 letters, used for the AppVars). Pick **Real-time** or
   **Turn-based** combat. Every new game starts as a small starter game
   with one playable stage. It comes with its own art
   set, drawn for this app: a knight, slimes, bats, skeletons, goblins,
   ghosts, a stone eye, two bosses (a golem and a slime king) and 29 tiles
   for fields, forests, caves and castles. Use it, change it or replace it.
2. Open **Stages** and paint on the map. Click a tile in the palette, then
   click or drag on the map. Use the **Things** tool to place enemies, the
   boss, keys, gems, hearts and characters who talk.
3. Press **F5** (or open **Play**) to play it in the emulator.
4. Press **Ctrl+E** (or open **Export**) and pick a folder. Send the files it
   writes to your calculator.

The app autosaves while you work, but use **File → Save** (Ctrl+S) to keep a
project file you can open later.

---

## Making a game (beginner guide)

The left side of the window lists the parts of your game. Each one is a page.

### Game

Title, program name, file prefix, the story text shown at the start and the
ending text. Here you also pick the **combat style** and tune the **rules**:

| Rule | What it does |
|---|---|
| Hearts at the start | How many hearts the player begins with (1-9) |
| Most hearts the player can have | Heart vessels raise hearts up to this (1-9) |
| Gems in a gem stash | How many gems a stash gives (1-99) |
| Hearts lost when an enemy or shot hits | Damage from touching foes and their shots |
| Hearts lost falling in a pit or lava | Damage from pits and lava (0 = harmless) |
| Frames of safety after a hit | How long the player blinks and cannot be hurt |
| Knockback after a hit | How far the player is pushed back |
| Sword damage at level 1 | Base sword damage |
| Thrown weapon range | How far the thrown weapon flies, before and after its upgrade |

**Upgrades** (milestones) say what the player earns after collecting a
number of gems: a stronger sword, an extra heart, or a better thrown weapon,
each with the message the game shows.

### Stages

A game has as many stages as you like (up to 35). Each stage is a grid of
screens; each screen is 12 × 7 tiles. The stage page has tabs:

* **Map** – the painter. Tools: paint a tile, flood fill, and place things.
  Drag to paint, right-click to pick up the tile under the mouse. The **Problems** list under the map
  tells you about mistakes such as an exit on one screen that leads into a
  wall on the next, too many things on one screen, or a stage that will not
  fit in its file. Click a problem to jump to it.
* **Tiles** – the stage's 15 tiles. Each tile has an 8 × 8 picture (drawn in
  the Art page or picked from the library) and **properties**: *Wall*,
  *Cuttable* (the sword clears it), *Mud* (half speed), *Ice* (slide),
  *Hurts* (pit or lava), *Gate* (opened with a key), *Checkpoint* (saves
  and refills hearts) and *Switch* (hit it to swap two tile slots). Mud and
  Ice together make a conveyor. A tile without the Wall property can be
  walked over. Changing a tile changes it everywhere on the map.
* **Enemies & boss** – the four enemy kinds of the stage (picture, health,
  how they move: hop, float, walk, charge, turret, teleport, dive; armour,
  flying, shooting) and the boss (16 × 16 picture, health, and a script of
  attack patterns such as stalk, charge, shoot, ring, hide, summon, leap).
* **Characters** – people the player can talk to. Give each a sprite and one
  or more pages of text; the player walks up to them and presses the action
  key.
* **Stage text** – the stage's title and its other messages, such as the
  text shown when the boss is beaten.
* **Size & settings** – size of the stage in screens, dark screens, wind,
  and the stage beat (a timer that swaps tile slots 12 and 13, for rising
  lava or timed gates).

### Art

A pixel editor for every sprite and tile in the project: 8 × 8 tiles and
sprites, 16 × 16 bosses. Flip, shift and clear tools are on the
toolbar. The library on the left can rename, duplicate and delete art; it
will not let you delete something that is still in use and tells you where
it is used. **Player & items** holds the player's sprites, the heads-up
display icons and the item pictures the engine draws.

The engine draws a black outline (halo) around sprites by itself, so draw
only the sprite.

### Dialogue

Every piece of text in the game in one place: story, stage titles, upgrade
messages, character pages and the battle words for turn-based games. The
calculator screen holds 23 characters × 7 lines; the preview beside each box
shows exactly how it will look, and letters the calculator font does not have
are flagged.

### Play

The built-in TI-84 emulator. Keyboard mapping:

| PC key | Calculator key |
|---|---|
| Arrow keys | Arrows |
| Z, Space or Shift | 2ND |
| X, Ctrl or Alt | ALPHA |
| M or Tab | MODE |
| G | GRAPH |
| Enter | ENTER |
| Esc or Backspace | CLEAR |
| Delete | DEL |
| 0-9 | 0-9 |

You can also click the keypad buttons under the screen. Options let you start
at any stage and keep or wipe the save between runs.

### Export

Writes the calculator files to a folder and shows how to install them. It
also saves the project as a .zip and can import calculator files (see below).

### Advanced

For developers: the engine source files, generated include files, an
**Assemble** check and the raw project JSON. See
[For developers](#for-developers-the-engine).

### Keyboard shortcuts

| Keys | Action |
|---|---|
| Ctrl+N | New game |
| Ctrl+O | Open a project (.t84rpg, .json or .zip) |
| Ctrl+S / Ctrl+Shift+S | Save / Save as |
| Ctrl+E | Export to calculator files |
| Ctrl+Z / Ctrl+Y | Undo / Redo |
| F5 | Play in the emulator |

---

## Advanced mode

Advanced mode shows the same game as an engine-style editor:

| Part | What it does |
|---|---|
| **Scene** (top left) | The stage you are working on as a tree: its tile map, tile slots, player start, every placed thing, enemies & boss, characters and text. Click one to edit it in the Inspector. |
| **FileSystem** (bottom left) | Everything in the project: `project.t84rpg` (names, combat, rules), the stages, the art library, the dialogue, the engine scripts (`engine/`) and the files made for each build (`generated/`). |
| **Workspace** (middle) | **2D** map editor (with a Select tool: click a thing to inspect it, drag it to move it), **Script**, **Art**, **Text**, **Play**, **Project**, **Export** and **Help**. |
| **Inspector** (right) | The properties of what is selected. |
| **Output / Debugger / Problems** (bottom) | Build messages (click an error to jump to its line), the debugger, and the problems in every stage. |

**Script** is a Z80 code editor: colours for instructions, registers,
numbers, labels and comments; line numbers; a list of the file's labels;
find (Ctrl+F); Tab and Shift+Tab indent. Your changes are saved into the
project as you type. **⚒ Build** (Ctrl+B) assembles the engine and packs
every stage, and an error opens the file at its line.

**Debugger**: click the line number next to a label in Script (or type a
label in the Debugger panel) to set a breakpoint. When the game in **Play**
reaches it, it pauses. Then **Step** (F10) runs one instruction, **Run 1/30 s**
runs a moment of the game, and **Pause / Continue** (F8) does what it says.
The panel shows the Z80 registers and flags, the engine's variables (player
position and hearts, gems, keys, the room…) and a memory view at any label
or `$address`.

## Putting the game on a calculator

Export writes these files (the names use your program name and prefix; here
the program is `MYGAME` and the prefix is `MY`):

| File | What it is |
|---|---|
| `MYGAME.8xp` | The engine program you run |
| `MYDATA.8xv` | The rest of the engine plus art and text (AppVar) |
| `MYST1.8xv`, `MYST2.8xv` … | One AppVar per stage |

The save (`MYSAVE`) is made by the game on the calculator.

1. Install TI Connect CE (it works with the TI-84 Plus and Silver Edition).
2. Connect the calculator with its USB cable.
3. Drag all the exported files onto the calculator. Put the AppVars in
   **Archive** so they survive a RAM clear; the engine reads them from
   Archive.
4. On the calculator, press `2ND` `0` (CATALOG), choose `Asm(`, then `PRGM`,
   pick your program and press `ENTER`. Shells such as Doors CS also run it.

The program stays under the 8 KB `Asm(` limit by design: the engine splits
itself and loads the rest from the DATA AppVar at start.

---

## Saving, sharing and importing

### Project files

* **File → Save** writes a `.t84rpg` file (JSON inside). Double-clicking one
  opens the app.
* **File → Save Project as .zip** writes a zip that holds *everything*:

  ```
  project.json        the game: stages, art, text, rules
  engine/*.asm        every engine file you changed or added (your own code)
  calculator/*        the exported calculator files, ready to send
  README.txt          what is in the zip
  ```

  Open the zip again with **File → Open…** (or **Open a project or .zip…** on the Export page) and you
  get all your work back, your own engine code included. You can also unzip
  it, edit the `.asm` files in your own editor and open the folder with
  **File → Open Project Folder…**.

### Importing a game that was not made in the app

* **Calculator files from a game on the Oni engine** (a `.8xp` and its
  `.8xv` AppVars, like *Blade of the Nine Oni*): **Export → Import
  calculator files**. The app rebuilds the stages, tiles, things, enemy and
  boss pictures and texts from the AppVars. The program's machine code is
  not turned back into source; the project gets the stock engine instead,
  so if the original program had custom code, that part is not recovered.
  The import tells you how exact it was.
* **Source code of a game with the same structure** as Oni (the
  `tools/stageN.py` maps and `src/*.asm`): `tools/import_oni.py` converts it
  to a project file you can open in the app.
* A game on a different engine cannot be imported.

---

## For developers: the engine

Every project carries the engine source in `engine/`. The **Advanced** page
(Simple mode) and the **Script** workspace (Advanced mode) list the files; editing one stores your version in the project (it is saved
in the .t84rpg and the zip), and **Undo my changes to this file** goes back
to the built-in file. **+ New file** adds a file of your own.

### How a build works

1. The app writes three generated include files:
   * `config.inc` – equates from the Game page: `NSTAGES`, the rules
     (`START_HP`, `MAX_HP`, `STASH_GEMS`, `TOUCH_DMG`, `PIT_DMG`, `INV_TIME`,
     `KNOCK_TIME`, `SWORD_DMG`, `THROW_RANGE`, `THROW_RANGE2`), `STAGE_CH`
     and `COMBAT_TURN`.
   * `names.inc` – the AppVar names (`name_data`, `name_save`, `name_tmp`,
     `name_stage`) and the "send the DATA file too" message.
   * `data.inc` – engine sprites, the font, engine texts, upgrades (`NMS`,
     `ms_tab`) and the title logo.
2. `engine.asm` is assembled with **pasmo 0.5.3** (built to WebAssembly, so
   it runs inside the app).
3. The binary is split at 8100 bytes: the first part becomes the `.8xp`, the
   rest goes into the DATA AppVar, which the engine copies to `DATA_AT` at
   start. The build checks that code ends below `$C000` and that the loader
   fits.
4. Each stage is packed into its own AppVar.

### Writing your own combat system

The core engine (movement, maps, items, saving, drawing) stays the same; the
fighting lives in a **combat module**. Two come with the app:

* `combat_realtime.asm` – Oni's real-time sword fighting and boss AI.
* `combat_turn.asm` – walk around as usual, but touching or striking a foe
  opens a battle screen with FIGHT / THROW / GUARD / RUN.

`engine.asm` picks one near `code_end`:

```asm
IF COMBAT_TURN
  include "combat_turn.asm"
ELSE
  include "combat_realtime.asm"
ENDIF
```

A module must provide:

| Label | Called when | In |
|---|---|---|
| `he_one` | the sword or thrown weapon hits a foe | `ix` = the foe, `(hitdmg)` = damage, `(hit_dir)` = direction |
| `ai_boss` | every frame for the boss | `ix` = the boss |
| `battle` | turn-based only: a battle starts | `ix` = the foe, `a` = first-strike damage (0 = none); must keep `ix` |

Helpers from the engine you can call: `ent_kill`, `ent_touch`, `ent_step`,
`spawn`, `spawn_shot`, `rand`, `dir_to_player`, `aim8`, `hurt_player`,
`msg_screen`, `draw_numa` and the drawing routines. `mod_ram` gives a module
32 bytes of RAM of its own. The engine's other variables are listed under
`; ---- RAM layout` in `engine.asm`.

To add your own: **Advanced → New file**, copy one of the modules into it,
change it, then change the `IF` above to include your file.
**Check (assemble)** shows errors with file and line; **Play** runs the result.

### Porting to other calculators

Everything model-specific is in the engine: the LCD driver, key reading,
the OS calls (`bcall`s) and the memory map. The editor and the data formats
know nothing about the screen except 96 × 64 pixels and 8 × 8 tiles. A port
to the TI-84 Plus CE would mean a new engine (eZ80, 320 × 240 colour) that
reads the same AppVar formats; the project files would not need to change.

---

## File formats

### Stage AppVar (`<prefix>STn`)

At most 3072 bytes.

| Part | Size |
|---|---|
| Header: stage size, start, settings, and 14 section pointers at offset 40 | 68 bytes |
| Screens: 42 bytes of tile pairs (12 × 7, one nibble per tile) + 1 property byte (bits 0-3 exits, 16 dark, 32 wind, wind direction × 64) | 43 bytes each |
| Things: count, then (type, x, y) triples. Types: 1-4 enemies, 5 boss, 7 heart, 8 gem, 9 key, 10 heart vessel, 14 boulder, 15 gem stash, 16+n character n | variable |
| Tile art: 16 tiles × 8 bytes | 128 |
| Tile properties | 16 |
| Enemy pictures (4 × 16 × 2: mask + image) | 128 |
| Boss picture (16 × 16, mask + image) | 128 |
| Boss scripts (3, each ends with `$FF`) | variable |
| Stage texts (4) | variable |
| Characters: count, then per character 16 bytes of sprite, page count and `$FF`-ended pages | variable |

### Text

Each character is an index into the engine's font; `$FE` is a new line and
`$FF` ends the text. A screen holds 23 characters × 7 lines.

### Sprites

8 mask bytes (the halo, grown from the image) followed by 8 image bytes.
16 × 16 pictures are four 8 × 8 quarters.

### Project JSON

`project.json` (and `.t84rpg`) holds `game` (title, names, combat, story),
`rules`, `milestones`, `sprites` and `tiles` (the art library), `engineArt`, `texts`,
`stages` (map, tiles with properties, things, enemies, boss, characters,
texts) and `engineOverrides` (only the engine files you changed or added).
Save a new game and look at the file for a complete example.

---

## Building the app from source

Needs Node.js 20 or newer.

```sh
npm install
npm start            # builds the UI and opens the app
npm test             # the full test run (see below)
npm run dist:win     # Windows installer, portable exe and zip, in out/
```

`dist:win` works on Windows; on Linux and macOS
`npx electron-builder --win zip --x64` builds the zip (the installer needs
Wine).

### Releasing a new version

The GitHub Actions workflow in `.github/workflows/windows.yml` builds all the
Windows packages on a Windows runner. Run it from the **Actions** tab for a
test build (the files are attached to the run). To publish a release that
installed copies update to:

1. Raise `"version"` in `package.json` (for example to `0.2.0`) and commit.
2. Push a tag with the same number: `git tag v0.2.0 && git push origin v0.2.0`.

The workflow runs the tests, builds, and publishes the installer, the
portable exe, the zip and `latest.yml` as a GitHub release. Installed copies
find it through `latest.yml`. No token needs setting up: the workflow uses
the repository's own `GITHUB_TOKEN`.

### Layout

```
engine/            Z80 engine: engine.asm and the two combat modules
src/core/          pure JS: art, starter art, packing, build, project zip, import
src/emu/           the TI-84 emulator (Z80 core + OS call emulation)
src/main/          Electron main process (window, menus, files)
src/renderer/      the editor UI (plain JS modules, bundled by esbuild)
src/renderer/pro/  Advanced mode: docks, inspector, script editor, debugger
vendor/pasmo/      pasmo assembler built to WebAssembly (GPL, see COPYING)
tools/             build, tests and the importer for Oni-structure source
```

### Tests

`npm test` (`tools/test.js`) checks that:

* a nine-stage game made from the starter stage builds into its 11
  calculator files and boots in the emulator,
* the starter stage can be played to the end with real-time and with
  turn-based combat (an automatic player walks it), and a battle happens,
* a project survives a zip round trip,
* importing the nine-stage game's calculator files gives back its maps and
  tile pictures,
* a 12-stage game builds and loads.

### The emulator

`src/emu/calc.js` runs the Z80 at 6 MHz with the TI-84's LCD, keypad and
Flash archive. It does not use a TI ROM: the OS calls the engine uses
(`ChkFindSym`, `CreateAppVar`, `DelVarArc`, `MemChk`, `InsertMem`, `PutS` …)
are emulated in JavaScript. That makes it fast and legal to ship, but a game
that calls other OS routines will stop with a message in the emulator. Test
on a real calculator (or a ROM-based emulator such as jsTIfied or Wabbitemu)
before you release.

---

## Limits and known gaps

* Program part ≤ 8100 bytes, code must end below `$C000`.
* Stage AppVar ≤ 3072 bytes, 15 tiles per stage, 7 things per screen,
  32 screens per stage, 35 stages.
* Program name ≤ 8 letters, prefix ≤ 4 letters.
* The emulator only knows the OS calls listed above (no TI ROM).
* Import from calculator files cannot recover custom program code.
* Only the installed version updates itself.
* The Windows build is not code-signed, so Windows SmartScreen warns the
  first time; choose **More info → Run anyway**.

---

## Credits and licences

* *Blade of the Nine Oni* and its engine, by Andrew, are the base of the
  engine. The game itself is not included in the app.
* The starter art (`src/core/starterart.js`) was drawn for this app and is
  not taken from *Blade of the Nine Oni*.
* [pasmo](https://pasmo.speccy.org/) by Julián Albo, GPL v3
  (`vendor/pasmo/COPYING`); here built to WebAssembly with Emscripten.
* [z80-emulator](https://www.npmjs.com/package/z80-emulator), MIT.
* [Electron](https://www.electronjs.org/), [electron-updater](https://www.electron.build/auto-update), [esbuild](https://esbuild.github.io/),
  [fflate](https://github.com/101arrowz/fflate),
  [electron-builder](https://www.electron.build/).

### Licence

The app is **proprietary** (see [LICENSE](LICENSE)): anyone may download and
use it for free, including to make and sell games, but not copy, change or
redistribute the app or its code. The source is public so people can read
it. **Games you make with it are yours**, including the engine code built
into your calculator files and the starter art. The third-party parts
above keep their own licences.
