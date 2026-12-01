import { useEffect, useState } from "react";

/**
 * Delays propagating a rapidly-changing value (search boxes, text filters).
 * Prevents a SQLite query on every keystroke while keeping the input instant.
 */
export function useDebouncedValue<T>(value: T, delayMs = 220): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
