// Bundle the editor UI into dist/ (used by the Windows app and the web build).
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
await esbuild.build({
  entryPoints: [path.join(root, 'src/renderer/main.js')],
  bundle: true, format: 'esm', target: 'chrome120', outfile: path.join(dist, 'app.js'),
  sourcemap: true, logLevel: 'warning', platform: 'browser',
  external: ['node:module', 'node:fs', 'node:path', 'node:url', 'node:crypto', 'module', 'fs', 'path', 'url', 'crypto'], minify: process.argv.includes('--minify'),
});
fs.copyFileSync(path.join(root, 'src/renderer/index.html'), path.join(dist, 'index.html'));
fs.copyFileSync(path.join(root, 'src/renderer/style.css'), path.join(dist, 'style.css'));
// the engine and the sample, for the web build (the app reads them from disk)
fs.mkdirSync(path.join(dist, 'engine'), { recursive: true });
const eng = fs.readdirSync(path.join(root, 'engine')).filter(f => /\.(asm|inc)$/.test(f));
for (const f of eng) fs.copyFileSync(path.join(root, 'engine', f), path.join(dist, 'engine', f));
fs.writeFileSync(path.join(dist, 'engine', 'manifest.json'), JSON.stringify(eng));
fs.mkdirSync(path.join(dist, 'samples'), { recursive: true });
fs.copyFileSync(path.join(root, 'samples/oniblade.json'), path.join(dist, 'samples/oniblade.json'));
console.log('built dist/');
