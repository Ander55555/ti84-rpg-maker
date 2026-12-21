// Electron main process: the window, menus and file access.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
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
    { label: 'View', submenu: [
      { label: 'Simple Mode', click: send('modeSimple') },
      { label: 'Advanced Mode', click: send('modePro') },
      { type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [
      { label: 'Guide', click: send('help') },
      { label: 'Check for Updates…', click: () => checkForUpdates(true) },
      { label: 'Project on GitHub', click: () => shell.openExternal('https://github.com/Labyrinth-Calculators/ti84-rpg-maker') },
    ] },
  ]);
  Menu.setApplicationMenu(menu);
}

const handlers = require('./handlers.cjs');

// ---- updates: new versions come from the GitHub Releases of the project.
// Only the installed version (the Setup .exe) can update itself.
let updater = null;
function getUpdater() {
  if (updater !== null) return updater;
  updater = false;
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return updater;
  // only the installer writes app-update.yml (the zip and portable copies have none)
  if (!require('fs').existsSync(path.join(process.resourcesPath, 'app-update.yml'))) return updater;
  try {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = true;
    updater.on('update-downloaded', async info => {
      const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
        message: `TI-84 RPG Maker ${info.version} is ready.`, detail: 'Restart to use the new version. Save your game first; you will be asked if there are unsaved changes.' });
      if (r.response === 0) updater.quitAndInstall();
    });
  } catch { updater = false; }
  return updater;
}
async function checkForUpdates(byHand) {
  const u = getUpdater();
  if (!u) {
    if (byHand) dialog.showMessageBox(win, { type: 'info', message: 'This copy cannot update itself.', detail: 'Only the installed version (TI-84 RPG Maker Setup .exe) updates itself. Download new versions from the project\'s Releases page on GitHub.' });
    return;
  }
  try {
    const r = await u.checkForUpdates();
    if (byHand && (!r || !r.isUpdateAvailable)) dialog.showMessageBox(win, { type: 'info', message: 'You have the newest version.', detail: 'Version ' + app.getVersion() });
    else if (byHand) dialog.showMessageBox(win, { type: 'info', message: `Downloading version ${r.updateInfo.version}…`, detail: 'You will be asked to restart when it is ready.' });
  } catch (e) {
    if (byHand) dialog.showMessageBox(win, { type: 'warning', message: 'Could not check for updates.', detail: String(e.message || e).split('\n')[0] });
  }
}

app.whenReady().then(() => { createWindow(); setTimeout(() => checkForUpdates(false), 5000); });
app.on('window-all-closed', () => app.quit());
