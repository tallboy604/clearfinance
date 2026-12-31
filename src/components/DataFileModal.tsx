import { FileSpreadsheet, FileText, Landmark, Settings2 } from "lucide-react";
import { useMemo } from "react";
import {
  DEFAULT_LEDGER_FILENAME,
  ensureCcfFileName,
} from "../services/localFile";
import type { LedgerDocument } from "../types/finance";
import {
  summarizeLedgerChangesSinceSave,
  type UnsavedChangeEntry,
} from "../utils/saveChangeSummary";
import type { TransactionExportFormat } from "../utils/transactionExport";
import { DataFileModalShell } from "./DataFileModalShell";

export interface DataFileModalProps {
  open: boolean;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasLocalFileHandle: boolean;
  hasUnsavedFileChanges: boolean;
  isFileBusy: boolean;
  ledger: LedgerDocument;
  lastSavedLedger?: LedgerDocument | null;
  unsavedChangesLog?: UnsavedChangeEntry[];
  onClose: () => void;
  onLoadFromFile: () => void;
  onSaveToFile: (
    customFileName?: string,
    forceSaveAs?: boolean,
    mode?: "picker" | "download" | "auto",
  ) => void;
  onExportTransactions?: (format: TransactionExportFormat) => void;
  onOpenExportSettings?: () => void;
  onStartOverFromScratch?: () => Promise<boolean | undefined> | undefined;
}

export function DataFileModal({
  open,
  localFileName,
  localFileSavedAt,
  hasLocalFileHandle,
  hasUnsavedFileChanges,
  isFileBusy,
  ledger,
  lastSavedLedger = null,
  unsavedChangesLog = [],
  onClose,
  onLoadFromFile,
  onSaveToFile,
  onExportTransactions,
  onOpenExportSettings,
  onStartOverFromScratch,
}: DataFileModalProps) {
  const changesSummary = useMemo(() => {
    if (!open || !hasUnsavedFileChanges) return null;
    return summarizeLedgerChangesSinceSave(
      lastSavedLedger,
      ledger,
      unsavedChangesLog,
    );
  }, [open, hasUnsavedFileChanges, lastSavedLedger, ledger, unsavedChangesLog]);

  const buildPreviewJson = useMemo(
    () => () => {
      // Keep preview snappy for 14k+ transaction ledgers
      if (ledger.transactions.length > 500) {
        return JSON.stringify(
          {
            ...ledger,
            transactions: [
              ...ledger.transactions.slice(0, 50),
              `... (${(ledger.transactions.length - 50).toLocaleString()} more transactions omitted in preview)`,
            ],
          },
          null,
          2,
        );
      }
      return JSON.stringify(ledger, null, 2);
    },
    [ledger],
  );

  return (
    <DataFileModalShell
      open={open}
      titleId="data-file-modal-title"
      subtitle="Save, load, or export your ClearCashflow data"
      fileNameInputId="data-file-name-input"
      defaultFileName={DEFAULT_LEDGER_FILENAME}
      ensureFileName={ensureCcfFileName}
      localFileName={localFileName}
      localFileSavedAt={localFileSavedAt}
      hasLocalFileHandle={hasLocalFileHandle}
      hasUnsavedFileChanges={hasUnsavedFileChanges}
      isFileBusy={isFileBusy}
      updatedAt={ledger.updatedAt}
      moreOptionsSummary="More options (Export, Save As, Download, Preview)"
      badgeVariant="pill"
      showIframeHint
      startOverEntityLabel="ledger"
      confirmStartOverFallbackDetails={[
        `${ledger.transactions.length.toLocaleString()} transaction(s) in current ledger`,
        `${ledger.categories.length} category entries`,
        `${ledger.rules.length} automation rule(s)`,
      ]}
      footerSummary={`${ledger.transactions.length.toLocaleString()} tx · ${ledger.categories.length} cat · ${(ledger.tags ?? []).length} tags`}
      changesSummary={changesSummary}
      buildPreviewJson={buildPreviewJson}
      onClose={onClose}
      onLoadFromFile={onLoadFromFile}
      onSaveToFile={onSaveToFile}
      onStartOverFromScratch={onStartOverFromScratch}
      renderAfterSaveAs={
        onExportTransactions ? (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Export all transactions (
                {ledger.transactions.length.toLocaleString()})
              </span>
              {onOpenExportSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenExportSettings();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Settings2 className="w-3 h-3" />
                  <span>Export settings</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={ledger.transactions.length === 0}
                onClick={() => onExportTransactions("csv")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={ledger.transactions.length === 0}
                onClick={() => onExportTransactions("xlsx")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Excel (XLSX)</span>
              </button>
              <button
                type="button"
                disabled={ledger.transactions.length === 0}
                onClick={() => onExportTransactions("ofx")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>OFX</span>
              </button>
              <button
                type="button"
                disabled={ledger.transactions.length === 0}
                onClick={() => onExportTransactions("qfx")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>QFX</span>
              </button>
            </div>
          </div>
        ) : undefined
      }
    />
  );
}
