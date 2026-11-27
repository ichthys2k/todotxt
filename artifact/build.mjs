// Builds the full web app as one Claude artifact page: dist-artifact/todotxt-desktop.html
//
// The artifact host wraps the page in its own <html>/<head>/<body>, so the output
// holds only the page content: title, the desktop-app manifest tag, styles, the
// root element and the inlined scripts. Publish it with the Artifact tool and the
// capabilities { desktop: {}, mcp: { servers: [{ server: "host:todotxt",
// tools: ["read_todo", "stat_todo", "write_todo"] }] } }.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist-artifact');
const tmp = path.join(outDir, '.build');
const stub = path.join(root, 'obsidian/app/capacitor-stub.ts');

fs.rmSync(outDir, { recursive: true, force: true });

await build({
  root,
  configFile: false,
  publicDir: false,
  base: './',
  logLevel: 'warn',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@capacitor/core': stub,
      '@capacitor/filesystem': stub,
      '@capawesome/capacitor-google-sign-in': stub,
    },
  },
  build: {
    outDir: tmp,
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: path.join(root, 'artifact/app/embed.html'), output: { codeSplitting: false } },
  },
});

const htmlFile = path.join(tmp, 'artifact/app/embed.html');
const html = fs.readFileSync(htmlFile, 'utf8');
const asset = (ref) => fs.readFileSync(path.resolve(path.dirname(htmlFile), ref), 'utf8');

const scriptSrc = [...html.matchAll(/<script type="module" crossorigin src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const cssHref = [...html.matchAll(/<link rel="stylesheet" crossorigin href="([^"]+)">/g)].map((m) => m[1]);
const themeScript = html.match(/<script>\s*\(function \(\) \{[\s\S]*?<\/script>/)?.[0] ?? '';
if (scriptSrc.length !== 1 || cssHref.length !== 1) throw new Error('unexpected build output');

let js = asset(scriptSrc[0]).replace(/<\/script/gi, '<\\/script');
for (const name of ['favicon.png', 'apple-touch-icon.png']) {
  const uri = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public', name)).toString('base64');
  for (const q of ['"', "'", '`']) js = js.split(q + './' + name + q).join(q + uri + q);
}
const css = asset(cssHref[0]).replace(/<\/style/gi, '<\\/style');

const page = `<title>Todo.txt Desktop</title>
<script type="application/json" id="claude-artifacts-manifest">{"permissions": ["full-access"]}</script>
<style>html, body { margin: 0; } body { background: #020617; } html.light body { background: #f8fafc; }</style>
<style>${css}</style>
${themeScript}
<div id="root"></div>
<script type="module">${js}</script>
`;

const outFile = path.join(outDir, 'todotxt-desktop.html');
fs.writeFileSync(outFile, page);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Artefakt gebaut: ${outFile} (${(fs.statSync(outFile).size / 1024).toFixed(0)} KB)`);
