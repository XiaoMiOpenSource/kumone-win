# 在名爵 MG4 车机上安装 Kumone

车机是 **德赛西威 8155 / Android 11 AAOS**，屏幕两种：

| 车型 | 物理分辨率 | CSS 视口（约） | 布局 |
| --- | --- | --- | --- |
| 老款 MG4 | 1920×990 | 1708×880 | `data-layout="rail"`，13 列卡片 |
| 新款 15.6" 2.5K | 2560×1600 | 1707×1067（dpr 1.5） | `rail`，11 列卡片 + 加大字号 |

竖屏（`portrait && width < 820`）才会切成底部 tab，车机永远是 rail。

## 安装

```bash
adb connect <车机IP>:5555
adb install -r -i com.zone.hmi.appstore Kumone-1.2.2-android.apk
```

`-i com.zone.hmi.appstore` **不能省**：车机 launcher 只认这个安装来源，少了它包能装进去但桌面没有图标、也起不来（这是 MG4 上踩过的坑，见 kicer/mg4-dashboard 的 AGENTS.md）。

装完从桌面图标启动，或：

```bash
adb shell am start -n moe.kumone.app/.MainActivity
```

## WebView 是 83（Chrome 83）

`vite.config.android.mts` 已按这个目标构建：

```ts
css: { transformer: 'lightningcss', lightningcss: { targets: { chrome: 83 << 16 } } }
build: { target: 'chrome83', cssTarget: 'chrome83', cssMinify: 'lightningcss' }
```

构建产物里 `inset:` 简写已由 Lightning CSS 展开成 `top/right/bottom/left`（Chrome 87 才有 `inset`），`backdrop-filter` 保留标准属性（Chrome 76+ 支持，不需要前缀）。

手工补的兼容在 `src/styles.css` 末尾「MG4 head unit」段：

| 特性 | 支持版本 | 处理 |
| --- | --- | --- |
| `inset` | 87 | Lightning CSS 自动展开 |
| `aspect-ratio` | 88 | `@supports not (aspect-ratio: 1 / 1)` 里用 `padding-bottom: 100%` + 绝对定位图片兜底 |
| `flex` 的 `gap` | 84 | **未处理**，83 上 flex 容器里的 gap 无效，按钮组会贴得更紧（grid 的 gap 正常，卡片网格不受影响） |
| `:focus-visible` | 86 | 未处理，车机用触屏/旋钮时不显示焦点环；电视遥控器场景仍需 `:focus` 兜底 |
| `:has()` / `color-mix()` | 105+ | 项目里没用到 |

JS 侧扫过一遍：没有 `.at()`、`Object.hasOwn`、`replaceAll`、`structuredClone`、`findLast`、`toSorted`、`||=`/`&&=` 这些 83 之后才有的 API。

## 存储

插上 U 盘 / SD 卡（**必须是 exFAT / FAT32**，APFS 与 NTFS 多数车机挂不上）后启动，`KumoneStorage.detect()` 会自动把数据目录绑到那块盘的 `Android/data/moe.kumone.app/files/KumoneData`，不需要权限弹窗。也可以在设置里手动选任意文件夹，手动选择优先。

## 媒体键与后台

- `MainActivity` 注册了原生 `MediaSession`，方向盘的上一首/下一首/播放/暂停会直接落到 `window.__kumoneMedia`。
- 后台播放依赖 WebView 的 `<audio>`；车机在熄屏/切到其他 app 后仍会保持，但**没有前台服务**，系统内存吃紧时可能被杀（见「已知限制」）。

## 与 ov.dash 共存

`mg4-dashboard` 是常驻 `SYSTEM_ALERT_WINDOW` 浮层（主屏 + 副屏）。Kumone 是普通 Activity，两者不冲突，但注意：

- ov.dash 的主屏浮层只在「桌面」显示（`onlyOnDesktop`），Kumone 在前台时浮层自动隐藏，播放不受影响。
- 不要同时改 `pm install` 的安装来源参数，两个包各装各的。
- ov.dash 的 `Perms` 一键修复不影响 Kumone。

## 已知限制

1. 没有开机自启，需要手动点图标。
2. 没有 `ForegroundService`，长时间后台播放可能被车机回收。
3. Chrome 83 的 flex `gap` 缺失会让部分按钮组的间距比截图更紧。
4. 车机若屏蔽了 `http://` 明文请求，网易音源（`http://m701.music.126.net/...`）会放不出来；`AndroidManifest.xml` 已开 `usesCleartextTraffic`，但车机侧的策略无法保证。

### 对照 ov.dash 文档补的两条（1.2.4）

来自 [mg4-dashboard/docs](https://github.com/kicer/mg4-dashboard/tree/master/docs) 的实测结论：

- **flex `gap` 要 Chrome 84**：我们原来有 50 多个 flex 容器用 `gap`，在车机上全部失效。现在 `html[data-platform="android"][data-layout="rail"]` 下把 `gap` 归零、改用 `* + *` 的 `margin`；grid 的 `gap` 不用改（Chrome 57 就有）。验证方法：`getComputedStyle(el).gap` 与子元素的 `marginLeft`。
- **不要用 `alert` / `confirm` / `prompt`**：车机上可能不弹，还会卡住渲染线程。新建歌单、删除歌单已换成自绘 `.prompt-sheet`，并固定在屏幕上半屏——软键盘（`adjustResize` 在 edge-to-edge 下不生效）弹起时对话框仍在可视区。
- **持续 CSS 动画是 WebView 的主要额外开销**：ov.dash 实测带 `@keyframes` 时 6 秒渲染 359 帧、binder +339 次/秒，去掉后重绘归零。我们把卡片扫光、卡片过渡、EQ 动画在 Android 上关掉，保留玻璃材质（那是静态背景采样，不逐帧重绘）。