/**
 * Shared Tailwind class tokens matching the DuplicateCheckModal & TransferCheckModal
 * look and feel across ClearCashflow and ClearFIRE modals.
 */
export const MODAL_BACKDROP =
  "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4 overscroll-contain";

export const MODAL_PANEL_BASE =
  "w-full max-h-[90dvh] sm:max-h-[88dvh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden";

export const DRAWER_BACKDROP =
  "fixed inset-0 z-50 flex justify-end bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] overscroll-contain";

export const DRAWER_PANEL_BASE =
  "w-full sm:max-w-xl h-full max-h-[100dvh] bg-white dark:bg-[#161D22] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col";

export const MODAL_HEADER =
  "px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0";

export const MODAL_TITLE =
  "font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate";

export const MODAL_SUBTITLE = "text-[11px] text-slate-500 dark:text-slate-400";

export const MODAL_CLOSE_BTN =
  "w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0";

export const MODAL_BODY =
  "flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A]";

export const MODAL_FOOTER =
  "px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0";

export const MODAL_PRIMARY_BTN =
  "min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0";

export const MODAL_SECONDARY_BTN =
  "min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0";

export const MODAL_ICON_BLUE =
  "w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0";

export const MODAL_ICON_AMBER =
  "w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0";

export const MODAL_ICON_SKY =
  "w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-900/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0";

export const MODAL_ICON_ROSE =
  "w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0";

export const MODAL_ICON_EMERALD =
  "w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0";

export const SURFACE_CARD =
  "bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl";

export const SURFACE_MUTED_STRIP =
  "bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl";
