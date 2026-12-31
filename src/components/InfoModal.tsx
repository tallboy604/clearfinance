import { Info, X } from "lucide-react";
import type { ReactNode } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";

export interface InfoModalSection {
  heading?: string;
  body: ReactNode;
}

interface InfoModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  confirmLabel?: string;
  sections?: InfoModalSection[];
  guideline?: ReactNode;
  footerAction?: {
    label: string;
    onClick: () => void;
  };
  onClose: () => void;
  children?: ReactNode;
}

/**
 * Unified centered explainer modal used across ClearCashflow and ClearFIRE.
 * Keeps keyboard Escape handling, backdrop dismissal, and header/footer rhythm consistent.
 */
export function InfoModal({
  open,
  title,
  subtitle,
  maxWidthClass = "max-w-lg",
  zIndexClass,
  confirmLabel = "Got it",
  sections,
  guideline,
  footerAction,
  onClose,
  children,
}: InfoModalProps) {
  useEscapeKey(open, onClose);

  if (!open) return null;

  const backdropClass = zIndexClass
    ? MODAL_BACKDROP.replace("z-50", zIndexClass)
    : MODAL_BACKDROP;

  return (
    <div
      className={backdropClass}
      role="dialog"
      aria-modal="true"
      aria-label={`About ${title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={`${maxWidthClass} ${MODAL_PANEL_BASE}`}>
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={MODAL_ICON_BLUE}>
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className={MODAL_TITLE}>{title}</h2>
              {subtitle && (
                <p className={`${MODAL_SUBTITLE} truncate`}>{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`${MODAL_BODY} space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300`}
        >
          {sections?.map((section, idx) => (
            <div
              key={section.heading ?? idx}
              className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1"
            >
              {section.heading && (
                <h3 className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
                  {section.heading}
                </h3>
              )}
              <div className="text-slate-600 dark:text-slate-300">
                {section.body}
              </div>
            </div>
          ))}
          {children}
          {guideline && (
            <div className="bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/70 dark:border-blue-900/60 rounded-xl p-3 text-[11px] text-blue-800 dark:text-blue-200">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Guideline:{" "}
              </span>
              {guideline}
            </div>
          )}
        </div>

        <div className={MODAL_FOOTER}>
          {footerAction ? (
            <button
              type="button"
              onClick={footerAction.onClick}
              className={MODAL_SECONDARY_BTN}
            >
              {footerAction.label}
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={onClose} className={MODAL_PRIMARY_BTN}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface InfoIconButtonProps {
  label: string;
  onClick: () => void;
  expanded?: boolean;
  controls?: string;
  active?: boolean;
  title?: string;
  className?: string;
}

/**
 * Standard subtle Info trigger button with a comfortable hit target.
 */
export function InfoIconButton({
  label,
  onClick,
  expanded,
  controls,
  active,
  title,
  className = "",
}: InfoIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      title={title ?? label}
      className={`min-w-[26px] min-h-[26px] sm:min-w-[22px] sm:min-h-[22px] p-1 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
        active
          ? "bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300"
          : "text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
      } ${className}`}
    >
      <Info className="w-3.5 h-3.5" />
    </button>
  );
}
