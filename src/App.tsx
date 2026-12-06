import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNav, usePlayer, useUi, useLibrary } from './lib/store';
import { pic } from './lib/api';
import { Chrome } from './components/Chrome';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { LoginSheet } from './components/LoginSheet';
import { Immersive } from './components/Immersive';
import { Toast } from './components/ui';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Home } from './pages/Home';
import { Explore } from './pages/Explore';
import { SearchPage } from './pages/Search';
import { Library } from './pages/Library';
import { PlaylistPage } from './pages/Playlist';
import { AlbumPage } from './pages/Album';
import { ArtistPage } from './pages/Artist';
import { Settings } from './pages/Settings';

function PageSwitch() {
  const route = useNav((s) => s.route);
  switch (route.name) {
    case 'explore':
      return <Explore />;
    case 'search':
      return <SearchPage initial={route.query} />;
    case 'library':
      return <Library initialTab={route.title} />;
    case 'settings':
      return <Settings />;
    case 'playlist':
      return route.id ? <PlaylistPage id={route.id} /> : null;
    case 'album':
      return route.id ? <AlbumPage id={route.id} /> : null;
    case 'artist':
      return route.id ? <ArtistPage id={route.id} /> : null;
    default:
      return <Home />;
  }
}

export default function App() {
  const route = useNav((s) => s.route);
  const toast = useUi((s) => s.toast);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const setImmersive = useUi((s) => s.setImmersive);
  const refreshAccount = useLibrary((s) => s.refreshAccount);
  const refreshLibrary = useLibrary((s) => s.refreshLibrary);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = React.useState(false);

  /* theme bootstrap + system follow */
  React.useEffect(() => {
    setTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const on = () => setTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme, setTheme]);

  /* account bootstrap */
  React.useEffect(() => {
    void (async () => {
      await refreshAccount();
      if (useLibrary.getState().profile) await refreshLibrary();
    })();
  }, [refreshAccount, refreshLibrary]);

  /* scroll state for the chrome hairline */
  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    let idleTimer = 0;
    const onScroll = () => {
      setScrolled(el.scrollTop > 4);
      document.body.classList.add('scrolling');
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => document.body.classList.remove('scrolling'), 160);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.clearTimeout(idleTimer);
      document.body.classList.remove('scrolling');
    };
  }, []);

  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const toTop = () => {
      const prev = el.style.scrollBehavior;
      el.style.scrollBehavior = 'auto';
      el.scrollTop = 0;
      el.style.scrollBehavior = prev;
    };
    toTop();
    const raf = requestAnimationFrame(toTop);
    const timer = window.setTimeout(toTop, 320);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [route.name, route.id, route.query]);

  /* push playback state to the desktop-lyrics window */
  React.useEffect(() => {
    let lastAt = 0;
    let lastSig = '';
    const push = (force: boolean) => {
      const s = usePlayer.getState();
      const t = s.current;
      const sig = `${t?.id ?? ''}|${Math.floor(s.progress)}|${s.playing}|${s.duration}`;
      if (sig === lastSig && !force) return;
      const now = Date.now();
      if (!force && now - lastAt < 400) return;
      lastSig = sig;
      lastAt = now;
      void Promise.resolve(
        window.kumone?.player.sync({
          id: t?.id,
          title: t?.name,
          artist: t?.artists?.map((a) => a.name).join(' / '),
          progress: s.progress,
          duration: s.duration,
          playing: s.playing,
          cover: t ? pic(t.picUrl || t.album?.picUrl, 200) : undefined,
        }),
      ).catch(() => {});
    };
    void window.kumone?.lyrics
      .isOpen()
      .then((v) => {
        if (!v) return;
        useUi.getState().setDesktopLyrics(true);
        push(true);
      })
      .catch(() => {});
    const offClosed = window.kumone?.lyrics.onClosed(() => {
      useUi.getState().setDesktopLyrics(false);
    });
    const offOpened = window.kumone?.lyrics.onOpened(() => {
      useUi.getState().setDesktopLyrics(true);
      push(true);
    });
    const unsub = usePlayer.subscribe(() => push(false));
    return () => {
      unsub();
      offClosed?.();
      offOpened?.();
    };
  }, []);

  /* clipboard: the frameless window swallows native C/V/X, so the main process
     hands them back to us while a text field is focused */
  React.useEffect(() => {
    const isField = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const bridge = window.kumone?.clipboard;
    if (!bridge?.onAction) return;
    const onIn = (e: FocusEvent) => bridge.arm(isField(e.target));
    const onOut = () => bridge.arm(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    const off = bridge.onAction((action) => {
      const el = document.activeElement as HTMLInputElement | null;
      if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
      if (action === 'paste') {
        void bridge.read().then((text) => {
          if (text) document.execCommand('insertText', false, text);
        });
        return;
      }
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const picked = el.value.slice(start, end);
      if (!picked) return;
      void bridge.write(picked);
      if (action === 'cut') {
        if (!document.execCommand('delete')) document.execCommand('insertText', false, '');
      }
    });
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      off();
    };
  }, []);

  /* keyboard shortcuts */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const p = usePlayer.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        p.toggle();
      } else if (e.key === 'ArrowRight' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        p.seek(Math.min(p.duration, p.progress + 5));
      } else if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        p.seek(Math.max(0, p.progress - 5));
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') {
        p.next(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') {
        p.prev();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        window.dispatchEvent(new Event('kumone:focus-search'));
      } else if (e.key === 'Escape') {
        if (useUi.getState().queueOpen) useUi.getState().setQueueOpen(false);
        else if (useUi.getState().immersive) setImmersive(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setImmersive]);

  return (
    <div className="app">
      <Chrome />
      <div className="main">
        <Sidebar />
        <div className={`content${scrolled ? ' is-scrolled' : ''}`} ref={contentRef}>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${route.name}-${route.id ?? route.query ?? ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 0.82, 0.24, 1] }}
            >
              <ErrorBoundary key={`${route.name}-${route.id ?? route.query ?? ''}`} label="页面">
                <PageSwitch />
              </ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <PlayerBar />
      <QueueDrawer />
      <ErrorBoundary label="播放器">
        <Immersive />
      </ErrorBoundary>
      <LoginSheet />
      <Toast text={toast?.text ?? null} />
    </div>
  );
}
