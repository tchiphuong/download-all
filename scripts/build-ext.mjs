/**
 * Script đóng gói background.js, content.js và inject.js thành file độc lập cho Chrome MV3.
 */
import { build } from 'esbuild';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const entries = [
  {
    entryPoints: [resolve(rootDir, 'src/background/serviceWorker.js')],
    outfile: resolve(rootDir, 'dist/background.js'),
    format: 'esm',
  },
  {
    entryPoints: [resolve(rootDir, 'src/content/index.js')],
    outfile: resolve(rootDir, 'dist/content.js'),
    format: 'iife',
  },
  {
    entryPoints: [resolve(rootDir, 'src/inject/networkInterceptor.js')],
    outfile: resolve(rootDir, 'dist/inject.js'),
    format: 'iife',
  },
  {
    entryPoints: [resolve(rootDir, 'src/offscreen/offscreen.js')],
    outfile: resolve(rootDir, 'dist/offscreen.js'),
    format: 'iife',
  },
];

async function run() {
  for (const item of entries) {
    await build({
      ...item,
      bundle: true,
      minify: false,
      sourcemap: false,
      target: ['chrome120'],
      legalComments: 'none',
    });
  }
  console.log('Đã bundle xong background.js, content.js và inject.js vào dist/');
}

run().catch((err) => {
  console.error('Lỗi khi bundle extension scripts:', err);
  process.exit(1);
});
