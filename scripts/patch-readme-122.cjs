const fs = require('fs');
const p = 'README.md';
let c = fs.readFileSync(p, 'utf8');

const oldSha = 'e39f878b5e7a22d49315f0f3aafddafa5b946738453c7df9a60dbc9fb05b475b';
const newSha = '4106e9ea1153393f5af056c59fe718b0339e0471ffc909c4030fecaf6b046c3d';

c = c.replace('### Android 版 1.2.1（2026-12-06）', '### Android 版 1.2.2（2026-12-06）');
c = c.split('Kumone-1.2.1-android.apk').join('Kumone-1.2.2-android.apk');
c = c.replace('3,587,444 字节（3.42 MB）', '3,590,318 字节（3.42 MB）');
c = c.split(oldSha).join(newSha);

const section = `## 1.2.2 车机

面向名爵 MG4（德赛西威 8155 / Android 11 AAOS / WebView 83）的兼容构建。

- **按 Chrome 83 构建**：\`vite.config.android.mts\` 改用 Lightning CSS 并把 target 定为 \`chrome83\`，产物里 \`inset:\` 已展开成 \`top/right/bottom/left\`（Chrome 87 才有该简写）。
- **aspect-ratio 兜底**：WebView 83 没有 \`aspect-ratio\`，卡片封面会塌成 0 高；\`src/styles.css\` 末尾用 \`@supports not (aspect-ratio: 1 / 1)\` 切成 \`padding-bottom: 100%\` + 绝对定位兜底。
- **15.6" 2.5K 字号**：车机视距约 70 cm，\`min-width: 1500px\` 下把页面标题、卡片标题、列表行、侧栏项整体放大一档。
- **安装必须带来源**：\`adb install -r -i com.zone.hmi.appstore Kumone-1.2.2-android.apk\`，少了 \`-i\` 车机 launcher 不显示图标。
- 车机适配说明、已知限制与环境细节见 [docs/mg4.md](docs/mg4.md)。

`;

if (!c.includes('## 1.2.2 车机')) {
  c = c.replace('## 1.2.1 安卓', section + '## 1.2.1 安卓');
}

fs.writeFileSync(p, c);
console.log('ok', c.length);
