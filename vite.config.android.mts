import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const shim = (name: string) => path.resolve(root, 'src/lib/mobile/shims', name);
const pkg = JSON.parse(readFileSync(path.resolve(root, 'package.json'), 'utf8')) as { version: string };

/**
 * Android build: same renderer as the desktop app, with the Node built-ins used
 * by `electron/*.cjs` swapped for browser shims. HTTP goes through CapacitorHttp
 * (which patches fetch), so CORS never applies.
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  css: { transformer: 'postcss' },
  define: {
    global: 'globalThis',
    // The About screen must never lie about the build it belongs to.
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
  },
  resolve: {
    alias: [
      { find: /^crypto$/, replacement: shim('crypto.ts') },
      { find: /^fs$/, replacement: shim('fs.ts') },
      { find: /^path$/, replacement: shim('path.ts') },
    ],
  },
  optimizeDeps: {
    // .cjs business modules must be pre-bundled or the dev server chokes on them
    include: [],
  },
  server: { port: 5179, strictPort: true, host: '127.0.0.1' },
  build: {
    outDir: 'dist-mobile',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
    cssCodeSplit: false,
  },
});

