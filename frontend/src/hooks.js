import { useCallback, useEffect, useState } from 'react';

/* Run an async function, track loading / error, and expose reload().
   Usage: const { data, error, loading, reload } = useFetch(() => api('/complaints'), []); */
export function useFetch(fn, deps) {
  const [s, setS] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setS(prev => ({ ...prev, loading: prev.data === null, error: null }));
    fn().then(
      data => !cancelled && setS({ data, error: null, loading: false }),
      e => !cancelled && setS({ data: null, error: e.message, loading: false })
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  return { ...s, reload };
}
