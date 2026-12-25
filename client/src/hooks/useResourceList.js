import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/http.js';

/**
 * Загрузка списка с сервера с поиском, сортировкой и фильтрами.
 * Поиск выполняется с задержкой (debounce через setTimeout), чтобы не слать запрос на каждый символ.
 */
export function useResourceList(path, { initialSort = '', initialOrder = 'asc', filters = {}, debounceMs = 350, enabled = true } = {}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(initialSort);
  const [order, setOrder] = useState(initialOrder);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [debouncedQ, setDebouncedQ] = useState('');
  const abortRef = useRef(null);
  const filtersKey = JSON.stringify(filters);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), debounceMs);
    return () => clearTimeout(t);
  }, [q, debounceMs]);

  const reload = useCallback(async () => {
    if (!enabled) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const result = await api.get(path, { q: debouncedQ, sort, order, ...JSON.parse(filtersKey) }, { signal: controller.signal });
      setData(result);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err);
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [path, debouncedQ, sort, order, filtersKey, enabled]);

  useEffect(() => {
    reload();
    return () => abortRef.current?.abort();
  }, [reload]);

  return { ...data, items: data.items || [], q, setQ, sort, setSort, order, setOrder, loading, error, reload, setData };
}
