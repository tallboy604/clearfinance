import { ChevronLeft, ChevronRight } from "lucide-react";
import type React from "react";

interface PaginationControlsProps {
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  variant?: "card" | "sheetFooter" | "modalFooter";
  rightSlot?: React.ReactNode;
  emptyHint?: string;
}

export function PaginationControls({
  page,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  variant = "card",
  rightSlot,
  emptyHint,
}: PaginationControlsProps) {
  if (totalPages <= 1 && variant !== "modalFooter") return null;

  const start = ((page - 1) * pageSize + 1).toLocaleString();
  const end = Math.min(page * pageSize, totalItems).toLocaleString();
  const total = totalItems.toLocaleString();

  const isCompactFooter =
    variant === "sheetFooter" || variant === "modalFooter";

  const containerClass =
    variant === "modalFooter"
      ? "px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe"
      : variant === "sheetFooter"
        ? "px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0"
        : "bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400";

  const buttonClass =
    variant === "modalFooter"
      ? "p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      : variant === "sheetFooter"
        ? "p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100"
        : "min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1B2329] text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors";

  const scrollToTop = (triggerEl: HTMLButtonElement | null) => {
    if (variant === "modalFooter") return;
    if (variant === "sheetFooter" && triggerEl) {
      const sheetRoot = triggerEl.parentElement?.parentElement?.parentElement;
      const scrollArea = sheetRoot?.querySelector(".overflow-y-auto");
      if (scrollArea instanceof HTMLElement) {
        scrollArea.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    let el: HTMLElement | null = triggerEl?.parentElement ?? null;
    while (el && el !== document.body) {
      if (el.scrollTop > 0) {
        el.scrollTo({ top: 0, behavior: "smooth" });
      }
      el = el.parentElement;
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (variant === "modalFooter") {
    return (
      <div className={containerClass}>
        {totalPages > 1 ? (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono">
              Showing {start}–{end} of {total}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={(e) => {
                  onPageChange(Math.max(1, page - 1));
                  scrollToTop(e.currentTarget);
                }}
                aria-label="Previous page"
                className={buttonClass}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 font-mono font-medium">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={(e) => {
                  onPageChange(Math.min(totalPages, page + 1));
                  scrollToTop(e.currentTarget);
                }}
                aria-label="Next page"
                className={buttonClass}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          emptyHint && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {emptyHint}
            </span>
          )
        )}
        {rightSlot}
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <span className={isCompactFooter ? "font-mono text-xs" : "font-mono"}>
        Showing {start}–{end} of {total}
      </span>
      <div
        className={`flex items-center ${isCompactFooter ? "gap-1" : "gap-1.5"}`}
      >
        <button
          type="button"
          disabled={page <= 1}
          onClick={(e) => {
            onPageChange(Math.max(1, page - 1));
            scrollToTop(e.currentTarget);
          }}
          aria-label="Previous page"
          className={buttonClass}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {variant === "card" && "Prev"}
        </button>
        <span className="px-2 font-mono font-medium text-slate-800 dark:text-slate-200">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={(e) => {
            onPageChange(Math.min(totalPages, page + 1));
            scrollToTop(e.currentTarget);
          }}
          aria-label="Next page"
          className={buttonClass}
        >
          {variant === "card" && "Next"}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
