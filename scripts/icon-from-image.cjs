/* Wraps a 2048px artwork into the macOS squircle plate and writes build/icon*.png.
   usage: node scripts/icon-from-image.cjs build/concept-c.png [zoom] */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'build');
const pngArg = process.argv.find((a) => /\.png$/i.test(a));
const srcArg = process.env.ICON_SRC || pngArg || 'build/concept-c.png';
const zoom = Number(process.env.ICON_ZOOM || '1.04');
const flat = process.env.ICON_FLAT === '1';
const dx = Number(process.env.ICON_DX || '0');
const dy = Number(process.env.ICON_DY || '0');
const srcPath = path.isAbsolute(srcArg) ? srcArg : path.join(root, srcArg);

app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.disableHardwareAcceleration();
app.setPath('userData', path.join(os.tmpdir(), 'kumone-icon-' + process.pid));

async function main() {
  if (!fs.existsSync(srcPath)) throw new Error('artwork not found: ' + srcPath);
  const buf = fs.readFileSync(srcPath);
  const mime = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg' : 'image/png';
  const dataUrl = `data:${mime};base64,` + buf.toString('base64');
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: true, contextIsolation: true },
  });
  await win.loadFile(path.join(__dirname, 'icon-frame.html'));
  const ok = await win.webContents.executeJavaScript(
    `renderIcon(${JSON.stringify(dataUrl)}, { zoom: ${zoom}, flat: ${flat}, dx: ${dx}, dy: ${dy} })`,
    true,
  );
  if (!ok) throw new Error('render failed');
  await new Promise((r) => setTimeout(r, 250));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'icon.png'), img.toPNG());
  for (const size of [512, 256, 128, 64, 32]) {
    fs.writeFileSync(path.join(outDir, `icon-${size}.png`), img.resize({ width: size, quality: 'best' }).toPNG());
  }
  console.log('icon written from', srcPath, '->', fs.statSync(path.join(outDir, 'icon.png')).size, 'bytes');
  win.destroy();
  app.quit();
}

app.whenReady().then(main).catch((err) => {
  console.error(err);
  app.exit(1);
});
