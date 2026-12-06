import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const params = new URLSearchParams(window.location.search);
const isLyrics = params.get('mode') === 'lyrics';
const scope = window as unknown as { kumone?: unknown; Capacitor?: unknown };
const ua = navigator.userAgent;
const isNativeShell = Boolean(scope.kumone);
const isCapacitor = /Capacitor/i.test(ua) || scope.Capacitor !== undefined;
const isMobileShell = !isNativeShell && (isCapacitor || /wv\)/.test(ua));

if (isMobileShell) document.documentElement.dataset.platform = 'android';
if (isLyrics) {
  document.documentElement.dataset.mode = 'lyrics';
  document.body.classList.add('lyrics-mode');
}

async function boot() {
  const { default: App } = await import('./App');
  const { LyricsWindow } = await import('./LyricsWindow');

  if (isMobileShell) {
    const { installBridge } = await import('./lib/mobile/bridge');
    const { installNativeFetch } = await import('./lib/mobile/native-fetch');
    const { attachExternalStore } = await import('./lib/mobile/external-store');
    installNativeFetch();
    // Hydrate the fs shim from the USB stick *before* the bridge is built:
    // Netease reads cookies.json synchronously in its constructor.
    await attachExternalStore();
    installBridge();
    if (!isLyrics) {
      const { installMobileShell } = await import('./lib/mobile/shell');
      installMobileShell();
    }
  }

  const root = createRoot(document.getElementById('root')!);
  root.render(isLyrics ? <LyricsWindow /> : <App />);
}

void boot().catch((err: unknown) => {
  const detail = err instanceof Error ? `${err.message}\n\n${err.stack || ''}` : String(err);
  document.body.innerHTML =
    '<pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;color:#ff8c9c;background:#0b0b0d;padding:18px;margin:0;min-height:100vh">' +
    'Kumone 启动失败\n\n' +
    detail.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] || c) +
    '</pre>';
});
