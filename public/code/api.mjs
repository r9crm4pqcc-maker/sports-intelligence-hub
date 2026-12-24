/** Resolve an app path next to /code, keeping a path-based preview prefix. */
export function api(path) {
  const p = path.startsWith("/") ? path : `/${path}`;
  const routed = p.startsWith("/api/") ? p : `/api${p}`;
  return new URL(`..${routed}`, import.meta.url).href;
}
