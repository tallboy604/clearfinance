export interface IndexedDbStoreConfig<T> {
  dbName: string;
  dbVersion: number;
  storeName: string;
  key: string;
  localStorageKey: string;
  parse: (raw: unknown) => T | null;
}

export interface KeyValueStore<T> {
  load: () => Promise<T | null>;
  save: (payload: T) => Promise<T>;
  clear: () => Promise<void>;
}

/**
 * Creates a resilient IndexedDB-backed key-value store with an automatic
 * localStorage fallback when IndexedDB is unavailable or fails.
 */
export function createIndexedDbKeyValueStore<T>({
  dbName,
  dbVersion,
  storeName,
  key,
  localStorageKey,
  parse,
}: IndexedDbStoreConfig<T>): KeyValueStore<T> {
  function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof window === "undefined" || !("indexedDB" in window)) {
        reject(new Error("IndexedDB is unavailable"));
        return;
      }
      const req = window.indexedDB.open(dbName, dbVersion);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () =>
        reject(req.error ?? new Error("Failed to open IndexedDB"));
    });
  }

  async function readFromIndexedDb(): Promise<T | null> {
    const db = await openDatabase();
    try {
      return await new Promise<T | null>((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(parse(req.result));
        req.onerror = () =>
          reject(req.error ?? new Error("Failed to read from IndexedDB"));
      });
    } finally {
      db.close();
    }
  }

  async function writeToIndexedDb(payload: T): Promise<void> {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        store.put(payload, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error("Failed to write to IndexedDB"));
        tx.onabort = () =>
          reject(tx.error ?? new Error("IndexedDB write aborted"));
      });
    } finally {
      db.close();
    }
  }

  async function clearIndexedDb(): Promise<void> {
    if (typeof window === "undefined" || !("indexedDB" in window)) return;
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite");
          const store = tx.objectStore(storeName);
          store.clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () =>
            reject(tx.error ?? new Error("Failed to clear IndexedDB"));
          tx.onabort = () =>
            reject(tx.error ?? new Error("IndexedDB clear aborted"));
        });
      } finally {
        db.close();
      }
    } catch {
      try {
        window.indexedDB.deleteDatabase(dbName);
      } catch {
        // ignore
      }
    }
  }

  function readFromLocalStorage(): T | null {
    if (typeof window === "undefined") return null;
    try {
      const rawText = window.localStorage.getItem(localStorageKey);
      if (!rawText) return null;
      return parse(JSON.parse(rawText));
    } catch {
      return null;
    }
  }

  function writeToLocalStorage(payload: T): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(localStorageKey, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  return {
    async load(): Promise<T | null> {
      try {
        const idbData = await readFromIndexedDb();
        if (idbData) return idbData;
      } catch {
        // Fall back to localStorage below
      }
      return readFromLocalStorage();
    },

    async save(payload: T): Promise<T> {
      try {
        await writeToIndexedDb(payload);
        try {
          window.localStorage.removeItem(localStorageKey);
        } catch {
          // ignore
        }
        return payload;
      } catch {
        writeToLocalStorage(payload);
        return payload;
      }
    },

    async clear(): Promise<void> {
      await clearIndexedDb();
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(localStorageKey);
        } catch {
          // ignore
        }
      }
    },
  };
}
