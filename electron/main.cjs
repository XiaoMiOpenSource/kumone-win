'use strict';
const { app, BrowserWindow, ipcMain, shell, nativeTheme, Tray, Menu, dialog, screen, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { Netease } = require('./netease.cjs');
const unblock = require('./unblock.cjs');
const unblockMeta = require('./unblock-meta.cjs');
/** id → the third-party record that served it, so the lyric window can reuse it */
const unlockRefs = new Map();
let dragTimer = null;
let dragOrigin = null;
const clipArmed = new WeakSet();

const isDev = !app.isPackaged;
const DEV_URL = process.env.KUMONE_DEV_URL || 'http://127.0.0.1:5178';

// 部分虚拟机 / 远程桌面 / 受限环境里 GPU 子进程会连续崩溃并触发
// "GPU process isn't usable. Goodbye." 直接退出。默认走软件渲染；
// 设置里开启「玻璃模糊」= hwAccel，或启动加 --enable-gpu / KUMONE_GPU=1。
function readBootSettings() {
  try {
    const file = path.join(app.getPath('userData'), 'settings.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
}
const bootSettings = readBootSettings();
// 上次启动没走到 ready-to-show 视为 GPU 路径失败，这次直接软件渲染
const lastBootFailed = bootSettings.bootAttempt === true && bootSettings.bootOk !== true;
const forceGpu = process.env.KUMONE_GPU === '1' || process.argv.includes('--enable-gpu');
const forceSoft = process.argv.includes('--disable-gpu');
const wantGpu = forceGpu || (!forceSoft && bootSettings.hwAccel !== false && !lastBootFailed);

if (wantGpu) {
  app.commandLine.appendSwitch('no-sandbox');
} else {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('in-process-gpu');
  app.commandLine.appendSwitch('no-sandbox');
}

// GPU 连续崩溃时自动降级，下次启动回到软件渲染（磨砂玻璃）
app.on('child-process-gone', (_e, details) => {
  if (details && details.type === 'GPU' && details.reason !== 'clean-exit') {
    updateSettings({ hwAccel: false, gpuCrashed: true });
  }
});

let mainWindow = null;
let lyricsWindow = null;
let lastWindowTitle = 'Kumone';
let tray = null;
let net = null;

const rootDir = path.join(__dirname, '..');
const iconPath = path.join(rootDir, 'build', 'icon.png');

function preloadPath() {
  return path.join(__dirname, 'preload.cjs');
}

/* ── user settings (data location) ──────────────────────────── */
function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

let settingsCache = null;

function settings() {
  if (!settingsCache) {
    try {
      settingsCache = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) || {};
    } catch {
      settingsCache = {};
    }
  }
  return settingsCache;
}

function updateSettings(patch) {
  settingsCache = { ...settings(), ...patch };
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settingsCache, null, 2));
  } catch {
    /* keep the in-memory value even when the file cannot be written */
  }
  return settingsCache;
}

function defaultDataDir() {
  return path.join(app.getPath('userData'), 'session');
}

