import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // Electron 45 的 Chromium 原生支持 backdrop-filter，不需要旧版前缀。
  // ligthningcss 默认 targets 会把标准属性改写成 -webkit-backdrop-filter，
  // 导致打包后液态玻璃模糊全部失效，因此这里固定用 postcss。
  css: { transformer: 'postcss' },
  server: { port: 5178, strictPort: true, host: '127.0.0.1' },
  build: { outDir: 'dist', assetsDir: 'assets', sourcemap: false },
});
