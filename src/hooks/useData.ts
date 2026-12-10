import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseDataResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Recarrega (estável entre renders). */
  refetch: () => void;
}

/**
 * Carregamento declarativo com estados loading/erro e proteção contra
 * setState pós-unmount. O loader mais recente é sempre o usado (ref interno).
 *
 * @param refreshMs Intervalo opcional de revalidação automática (fallback
 *   para dados mudados por fora — ex.: scripts shell). O listener de eventos
 *   Tauri continua sendo o caminho primário; o polling cobre o caso em que o
 *   evento não chega (webview oculto/suspenso ou bug do pipeline emit→listen).
 */
export function useData<T>(loader: () => Promise<T>, refreshMs?: number): UseDataResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((result) => {
        if (alive) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (alive) {
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  // revalidação periódica opcional
  useEffect(() => {
    if (!refreshMs || refreshMs <= 0) return;
    const id = setInterval(() => setTick((t) => t + 1), refreshMs);
    return () => clearInterval(id);
  }, [refreshMs]);

  return { data, loading, error, refetch };
}
