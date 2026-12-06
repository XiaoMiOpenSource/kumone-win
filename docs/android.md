# Kumone for Android

Kumone 的 Android 版本，和 Windows 版共用同一份 `src/`，通过 Capacitor + WebView 运行，界面沿用 macOS 26 的液体玻璃风格。

## 安装

```
adb install -r Kumone-1.2.0-android.apk
```

或者把 APK 拷到手机里直接点安装（需要允许「安装未知来源应用」）。

- 最低系统：Android 7.0（API 24）
- 目标系统：Android 15（API 35）
- 架构：`arm64-v8a` + `armeabi-v7a`（WebView 负责渲染，CPU 架构只影响原生壳）
- 签名：`CN=Kumone`，SHA-256 指纹见 `android/app/kumone-release.jks`

## 界面自适应

| 场景 | 判定 | 布局 |
| --- | --- | --- |
| 手机竖屏 | `height >= width` 且宽度 < 820px | 底部 4 + 1 tab 栏、迷你播放条、隐藏侧栏歌单 |
| 手机横屏 / 车机 | `height < width` | 左侧栏 + 完整播放条，播放条高度 64px |
| 平板 | 任意方向，宽度 ≥ 900px | 左侧栏 236px + 网格 4~6 列 |
| 电视（遥控器） | 同上 | 侧栏 + D-pad 焦点环 + 媒体键接管 |

尺寸变化（旋转、分屏、投屏）通过 `resize` / `orientationchange` / `visualViewport` 三个事件实时重算，`data-layout` 与 `data-size` 写在 `<html>` 上，CSS 只依赖这两个属性。

## 与桌面版一致的部分

- 网易云 eapi 协议（AES-128-ECB + 设备指纹），免登录浏览，扫码登录后解锁歌单与日推
- 灰色歌曲解锁：pyncmd → 酷我 → QQ → 酷狗，匹配规则为「时长 ±5s + 标题归一化相等 + 版本标记一致 + 首位艺人命中」
- 解锁曲目的封面与歌词回填（酷狗 → QQ → 酷我）
- 随机播放为 Fisher–Yates 洗牌，一轮内不重复
- 桌面歌词、沉浸页、队列抽屉、歌单管理

## 平台差异

- **剪贴板**：走浏览器 `navigator.clipboard`，不再需要桌面版的 IPC 接管
- **窗口控制**：无（没有红绿灯），`win.*` 全部 no-op
- **数据目录**：固定在应用私有存储（`localStorage` 前缀 `kumone.fs:`），不提供「更改位置」
- **桌面歌词窗**：移动端不提供独立歌词窗，歌词在沉浸页内滚动
- **后台播放**：WebView 的 `<audio>` 在切到后台后继续播放，原生侧用 `MediaSession` + 音频焦点接管遥控器/方向盘的媒体键
- **屏幕常亮**：应用在前台时 `FLAG_KEEP_SCREEN_ON`，车机与电视场景不会息屏

## 构建

```bash
# 1. 构建 Web 资源
npx vite build --config vite.config.android.mts

# 2. 同步到原生工程
npx cap copy android

# 3. 出包
cd android
./gradlew assembleDebug     # 调试包：app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # 签名包：app/build/outputs/apk/release/app-release.apk
```

环境要求：

- JDK 21
- Android SDK：`platforms;android-35`、`build-tools;35.0.0`
- `android/local.properties` 里写 `sdk.dir=...`
- 本机 `NODE_ENV=production` 时，npm 命令前必须 `Remove-Item Env:NODE_ENV`，否则 `--save-dev` 会删掉全部 devDependencies

## 调试

```bash
# 无线调试
adb connect 192.168.68.83:5555

# WebView 远程调试
adb forward tcp:9333 localabstract:webview_devtools_remote_$(adb shell pidof moe.kumone.app)
CDP_PORT=9333 node scripts/cdp.mjs "window.innerWidth"

# 把桌面端的登录态推到设备（免扫码）
node scripts/push-login.mjs
```

## 已知限制

- 解锁音源依赖第三方公开接口，接口下线或改版时该首歌会退回「无可用音源」提示
- pyncmd 公共实例当前返回 503，实际生效的是酷我 / QQ / 酷狗三源
- 没有做前台服务通知，通知栏不显示播放控制（媒体键已可用）
- 平板/车机的横屏布局以 960×540 CSS 视口为基准验证，超宽屏（>1440 CSS）未在真机验证
