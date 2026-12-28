import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderUp,
  Landmark,
  RotateCcw,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import {
  DEFAULT_LEDGER_FILENAME,
  ensureCcfFileName,
  isTopLevelWindow,
} from '../services/localFile';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from './modalStyles';
import { LedgerDocument } from '../types/finance';
import { TransactionExportFormat } from '../utils/transactionExport';
import {
  summarizeLedgerChangesSinceSave,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import { ConfirmDialog } from './ConfirmDialog';
import { SaveChangesSummaryCard } from './SaveChangesSummaryCard';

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
    mode?: 'picker' | 'download' | 'auto'
  ) => void;
  onExportTransactions?: (format: TransactionExportFormat) => void;
  onOpenExportSettings?: () => void;
  onStartOverFromScratch?: () => Promise<boolean> | void;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not available';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Not available';
  return parsed.toLocaleString();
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
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [targetFileName, setTargetFileName] = useState('');
  const [confirmStartOverOpen, setConfirmStartOverOpen] = useState(false);

  const activeSuggestedName = useMemo(
    () => ensureCcfFileName(localFileName || DEFAULT_LEDGER_FILENAME),
    [localFileName]
  );

  useEffect(() => {
    if (!open) {
      setConfirmStartOverOpen(false);
      return;
    }
    setTargetFileName(activeSuggestedName);
    setShowMoreOptions(false);
    setShowRawJson(false);
    setConfirmStartOverOpen(false);
  }, [open, activeSuggestedName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmStartOverOpen) {
          if (!isFileBusy) setConfirmStartOverOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmStartOverOpen, isFileBusy, onClose]);

  const previewJson = useMemo(() => {
    if (!open || !showRawJson) return '';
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
        2
      );
    }
    return JSON.stringify(ledger, null, 2);
  }, [open, showRawJson, ledger]);

  const changesSummary = useMemo(() => {
    if (!open || !hasUnsavedFileChanges) return null;
    return summarizeLedgerChangesSinceSave(lastSavedLedger, ledger, unsavedChangesLog);
  }, [open, hasUnsavedFileChanges, lastSavedLedger, ledger, unsavedChangesLog]);

  if (!open) return null;

  const isTopLevel = isTopLevelWindow();
  const lastModifiedLabel = formatTimestamp(ledger.updatedAt);
  const resolvedFileName = ensureCcfFileName(targetFileName.trim() || activeSuggestedName);

  const handleSaveFile = () => {
    onSaveToFile(undefined, false, 'auto');
  };

  const handleChooseLocationAndSave = () => {
    onSaveToFile(resolvedFileName, true, 'picker');
  };

  const handleDownloadBackup = () => {
    onSaveToFile(resolvedFileName, true, 'download');
  };

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-file-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-md`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_BLUE}>
              <Database className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="data-file-modal-title" className={MODAL_TITLE}>
                Data File
              </h2>
              <p className={MODAL_SUBTITLE}>
                Save, load, or export your ClearCashflow data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Data File dialog"
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className={`${MODAL_BODY} space-y-4`}>
          {/* Linked File Card (aligned with desktop sidebar) */}
          <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {localFileName ?? 'No file linked'}
                </p>
                {hasUnsavedFileChanges ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0">
                    Unsaved
                  </span>
                ) : hasLocalFileHandle ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0">
                    <Check className="w-2.5 h-2.5" />
                    Linked
                  </span>
                ) : localFileName ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    Loaded
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {localFileSavedAt
                  ? `Saved ${formatTimestamp(localFileSavedAt)}`
                  : hasLocalFileHandle
                  ? 'Saving overwrites this linked file'
                  : localFileName
                  ? 'Tap Save to save changes'
                  : 'Saved in browser storage'}
              </p>
            </div>
          </div>

          {/* Primary Actions: Load & Save */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isFileBusy}
              onClick={onLoadFromFile}
              className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>Load</span>
            </button>

            <button
              type="button"
              disabled={isFileBusy}
              onClick={handleSaveFile}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors border disabled:opacity-40 cursor-pointer ${
                hasUnsavedFileChanges
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100/80'
                  : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 border-blue-600 text-white shadow-xs'
              }`}
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Save</span>
            </button>
          </div>

          {changesSummary && <SaveChangesSummaryCard summary={changesSummary} />}

          {/* Collapsible Advanced Options */}
          <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              aria-expanded={showMoreOptions}
              className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <span>More options (Export, Save As, Download, Preview)</span>
              {showMoreOptions ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {showMoreOptions && (
              <div className="pt-2.5 space-y-3">
                {/* Rename / Save As / Download Copy */}
                <div className="space-y-2">
                  <label
                    htmlFor="data-file-name-input"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    File name
                  </label>
                  <input
                    id="data-file-name-input"
                    type="text"
                    value={targetFileName}
                    onChange={(e) => setTargetFileName(e.target.value)}
                    placeholder={DEFAULT_LEDGER_FILENAME}
                    className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isFileBusy}
                      onClick={handleChooseLocationAndSave}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <FolderUp className="w-3.5 h-3.5" />
                      <span>Save As…</span>
                    </button>
                    <button
                      type="button"
                      disabled={isFileBusy}
                      onClick={handleDownloadBackup}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Copy</span>
                    </button>
                  </div>
                </div>

                {/* Export Transactions */}
                {onExportTransactions && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Export all transactions ({ledger.transactions.length.toLocaleString()})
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
                        onClick={() => onExportTransactions('csv')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        disabled={ledger.transactions.length === 0}
                        onClick={() => onExportTransactions('xlsx')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Excel (XLSX)</span>
                      </button>
                      <button
                        type="button"
                        disabled={ledger.transactions.length === 0}
                        onClick={() => onExportTransactions('ofx')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>OFX</span>
                      </button>
                      <button
                        type="button"
                        disabled={ledger.transactions.length === 0}
                        onClick={() => onExportTransactions('qfx')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>QFX</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Timestamps */}
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Last edited in app: {lastModifiedLabel}</span>
                </div>

                {/* Embedded iframe note */}
                {!isTopLevel && (
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-blue-800 dark:text-blue-300">
                    <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p>
                        If your browser blocks direct file access inside this preview, open in a full tab.
                      </p>
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-300 hover:underline"
                      >
                        <span>Open in New Tab</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Raw JSON Preview */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    {showRawJson ? 'Hide JSON preview' : 'Preview JSON'}
                  </button>

                  {showRawJson && (
                    <pre className="max-h-48 overflow-auto bg-slate-950 text-slate-200 p-3.5 rounded-xl text-[11px] font-mono leading-relaxed thin-scrollbar">
                      {previewJson}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>

          {onStartOverFromScratch && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                disabled={isFileBusy}
                onClick={() => setConfirmStartOverOpen(true)}
                className="w-full min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-900/70 hover:bg-rose-50/60 dark:hover:bg-rose-950/20 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Start over from scratch</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={MODAL_FOOTER}>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {ledger.transactions.length.toLocaleString()} tx · {ledger.categories.length} cat ·{' '}
            {(ledger.tags ?? []).length} tags
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`ml-auto ${MODAL_PRIMARY_BTN}`}
          >
            Done
          </button>
        </div>
      </div>

      {onStartOverFromScratch && (
        <ConfirmDialog
          open={confirmStartOverOpen}
          title={
            hasUnsavedFileChanges
              ? 'Discard unsaved changes and start over?'
              : 'Start over from scratch?'
          }
          description={
            hasUnsavedFileChanges
              ? `You have unsaved changes since your last save${
                  localFileName ? ` to "${localFileName}"` : ''
                }. Starting over from scratch will permanently clear these changes and reset your current ledger in this browser. Any file previously saved on your computer will remain untouched.`
              : 'This resets your current ledger in this browser to a blank slate and unlinks any open file. Any file previously saved on your computer will remain untouched.'
          }
          details={
            hasUnsavedFileChanges && changesSummary && changesSummary.items.length > 0
              ? [
                  ...changesSummary.items
                    .slice(0, 4)
                    .map((item) => (item.detail ? `${item.label}: ${item.detail}` : item.label)),
                  ...(changesSummary.items.length > 4
                    ? [`+${changesSummary.items.length - 4} more change area(s)`]
                    : []),
                ]
              : [
                  `${ledger.transactions.length.toLocaleString()} transaction(s) in current ledger`,
                  `${ledger.categories.length} category entries`,
                  `${ledger.rules.length} automation rule(s)`,
                ]
          }
          confirmLabel={hasUnsavedFileChanges ? 'Discard & Start Over' : 'Start Over'}
          destructive
          isBusy={isFileBusy}
          onConfirm={async () => {
            const ok = await onStartOverFromScratch();
            if (ok !== false) {
              setConfirmStartOverOpen(false);
            }
          }}
          onCancel={() => setConfirmStartOverOpen(false)}
        />
      )}
    </div>
  );
}