function dataDir() {
  const custom = settings().sessionDir;
  const dir = typeof custom === 'string' && custom && path.isAbsolute(custom) ? custom : defaultDataDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function loadRenderer(win, query = '') {
  if (isDev) {
    win.loadURL(`${DEV_URL}/${query}`);
  } else {
    win.loadFile(path.join(rootDir, 'dist', 'index.html'), query ? { search: query } : undefined);
  }
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1240,
    height: 800,
    minWidth: 1000,
    minHeight: 660,
    show: false,
    frame: false,
    backgroundColor: '#0c0c0e',
    roundedCorners: true,
    title: 'Kumone',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });
  loadRenderer(win);
  win.once('ready-to-show', () => {
    win.show();
    updateSettings({ bootOk: true });
  });
  win.on('maximize', () => win.webContents.send('win:maximized', true));
  win.on('unmaximize', () => win.webContents.send('win:maximized', false));
  /* 无框窗口里 Chromium 的原生剪贴板命令不生效：焦点在输入框时由主进程接管 C/V/X */
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !clipArmed.has(win.webContents)) return;
    if (!(input.control || input.meta) || input.alt || input.shift) return;
    const key = String(input.key || '').toLowerCase();
    if (key !== 'v' && key !== 'c' && key !== 'x') return;
    event.preventDefault();
    win.webContents.send('clip:action', key === 'v' ? 'paste' : key === 'c' ? 'copy' : 'cut');
  });
  win.on('closed', () => {
    mainWindow = null;
  });
  /* 关闭窗口时留在托盘继续播放，真正退出走托盘菜单 / before-quit */
  win.on('close', (e) => {
    if (!app.isQuitting && tray) {
      e.preventDefault();
      win.hide();
      if (!app.trayHinted) {
        app.trayHinted = true;
        try {
          tray.displayBalloon({
            title: 'Kumone 仍在运行',
            content: '窗口已收纳到托盘，音乐继续播放。右键托盘图标可退出。',
          });
        } catch {
          /* balloons are best-effort */
        }
      }
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

function createLyricsWindow() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.show();
    lyricsWindow.focus();
    return lyricsWindow;
  }
  const win = new BrowserWindow({
    width: 860,
    height: 190,
    minWidth: 420,
    minHeight: 120,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: true,
    show: false,
    webPreferences: { preload: preloadPath(), contextIsolation: true, sandbox: false },
  });
  win.setAlwaysOnTop(true, 'floating');
  loadRenderer(win, '?mode=lyrics');
  win.once('ready-to-show', () => win.showInactive());
  win.on('closed', () => {
    lyricsWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('lyrics:closed');
  });
  lyricsWindow = win;
  return win;
}

function buildTray() {
  if (!fs.existsSync(iconPath)) return;
  try {
    const small = path.join(rootDir, 'build', 'icon-32.png');
    tray = new Tray(fs.existsSync(small) ? small : iconPath);
    tray.setToolTip('Kumone');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: '显示 Kumone',
          click: () => {
            if (mainWindow) {
              mainWindow.show();
              mainWindow.focus();
            }
          },
        },
        { type: 'separator' },
        {
          label: '退出',
          click: () => {
            app.isQuitting = true;
            app.quit();
          },
        },
      ])
    );
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch {
    /* tray is optional */
  }
}

