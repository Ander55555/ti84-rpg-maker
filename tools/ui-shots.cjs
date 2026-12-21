// Screenshots of every view, for checking the UI without a person:
//   xvfb-run npx electron --no-sandbox tools/ui-shots.cjs OUTDIR [script.js]
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const out = path.resolve(process.argv[process.argv.length - 2] || 'shots');
const script = process.argv[process.argv.length - 1].endsWith('.js') ? fs.readFileSync(process.argv[process.argv.length - 1], 'utf8') : null;
const ROOT = path.join(__dirname, '..');
// same handlers the real app has

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const win = new BrowserWindow({ width: 1360, height: 860, show: false,
    webPreferences: { preload: path.join(ROOT, 'src/main/preload.cjs'), contextIsolation: true } });
  require(path.join(ROOT, 'src/main/handlers.cjs')).setWindow(win);
  const logs = [];
  win.webContents.on('console-message', (e, level, msg) => logs.push(msg));
  await win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(1500);
  const js = s => win.webContents.executeJavaScript(s);
  const shot = async name => { await wait(400); fs.writeFileSync(path.join(out, name + '.png'), (await win.webContents.capturePage()).toPNG()); };
  try {
    if (script) {
      const steps = eval(script);
      for (const [kind, arg, name] of steps) {
        if (kind === 'js') { const r = await js(arg); if (r !== undefined) console.log(name || 'js', JSON.stringify(r)); }
        else if (kind === 'wait') await wait(arg);
        else if (kind === 'shot') await shot(arg);
      }
    }
  } catch (e) { console.log('ERROR', e.message); }
  fs.writeFileSync(path.join(out, 'console.txt'), logs.join('\n'));
  app.exit(0);
});
