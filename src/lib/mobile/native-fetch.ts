/**
 * Route music.163.com requests through CapacitorHttp instead of the patched fetch.
 *
 * Why: the browser forbids the `Cookie` header, and Capacitor's fetch patch drops it
 * as well, so an unauthenticated request reaches the eapi endpoint and comes back
 * `{ code: 200, account: null }`. Calling the plugin directly keeps every header,
 * which is the only way to send the stored session.
 */
const MUSIC_HOST = /^https:\/\/(?:[\w-]+\.)?music\.163\.com\//i;

type CapHttpResponse = { status: number; data: unknown; headers?: Record<string, string> };
type CapHttp = {
  request: (o: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    data?: unknown;
    responseType?: string;
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<CapHttpResponse>;
};

type Scope = Window & {
  Capacitor?: { Plugins?: { CapacitorHttp?: CapHttp } };
  __kumoneNativeFetch?: boolean;
};

function readBody(body: BodyInit | null | undefined): string | undefined {
  if (body == null) return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  if (ArrayBuffer.isView(body)) return new TextDecoder().decode(body as ArrayBufferView as unknown as ArrayBuffer);
  return String(body);
}

export function installNativeFetch(): void {
  const scope = window as Scope;
  const http = scope.Capacitor?.Plugins?.CapacitorHttp;
  if (!http || scope.__kumoneNativeFetch) return;
  scope.__kumoneNativeFetch = true;

  const original = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!MUSIC_HOST.test(url)) return original(input as RequestInfo, init);

    const isRequest = typeof input === 'object' && input instanceof Request;
    const method = (init?.method || (isRequest ? input.method : 'GET')).toUpperCase();

    const merged = new Headers(isRequest ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers as HeadersInit).forEach((value, key) => merged.set(key, value));
    const headers: Record<string, string> = {};
    merged.forEach((value, key) => {
      headers[key] = value;
    });

    const data = readBody(init?.body ?? null);

    const res = await http.request({
      url,
      method,
      headers,
      data,
      responseType: 'text',
      // Without these a dead cell / unplugged stick leaves a request hanging for
      // a minute and the page never leaves its skeleton state.
      connectTimeout: 8000,
      readTimeout: 15000,
    });
    const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');

    const out = new Headers();
    Object.entries(res.headers || {}).forEach(([key, value]) => {
      if (key.toLowerCase() === 'content-length') return;
      try {
        out.set(key, String(value));
      } catch {
        /* forbidden header name, ignore */
      }
    });

    return new Response(text, { status: res.status, headers: out });
  };
}
