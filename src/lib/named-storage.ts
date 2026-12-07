/** Read renamed app storage without discarding an older prefixed copy.
 * Only a unique suffix match is eligible; blocked writes keep the original intact.
 */
export function readNamedStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  const storage = window.localStorage;
  const current = storage.getItem(key);
  if (current !== null) return current;
  const suffix = key.slice(key.indexOf("-"));
  const matches: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const candidate = storage.key(index);
    if (candidate && candidate !== key && candidate.endsWith(suffix)) matches.push(candidate);
  }
  const previous = matches.length === 1 ? matches[0] : undefined;
  if (!previous) return null;
  const value = storage.getItem(previous);
  if (value === null) return null;
  try { storage.setItem(key, value); } catch { /* The older copy remains readable. */ }
  return value;
}