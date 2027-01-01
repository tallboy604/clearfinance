import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { MODAL_BACKDROP, MODAL_PANEL_BASE } from "./modalStyles";

interface ModalDialogProps {
  open: boolean;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  maxWidthClass?: string;
  zIndexClass?: string;
  backdropClassName?: string;
  panelClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaBusy?: boolean;
  children: ReactNode;
}

/**
 * Shared centered modal shell providing backdrop dismissal, Escape key handling,
 * dialog ARIA semantics, and consistent panel framing via modalStyles tokens.
 */
export function ModalDialog({
  open,
  onClose,
  closeOnBackdrop = true,
  closeOnEscape = true,
  maxWidthClass = "max-w-lg",
  zIndexClass,
  backdropClassName,
  panelClassName,
  ariaLabel,
  ariaLabelledBy,
  ariaBusy,
  children,
}: ModalDialogProps) {
  useEscapeKey(open && closeOnEscape && Boolean(onClose), () => {
    onClose?.();
  });

  if (!open) return null;

  const baseBackdrop = zIndexClass
    ? MODAL_BACKDROP.replace("z-50", zIndexClass)
    : MODAL_BACKDROP;
  const resolvedBackdrop = backdropClassName
    ? `${baseBackdrop} ${backdropClassName}`
    : baseBackdrop;
  const resolvedPanel = panelClassName
    ? `${MODAL_PANEL_BASE} ${maxWidthClass} ${panelClassName}`
    : `${MODAL_PANEL_BASE} ${maxWidthClass}`;

  const modalNode = (
    <div
      className={resolvedBackdrop}
      role="dialog"
      aria-modal="true"
      aria-busy={ariaBusy || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={(e) => {
        if (closeOnEscape && onClose && e.key === "Escape") {
          onClose();
        }
      }}
    >
      <div className={resolvedPanel}>{children}</div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(modalNode, document.body)
    : modalNode;
}
