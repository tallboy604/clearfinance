import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  FolderUp,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { isTopLevelWindow } from "../services/localFileTransport";
import type { SaveChangeSummaryResult } from "../utils/saveChangeSummary";
import { ConfirmDialog } from "./ConfirmDialog";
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
} from "./modalStyles";
import { SaveChangesSummaryCard } from "./SaveChangesSummaryCard";

export function formatDataFileTimestamp(
  iso: string | null | undefined,
): string {
  if (!iso) return "Not available";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Not available";
  return parsed.toLocaleString();
}

export interface DataFileModalShellProps {
  open: boolean;
  titleId: string;
  subtitle: string;
  fileNameInputId: string;
  defaultFileName: string;
  ensureFileName: (name: string) => string;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasLocalFileHandle: boolean;
  hasUnsavedFileChanges: boolean;
  isFileBusy: boolean;
  updatedAt: string | null | undefined;
  moreOptionsSummary: string;
  badgeVariant?: "pill" | "text";
  showIframeHint?: boolean;
  startOverEntityLabel: string;
  confirmStartOverFallbackDetails: string[];
  footerSummary: string;
  changesSummary: SaveChangeSummaryResult | null;
  buildPreviewJson: () => string;
  renderAfterSaveAs?: React.ReactNode;
  onClose: () => void;
  onLoadFromFile: () => void;
  onSaveToFile: (
    customFileName?: string,
    forceSaveAs?: boolean,
    mode?: "picker" | "download" | "auto",
  ) => void;
  onStartOverFromScratch?: () => Promise<boolean | undefined> | undefined;
}

function DataFileStatusBadge({
  hasUnsavedFileChanges,
  hasLocalFileHandle,
  localFileName,
  badgeVariant,
}: {
  hasUnsavedFileChanges: boolean;
  hasLocalFileHandle: boolean;
  localFileName: string | null;
  badgeVariant: "pill" | "text";
}) {
  const isPill = badgeVariant === "pill";
  if (hasUnsavedFileChanges) {
    return (
      <span
        className={
          isPill
            ? "px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0"
            : "text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0"
        }
      >
        Unsaved
      </span>
    );
  }
  if (hasLocalFileHandle) {
    return (
      <span
        className={
          isPill
            ? "px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0"
            : "text-[11px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0"
        }
      >
        <Check className={isPill ? "w-2.5 h-2.5" : "w-3 h-3"} />
        Linked
      </span>
    );
  }
  if (localFileName) {
    return (
      <span
        className={
          isPill
            ? "px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
            : "text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0"
        }
      >
        Loaded
      </span>
    );
  }
  return null;
}

function resolveFileStatusSubtitle(
  localFileSavedAt: string | null,
  hasLocalFileHandle: boolean,
  localFileName: string | null,
): string {
  if (localFileSavedAt)
    return `Saved ${formatDataFileTimestamp(localFileSavedAt)}`;
  if (hasLocalFileHandle) return "Saving overwrites this linked file";
  if (localFileName) return "Tap Save to save changes";
  return "Saved in browser storage";
}

function buildStartOverDetails(
  hasUnsavedFileChanges: boolean,
  changesSummary: SaveChangeSummaryResult | null,
  fallbackDetails: string[],
): string[] {
  if (
    !hasUnsavedFileChanges ||
    !changesSummary ||
    changesSummary.items.length === 0
  ) {
    return fallbackDetails;
  }
  const topItems = changesSummary.items
    .slice(0, 4)
    .map((item) =>
      item.detail ? `${item.label}: ${item.detail}` : item.label,
    );
  if (changesSummary.items.length > 4) {
    topItems.push(`+${changesSummary.items.length - 4} more change area(s)`);
  }
  return topItems;
}

