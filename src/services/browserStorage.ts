import { LedgerDocument } from '../types/finance';
import {
  normalizeUnsavedChangesLog,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import { normalizeLedgerDocument } from './localFile';

const IDB_NAME = 'clear_cashflow_db';
const IDB_VERSION = 1;
const IDB_STORE = 'ledger_state';
const IDB_KEY = 'active_ledger';

const LOCAL_STORAGE_FALLBACK_KEY = 'clear_cashflow_ledger_v1';
const THEME_STORAGE_KEY = 'clear_cashflow_theme';

export interface StoredBrowserState {
  ledger: LedgerDocument;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasUnsavedFileChanges: boolean;
  unsavedChangesLog?: UnsavedChangeEntry[];
  browserSavedAt: string;
}

interface RawStoredBrowserState {
  ledger?: unknown;
  localFileName?: unknown;
  localFileSavedAt?: unknown;
  hasUnsavedFileChanges?: unknown;
  unsavedChangesLog?: unknown;
  browserSavedAt?: unknown;
}

function parseStoredState(raw: unknown): StoredBrowserState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as RawStoredBrowserState;
  if (!obj.ledger || typeof obj.ledger !== 'object') return null;

  const hasUnsavedFileChanges = Boolean(obj.hasUnsavedFileChanges);
  return {
    ledger: normalizeLedgerDocument(obj.ledger),
    localFileName: typeof obj.localFileName === 'string' && obj.localFileName ? obj.localFileName : null,
    localFileSavedAt:
      typeof obj.localFileSavedAt === 'string' && obj.localFileSavedAt ? obj.localFileSavedAt : null,
    hasUnsavedFileChanges,
    unsavedChangesLog: hasUnsavedFileChanges
      ? normalizeUnsavedChangesLog(obj.unsavedChangesLog)
      : [],
    browserSavedAt:
      typeof obj.browserSavedAt === 'string' && obj.browserSavedAt
        ? obj.browserSavedAt
        : new Date().toISOString(),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function readFromIndexedDb(): Promise<StoredBrowserState | null> {
  const db = await openDatabase();
  try {
    return await new Promise<StoredBrowserState | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(parseStoredState(req.result));
      req.onerror = () => reject(req.error ?? new Error('Failed to read from IndexedDB'));
    });
  } finally {
    db.close();
  }
}

async function writeToIndexedDb(state: StoredBrowserState): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(state, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write to IndexedDB'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  } finally {
    db.close();
  }
}

async function clearIndexedDb(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB clear aborted'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Fallback: attempt deleting the database directly
    try {
      window.indexedDB.deleteDatabase(IDB_NAME);
    } catch {
      // ignore
    }
  }
}

function readFromLocalStorageFallback(): StoredBrowserState | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawText = window.localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (!rawText) return null;
    return parseStoredState(JSON.parse(rawText));
  } catch {
    return null;
  }
}

function writeToLocalStorageFallback(state: StoredBrowserState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors if ledger exceeds localStorage ~5MB limit
  }
}

export async function loadBrowserLedger(): Promise<StoredBrowserState | null> {
  try {
    const idbData = await readFromIndexedDb();
    if (idbData) return idbData;
  } catch {
    // Fall back to localStorage below
  }
  return readFromLocalStorageFallback();
}

export async function saveBrowserLedger(
  state: Omit<StoredBrowserState, 'browserSavedAt'> & { browserSavedAt?: string }
): Promise<StoredBrowserState> {
  const payload: StoredBrowserState = {
    ...state,
    browserSavedAt: state.browserSavedAt ?? new Date().toISOString(),
  };

  try {
    await writeToIndexedDb(payload);
    // Clean up any older localStorage fallback copy once IndexedDB succeeds
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_FALLBACK_KEY);
    } catch {
      // ignore
    }
    return payload;
  } catch {
    writeToLocalStorageFallback(payload);
    return payload;
  }
}

export async function clearBrowserLedger(options?: { preserveTheme?: boolean }): Promise<void> {
  await clearIndexedDb();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_FALLBACK_KEY);
      if (!options?.preserveTheme) {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
        window.localStorage.removeItem('meridian_google_client_id');
      }
    } catch {
      // ignore
    }
  }
}

export function loadStoredTheme(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function saveStoredTheme(isDark: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch {
    // ignore
  }
}

export function formatApproximateBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
