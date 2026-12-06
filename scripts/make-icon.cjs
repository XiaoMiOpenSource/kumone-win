/* Renders scripts/icon.html offscreen and writes build/icon.png (1024) + smaller sizes. */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'build');

app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.setPath('userData', path.join(os.tmpdir(), 'kumone-icon-' + process.pid));

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: true, contextIsolation: true },
  });
  await win.loadFile(path.join(__dirname, 'icon.html'));
  await new Promise((r) => setTimeout(r, 900));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  fs.writeFileSync(path.join(outDir, 'icon.png'), img.toPNG());
  for (const size of [512, 256, 128, 64, 32]) {
    fs.writeFileSync(path.join(outDir, `icon-${size}.png`), img.resize({ width: size, quality: 'best' }).toPNG());
  }
  console.log('icon written:', fs.statSync(path.join(outDir, 'icon.png')).size, 'bytes');
  win.destroy();
  app.quit();
}

app.disableHardwareAcceleration();
app.whenReady().then(main).catch((err) => {
  console.error(err);
  app.exit(1);
});
