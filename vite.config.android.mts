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
  // MG4 车机跑的是 Android 11 AAOS + WebView 83 (Chrome 83). Lightning CSS is
  // told that target so it expands `inset:`, keeps the -webkit- prefixes the
  // old engine still needs, and esbuild down-levels the JS syntax.
  css: {
    transformer: 'lightningcss',
    lightningcss: { targets: { chrome: 83 << 16 } },
  },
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
    target: 'chrome83',
    cssTarget: 'chrome83',
    cssMinify: 'lightningcss',
    cssCodeSplit: false,
  },
});

