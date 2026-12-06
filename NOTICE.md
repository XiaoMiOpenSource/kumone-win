# NOTICE · 来源与致谢

## 上游项目

本项目（**Kumone for Windows**）是以下项目的非官方 Windows 重写：

- **项目**：missuo/kumone
- **地址**：https://github.com/missuo/kumone/tree/main
- **平台**：macOS 15+ / iOS，SwiftUI 编写
- **许可**：LGPL-3.0-only
- **上游许可全文**：见本仓库 [LICENSE](LICENSE)（同一份 LGPL-3.0-only 文本）

本项目的界面布局、交互范式（无边框窗口、沉浸播放页、桌面歌词、灰歌解锁入口）与接口调用方式参考自上游；具体实现为 Electron 45 + React 19 + TypeScript 的独立重写，**不包含上游 Swift 源码或其编译产物**。

## 沿用的设计与协议

- **eapi 协议**：上游 `MusicClient.swift` 中的 eapi 请求头字段组合（`osver` / `appver` / `versioncode` / `requestId` / `__csrf`、`e_r: false`）与 `/song/enhance/player/url` 的音质档位语义。
- **灰色歌曲解锁策略**：上游 `AudioSourceProvider.swift` 与 `UnblockService.swift` 定义的四条匹配规则——时长 ±5 秒、歌名归一化相等、版本标记集合（live / remix / 伴奏 / dj / cover / 翻唱 / instrumental / karaoke）一致、艺人切分后包含首位艺人。
- **播放失败重试思路**：上游 issue #210 记录的「首次取流失败多为连接池失效，稍后重试即可」。

对应实现位于 `electron/netease.cjs`、`electron/unblock.cjs`、`electron/unblock-meta.cjs`，均为 JavaScript 重新编写。

## 第三方数据来源

灰色（无版权）歌曲解锁时，会向以下公开搜索接口请求音源与元数据，仅用于播放与展示，不做存储与再分发：

- 网易云音乐 eapi（`interface.music.163.com`）—— 主数据源
- 酷我音乐（`search.kuwo.cn` / `antiserver.kuwo.cn` / `m.kuwo.cn`）
- 酷狗音乐（`mobilecdn.kugou.com` / `trackercdn.kugou.com` / `songsearch.kugou.com` / `lyrics.kugou.com`）
- QQ 音乐（`c.y.qq.com` / `u.y.qq.com` / `y.gtimg.cn`）
- GD Studio 音乐 API（`music-api.gdstudio.xyz`，pyncmd 音源，当前服务端长期 503）

## 素材

- 应用图标：底图由即梦（Seedream 5.5）生成，再经 `scripts/icon-from-image.cjs` + `scripts/icon-frame.html` 合成为 macOS squircle 版型。
- 界面字体、图标库：系统字体 + [lucide-react](https://lucide.dev)（ISC）。

## 免责

本项目仅供学习与技术研究，不提供任何音乐内容，播放内容均来自上述第三方接口。与网易云音乐及其关联公司无任何关系，未获其授权或背书。