/** Method table exposed to the renderer through preload. */
function apiHandlers() {
  return {
    'qr.key': () => net.qrKey(),
    'qr.check': (key) => net.qrCheck(key),
    'auth.account': () => net.account(),
    'auth.logout': () => net.logout(),
    'auth.cookie': (raw) => (net.setCookieString(raw), true),

    'user.playlists': (uid) => net.userPlaylists(uid),
    'user.liked': (uid) => net.likedIds(uid),
    'user.recent': (limit) => net.recent(limit),
    'song.like': (id, like) => net.likeTrack(id, like),

    'home.daily': () => net.dailySongs(),
    'home.personalized': (limit) => net.personalized(limit),
    'home.radar': () => net.radar(),
    'home.toplists': () => net.toplists(),
    'home.newAlbums': (limit, offset) => net.newAlbums(limit, offset),
    'home.topArtists': (limit) => net.topArtists(limit),
    'home.fm': () => net.fm(),
    'fm.trash': (id) => net.fmTrash(id),

    'explore.playlists': (cat, limit, offset) => net.topPlaylists(cat, limit, offset),

    'playlist.detail': (id) => net.playlistDetail(id),
    'playlist.add': (pid, ids) => net.manipulateTracks('add', pid, ids),
    'playlist.del': (pid, ids) => net.manipulateTracks('del', pid, ids),
    'playlist.create': (name, priv) => net.createPlaylist(name, priv),
    'playlist.remove': (id) => net.deletePlaylist(id),
    'playlist.subscribe': (id, sub) => net.subscribePlaylist(id, sub),

    'song.url': async (trackOrId, level) => {
      const track = trackOrId && typeof trackOrId === 'object' ? trackOrId : null;
      const id = track ? track.id : trackOrId;
      const lv = level || 'exhigh';
      const order = ['lossless', 'hires', 'exhigh', 'higher', 'standard'];
      const idx = Math.max(0, order.indexOf(lv));
      const hit = await net.playableUrl(id, lv, order.slice(idx + 1));
      if (hit) return { ...hit, source: 'netease', label: '网易云' };
      if (!track) return null;
      const unlocked = await unblock.resolve(track);
      if (!unlocked) return null;
      if (unlocked.ref) unlockRefs.set(String(id), unlocked.ref);
      return {
        url: unlocked.url,
        br: unlocked.quality || 0,
        size: 0,
        level: 'unlocked',
        type: 'mp3',
        source: unlocked.source,
        label: unlocked.label,
        attempted: unlocked.attempted,
        ref: unlocked.ref || null,
      };
    },
    'song.lyric': async (trackOrId) => {
      const id = trackOrId && typeof trackOrId === 'object' ? trackOrId.id : trackOrId;
      const data = await net.lyric(id);
      const text = data?.lrc?.lyric;
      if (text && text.trim() && !/暂无歌词|纯音乐/.test(text)) return data;
      // grey track: NetEase has no lyric, borrow it from the unlocking source
      try {
        let track = trackOrId && typeof trackOrId === 'object' ? trackOrId : null;
        if (!track) {
          const detail = await net.songDetail([id]);
          track = (detail && detail.songs && detail.songs[0]) || null;
        }
        if (track) {
          const cached = unlockRefs.get(String(id));
          const alt = cached ? await unblockMeta.byRef(track, cached) : await unblockMeta.meta(track);
          if (alt && alt.lyric) return { lrc: { lyric: alt.lyric }, tlyric: { lyric: '' } };
        }
      } catch {
        /* fall through to the empty NetEase payload */
      }
      return data;
    },
    'unblock.meta': (track, ref) => (ref ? unblockMeta.byRef(track, ref) : unblockMeta.meta(track)),
    'song.detail': (ids) => net.songDetail(ids),
    'song.comments': (id, limit, offset) => net.comments(id, limit, offset),

    'album.detail': (id) => net.album(id),
    'artist.detail': (id) => net.artist(id),
    'artist.albums': (id, limit, offset) => net.artistAlbums(id, limit, offset),
    'artist.songs': async (id, limit) => {
      const data = await net.eapi('/v1/artist/top/song', { id });
      return (data.songs || []).slice(0, limit || 50);
    },
    'artist.sub': (id, on) => net.artistSub(id, on),

    'search.all': (kw, type, limit, offset) => net.search(kw, type, limit, offset),
    'search.suggest': (kw) => net.searchSuggest(kw),
    'search.default': () => net.searchDefault(),
  };
}

