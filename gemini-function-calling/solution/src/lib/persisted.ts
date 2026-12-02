// A tiny store that keeps one value in localStorage and tells React when it changes.
// Concept: useSyncExternalStore lets plain modules own the state, so we need no state library.
import { useSyncExternalStore } from 'react';

export type Persisted<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
  use: () => T;
};

export function persisted<T>(key: string, fallback: () => T): Persisted<T> {
  const listeners = new Set<() => void>();

  function read(): T {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback() : (JSON.parse(raw) as T);
    } catch {
      return fallback(); // broken or blocked storage: start fresh rather than crash
    }
  }

  let value = read();
  const notify = () => listeners.forEach((listener) => listener());

  function set(next: T) {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage is full or blocked (private mode): keep the value in memory for this visit.
    }
    notify();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  // Another tab changed the value: re-read it so both tabs agree.
  window.addEventListener('storage', (event) => {
    if (event.key === key) {
      value = read();
      notify();
    }
  });

  return { get: () => value, set, subscribe, use: () => useSyncExternalStore(subscribe, () => value) };
}
