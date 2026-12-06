export {};

declare global {
  interface Window {
    kumone: {
      call: (method: string, ...args: unknown[]) => Promise<{ ok: boolean; data?: any; error?: string; code?: number }>;
      win: {
        minimize: () => Promise<void>;
        maximize: () => Promise<boolean>;
        close: () => Promise<void>;
        focus: () => Promise<boolean>;
        isMaximized: () => Promise<boolean>;
        dragStart: () => void;
        dragEnd: () => void;
        onMaximize: (fn: (value: boolean) => void) => () => void;
      };
      clipboard: {
        read: () => Promise<string>;
        write: (text: string) => Promise<boolean>;
        arm: (on: boolean) => void;
        onAction: (fn: (action: 'paste' | 'copy' | 'cut') => void) => () => void;
      };
      lyrics: {
        open: () => Promise<boolean>;
        close: () => Promise<boolean>;
        isOpen: () => Promise<boolean>;
        update: (payload: unknown) => Promise<boolean>;
        onData: (fn: (payload: any) => void) => () => void;
        onClosed: (fn: () => void) => () => void;
        onOpened: (fn: () => void) => () => void;
      };
      player: {
        sync: (payload: unknown) => Promise<boolean>;
        onCommand: (fn: (cmd: string) => void) => () => void;
        onState: (fn: (payload: any) => void) => () => void;
      };
      shell: { openExternal: (url: string) => Promise<void> };
      app: {
        info: () => Promise<{ version: string; platform: string; isDev: boolean; dataDir: string; dataDirCustom: boolean; hwAccel: boolean; gpuCrashed: boolean }>;
  setHwAccel: (on: boolean) => Promise<{ ok: boolean }>;
        setNativeTheme: (mode: string) => Promise<void>;
        chooseDataDir: () => Promise<{ ok: boolean; path?: string; error?: string; timeout?: boolean; canceled?: boolean }>;
        resetDataDir: () => Promise<{ ok: boolean; path: string }>;
        openDataDir: () => Promise<string>;
        relaunch: () => Promise<void>;
      };
    };
  }
}