function registerIpc() {
  const table = apiHandlers();
  ipcMain.handle('api', async (_event, method, args = []) => {
    const fn = table[method];
    if (!fn) return { ok: false, error: `未知接口: ${method}` };
    try {
      const data = await fn(...args);
      return { ok: true, data };
    } catch (e) {
      return { ok: false, error: e.message || String(e), code: e.code };
    }
  });

  ipcMain.handle('win:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
  ipcMain.handle('win:maximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle('win:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.on('win:drag-start', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || win.isDestroyed() || win.isMaximized()) return;
    const cur = screen.getCursorScreenPoint();
    const [x, y] = win.getPosition();
    dragOrigin = { x, y, cx: cur.x, cy: cur.y };
    if (dragTimer) clearInterval(dragTimer);
    dragTimer = setInterval(() => {
      if (!dragOrigin || !win || win.isDestroyed()) {
        clearInterval(dragTimer);
        dragTimer = null;
        dragOrigin = null;
        return;
      }
      const p = screen.getCursorScreenPoint();
      win.setPosition(dragOrigin.x + p.x - dragOrigin.cx, dragOrigin.y + p.y - dragOrigin.cy);
    }, 16);
  });
  ipcMain.on('win:drag-end', () => {
    if (dragTimer) clearInterval(dragTimer);
    dragTimer = null;
    dragOrigin = null;
  });
  ipcMain.handle('win:isMaximized', (e) => Boolean(BrowserWindow.fromWebContents(e.sender)?.isMaximized()));
  ipcMain.handle('win:focus', (e) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (!w) return false;
    w.show();
    w.focus();
    return true;
  });

  ipcMain.on('clip:arm', (e, on) => {
    if (on) clipArmed.add(e.sender);
    else clipArmed.delete(e.sender);
  });  ipcMain.handle('clip:read', () => {    try {
      return clipboard.readText() || '';
    } catch {
      return '';
    }
  });
  ipcMain.handle('clip:write', (_e, text) => {
    try {
      clipboard.writeText(String(text || ''));
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('lyrics:open', () => {
    createLyricsWindow();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('lyrics:opened');
    return true;
  });
  ipcMain.handle('lyrics:close', () => {
    if (lyricsWindow && !lyricsWindow.isDestroyed()) lyricsWindow.close();
    return true;
  });
  ipcMain.handle('lyrics:isOpen', () => Boolean(lyricsWindow && !lyricsWindow.isDestroyed()));
  ipcMain.handle('lyrics:update', (_e, payload) => {
    if (lyricsWindow && !lyricsWindow.isDestroyed()) lyricsWindow.webContents.send('lyrics:data', payload);
    return true;
  });
  ipcMain.handle('player:sync', (_e, payload) => {
    if (lyricsWindow && !lyricsWindow.isDestroyed()) lyricsWindow.webContents.send('player:state', payload);
    const title = payload?.title ? `${payload.title} · Kumone` : 'Kumone';
    if (mainWindow && !mainWindow.isDestroyed() && title !== lastWindowTitle) {
      lastWindowTitle = title;
      mainWindow.setTitle(title);
    }
    return true;
  });

  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isDev,
    dataDir: dataDir(),
    dataDirCustom: !!settings().sessionDir,
    hwAccel: settings().hwAccel === true,
    gpuCrashed: settings().gpuCrashed === true,
  }));
  ipcMain.handle('app:setHwAccel', (_e, on) => {
    updateSettings({ hwAccel: !!on, gpuCrashed: false });
    return { ok: true };
  });
  ipcMain.handle('app:openDataDir', () => shell.openPath(dataDir()));
  ipcMain.handle('app:chooseDataDir', async () => {
    const current = dataDir();
    // No parent window: a modal parent of a frameless window can swallow the
    // dialog's return on Windows, so keep it non-modal with a hard timeout.
    const res = await Promise.race([
      dialog.showOpenDialog({
        title: '选择数据存放位置',
        buttonLabel: '放到这里',
        defaultPath: path.dirname(current),
        properties: ['openDirectory', 'createDirectory'],
      }),
      new Promise((resolve) => setTimeout(() => resolve(null), 120000)),
    ]);
    if (!res || res.canceled || !res.filePaths || !res.filePaths.length) {
      return { ok: false, canceled: !!(res && res.canceled), timeout: !res };
    }
    const target = path.join(res.filePaths[0], 'KumoneData');
    try {
      fs.mkdirSync(target, { recursive: true });
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
    // carry the login session over so switching folders does not log the user out
    for (const file of ['cookies.json', 'device-id']) {
      const from = path.join(current, file);
      const to = path.join(target, file);
      try {
        if (fs.existsSync(from) && !fs.existsSync(to)) fs.copyFileSync(from, to);
      } catch {
        /* a missing session file is fine */
      }
    }
    updateSettings({ sessionDir: target });
    return { ok: true, path: target };
  });
  ipcMain.handle('app:resetDataDir', () => {
    updateSettings({ sessionDir: '' });
    return { ok: true, path: dataDir() };
  });
  ipcMain.handle('app:relaunch', () => {
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle('theme:native', (_e, mode) => {
    nativeTheme.themeSource = mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : 'system';
  });
}

app.whenReady().then(() => {
  updateSettings({ bootAttempt: true, bootOk: false });
  app.setAppUserModelId('moe.kumone.win');
  net = new Netease(dataDir());
  registerIpc();
  mainWindow = createMainWindow();
  buildTray();

  if (process.argv.includes('--lyrics')) createLyricsWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  app.isQuitting = true;
});
