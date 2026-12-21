// Export: the calculator files, the project zip, and importing a game.
import { h, section, toast, modal } from '../ui.js';
import { api, fromB64 } from '../api.js';
import { buildProject } from '../../core/build.js';
import { varNames } from '../../core/defs.js';
import { importCalcFiles } from '../../core/importcalc.js';

export function render(app, main) {
  const p = app.project;
  const names = varNames(p);
  main.append(h('h1', {}, 'Export'));
  const out = h('div', {});
  const st = app.viewState;

  async function build() {
    out.innerHTML = '';
    try { return await buildProject(p, app.engine()); }
    catch (e) { out.append(h('div', { class: 'card errbox' }, h('b', {}, 'The game could not be built. '), h('pre', {}, e.message))); return null; }
  }

  main.append(section('Calculator files',
    h('p', {}, 'Makes the files you send to a TI-84 Plus or TI-84 Plus Silver Edition (also TI-83 Plus).'),
    h('div', { class: 'toolrow' },
      h('button', { class: 'primary', onclick: async () => {
        const r = await build(); if (!r) return;
        const folder = await api.chooseFolder(st.exportFolder);
        if (!folder) return;
        st.exportFolder = folder;
        await api.writeFiles({ folder, files: r.files.map(f => ({ file: f.file, bytes: f.bytes })) });
        let total = 0;
        out.append(h('div', { class: 'card ok' }, h('b', {}, `✓ Wrote ${r.files.length} files to ${folder}`),
          h('table', { class: 'files' }, r.files.map(f => { total += f.bytes.length; return h('tr', {}, h('td', { class: 'mono' }, f.file), h('td', {}, f.kind), h('td', {}, `${f.bytes.length} bytes`)); })),
          h('p', { class: 'hint' }, r.report.join(' · ')),
          api.native ? h('button', { onclick: () => api.showFolder(folder) }, 'Show folder') : null));
        toast('Exported');
      } }, '⇩ Export calculator files…'),
      h('button', { onclick: async () => {
        const r = await build(); if (!r) return;
        out.append(h('div', { class: 'card ok' }, h('b', {}, '✓ The game builds.'), h('pre', { class: 'report' }, r.report.join('\n'))));
      } }, 'Check only')),
    out));

  main.append(section('Put it on the calculator',
    h('ol', { class: 'steps' },
      h('li', {}, 'Install TI Connect CE (free, from education.ti.com) and plug the calculator in with its USB cable.'),
      h('li', {}, 'In TI Connect CE choose Calculator Explorer and wait for the calculator to show up.'),
      h('li', {}, `Drag in ${names.program}.8xp, ${names.data}.8xv and every ${names.stage}?.8xv file. Send the program to RAM; the .8xv files can go to Archive (that saves RAM).`),
      h('li', {}, `On the calculator: 2nd, CATALOG (0), pick Asm( , then PRGM, pick ${names.program}, ENTER. The screen shows Asm(prgm${names.program}). Press ENTER.`),
      h('li', {}, 'The game needs about 14 KB of free RAM (2nd, MEM, 2 shows it). Back up the calculator first: assembly programs can crash and clear RAM.')),
    h('p', { class: 'hint' }, `The save, ${names.save}, is made by the game the first time it runs. CLEAR saves and quits.`)));

  main.append(section('Save the whole project',
    h('p', {}, 'One .zip with everything: the game, any engine code you changed, and the calculator files. Open it again later with Open (or unzip it and use File → Open Project Folder).'),
    h('div', { class: 'toolrow' },
      h('button', { onclick: async () => {
        let files = [];
        try { files = (await buildProject(p, app.engine())).files; } catch (e) { toast('Saved without calculator files: the game does not build yet', 'error', 5000); }
        await app.saveZip(files);
      } }, '🗜 Save project as .zip…'),
      h('button', { onclick: () => app.open() }, 'Open a project or .zip…'),
      api.native ? h('button', { onclick: () => app.openFolder() }, 'Open a project folder…') : null)));

  main.append(section('Import a game from calculator files',
    h('p', {}, 'Have only the .8xp and .8xv files of a game made with this engine (or with Blade of the Nine Oni\'s)? Pick all of them and the stages come back as an editable project: maps, tiles and their properties, enemies, boss and text. The program itself is machine code, so this editor\'s engine takes its place.'),
    h('button', { onclick: async () => {
      const list = await api.openCalcFiles();
      if (!list || !list.length) return;
      if (!(await app.confirmDiscard())) return;
      try {
        const { project, notes } = importCalcFiles(list.map(f => ({ name: f.name, bytes: fromB64(f.base64) })), app.sample);
        app.load(project, null);
        await modal('Imported', h('div', {}, h('p', {}, `${project.stages.length} stage(s) imported. Save the project to keep it.`),
          notes.length ? h('ul', {}, notes.map(n => h('li', {}, n))) : null));
      } catch (e) { toast('Could not import: ' + e.message, 'error', 8000); }
    } }, 'Import calculator files…')));
}
