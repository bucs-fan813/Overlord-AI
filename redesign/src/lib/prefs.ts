import { useSyncExternalStore } from "react";

/**
 * Small client-side stores. `createPref` persists to localStorage; `createSignal` is
 * in-memory. Both render their fallback on the server and during hydration, then
 * switch to the stored value, so they are safe to read while server-rendering.
 */
export interface Signal<T> {
  get(): T;
  set(value: T): void;
  subscribe(listener: () => void): () => void;
  use(): T;
}

export function createSignal<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const get = () => value;
  return {
    get,
    set(next) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, () => initial),
  };
}

export function createPref<T>(key: string, fallback: T, parse: (raw: unknown) => T): Signal<T> {
  let value = fallback;
  let loaded = false;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (!loaded && typeof window !== "undefined") {
      loaded = true;
      try {
        const raw = window.localStorage.getItem(key);
        value = raw === null ? fallback : parse(JSON.parse(raw));
      } catch {
        value = fallback;
      }
    }
    return value;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return {
    get,
    set(next) {
      value = next;
      loaded = true;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage can be unavailable (private mode); the value still applies for this visit.
      }
      listeners.forEach((l) => l());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, () => fallback),
  };
}
