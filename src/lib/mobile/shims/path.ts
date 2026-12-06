/**
 * `path` shim — only `join` is used by the Electron modules, plus `dirname`
 * and `basename` for convenience.
 */

function normalizeSlashes(value: string): string {
  return String(value).replace(/\\/g, '/');
}

function join(...parts: string[]): string {
  const joined = parts
    .filter((part) => part !== undefined && part !== null && part !== '')
    .map(normalizeSlashes)
    .join('/');
  return joined.replace(/\/{2,}/g, '/');
}

function dirname(value: string): string {
  const clean = normalizeSlashes(value).replace(/\/+$/, '');
  const at = clean.lastIndexOf('/');
  if (at <= 0) return at === 0 ? '/' : '.';
  return clean.slice(0, at);
}

function basename(value: string): string {
  const clean = normalizeSlashes(value).replace(/\/+$/, '');
  return clean.slice(clean.lastIndexOf('/') + 1);
}

function extname(value: string): string {
  const base = basename(value);
  const at = base.lastIndexOf('.');
  return at <= 0 ? '' : base.slice(at);
}

export { join, dirname, basename, extname };

export default { join, dirname, basename, extname, sep: '/' };
