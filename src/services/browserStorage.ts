import type { LedgerDocument } from "../types/finance";
import {
  normalizeUnsavedChangesLog,
  type UnsavedChangeEntry,
} from "../utils/saveChangeSummary";
import { createIndexedDbKeyValueStore } from "./indexedDbStore";
import { normalizeLedgerDocument } from "./localFile";

const IDB_NAME = "clear_cashflow_db";
const IDB_VERSION = 1;
const IDB_STORE = "ledger_state";
const IDB_KEY = "active_ledger";

const LOCAL_STORAGE_FALLBACK_KEY = "clear_cashflow_ledger_v1";
const THEME_STORAGE_KEY = "clear_cashflow_theme";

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
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as RawStoredBrowserState;
  if (!obj.ledger || typeof obj.ledger !== "object") return null;

  const hasUnsavedFileChanges = Boolean(obj.hasUnsavedFileChanges);
  return {
    ledger: normalizeLedgerDocument(obj.ledger),
    localFileName:
      typeof obj.localFileName === "string" && obj.localFileName
        ? obj.localFileName
        : null,
    localFileSavedAt:
      typeof obj.localFileSavedAt === "string" && obj.localFileSavedAt
        ? obj.localFileSavedAt
        : null,
    hasUnsavedFileChanges,
    unsavedChangesLog: hasUnsavedFileChanges
      ? normalizeUnsavedChangesLog(obj.unsavedChangesLog)
      : [],
    browserSavedAt:
      typeof obj.browserSavedAt === "string" && obj.browserSavedAt
        ? obj.browserSavedAt
        : new Date().toISOString(),
  };
}

const ledgerBrowserStore = createIndexedDbKeyValueStore<StoredBrowserState>({
  dbName: IDB_NAME,
  dbVersion: IDB_VERSION,
  storeName: IDB_STORE,
  key: IDB_KEY,
  localStorageKey: LOCAL_STORAGE_FALLBACK_KEY,
  parse: parseStoredState,
});

export async function loadBrowserLedger(): Promise<StoredBrowserState | null> {
  return ledgerBrowserStore.load();
}

export async function saveBrowserLedger(
  state: Omit<StoredBrowserState, "browserSavedAt"> & {
    browserSavedAt?: string;
  },
): Promise<StoredBrowserState> {
  const payload: StoredBrowserState = {
    ...state,
    browserSavedAt: state.browserSavedAt ?? new Date().toISOString(),
  };
  return ledgerBrowserStore.save(payload);
}

export async function clearBrowserLedger(options?: {
  preserveTheme?: boolean;
}): Promise<void> {
  await ledgerBrowserStore.clear();
  if (typeof window !== "undefined" && !options?.preserveTheme) {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem("meridian_google_client_id");
    } catch {
      // ignore
    }
  }
}

export function loadStoredTheme(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark";
  } catch {
    return false;
  }
}

export function saveStoredTheme(isDark: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  } catch {
    // ignore
  }
}

export function formatApproximateBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
