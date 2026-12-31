import { Database, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { formatApproximateBytes } from "../services/browserStorage";
import type { LedgerDocument } from "../types/finance";

export interface StorageSettingsPanelProps {
  browserSavedAt: string | null;
  isFileBusy: boolean;
  ledger: LedgerDocument;
  onRequestClearBrowserStorage: () => void;
}

export function StorageSettingsPanel({
  browserSavedAt,
  isFileBusy,
  ledger,
  onRequestClearBrowserStorage,
}: StorageSettingsPanelProps) {
  const approxStorageSize = useMemo(() => {
    try {
      const bytes = new Blob([JSON.stringify(ledger)]).size;
      return formatApproximateBytes(bytes);
    } catch {
      return "";
    }
  }, [ledger]);

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Browser Storage (Auto-Saved)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {browserSavedAt
                ? `Last saved to browser: ${new Date(browserSavedAt).toLocaleString()}`
                : "Changes are automatically kept across page refreshes and browser restarts"}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              {ledger.transactions.length.toLocaleString()} tx ·{" "}
              {ledger.categories.length} categories ·{" "}
              {(ledger.tags ?? []).length} tags · {ledger.rules.length}{" "}
              automation rules
              {approxStorageSize ? ` · ${approxStorageSize}` : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Removing browser storage does not affect Ledger Backups saved on your
          device.
        </span>
        <button
          type="button"
          disabled={isFileBusy}
          onClick={onRequestClearBrowserStorage}
          className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Browser Storage
        </button>
      </div>
    </div>
  );
}
