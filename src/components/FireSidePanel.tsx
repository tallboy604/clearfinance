import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type React from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";

interface FireSidePanelProps {
  open: boolean;
  titleId: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  /** Optional previous/next step buttons shown left of the close button (matches projection side panel). */
  stepControls?: {
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    prevLabel?: string;
    nextLabel?: string;
  };
  /** Secondary summary / filter strip directly below the header (matches ClearCashflow DrillDownSheet). */
  summaryStrip?: React.ReactNode;
  /** Optional sticky footer bar. */
  footer?: React.ReactNode;
  /** Optional custom class on the scrollable body container. */
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Shared right-side drilldown panel for ClearFIRE views, matching the ClearCashflow
 * DrillDownSheet visual design (backdrop, width, header, summary strip, borders, footer).
 */
export function FireSidePanel({
  open,
  titleId,
  title,
  subtitle,
  onClose,
  closeLabel = "Close panel",
  stepControls,
  summaryStrip,
  footer,
  bodyClassName = "flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 thin-scrollbar",
  children,
}: FireSidePanelProps) {
  useEscapeKey(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px]"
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
      <div className="w-full sm:max-w-xl h-full bg-white dark:bg-[#161D22] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3
              id={titleId}
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {stepControls && (
              <>
                <button
                  type="button"
                  disabled={!stepControls.canPrev}
                  onClick={stepControls.onPrev}
                  aria-label={stepControls.prevLabel ?? "Previous"}
                  title={stepControls.prevLabel ?? "Previous"}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!stepControls.canNext}
                  onClick={stepControls.onNext}
                  aria-label={stepControls.nextLabel ?? "Next"}
                  title={stepControls.nextLabel ?? "Next"}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary / Filter Strip */}
        {summaryStrip && (
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
            {summaryStrip}
          </div>
        )}

        {/* Scrollable Body */}
        <div className={bodyClassName}>{children}</div>

        {/* Footer */}
        {footer && (
          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
