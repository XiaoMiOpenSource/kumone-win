import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import { RefreshCw, Check, X } from 'lucide-react';
import { api } from '../lib/api';
import { useLibrary } from '../lib/store';

type Phase = 'loading' | 'waiting' | 'scanned' | 'expired' | 'success' | 'error';

export function LoginSheet() {
  const open = useLibrary((s) => s.loginOpen);
  const setOpen = useLibrary((s) => s.setLoginOpen);
  const refreshAccount = useLibrary((s) => s.refreshAccount);

  const [img, setImg] = React.useState('');
  const [phase, setPhase] = React.useState<Phase>('loading');
  const [msg, setMsg] = React.useState('');
  const [nonce, setNonce] = React.useState(0);
  const keyRef = React.useRef('');

  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let fails = 0;
    setPhase('loading');
    setMsg('');

    const begin = async () => {
      try {
        const { key, url } = await api.qrKey();
        if (!alive) return;
        keyRef.current = key;
        const dataUrl = await QRCode.toDataURL(url, {
          margin: 0,
          width: 420,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' },
        });
        if (!alive) return;
        setImg(dataUrl);
        setPhase('waiting');
        poll();
      } catch (e: any) {
        if (!alive) return;
        setPhase('error');
        setMsg(e?.message || '二维码获取失败');
      }
    };

    const poll = async () => {
      if (!alive) return;
      try {
        const res = await api.qrCheck(keyRef.current);
        if (!alive) return;
        if (res.loggedIn) {
          setPhase('success');
          setMsg('登录成功');
          await refreshAccount();
          setTimeout(() => alive && setOpen(false), 700);
          return;
        }
        fails = 0;
        if (res.code === 800) {
          setPhase('expired');
          return;
        }
        if (res.code === 802) {
          setPhase('scanned');
          setMsg('已扫描，请在手机上确认');
        }
      } catch {
        fails += 1;
        if (fails >= 20) {
          if (alive) {
            setPhase('error');
            setMsg('网络不稳定，请重新获取二维码');
          }
          return;
        }
      }
      timer = setTimeout(poll, 2200);
    };

    void begin();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [open, nonce, refreshAccount, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className="sheet"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.22, 0.82, 0.24, 1] }}
          >
            <button
              className="icon-btn"
              style={{ position: 'absolute', top: 14, right: 14 }}
              onClick={() => setOpen(false)}
            >
              <X size={16} />
            </button>
            <h2>登录网易云音乐</h2>
            <p>使用网易云音乐 App 扫描二维码登录，歌单与喜欢将同步到本机。</p>

            <div className="qr-frame">
              {img ? <img src={img} alt="登录二维码" /> : null}
              {phase !== 'waiting' && phase !== 'scanned' && (
                <div className="qr-state">
                  {phase === 'loading' && (
                    <>
                      <span className="spin" />
                      正在生成二维码
                    </>
                  )}
                  {phase === 'success' && (
                    <>
                      <Check size={26} />
                      登录成功
                    </>
                  )}
                  {phase === 'expired' && (
                    <>
                      <span>二维码已失效</span>
                      <button className="btn" onClick={() => setNonce((n) => n + 1)}>
                        <RefreshCw size={13} />
                        刷新
                      </button>
                    </>
                  )}
                  {phase === 'error' && (
                    <>
                      <span>{msg}</span>
                      <button className="btn" onClick={() => setNonce((n) => n + 1)}>
                        <RefreshCw size={13} />
                        重试
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--text-2)', minHeight: 18 }}>
              {phase === 'scanned' ? msg : phase === 'waiting' ? '等待扫码…' : ''}
            </div>
            <div className="qr-hint">扫码后请在手机端点击确认登录</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
