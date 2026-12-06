// The Electron-side modules are plain CommonJS with no type declarations; the
// Android build imports them through Vite aliases, so give TypeScript the shapes
// the bridge actually uses.
declare module '*/electron/netease.cjs' {
  export class Netease {
    constructor(dataDir?: string);
    qrKey(): Promise<{ key: string; [k: string]: unknown }>;
    qrCheck(key: string): Promise<{ code: number; [k: string]: unknown }>;
    account(): Promise<Record<string, unknown> | null>;
    logout(): Promise<unknown>;
    eapi(apiPath: string, payload?: Record<string, unknown>): Promise<any>;
    [key: string]: any;
  }
}

declare module '*/electron/unblock.cjs' {
  export function resolve(track: unknown, options?: { sources?: string[] }): Promise<any>;
  export function get(url: string, options?: unknown): Promise<any>;
  export function post(url: string, body: unknown, options?: unknown): Promise<any>;
}

declare module '*/electron/unblock-meta.cjs' {
  export function meta(track: unknown): Promise<any>;
  export function byRef(track: unknown, ref: unknown): Promise<any>;
}
