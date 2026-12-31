import { AlertTriangle, Info, X } from "lucide-react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_ICON_ROSE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_TITLE,
} from "./modalStyles";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  isBusy?: boolean;
  progress?: { phase: string; percent: number } | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  isBusy = false,
  progress = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEscapeKey(open && !isBusy, onCancel);

  if (!open) return null;

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isBusy) onCancel();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-md`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={destructive ? MODAL_ICON_ROSE : MODAL_ICON_BLUE}>
              {destructive ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Info className="w-4 h-4" />
              )}
            </span>
            <h3 id="confirm-dialog-title" className={MODAL_TITLE}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Close dialog"
            className={`${MODAL_CLOSE_BTN} disabled:opacity-40`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className={`${MODAL_BODY} space-y-3`}>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>

          {details && details.length > 0 && (
            <ul className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(() => {
                const seen = new Map<string, number>();
                return details.map((item) => {
                  const count = (seen.get(item) ?? 0) + 1;
                  seen.set(item, count);
                  const key = count === 1 ? item : `${item}#${count}`;
                  return (
                    <li key={key} className="flex items-center gap-2">
                      <span className="text-slate-400">·</span>
                      <span>{item}</span>
                    </li>
                  );
                });
              })()}
            </ul>
          )}

          {isBusy && progress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">
                  {progress.phase}
                </span>
                <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                  {Math.round(progress.percent)}%
                </span>
              </div>
              <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${Math.min(100, Math.max(4, progress.percent))}%`,
                  }}
                  className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-200"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`${MODAL_FOOTER} justify-end`}>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className={`${MODAL_SECONDARY_BTN} disabled:opacity-50 whitespace-nowrap`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className={`${
              destructive
                ? "min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white transition-colors cursor-pointer shrink-0"
                : MODAL_PRIMARY_BTN
            } whitespace-nowrap`}
          >
            {isBusy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
