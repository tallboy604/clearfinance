import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileCode2,
  FolderOpen,
  FolderUp,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  DEFAULT_FIRE_FILENAME,
  ensureFireFileName,
  FIRE_FILE_EXTENSION,
} from '../services/fireStorage';
import { FireDocument } from '../types/fire';
import {
  summarizeFireChangesSinceSave,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import { ConfirmDialog } from './ConfirmDialog';
import { SaveChangesSummaryCard } from './SaveChangesSummaryCard';

export interface FireDataFileModalProps {
  open: boolean;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasLocalFileHandle: boolean;
  hasUnsavedFileChanges: boolean;
  isFileBusy: boolean;
  fireDoc: FireDocument;
  lastSavedFireDoc?: FireDocument | null;
  unsavedChangesLog?: UnsavedChangeEntry[];
  onClose: () => void;
  onLoadFromFile: () => void;
  onSaveToFile: (
    customFileName?: string,
    forceSaveAs?: boolean,
    mode?: 'picker' | 'download' | 'auto'
  ) => void;
  onStartOverFromScratch?: () => Promise<boolean> | void;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not available';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Not available';
  return parsed.toLocaleString();
}

export function FireDataFileModal({
  open,
  localFileName,
  localFileSavedAt,
  hasLocalFileHandle,
  hasUnsavedFileChanges,
  isFileBusy,
  fireDoc,
  lastSavedFireDoc = null,
  unsavedChangesLog = [],
  onClose,
  onLoadFromFile,
  onSaveToFile,
  onStartOverFromScratch,
}: FireDataFileModalProps) {
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [targetFileName, setTargetFileName] = useState('');
  const [confirmStartOverOpen, setConfirmStartOverOpen] = useState(false);

  const activeSuggestedName = useMemo(
    () => ensureFireFileName(localFileName || DEFAULT_FIRE_FILENAME),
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
    return JSON.stringify(fireDoc, null, 2);
  }, [open, showRawJson, fireDoc]);

  const changesSummary = useMemo(() => {
    if (!open || !hasUnsavedFileChanges) return null;
    return summarizeFireChangesSinceSave(lastSavedFireDoc, fireDoc, unsavedChangesLog);
  }, [open, hasUnsavedFileChanges, lastSavedFireDoc, fireDoc, unsavedChangesLog]);

  if (!open) return null;

  const resolvedFileName = ensureFireFileName(targetFileName.trim() || activeSuggestedName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-data-file-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="fire-data-file-modal-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Data File
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Load or save your {FIRE_FILE_EXTENSION} FIRE plan file
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Data File dialog"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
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
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                    Unsaved
                  </span>
                ) : hasLocalFileHandle ? (
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    Linked
                  </span>
                ) : localFileName ? (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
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
              onClick={() => onSaveToFile(undefined, false, 'auto')}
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

          <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              aria-expanded={showMoreOptions}
              className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <span>More options (Save As, Download, Preview)</span>
              {showMoreOptions ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {showMoreOptions && (
              <div className="pt-2.5 space-y-3">
                <div className="space-y-2">
                  <label
                    htmlFor="fire-file-name-input"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    File name
                  </label>
                  <input
                    id="fire-file-name-input"
                    type="text"
                    value={targetFileName}
                    onChange={(e) => setTargetFileName(e.target.value)}
                    placeholder={DEFAULT_FIRE_FILENAME}
                    className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isFileBusy}
                      onClick={() => onSaveToFile(resolvedFileName, true, 'picker')}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <FolderUp className="w-3.5 h-3.5" />
                      <span>Save As…</span>
                    </button>
                    <button
                      type="button"
                      disabled={isFileBusy}
                      onClick={() => onSaveToFile(resolvedFileName, true, 'download')}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Copy</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Last edited in app: {formatTimestamp(fireDoc.updatedAt)}</span>
                </div>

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

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {fireDoc.portfolio.assets.length} portfolio assets · {fireDoc.accounts.length} accounts ·{' '}
            {fireDoc.institutions.length} institutions
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0"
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
                }. Starting over from scratch will permanently clear these changes and reset your current FIRE plan in this browser. Any file previously saved on your computer will remain untouched.`
              : 'This resets your current FIRE plan in this browser to a blank slate and unlinks any open file. Any file previously saved on your computer will remain untouched.'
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
                  `${fireDoc.portfolio.assets.length} portfolio asset(s)`,
                  `${fireDoc.accounts.length} account(s)`,
                  `${fireDoc.institutions.length} institution(s)`,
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
