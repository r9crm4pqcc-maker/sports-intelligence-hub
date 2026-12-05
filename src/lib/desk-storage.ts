const KEY = "sauce-desk-v1";
const DATABASE = "sauce-desk";
const STORE = "desk";
let writes: Promise<unknown> = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Desk storage is blocked"));
  });
}

async function storedValue(value?: string): Promise<string | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, value === undefined ? "readonly" : "readwrite");
      const store = transaction.objectStore(STORE);
      const request = value === undefined ? store.get(KEY) : store.put(value, KEY);
      transaction.oncomplete = () => resolve(value ?? (typeof request.result === "string" ? request.result : null));
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function readDeskStorage(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  await writes;
  try {
    const value = await storedValue();
    if (value !== null) return value;
  } catch {
    // Older browsers and private sessions may disable IndexedDB.
  }
  try {
    const legacy = window.localStorage.getItem(KEY);
    if (legacy !== null) await writeDeskStorage(legacy);
    return legacy;
  } catch {
    return null;
  }
}

export function writeDeskStorage(value: string): Promise<boolean> {
  const next = writes.then(async () => {
    if (typeof window === "undefined") return false;
    try {
      await storedValue(value);
      // Remove only the migrated desk, and only after its transaction commits.
      try { window.localStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
      return true;
    } catch {
      try {
        window.localStorage.setItem(KEY, value);
        return true;
      } catch {
        // Keep the current desk in React and leave the last durable save untouched.
        return false;
      }
    }
  });
  writes = next;
  return next;
}