function DataFileMoreOptions({
  fileNameInputId,
  defaultFileName,
  targetFileName,
  resolvedFileName,
  isFileBusy,
  lastModifiedLabel,
  showIframeHint,
  isTopLevel,
  showRawJson,
  previewJson,
  renderAfterSaveAs,
  onChangeTargetFileName,
  onToggleRawJson,
  onSaveToFile,
}: {
  fileNameInputId: string;
  defaultFileName: string;
  targetFileName: string;
  resolvedFileName: string;
  isFileBusy: boolean;
  lastModifiedLabel: string;
  showIframeHint: boolean;
  isTopLevel: boolean;
  showRawJson: boolean;
  previewJson: string;
  renderAfterSaveAs?: React.ReactNode;
  onChangeTargetFileName: (name: string) => void;
  onToggleRawJson: () => void;
  onSaveToFile: DataFileModalShellProps["onSaveToFile"];
}) {
  return (
    <div className="pt-2.5 space-y-3">
      <div className="space-y-2">
        <label
          htmlFor={fileNameInputId}
          className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          File name
        </label>
        <input
          id={fileNameInputId}
          type="text"
          value={targetFileName}
          onChange={(e) => onChangeTargetFileName(e.target.value)}
          placeholder={defaultFileName}
          className="w-full min-h-[36px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isFileBusy}
            onClick={() => onSaveToFile(resolvedFileName, true, "picker")}
            className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FolderUp className="w-3.5 h-3.5" />
            <span>Save As…</span>
          </button>
          <button
            type="button"
            disabled={isFileBusy}
            onClick={() => onSaveToFile(resolvedFileName, true, "download")}
            className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Copy</span>
          </button>
        </div>
      </div>

      {renderAfterSaveAs}

      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Last edited in app: {lastModifiedLabel}</span>
      </div>

      {showIframeHint && !isTopLevel && (
        <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-blue-800 dark:text-blue-300">
          <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              If your browser blocks direct file access inside this preview,
              open in a full tab.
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

      <div className="space-y-2">
        <button
          type="button"
          onClick={onToggleRawJson}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          <FileCode2 className="w-3.5 h-3.5" />
          {showRawJson ? "Hide JSON preview" : "Preview JSON"}
        </button>

        {showRawJson && (
          <pre className="max-h-48 overflow-auto bg-slate-950 text-slate-200 p-3.5 rounded-xl text-[11px] font-mono leading-relaxed thin-scrollbar">
            {previewJson}
          </pre>
        )}
      </div>
    </div>
  );
}

export function DataFileModalShell({
  open,
  titleId,
  subtitle,
  fileNameInputId,
  defaultFileName,
  ensureFileName,
  localFileName,
  localFileSavedAt,
  hasLocalFileHandle,
  hasUnsavedFileChanges,
  isFileBusy,
  updatedAt,
  moreOptionsSummary,
  badgeVariant = "text",
  showIframeHint = false,
  startOverEntityLabel,
  confirmStartOverFallbackDetails,
  footerSummary,
  changesSummary,
  buildPreviewJson,
  renderAfterSaveAs,
  onClose,
  onLoadFromFile,
  onSaveToFile,
  onStartOverFromScratch,
}: DataFileModalShellProps) {
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [targetFileName, setTargetFileName] = useState("");
  const [confirmStartOverOpen, setConfirmStartOverOpen] = useState(false);

  const activeSuggestedName = useMemo(
    () => ensureFileName(localFileName || defaultFileName),
    [ensureFileName, localFileName, defaultFileName],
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

  useEscapeKey(open, () => {
    if (confirmStartOverOpen) {
      if (!isFileBusy) setConfirmStartOverOpen(false);
      return;
    }
    onClose();
  });

  const previewJson = useMemo(() => {
    if (!open || !showRawJson) return "";
    return buildPreviewJson();
  }, [open, showRawJson, buildPreviewJson]);

  if (!open) return null;

  const isTopLevel = isTopLevelWindow();
  const lastModifiedLabel = formatDataFileTimestamp(updatedAt);
  const resolvedFileName = ensureFileName(
    targetFileName.trim() || activeSuggestedName,
  );
  const startOverDescription = hasUnsavedFileChanges
    ? `You have unsaved changes since your last save${
        localFileName ? ` to "${localFileName}"` : ""
      }. Starting over from scratch will permanently clear these changes and reset your current ${startOverEntityLabel} in this browser. Any file previously saved on your computer will remain untouched.`
    : `This resets your current ${startOverEntityLabel} in this browser to a blank slate and unlinks any open file. Any file previously saved on your computer will remain untouched.`;

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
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
              <h2 id={titleId} className={MODAL_TITLE}>
                Data File
              </h2>
              <p className={MODAL_SUBTITLE}>{subtitle}</p>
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
          <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {localFileName ?? "No file linked"}
                </p>
                <DataFileStatusBadge
                  hasUnsavedFileChanges={hasUnsavedFileChanges}
                  hasLocalFileHandle={hasLocalFileHandle}
                  localFileName={localFileName}
                  badgeVariant={badgeVariant}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {resolveFileStatusSubtitle(
                  localFileSavedAt,
                  hasLocalFileHandle,
                  localFileName,
                )}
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
              onClick={() => onSaveToFile(undefined, false, "auto")}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors border disabled:opacity-40 cursor-pointer ${
                hasUnsavedFileChanges
                  ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100/80"
                  : "bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 border-blue-600 text-white shadow-xs"
              }`}
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Save</span>
            </button>
          </div>

          {changesSummary && (
            <SaveChangesSummaryCard summary={changesSummary} />
          )}

          <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              aria-expanded={showMoreOptions}
              className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <span>{moreOptionsSummary}</span>
              {showMoreOptions ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {showMoreOptions && (
              <DataFileMoreOptions
                fileNameInputId={fileNameInputId}
                defaultFileName={defaultFileName}
                targetFileName={targetFileName}
                resolvedFileName={resolvedFileName}
                isFileBusy={isFileBusy}
                lastModifiedLabel={lastModifiedLabel}
                showIframeHint={showIframeHint}
                isTopLevel={isTopLevel}
                showRawJson={showRawJson}
                previewJson={previewJson}
                renderAfterSaveAs={renderAfterSaveAs}
                onChangeTargetFileName={setTargetFileName}
                onToggleRawJson={() => setShowRawJson((v) => !v)}
                onSaveToFile={onSaveToFile}
              />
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
            {footerSummary}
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
              ? "Discard unsaved changes and start over?"
              : "Start over from scratch?"
          }
          description={startOverDescription}
          details={buildStartOverDetails(
            hasUnsavedFileChanges,
            changesSummary,
            confirmStartOverFallbackDetails,
          )}
          confirmLabel={
            hasUnsavedFileChanges ? "Discard & Start Over" : "Start Over"
          }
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
