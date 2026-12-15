/**
 * Durable storage for the sports catalog. The catalog grows with every roster
 * the feeds bring in, so it lives in IndexedDB; localStorage is only the
 * legacy source and a best-effort fallback where IndexedDB is unavailable.
 */
const DATABASE = "sauce-sports-catalog";
const STORE = "catalog";
let writes: Promise<unknown> = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Catalog storage is blocked"));
  });
}

async function storedValue(key: string, value?: string): Promise<string | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, value === undefined ? "readonly" : "readwrite");
      const store = transaction.objectStore(STORE);
      const request = value === undefined ? store.get(key) : store.put(value, key);
      transaction.oncomplete = () => resolve(value ?? (typeof request.result === "string" ? request.result : null));
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Reads the IndexedDB copy only; null when missing or IndexedDB is unavailable. */
export async function readCatalogStorage(key: string): Promise<string | null> {
  if (typeof window === "undefined" || !window.indexedDB) return null;
  await writes;
  try {
    return await storedValue(key);
  } catch {
    return null;
  }
}

/** Serialized write. The legacy localStorage copy is removed only after the commit. */
export function writeCatalogStorage(key: string, value: string): Promise<boolean> {
  const next = writes.then(async () => {
    if (typeof window === "undefined") return false;
    try {
      if (!window.indexedDB) throw new Error("IndexedDB unavailable");
      await storedValue(key, value);
      try { window.localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
      return true;
    } catch {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        // Over quota or disabled: keep the catalog in memory, leave the last durable save untouched.
        return false;
      }
    }
  });
  writes = next;
  return next;
}
