// Build setup: two pages (the landing page at / and the app at /app/), served from the site root.
// Concept: a static PWA. `npm run build` makes plain files that any static host can serve.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Served at the root of hisaab.programmersingh.dev. To serve from a sub-path
// (for example username.github.io/hisaab/), build with BASE=/hisaab/.
const base = process.env.BASE ?? '/';
// One id per build. The service worker's cache name, version.json and the app all carry it.
const BUILD_ID = Date.now().toString(36);

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

// Writes the list of app-shell files into dist/sw.js, so the service worker can cache them on install.
// We skip the offline model's worker and runtime: they are large and only cached once someone uses them.
function precacheList(): Plugin {
  return {
    name: 'hisaab-precache',
    apply: 'build',
    closeBundle() {
      const dist = resolve('dist');
      const skip = /(^sw\.js$|^CNAME$|^version\.json$|\.map$|og\.png$|offline\.worker|transformers|ort[.-]|\.wasm$|llms\.txt$|robots\.txt$|sitemap\.xml$)/;
      const files = listFiles(dist)
        .map((file) => relative(dist, file).split('\\').join('/'))
        .filter((file) => !skip.test(file.split('/').pop() ?? ''))
        .map((file) => file.replace(/(^|\/)index\.html$/, '$1') || './');
      const swPath = join(dist, 'sw.js');
      const sw = readFileSync(swPath, 'utf8')
        .replace('self.__PRECACHE = []', `self.__PRECACHE = ${JSON.stringify(files)}`)
        .replace('__BUILD_ID__', BUILD_ID);
      writeFileSync(swPath, sw);
      // Browsers without service workers compare this with the build they are running.
      writeFileSync(join(dist, 'version.json'), JSON.stringify({ build: BUILD_ID }));
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), precacheList()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        landing: resolve('index.html'),
        app: resolve('app/index.html'),
      },
    },
  },
});
