import { useEffect, useState } from "react";

/** Keep swipe destinations mounted after the first visit so content is ready during the slide. */
export function useVisitedPages<T extends string>(page: T, resetKey?: string): (id: T) => boolean {
  const [seen, setSeen] = useState<Set<T>>(() => new Set([page]));

  useEffect(() => {
    setSeen(new Set([page]));
    // Reset only when the document identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useEffect(() => {
    setSeen((prev) => {
      if (prev.has(page)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(page);
      return next;
    });
  }, [page]);

  return (id: T) => seen.has(id);
}
