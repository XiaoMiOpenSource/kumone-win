import React from 'react';
import { Sun, Moon, Monitor, Info, Volume2, ChevronDown, FolderOpen, RotateCcw } from 'lucide-react';
import { usePlayer, useUi, useLibrary } from '../lib/store';
import { QUALITY_LABEL } from '../lib/api';
import { PopMenu } from '../components/ui';

export function Settings() {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const desktopLyrics = useUi((s) => s.desktopLyrics);
  const setDesktopLyrics = useUi((s) => s.setDesktopLyrics);
  const level = usePlayer((s) => s.level);
  const reloadAtLevel = usePlayer((s) => s.reloadAtLevel);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const notify = useUi((s) => s.notify);
  const profile = useLibrary((s) => s.profile);
  const [info, setInfo] = React.useState<any>(null);
  const [qualityMenu, setQualityMenu] = React.useState<{ x: number; y: number } | null>(null);
  const [dataBusy, setDataBusy] = React.useState(false);
  const [needRestart, setNeedRestart] = React.useState(false);

  const refreshInfo = React.useCallback(() => {
    const bridge = window.kumone?.app;
    if (!bridge) return;
    bridge.info().then(setInfo).catch(() => {});
  }, []);

  React.useEffect(() => {
    refreshInfo();
  }, [refreshInfo]);

  const changeLevel = (lv: string) => {
    if (lv === level) return;
    reloadAtLevel(lv);
    notify(`音质已切换为 ${QUALITY_LABEL[lv]}`);
  };

  const toggleHwAccel = async () => {
    const bridge = window.kumone?.app;
    if (!bridge) return;
    const next = !info?.hwAccel;
    await bridge.setHwAccel(next);
    setNeedRestart(true);
    refreshInfo();
    notify(next ? '已开启硬件加速，重启后出现液态玻璃模糊' : '已关闭硬件加速，重启后为磨砂玻璃');
  };

  const chooseDir = async () => {
    const bridge = window.kumone?.app;
    if (!bridge) return;
    setDataBusy(true);
    /* 系统选择框在部分环境下不返回，兜底解锁按钮避免永久禁用 */
    const guard = window.setTimeout(() => setDataBusy(false), 65000);
    try {
      const res = await bridge.chooseDataDir();
      if (res.canceled) return;
      if (!res.ok) {
        if (res.timeout) notify('选择窗口已超时，数据位置未更改');
        else if (res.error) notify(res.error);
        return;
      }
      setNeedRestart(true);
      refreshInfo();
      notify('数据位置已更新，重启后生效');
    } catch (e: any) {
      notify(e?.message || '无法更改数据位置');
    } finally {
      window.clearTimeout(guard);
      setDataBusy(false);
    }
  };

  const resetDir = async () => {
    const bridge = window.kumone?.app;
    if (!bridge) return;
    try {
      await bridge.resetDataDir();
      setNeedRestart(true);
      refreshInfo();
      notify('已恢复默认数据位置，重启后生效');
    } catch (e: any) {
      notify(e?.message || '无法恢复默认位置');
    }
  };

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <div className="page-title">设置</div>
          <div className="page-sub">外观、播放与账号</div>
        </div>
      </div>

      <div className="side-label" style={{ padding: '0 4px 8px' }}>
        外观
      </div>
      <div className="settings-group">
        <div className="setting-row">
          <div>
            <div className="setting-label">外观模式</div>
            <div className="setting-desc">浅色、深色或跟随系统</div>
          </div>
          <div className="right">
            <div className="tabs" style={{ margin: 0 }}>
              {[
                { k: 'light', label: '浅色', icon: <Sun size={13} /> },
                { k: 'dark', label: '深色', icon: <Moon size={13} /> },
                { k: 'system', label: '跟随系统', icon: <Monitor size={13} /> },
              ].map((t) => (
                <button
                  key={t.k}
                  className={`tab${theme === t.k ? ' active' : ''}`}
                  onClick={() => setTheme(t.k as any)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="side-label" style={{ padding: '0 4px 8px' }}>
        播放
      </div>
      <div className="settings-group">
        <div className="setting-row">
          <div>
            <div className="setting-label">音质</div>
            <div className="setting-desc">无损与 Hi-Res 需要会员权限，无权限时自动降级</div>
          </div>
          <div className="right">
            <button
              className="select select-btn"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setQualityMenu({ x: r.right - 150, y: r.bottom + 6 });
              }}
            >
              {QUALITY_LABEL[level]}
              <ChevronDown size={12} />
            </button>
          </div>
        </div>
        {info?.platform !== 'android' && (
          <div className="setting-row">
            <div>
              <div className="setting-label">桌面歌词</div>
              <div className="setting-desc">置顶显示当前歌词的独立窗口</div>
            </div>
            <div className="right">
              <button
                className={`switch${desktopLyrics ? ' on' : ''}`}
                onClick={() => {
                  void (async () => {
                    const open = await window.kumone?.lyrics.isOpen();
                    if (open) {
                      window.kumone?.lyrics.close();
                      setDesktopLyrics(false);
                    } else {
                      window.kumone?.lyrics.open();
                      setDesktopLyrics(true);
                    }
                  })();
                }}
              />
            </div>
          </div>
        )}
        <div className="setting-row">
          <div>
            <div className="setting-label">音量</div>
            <div className="setting-desc">在播放条右侧可随时调整</div>
          </div>
          <div className="right">
            <Volume2 size={15} style={{ color: 'var(--text-3)' }} />
            <span style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{muted ? 0 : Math.round(volume * 100)}%</span>
          </div>
        </div>
      </div>

      {info?.platform !== 'android' && (
        <>
          <div className="side-label" style={{ padding: '0 4px 8px' }}>
            视觉效果
          </div>
          <div className="settings-group">
            <div className="setting-row">
              <div>
                <div className="setting-label">硬件加速（液态玻璃模糊）</div>
                <div className="setting-desc">
                  {info?.hwAccel
                    ? '已启用：背景实时模糊，观感最接近 macOS 26'
                    : '已关闭：磨砂玻璃，更省电，虚拟机与远程桌面下更稳定'}
                  {info?.gpuCrashed ? ' · 上次启用时 GPU 崩溃，已自动降级' : ''}
                </div>
              </div>
              <div className="right">
                <button
                  className={`switch${info?.hwAccel ? ' on' : ''}`}
                  onClick={() => void toggleHwAccel()}
                />
              </div>
            </div>
          </div>
        </>
      )}

      <div className="side-label" style={{ padding: '0 4px 8px' }}>
        账号
      </div>
      <div className="settings-group">
        <div className="setting-row">
          <div>
            <div className="setting-label">当前账号</div>
            <div className="setting-desc">{profile ? profile.nickname : '未登录'}</div>
          </div>
          <div className="right">
            <button className="btn" onClick={() => useLibrary.getState().setLoginOpen(true)}>
              {profile ? '切换账号' : '扫码登录'}
            </button>
            {profile && (
              <button className="btn ghost" onClick={() => void useLibrary.getState().logout()}>
                退出
              </button>
            )}
          </div>
        </div>
        <div className="setting-row">
          <div style={{ minWidth: 0 }}>
            <div className="setting-label">{info?.platform === 'android' ? '数据存储位置' : '本地数据'}</div>
            <div className="setting-desc path" title={info?.dataDir || ''}>
              {info?.dataDir || '—'}
            </div>
          </div>
          <div className="right">
            <button className="btn ghost" disabled={dataBusy} onClick={() => void chooseDir()}>
              <FolderOpen size={14} />
              {info?.platform === 'android' ? '选择 U 盘' : '更改位置'}
            </button>
            <button className="btn ghost" onClick={() => void window.kumone?.app.openDataDir()}>
              打开
            </button>
          </div>
        </div>
      </div>

      {needRestart && (
        <div className="restart-bar">
          <div>
            <div className="setting-label">
              {info?.platform === 'android' ? '已切换到外置存储' : '设置已保存，重启后生效'}
            </div>
            <div className="setting-desc">
              {info?.platform === 'android'
                ? '登录信息已复制到 U 盘，之后的新数据优先写入那里'
                : '数据位置变更时，登录信息已一并复制到新位置'}
            </div>
          </div>
          <div className="right">
            {info?.platform !== 'android' && (
              <button className="btn primary" onClick={() => void window.kumone?.app.relaunch()}>
                立即重启
              </button>
            )}
            <button className="btn ghost" onClick={() => void resetDir()}>
              <RotateCcw size={14} />
              恢复默认
            </button>
          </div>
        </div>
      )}

      <div className="side-label" style={{ padding: '0 4px 8px' }}>
        关于
      </div>
      <div className="settings-group">
        <div className="setting-row">
          <div>
            <div className="setting-label">
              {info?.platform === 'android' ? 'Kumone for Android' : 'Kumone for Windows'}
            </div>
            <div className="setting-desc">
              {info?.platform === 'android'
                ? '网易云音乐第三方客户端 · 手机 / 平板 / 车机 / 电视'
                : '网易云音乐第三方客户端 · 苹果风格界面'}
            </div>
          </div>
          <div className="right">
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>v{info?.version || '1.0.0'}</span>
          </div>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-label">第三方音乐接口</div>
            <div className="setting-desc">基于 eapi 直连，所有数据来自网易云音乐</div>
          </div>
          <div className="right">
            <button
              className="btn ghost"
              onClick={() => {
                navigator.clipboard?.writeText('https://github.com/missuo/kumone').then(
                  () => notify('已复制源项目链接'),
                  () => notify('复制失败，请手动复制'),
                );
              }}
            >
              <Info size={14} />
              源项目
            </button>
          </div>
        </div>
      </div>

      <div style={{ fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.7, marginTop: 10 }}>
        UI 与交互参考 Apple Music 设计语言；音频与元数据版权归网易云音乐及相应权利人所有，本应用仅用于个人学习与本地播放。
      </div>

      {qualityMenu && (
        <PopMenu
          x={qualityMenu.x}
          y={qualityMenu.y}
          items={Object.entries(QUALITY_LABEL).map(([k, label]) => ({
            label,
            checked: k === level,
            onClick: () => changeLevel(k),
          }))}
          onClose={() => setQualityMenu(null)}
        />
      )}
    </div>
  );
}
