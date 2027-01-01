import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type React from "react";
import { createPortal } from "react-dom";
import { useEscapeKey } from "../hooks/useEscapeKey";
import {
  DRAWER_BACKDROP,
  DRAWER_PANEL_BASE,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_TITLE,
} from "./modalStyles";

export interface SideDrawerProps {
  open: boolean;
  titleId: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeOnEscape?: boolean;
  zIndexClass?: string;
  /** Optional previous/next step buttons shown left of the close button. */
  stepControls?: {
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    prevLabel?: string;
    nextLabel?: string;
  };
  /** Secondary summary / filter strip directly below the header. */
  summaryStrip?: React.ReactNode;
  summaryStripClassName?: string;
  /** Optional sticky footer bar wrapped in MODAL_FOOTER. */
  footer?: React.ReactNode;
  /** Optional raw sticky bottom element (not wrapped in MODAL_FOOTER). */
  bottomBar?: React.ReactNode;
  /** Optional custom class on the scrollable body container. */
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Shared right-side slide-over drawer providing backdrop dismissal, Escape key
 * handling, header with optional step controls, summary strip, body, and footer.
 */
export function SideDrawer({
  open,
  titleId,
  title,
  subtitle,
  onClose,
  closeLabel = "Close panel",
  closeOnEscape = true,
  zIndexClass,
  stepControls,
  summaryStrip,
  summaryStripClassName = "px-4 sm:px-5 py-2.5 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 shrink-0",
  footer,
  bottomBar,
  bodyClassName = "flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 thin-scrollbar",
  children,
}: SideDrawerProps) {
  useEscapeKey(open && closeOnEscape, onClose);

  if (!open) return null;

  const resolvedBackdrop = zIndexClass
    ? DRAWER_BACKDROP.replace("z-50", zIndexClass)
    : DRAWER_BACKDROP;

  const drawerNode = (
    <div
      className={resolvedBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (closeOnEscape && e.key === "Escape") onClose();
      }}
    >
      <div className={DRAWER_PANEL_BASE}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="min-w-0">
            <h3 id={titleId} className={MODAL_TITLE}>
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
              className={MODAL_CLOSE_BTN}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary / Filter Strip */}
        {summaryStrip && (
          <div className={summaryStripClassName}>{summaryStrip}</div>
        )}

        {/* Scrollable Body */}
        <div className={bodyClassName}>{children}</div>

        {/* Footer */}
        {footer && <div className={MODAL_FOOTER}>{footer}</div>}
        {bottomBar}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(drawerNode, document.body)
    : drawerNode;
}
