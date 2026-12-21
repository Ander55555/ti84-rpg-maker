// Disk access. In the Windows app this is Electron (window.api, see
// src/main/preload.cjs); in a plain browser it falls back to downloads,
// file pickers and the files served next to the page.
function download(name, bytes, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function pick({ accept, multiple, dir }) {
  return new Promise(resolve => {
    const i = document.createElement('input');
    i.type = 'file';
    if (accept) i.accept = accept;
    if (multiple) i.multiple = true;
    if (dir) i.webkitdirectory = true;
    i.onchange = () => resolve(i.files);
    i.click();
  });
}
export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const browserApi = {
  native: false,
  async openProject() {
    const f = await pick({ accept: '.t84rpg,.json,.zip' });
    return f && f[0] ? { path: f[0].name, base64: toB64(new Uint8Array(await f[0].arrayBuffer())) } : null;
  },
  async openFolder() {
    const f = await pick({ dir: true });
    if (!f || !f.length) return null;
    const entries = {};
    for (const file of f) if (/(^|\/)(project\.json|[^/]+\.(asm|inc))$/i.test(file.webkitRelativePath)) entries[file.webkitRelativePath] = await file.text();
    return { path: f[0].webkitRelativePath.split('/')[0], entries };
  },
  async saveBytes({ bytes, suggested }) { download(suggested, bytes); return suggested; },
  async openCalcFiles() {
    const f = await pick({ accept: '.8xp,.8xv', multiple: true });
    if (!f) return null;
    return Promise.all([...f].map(async x => ({ name: x.name, base64: toB64(new Uint8Array(await x.arrayBuffer())) })));
  },
  async saveProject({ text, suggested, path }) {
    const name = (path || suggested || 'game.t84rpg').split(/[\\/]/).pop();
    download(name, text, 'application/json');
    return name;
  },
  async chooseFolder() { return '(your downloads folder)'; },
  async writeFiles({ files }) { for (const f of files) download(f.file, f.bytes); return true; },
  async showFolder() {},
  async engineFiles() {
    const list = await (await fetch('engine/manifest.json')).json();
    const out = {};
    for (const f of list) out[f] = await (await fetch('engine/' + f)).text();
    return out;
  },
  async readSample(name) { return (await fetch('samples/' + name)).text(); },
  async confirmClose() {},
  async ask({ message, buttons }) { return confirm(message + '\n\nPress OK to go on without saving.') ? 1 : buttons.length - 1; },
  async version() { return 'web'; },
  onMenu() {},
  onCloseRequest() {},
};

export const api = window.api ? { native: true, ...window.api } : browserApi;
