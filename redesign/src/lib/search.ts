/** Returns a copy of a search object with one key set, or removed when the value is undefined. */
export function withParam<T extends object, K extends keyof T>(prev: T, key: K, value: T[K] | undefined): T {
  const next = { ...prev };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}
