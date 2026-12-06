import React from 'react';

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], opts: { keepPrevious?: boolean } = {}) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);
  const fnRef = React.useRef(fn);
  fnRef.current = fn;
  const keepRef = React.useRef(opts.keepPrevious);
  keepRef.current = opts.keepPrevious;

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    if (!keepRef.current) setData(null);
    fnRef
      .current()
      .then((v) => {
        if (alive) {
          setData(v);
          setLoading(false);
        }
      })
      .catch((e: any) => {
        if (alive) {
          setError(e?.message || '加载失败');
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, loading, error, reload: () => setTick((t) => t + 1), setData };
}

export function useDebounced<T>(value: T, delay = 260): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
