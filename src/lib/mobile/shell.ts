/**
 * Mobile shell glue: orientation hints, safe-area metrics and the Android back
 * button. Everything here is progressive — the Electron build never loads it.
 */
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useNav, usePlayer, useUi } from '../store';

let installed = false;

function applyMetrics() {
  const root = document.documentElement;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const portrait = height >= width;

  root.dataset.orientation = portrait ? 'portrait' : 'landscape';
  root.dataset.size = width >= 1080 ? 'wide' : width >= 600 ? 'medium' : 'compact';
  // phones get a bottom tab bar; tablets, car head units and landscape phones
  // keep the sidebar so the lyrics / grid area stays as wide as possible.
  // 820 covers 720/768 CSS-px phones (1080p panels at density 240 land on 720).
  root.dataset.layout = portrait && width < 820 ? 'tabs' : 'rail';
  root.style.setProperty('--app-vh', `${height}px`);
  root.style.setProperty('--app-vw', `${width}px`);
}

export function installMobileShell() {
  if (installed) return;
  installed = true;

  applyMetrics();
  window.addEventListener('resize', applyMetrics);
  window.addEventListener('orientationchange', () => window.setTimeout(applyMetrics, 120));
  window.visualViewport?.addEventListener('resize', applyMetrics);

  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: '#00000000' }).catch(() => undefined);
  window.setTimeout(() => void SplashScreen.hide().catch(() => undefined), 320);

  // Pinch-zoom and double-tap zoom would fight the layout on a car head unit.
  // Only the *second* tap of a double-tap on a non-interactive target is
  // suppressed: a blanket preventDefault also ate rapid successive button taps
  // (tap play, tap the next row within 300 ms → the second one was dropped).
  document.addEventListener('gesturestart', (event) => event.preventDefault());
  let lastTouch = 0;
  let lastTarget: EventTarget | null = null;
  document.addEventListener(
    'touchend',
    (event) => {
      const target = event.target as HTMLElement | null;
      const interactive = !!target?.closest(
        'button, a, input, select, textarea, [role="button"], [role="slider"], .track-row, .side-item'
      );
      const now = Date.now();
      const doubleTap = lastTarget === event.target && now - lastTouch < 320;
      if (!interactive && doubleTap) event.preventDefault();
      lastTouch = now;
      lastTarget = event.target;
    },
    { passive: false }
  );

  void CapApp.addListener('backButton', () => {
    const ui = useUi.getState();
    if (ui.immersive) {
      ui.setImmersive(false);
      return;
    }
    if (ui.queueOpen) {
      ui.setQueueOpen(false);
      return;
    }
    const nav = useNav.getState();
    if (nav.canBack) {
      nav.back();
      return;
    }
    void CapApp.minimizeApp().catch(() => CapApp.exitApp());
  });

  // parking the app must not stop the audio element
  void CapApp.addListener('appStateChange', ({ isActive }) => {
    document.documentElement.dataset.appActive = isActive ? 'true' : 'false';
  });

  // Media buttons on a TV remote / steering wheel. MainActivity forwards the
  // key events here because a WebView has no MediaSession of its own.
  (window as unknown as { __kumoneMedia?: (action: string) => string }).__kumoneMedia = (action) => {
    const player = usePlayer.getState();
    switch (action) {
      case 'play':
        if (player.current && !player.playing) player.toggle();
        break;
      case 'pause':
        if (player.playing) player.toggle();
        break;
      case 'toggle':
        if (!player.current) return 'empty';
        player.toggle();
        break;
      case 'next':
        player.next();
        break;
      case 'prev':
        player.prev();
        break;
      case 'stop':
        // A remote's STOP key means "stop this playback", not "wipe my queue".
        if (player.current) {
          if (player.playing) player.toggle();
          player.seek(0);
        }
        break;
      default:
        return 'unknown';
    }
    return action;
  };

  // Audio focus: a head unit mixes navigation prompts, calls and the radio on
  // top of us. MainActivity reports focus changes; duck or pause accordingly.
  (window as unknown as { __kumoneDuck?: (factor: number) => string }).__kumoneDuck = (factor) => {
    usePlayer.getState().duck(factor);
    return 'ok';
  };
}
