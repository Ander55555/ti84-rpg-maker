// IPC handlers: file dialogs and disk access for the renderer.
const { ipcMain, dialog, shell, app } = require('electron');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', '..');
let win = null;
exports.setWindow = w => { win = w; };

const FILTERS = [{ name: 'TI-84 RPG project', extensions: ['t84rpg', 'json', 'zip'] }];

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win, { filters: FILTERS, properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { path: r.filePaths[0], base64: fs.readFileSync(r.filePaths[0]).toString('base64') };
});
// an unzipped project folder: project.json and engine/*
ipcMain.handle('project:openFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open a project folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const dir = r.filePaths[0];
  const entries = {};
  const walk = (d, rel, depth) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, f.name), name = rel ? rel + '/' + f.name : f.name;
      if (f.isDirectory() && depth < 2) walk(full, name, depth + 1);
      else if (f.isFile() && /(^|\/)(project\.json|[^/]+\.(asm|inc))$/i.test(name)) entries[name] = fs.readFileSync(full, 'utf8');
    }
  };
  walk(dir, '', 0);
  return { path: dir, entries };
});
ipcMain.handle('project:saveBytes', async (e, { bytes, suggested, filters }) => {
  const r = await dialog.showSaveDialog(win, { filters: filters || [{ name: 'Zip', extensions: ['zip'] }], defaultPath: suggested });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
ipcMain.handle('calcfiles:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Pick the game\'s calculator files (the .8xp program and all its .8xv files)',
    filters: [{ name: 'TI calculator files', extensions: ['8xp', '8xv'] }], properties: ['openFile', 'multiSelections'] });
  if (r.canceled) return null;
  return r.filePaths.map(f => ({ name: path.basename(f), base64: fs.readFileSync(f).toString('base64') }));
});
ipcMain.handle('project:save', async (e, { path: p, text, saveAs, suggested }) => {
  if (!p || saveAs) {
    const r = await dialog.showSaveDialog(win, { filters: FILTERS, defaultPath: suggested || 'game.t84rpg' });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  fs.writeFileSync(p, text);
  return p;
});
ipcMain.handle('export:folder', async (e, suggested) => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for the calculator files',
    defaultPath: suggested, properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return r.filePaths[0];
});
ipcMain.handle('export:write', async (e, { folder, files }) => {
  fs.mkdirSync(folder, { recursive: true });
  for (const f of files) fs.writeFileSync(path.join(folder, f.file), Buffer.from(f.bytes));
  return true;
});
ipcMain.handle('export:show', async (e, folder) => shell.openPath(folder));
ipcMain.handle('engine:files', async () => {
  const dir = path.join(ROOT, 'engine');
  const out = {};
  for (const f of fs.readdirSync(dir)) if (/\.(asm|inc)$/.test(f)) out[f] = fs.readFileSync(path.join(dir, f), 'utf8');
  return out;
});
ipcMain.handle('sample:read', async (e, name) =>
  fs.readFileSync(path.join(ROOT, 'samples', path.basename(name)), 'utf8'));
ipcMain.handle('app:confirm-close', () => { win.forceClose = true; win.close(); });
ipcMain.handle('app:ask', async (e, { message, detail, buttons }) =>
  (await dialog.showMessageBox(win, { type: 'question', message, detail, buttons, cancelId: buttons.length - 1 })).response);
ipcMain.handle('app:version', () => app.getVersion());

