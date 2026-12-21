// Electron main process: the window, menus and file access.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1000, minHeight: 640,
    title: 'TI-84 RPG Maker',
    backgroundColor: '#1d2024',
    icon: path.join(ROOT, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  handlers.setWindow(win);
  win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  win.on('close', e => {
    if (win.forceClose) return;
    e.preventDefault();
    win.webContents.send('app:close-request');
  });
  const send = cmd => () => win.webContents.send('menu', cmd);
  const menu = Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'New Game…', accelerator: 'CmdOrCtrl+N', click: send('new') },
      { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: send('open') },
      { label: 'Open Project Folder…', click: send('openFolder') },
      { label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save') },
      { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: send('saveAs') },
      { type: 'separator' },
      { label: 'Save Project as .zip…', click: send('saveZip') },
      { label: 'Export to Calculator Files…', accelerator: 'CmdOrCtrl+E', click: send('export') },
      { type: 'separator' },
      { role: 'quit' },
    ] },
    { label: 'Edit', submenu: [
      { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: send('undo') },
      { label: 'Redo', accelerator: 'CmdOrCtrl+Y', click: send('redo') },
      { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
    ] },
    { label: 'Play', submenu: [{ label: 'Play in Emulator', accelerator: 'F5', click: send('play') }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [
      { label: 'Guide', click: send('help') },
      { label: 'Project on GitHub', click: () => shell.openExternal('https://github.com/Ander55555/ti84-rpg-maker') },
    ] },
  ]);
  Menu.setApplicationMenu(menu);
}

const handlers = require('./handlers.cjs');

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
