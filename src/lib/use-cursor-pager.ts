import type { PaginationState } from '@tanstack/react-table';
import { useCallback, useEffect, useState } from 'react';

export const PAGE_SIZE = 25;

interface PagerState {
  key: string;
  index: number;
  cursors: (string | undefined)[];
}

const fresh = (key: string): PagerState => ({ key, index: 0, cursors: [undefined] });

/**
 * Paginación por cursor sobre el `DataTable` de servidor. El BFF no devuelve totales: `rowCount` habilita
 * "siguiente" sólo si hay `nextCursor`. Un cambio de `resetKey` (filtros) vuelve a la primera página.
 */
export function useCursorPager(resetKey: string) {
  const [state, setState] = useState<PagerState>(() => fresh(resetKey));
  const current = state.key === resetKey ? state : fresh(resetKey);
  const go = useCallback(
    (pageIndex: number, nextCursor: string | null | undefined) => {
      setState((prev) => {
        const base = prev.key === resetKey ? prev : fresh(resetKey);
        if (pageIndex > base.index) {
          if (!nextCursor) return base;
          const cursors = [...base.cursors];
          cursors[base.index + 1] = nextCursor;
          return { key: resetKey, index: base.index + 1, cursors };
        }
        return { ...base, index: Math.max(0, Math.min(pageIndex, base.cursors.length - 1)) };
      });
    },
    [resetKey],
  );
  return {
    cursor: current.cursors[current.index],
    pagination: { pageIndex: current.index, pageSize: PAGE_SIZE } satisfies PaginationState,
    go,
    rowCount: (hasNext: boolean) => (current.index + (hasNext ? 2 : 1)) * PAGE_SIZE,
  };
}

export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
