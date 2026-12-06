# Kumone for Windows

> **来源声明（Attribution）**
>
> 本项目是 [**missuo/kumone**](https://github.com/missuo/kumone/tree/main)（macOS / iOS · SwiftUI · LGPL-3.0-only）的**非官方 Windows 重写版**。
> 界面结构、交互语言与接口设计参考自上游；实现代码为 Electron + React 的独立重写，未使用上游 Swift 源码。
> 上游以 LGPL-3.0-only 发布，本项目沿用同一许可，详见 [LICENSE](LICENSE) 与 [NOTICE.md](NOTICE.md)。
>
> 与网易云音乐官方无关，也不代表上游作者的观点或背书。

[![Version](https://img.shields.io/github/v/release/XiaoMiOpenSource/kumone-win?label=version&color=red)](https://github.com/XiaoMiOpenSource/kumone-win/releases/latest)
[![License: LGPL-3.0-only](https://img.shields.io/badge/license-LGPL--3.0--only-orange)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-blue)](https://github.com/XiaoMiOpenSource/kumone-win/releases)
[![Size](https://img.shields.io/badge/installer-100.8%20MB-lightgrey)](https://github.com/XiaoMiOpenSource/kumone-win/releases/latest)

把 [missuo/kumone](https://github.com/missuo/kumone) 的 macOS / iOS SwiftUI 网易云音乐客户端，重做成 Windows 桌面应用。
界面按 macOS 的观感做：无边框窗口 + 红黄绿交通灯、半透明侧栏、圆角封面网格、苹果式缓动、全屏沉浸播放页、桌面歌词。

## 下载

**当前版本 1.1.5**（2026-12-06）

从 [Releases](https://github.com/XiaoMiOpenSource/kumone-win/releases/latest) 下载 `Kumone-1.1.5-setup.exe`（100.8 MB），双击安装即可。

| 项 | 值 |
| --- | --- |
| 文件 | `Kumone-1.1.5-setup.exe` |
| 大小 | 105,693,275 字节（100.80 MB） |
| sha256 | `7e3bee31dc112a3d191c207dc6e8aeb81dc0e19f129f1305b216e186863133fb` |
| 装完占用 | 280.7 MB |
| 系统 | Windows 10 / 11 x64 |

未签名，首次运行会有 SmartScreen 提示，点「更多信息 → 仍要运行」。也可用免安装版：下载后运行 `Kumone.exe`，数据存放在 `%APPDATA%\Kumone`。

### Android 版 1.2.4（2026-12-06）

同一个仓库的 Capacitor 构建，与桌面版共用 `src/` 和全部接口逻辑。从 [Releases](https://github.com/XiaoMiOpenSource/kumone-win/releases/latest) 下载 `Kumone-1.2.4-android.apk`（3.4 MB）。

| 项 | 值 |
| --- | --- |
| 文件 | `Kumone-1.2.4-android.apk` |
| 大小 | 3,592,741 字节（3.43 MB） |
| sha256 | `a6694611bd48fbb58aef92b87f3bca3e8f12008495a929d52b751eefded3ca52` |
| 系统 | Android 7.0+（arm64-v8a / armeabi-v7a） |
| 签名 | `CN=Kumone` 自签名，非应用商店分发 |

安装：`adb install -r Kumone-1.2.4-android.apk`，或拷到手机点安装。名爵 MG4 车机必须带安装来源：`adb install -r -i com.zone.hmi.appstore Kumone-1.2.4-android.apk`，细节见 [docs/mg4.md](docs/mg4.md)。

自适应规则：手机竖屏 → 底部 tab + 迷你播放条；手机横屏 / 车机 / 平板 → 左侧栏 + 完整播放条；电视 → 遥控器焦点环 + 媒体键接管。构建、签名与调试见 [docs/android.md](docs/android.md)。

## 截图

| 深色 · 歌单 | 浅色 · 歌单详情 |
| --- | --- |
| ![深色主题](docs/dark.png) | ![浅色主题](docs/light.png) |

## 功能

- 首页：下午好问候、每日推荐 / 私人 FM / 继续聆听三张卡、为你推荐、排行榜、新碟上架、热门歌手、热门歌单
- 发现：18 个分类歌单，瀑布网格 + 加载更多
- 搜索：单曲 / 专辑 / 歌手 / 歌单四个 tab，300ms 防抖，热搜词
- 歌单 / 专辑 / 歌手详情：播放全部、随机播放、收藏、复制链接、整单入队
- 我的音乐：我喜欢的音乐、最近播放、自建与收藏歌单
- 播放器：顺序 / 列表循环 / 单曲循环 / 随机，进度拖动、音量、音质切换（标准 → Hi-Res）、队列抽屉、沉浸播放页、桌面歌词窗
- 登录：网易云二维码扫码登录，cookie 持久化在用户数据目录
- 系统：托盘、媒体键 / 媒体会话、窗口最小化到托盘、深浅色跟随系统

## 技术栈

Electron 45 · React 19 · TypeScript · Vite 8 · zustand 5 · framer-motion 15 · lucide-react。
接口层在主进程用 eapi（AES-128-ECB）直连 `interface.music.163.com`，渲染层只通过 `window.kumone.call()` 走 IPC。

## 开发

```bash
npm install
npm run dev      # Vite 5178 + Electron，热更新
```

打包：

```bash
npm run build    # 只构建渲染层
npm run pack     # 免安装目录版 -> release/win-unpacked
npm run dist     # NSIS 安装包 -> release/Kumone-<版本>-setup.exe
```

## 目录

```
electron/main.cjs      主进程：窗口、托盘、IPC 方法表
electron/preload.cjs   暴露 window.kumone
electron/netease.cjs   eapi 加密、cookie、所有接口
src/lib/               api / store / 格式化 / hooks
src/components/        Sidebar Chrome PlayerBar TrackList Immersive QueueDrawer LoginSheet ui
src/pages/             Home Explore Search Playlist Album Artist Library Settings
src/LyricsWindow.tsx   独立透明歌词窗（?mode=lyrics）
scripts/               dev 启动器、图标渲染、CDP 调试、接口自测
```

## 1.0.1 修复

播放内核
- 无可用音源 / 加载失败时立即停掉上一首的音频，不再出现「歌切了但旧歌还在响」；连续坏源会自动跳过（最多 3 次），并弹一次提示。
- 「清空队列」「删除正在播放的歌曲」会真正暂停并接上下一首；队列删空后播放条归零。
- 记住的静音状态不会再把音量压成 0；取消静音时若音量为 0 会恢复到 72%。
- 私人 FM 播完最后一首自动续一批。
- 切音质不再从头播放，保留当前进度；关键字搜索按 tab 请求，四个分类都有数据。
- 播放失败、无音源、关注失败都会以 toast 提示，不再只写控制台。

交互
- 音量滑块拖动实时生效（原来松手才变）；滑块支持方向键并带 aria 属性。
- 歌曲菜单的「下一首播放」真的插到下一首（原来是追加队尾）。
- 未登录点爱心会弹登录框；桌面歌词按钮读取窗口真实状态，关窗后图标同步复位。
- 搜索换词先清空旧结果，不再「旧结果 + 骨架」并存；失败显示错误而不是「没有找到」。
- 关闭窗口收纳到托盘（首次弹气泡提示），托盘菜单可恢复或退出。

数据与主进程
- 歌单曲目数、专辑/歌手字段归一化修正；退出登录清理全部登录 cookie。
- 切换歌单/专辑/歌手时不再短暂显示上一个详情；歌词窗打开/关闭与主窗状态双向同步。
- 主进程标题更新去抖；删除遗留的调试 IPC。

## 1.0.3 修复

- 沉浸播放页左上「收起」与右上「播放队列」按钮点不动：`.immersive-top` 整条是窗口拖动区（`-webkit-app-region: drag`），Electron 会吞掉子元素的点击，已给按钮加 `no-drag`。
- 沉浸页里打开队列看不到抽屉：`.drawer` 的 `z-index: 60` 低于 `.immersive` 的 `90`，已提到 `95`。
- 队列里出现非标准曲目对象（缺 `album` 字段）时整个界面白屏：`PlayerBar` / `QueueDrawer` / `Immersive` / `TrackList` 的 `album.picUrl`、`album.name` 改成可选访问。
- 持久化里的旧 `queue` / `current` 不再被合并回内存（只保留音量、静音、循环模式、音质四项设置）。
- 新增错误边界：单个页面或播放器渲染异常时显示可重试的提示卡，而不是整窗空白。

## 1.0.4 修复

- 深色模式下音质下拉白底白字：原生 `<select>` 的弹出列表不继承深色设置，改成自绘按钮 + `PopMenu`，选中项带 ✓ 标记。
- 本地数据位置可改：设置 → 本地数据 → 「更改位置」，选择目录后自动创建 `KumoneData` 子目录、把 `cookies.json` 与 `device-id` 复制过去，重启后生效（登录态一并带走）。支持「恢复默认」，并在提示条里提供「立即重启」。
- 数据位置选择框不再挂在 frameless 主窗上（部分环境下窗口关闭后 Promise 不返回，会让按钮永久禁用），并加了 120s 超时与前端兜底解锁；用户点「取消」时不再弹出错误提示。
- 设置页底部内容不再被播放条遮住（页面底部留白 40px → 96px）。

## 1.0.5 修复

- 重启提示条原先挤在设置卡片内部最后一行，红色背景被卡片内边距和圆角切断，看起来「没盖全」。已改成卡片外的独立提示条：完整圆角、细描边、左右留白，按钮不再溢出。
- 鼠标移到歌曲行时，每个单元格各自带 8px 圆角，高亮被切成一段一段的色块。改成整行首尾圆角、中间直边，hover 时是一条完整的柔和高亮条；同时禁用表格文字选中，避免拖动时出现蓝色选区。
- 行内序号与播放按钮的切换改用占位隐藏 + 绝对定位，鼠标进出时行宽不再跳动。

## 1.0.6 修复

- 设置页在最大化 / 超宽屏下贴着内容区左边：页面只限了 `max-width: 760px` 没有居中。现在所有页面统一居中——普通页 `max-width: 1440px`、设置页 `.narrow`（880px）、歌单/专辑/歌手 `.wide`（1680px），全部 `margin: 0 auto`；主页内容区也从 6 列放宽到 8 列。
- 切页后内容不回到顶部（旧的 `scroll-behavior: smooth` 会被路由动画打断）：改为切换时直接置 `scrollTop = 0` 并加一帧、320ms 两次兜底。
- 首页海报墙大小不一、右侧显示不全：原来的 `.row` 是横向滚动条 + 卡片固定 158px，超宽就裁掉。改成与「发现」页一致的自动填充网格（`repeat(auto-fill, minmax(148px, 1fr))`），卡片宽度跟随列宽；标题固定两行高度，同一面墙里卡片尺寸完全一致。
- 「热门歌手」一次拉 100 个：主进程 `topArtists` 现在按请求的 limit 截断，首页只展示 12 位。

## 1.0.7 修复

- 随机播放不再是「每切一首独立掷一次骰子」：改成 Fisher–Yates 洗牌出的一轮顺序（shuffle without replacement），一轮内每首歌只出现一次，一轮播完重新洗牌，且新一轮首曲不会紧接着重复上一轮末曲。「上一首」按洗牌顺序回退，手动点某一首会从该曲在洗牌序列中的位置继续。
- 分辨率自适应（1K / 2K / 2.5K / 4K）：页面宽度、卡片列宽、侧栏与播放条尺寸全部改成流式 `clamp()`，不再依赖固定像素。实测 1280 宽 6 列 / 1920 宽 8 列 / 2560 宽 11 列 / 3840 宽 12 列，卡片 148–196px，标题 30→38px，页面始终居中且无横向裁切。

## 1.0.8 液态玻璃

- 材质系统整体换成 macOS 26 的 Liquid Glass 语言：顶栏、侧栏、播放条、队列抽屉、右键菜单、登录弹层、设置卡片统一使用 `backdrop-filter: blur(34–46px) saturate(190–200%) brightness(1.06)`，配合顶部 1px 高光、底部暗边与 18–26px 大圆角。
- 播放条改成浮动胶囊：左右与底部各留 12px、圆角 22px、双层投影，像 macOS 26 里浮在窗口上的控制条。
- 卡片封面加玻璃包边，鼠标移上去有一道光带自左向右扫过；按钮、搜索框、chip、开关全部改成玻璃胶囊。
- 背景加了环境光斑（红 / 紫 / 青三组径向渐变，随深浅色主题变化），玻璃后面终于有东西可折射，不再是一片纯黑。
- 圆角体系上调：`6/10/14/20` → `8/12/18/26`。
- 软件渲染下滚动实测 57fps（1240×800，连续滚动 90 次）；系统开启「减少透明度」时自动降级成实心背景，保证可读性。
- 修复了一个只在打包版出现的致命视觉问题：Vite 8 的 CSS 压缩（lightningcss）会把 `backdrop-filter` 合并成 `-webkit-backdrop-filter`，而 Electron 45 的 Chromium 已不再识别该别名，导致**开发环境有模糊、安装包完全没有模糊**。现在源码只写标准属性、并显式使用 postcss 转换，打包后的模糊与开发版一致。
- 设置里新增「视觉效果 → 硬件加速（液态玻璃模糊）」开关：默认开启（走 GPU，模糊最接近 macOS 26）；GPU 崩溃时自动写回设置并降级为软件渲染的磨砂玻璃，下次启动不再闪退。

## 1.0.9 手感修复

- **顶栏与沉浸页按钮失灵**：真的根因是 `-webkit-app-region: drag` —— 整条顶栏都是窗口拖动区时，Electron 会吞掉区域内所有鼠标点击，子元素上的 `no-drag` 在这版 Chromium 里也不生效。改为「父容器 `no-drag`，只有标题与空白条 `drag`」：顶栏的交通灯、前进后退、搜索框、头像，以及沉浸页的收起与队列按钮现在都能点，窗口照样能按住标题/空白处拖动。
- **滚动顿挫与 GPU 开销**：移除背景上那层覆盖整屏的 `filter: blur(44px)`（每帧重算，是滚动掉帧的最大来源），毛玻璃半径从 34–46px 收到 22–28px，并在滚动期间临时关闭顶栏/侧栏/播放条/抽屉的 `backdrop-filter`（停止滚动 160ms 后恢复）。实测连续滚动 3 秒：529 帧、平均 5.7ms、P99 11.1ms、长帧（>20ms）0 个。
- 卡片容器加 `contain: layout paint`，滚动时重排范围收敛到卡片自身。
- 硬件加速开关沿用 1.0.8：GPU 可用时实时模糊，不可用或崩溃后自动退化为磨砂玻璃。

## 1.1.1 修复

- 灰色（无版权）歌曲解锁后补齐**封面与歌词**：音源命中后会以同一套匹配规则（歌名 + 首位艺人 + 版本标记 + 时长 ±5s）再向酷狗 / QQ 音乐 / 酷我索取元数据，酷狗优先（`lyric` 与 `cover` 一起返回，约 0.4s）。
- 播放条显示「解锁 · 酷我音乐 / QQ 音乐 / 酷狗音乐」来源徽章，封面缺失时自动换成来源方封面。
- 歌词回退链路：网易返回空或「暂无歌词 / 纯音乐」时，自动改用解锁源歌词，沉浸页与桌面歌词窗同时生效。
- 第三方匹配为独立模块 `electron/unblock-meta.cjs`，音源解析（`electron/unblock.cjs`）保持单次往返，不拖慢起播。

## 1.1.2 修复

- 灰色歌曲的封面/歌词改为**按音源返回的精确 id** 获取：酷我 `rid`、酷狗 `hash`、QQ `songmid`，不再依赖歌名二次匹配，QQ / 酷狗解锁的歌与酷我一样带封面和歌词。
- 元数据匹配放宽为「同名 + 首位艺人 + 时长差 ≤30s」（音源匹配仍保持 ±5s 严格判定），翻唱、Live、重制版本不再因为时长差几秒被判失败。
- 歌词命中后写入播放器状态，沉浸页与桌面歌词窗共用，切换歌曲自动失效。

## 1.1.3 修复

- **顶栏拖不动**：本版本 Chromium 里 `-webkit-app-region` 的子元素覆盖不生效（父 drag 会连子元素的点击一起吞掉，父 no-drag 又让子 drag 失效）。改为 JS 自定义拖动：主进程 `win:drag-start` / `win:drag-end` + 每 16ms 读取 `screen.getCursorScreenPoint()` 调 `win.setPosition`；顶栏、侧栏、沉浸页顶栏共用 `src/lib/drag.ts` 的 `startWindowDrag`，按钮 / 输入框 / 滑块的按下不会被当成拖动，双击顶栏空白区仍是最大化。
- **搜索框不能粘贴 / 复制**：无框窗口下 Chromium 的原生剪贴板命令不触发。焦点进入输入框时 renderer 通过 `clip:arm` 通知主进程，主进程用 `before-input-event` 拦截 Ctrl/Cmd + V / C / X 并回发 `clip:action`，renderer 用主进程 `clipboard` 读写再加 `execCommand('insertText' / 'delete')` 完成粘贴、复制、剪切。
- 重建了 `src/styles.css`（从 1.1.2 构建产物反格式化恢复），只保留标准 `backdrop-filter`，由构建自动补 `-webkit-` 前缀，避免打包版模糊再次消失；输入框补回 `user-select: text`。

## 1.1.4 图标重设计

- 换成**扁平化字母图标**：红色底 + 白色几何 `K`，去掉立体玻璃高光、浮雕、反光。底图由即梦（Seedream 5.5，2K）生成，再由本地脚本套上 macOS squircle 版型。
- 版型参数：1024 画布、内容区 824（inset 62）、圆角 `0.2237 × 边长` 的超椭圆近似，底部 1px 内边线与极轻投影，符号按视觉重心做光学校正而不是几何居中。
- 托盘图标改用 `build/icon-32.png`（不再让 Windows 把 1024 图硬缩到 16px），窗口图标、任务栏、安装包统一同一套纹样。
- 相关脚本：`scripts/icon-from-image.cjs`（Electron 离屏渲染）+ `scripts/icon-frame.html`（squircle 合成，`ICON_SRC` / `ICON_ZOOM` / `ICON_FLAT` / `ICON_DX` / `ICON_DY` 可调）。

## 1.1.5 体积优化

装完体积从 408 MB 降到 281 MB，安装包从 122 MB 降到 101 MB。四处改动：

| 项目 | 之前 | 现在 | 做法 |
| --- | --- | --- | --- |
| `resources/app.asar` | 49.9 MB | 1.28 MB | 渲染层依赖全部移到 `devDependencies`（React / framer-motion / zustand / qrcode 已被 Vite 打进 `dist`），运行时不再打包 `node_modules` |
| `locales/` | 55 个 · 48.8 MB | 2 个 · 1.1 MB | `build.electronLanguages: ["zh-CN", "en-US"]` |
| Chromium 可选组件 | 30.7 MB | 0 | `scripts/after-pack.cjs` 删掉 `dxcompiler.dll`（WebGPU 着色器编译器）、`vk_swiftshader*.dll` / `vulkan-1.dll`（Dawn 的 Vulkan 后端） |
| NSIS 压缩 | normal | maximum | `build.compression: "maximum"`（LZMA） |

**实测**：安装包 `Kumone-1.1.5-setup.exe` 100.80 MB（-17.4%），`win-unpacked` 280.7 MB（-31.2%）；删组件后 GPU 路径仍是 `ANGLE (NVIDIA RTX 3080, Direct3D11)`，软件合成路径（`--disable-gpu`）与播放均正常。

**剩下的 281 MB 基本是 Electron 运行时本身**：`Kumone.exe` 单文件 239 MB（Chromium + Node + V8 快照）、`resources.pak` 12.8 MB、`icudtl.dat` 10.3 MB，这几项不能再砍。要继续下探只能换运行时（Tauri 约 10 MB 量级，但要重写整个壳层）。

## 1.2.4 车机兼容

对着 [mg4-dashboard 的文档](https://github.com/kicer/mg4-dashboard/tree/master/docs)逐条核对后修的三处：

- **flex `gap` 在车机上整条失效**：车机 WebView 是 Chrome 83，flex 容器的 `gap` 要到 84 才有。50 多个容器（顶栏、侧栏、播放条、设置行、菜单项）在车上会贴在一起。做法是把 `gap` 归零、改用 `* + *` 的 `margin`，只在 `data-layout="rail"`（车机/平板/横屏）下生效，桌面与手机「标签栏」布局不受影响。
- **`prompt` / `confirm` 换成自绘对话框**：车机上原生弹框可能不弹或卡住渲染线程（`docs/HTML设计指南.md` 的硬性规则）。新建歌单、删除歌单改用 `.prompt-sheet`，输入框自动聚焦、回车提交、Esc 取消；对话框固定在上半屏，软键盘弹起时也不会被盖住（截图见 `shots/android-125-dialog.png`）。
- **车机 GPU 弱，关掉装饰性动画**：卡片扫光、`.card` 过渡、播放中 EQ 在 Android 上关闭。依据是 ov.dash 的实测——去掉持续 CSS 动画后，页面额外开销从 339 次/秒降到接近 0。

顺带把车机宽屏的观感调回来：搜索框固定 260px（原来是手机端的 `flex:1`，在 1708px 画布上会拉到 420），播放条改用 `--player-h` 变量（原来写死 64px，46px 的按钮 + 进度行会被挤到边框外）。

构建：versionCode 10204 / versionName 1.2.4。
## 1.2.3 车机可用性

产品核查后补的三处「上车就能用」缺口：

- **上车续播**：队列、当前曲目与播放进度现在会保存（写入去抖 1.2 s），冷启动恢复但不自动出声；首页顶部出现「继续播放」条，一次点击从上次的位置接着放（实测从 26 s 续上，不是从头）。
- **触控目标**：`.icon-btn` 30→46、`.btn` 32→46、侧栏项 32→48、播放键 36→46（≥1500 px 时 48/50/54），并给播放键加 `min-width/min-height` —— 弹性容器会把 `width` 压回 34，只有 `min-*` 挡得住。判定按 `data-platform="android"`，不用 `pointer: coarse`（电视上报的是精确指针）。
- **音频焦点**：`MainActivity` 接管 `AUDIOFOCUS_LOSS/TRANSIENT/CAN_DUCK`，导航播报或来电时暂停或降到 25%，结束后续播；只有「因别人抢焦点才暂停」的情况才自动恢复。

构建：versionCode 10203 / versionName 1.2.3。
## 1.2.2 车机

面向名爵 MG4（德赛西威 8155 / Android 11 AAOS / WebView 83）的兼容构建。

- **按 Chrome 83 构建**：`vite.config.android.mts` 改用 Lightning CSS 并把 target 定为 `chrome83`，产物里 `inset:` 已展开成 `top/right/bottom/left`（Chrome 87 才有该简写）。
- **aspect-ratio 兜底**：WebView 83 没有 `aspect-ratio`，卡片封面会塌成 0 高；`src/styles.css` 末尾用 `@supports not (aspect-ratio: 1 / 1)` 切成 `padding-bottom: 100%` + 绝对定位兜底。
- **15.6" 2.5K 字号**：车机视距约 70 cm，`min-width: 1500px` 下把页面标题、卡片标题、列表行、侧栏项整体放大一档。
- **安装必须带来源**：`adb install -r -i com.zone.hmi.appstore Kumone-1.2.4-android.apk`，少了 `-i` 车机 launcher 不显示图标。
- 车机适配说明、已知限制与环境细节见 [docs/mg4.md](docs/mg4.md)。

## 1.2.1 安卓

- **插上 U 盘就自动用**：每次启动先问系统有没有挂载好的可移动卷（`getExternalFilesDirs` 的第二项及以后），有就直接把数据目录绑到那块盘的 `Android/data/moe.kumone.app/files/KumoneData`，不弹任何权限框；首次安装时插着盘也能直接生效。
- **也能手动指定**：设置 →「数据存储位置」→「选择 U 盘」，用系统存储访问框架挑一个目录（支持 SD 卡与任意文件夹），登录态当场复制过去，之后每次写入（cookie 刷新、设备号）都会在 240ms 内同步；手动选择优先级高于自动检测。
- **拔盘不丢登录**：外置卷不可用时自动回落到应用私有存储，插回来再同步；点「恢复默认」会关掉自动绑定，不会下次启动又自己跑回 U 盘。
- **SAF 选择器回调修复**：Capacitor 的 `@ActivityCallback` 在这台电视上一次都没回调（选择器关了、回调沉默），改成 `MainActivity` 自己注册 `ActivityResultLauncher(OpenDocumentTree)`，结果直接交给插件。
- **性能**：歌曲地址缓存 10 分钟（同一首歌第二次起 0ms 返回）、相同接口调用合并成一次（in-flight 去重）、列表封面 `loading="lazy"`、CapacitorHttp 加 8s 连接 / 15s 读取超时，弱网和拔盘时不再无限等待。
- **交互修复**：双击缩放防护不再吞掉按钮连点；媒体键 `stop` 改为「暂停 + 回到开头」而不是清空队列，`play` / `pause` 分别精确映射；Android 上隐藏「桌面歌词」开关与硬件加速分组。
- **构建**：versionCode 10201 / versionName 1.2.1。

## 1.2.0 安卓版

第一个 Android 版本，Capacitor 7 + WebView，与桌面版共用 `src/`、`electron/netease.cjs`、`electron/unblock*.cjs`。

- **一套代码两端跑**：`vite.config.android.mts` 把 `crypto` / `fs` / `path` 换成浏览器 shim（crypto-js 实现 md5 与 AES-128-ECB），`main.tsx` 在 Capacitor 环境下注入 `window.kumone` 桥接，业务层零改动。
- **Cookie 能带上了**：浏览器禁止页面设置 `Cookie` 头，`CapacitorCookies` 也不生效，改为把发往 `music.163.com` 的请求接管到 `CapacitorHttp`，由原生层带 cookie，登录态、日推、歌单、播放全部打通。
- **明文音源**：网易返回的音频地址是 `http://`，WebView 会拦截，`AndroidManifest.xml` 开 `android:usesCleartextTraffic="true"` 后正常播放。
- **四类设备自适应**：手机竖屏 → 底部 tab + 迷你播放条；横屏 / 车机 → 侧栏 + 64px 播放条；平板 → 侧栏 236px；电视 → 遥控器焦点环（`tr` 可聚焦，Enter 播放）。
- **媒体键接管**：原生 `MediaSession` + 音频焦点，遥控器与方向盘的播放/暂停/上下一首直接驱动 WebView 里的播放器。
- **后台播放**：切到桌面后 `visibilityState: hidden`，6 秒内进度从 3s 走到 9s，不断流。
- **构建产物**：`release/Kumone-1.2.0-android.apk`，3.41 MB，`CN=Kumone` 自签名（`android/app/kumone-release.jks`）。

## 已知限制

- 部分曲目（VIP / 独家）在未登录或账号无版权时无音源，播放器会提示并跳过。
- 播放地址优先走 `/song/enhance/player/url/v1`；该接口在部分网络下会返回 `-460 网络环境存在风险`，此时自动回落到旧的 `/song/enhance/player/url`（按码率请求），十分钟内不再重试 v1。
- 歌词优先取 `music.163.com/api/song/lyric` 的纯 LRC，eapi `v1` 仅作兜底（部分曲目会返回富文本 JSON）。
- 没有做桌面歌词的置顶点击穿透开关，需要在设置里手动开关桌面歌词窗。

## 说明

本仓库只是对开源项目 [missuo/kumone](https://github.com/missuo/kumone) 的 Windows 移植实现，接口与曲库均来自网易云音乐公开接口，仅供学习与个人使用。
