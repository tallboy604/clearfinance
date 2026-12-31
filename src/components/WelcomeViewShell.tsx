import {
  ArrowRight,
  ClipboardCheck,
  FolderOpen,
  Moon,
  Sun,
} from "lucide-react";
import type { ReactNode } from "react";

export function StorageLoadingScreen({
  message,
  spinnerClassName = "border-blue-600/20 border-t-blue-700 dark:border-blue-400/20 dark:border-t-blue-400",
}: {
  message: string;
  spinnerClassName?: string;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#0D1114] px-6">
      <div
        className={`w-10 h-10 rounded-full border-2 animate-spin ${spinnerClassName}`}
      />
      <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
        {message}
      </p>
    </div>
  );
}

export function WelcomeHeader({
  leftSlot,
  navContent,
  isDark,
  onSetDarkMode,
  onGetStarted,
}: {
  leftSlot: ReactNode;
  navContent: ReactNode;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  onGetStarted: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-[#F6F8F9]/90 dark:bg-[#0D1114]/90 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-8">
        {leftSlot}

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          {navContent}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSetDarkMode(!isDark)}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onGetStarted}
            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Get started
          </button>
        </div>
      </div>
    </header>
  );
}

export function WelcomeHeroSection<TTab extends string>({
  subtitle,
  subtitleAccentClass,
  title,
  description,
  primaryActionLabel,
  onGetStarted,
  onStartWithChecklist,
  onLoadFromFile,
  isLoadingFile,
  loadButtonLabel,
  notice,
  footnote,
  previewTabs,
  activePreviewTab,
  onSelectPreviewTab,
  previewAriaLabel,
  previewCaption,
  previewContent,
}: {
  subtitle: string;
  subtitleAccentClass: string;
  title: string;
  description: string;
  primaryActionLabel: string;
  onGetStarted: () => void;
  onStartWithChecklist?: () => void;
  onLoadFromFile: () => void;
  isLoadingFile: boolean;
  loadButtonLabel: string;
  notice?: string | null;
  footnote: string;
  previewTabs: readonly { id: TTab; label: string }[];
  activePreviewTab: TTab;
  onSelectPreviewTab: (tab: TTab) => void;
  previewAriaLabel: string;
  previewCaption: string;
  previewContent: ReactNode;
}) {
  return (
    <section className="py-10 sm:py-14 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
      <div className="lg:col-span-5 space-y-5 lg:pt-2">
        <p
          className={`text-xs font-semibold uppercase tracking-wider ${subtitleAccentClass}`}
        >
          {subtitle}
        </p>
        <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[44px] leading-[1.12] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
          {title}
        </h1>
        <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
          {description}
        </p>

        <div className="pt-1 space-y-2.5 max-w-sm">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>{primaryActionLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {onStartWithChecklist && (
            <button
              type="button"
              onClick={onStartWithChecklist}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-blue-200 dark:border-blue-800/80 text-blue-700 dark:text-blue-300 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Start with setup checklist</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLoadFromFile}
            disabled={isLoadingFile}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{isLoadingFile ? "Loading file…" : loadButtonLabel}</span>
          </button>

          {notice && (
            <div
              role="alert"
              className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3.5"
            >
              <p className="font-semibold">{notice}</p>
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5 leading-relaxed">
            {footnote}
          </p>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label={previewAriaLabel}
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl"
          >
            {previewTabs.map((tab) => {
              const isActive = activePreviewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectPreviewTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {previewCaption}
          </span>
        </div>

        {previewContent}
      </div>
    </section>
  );
}

export function WelcomeStorageCard({
  icon,
  iconClassName,
  title,
  children,
}: {
  icon: ReactNode;
  iconClassName: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconClassName}`}
      >
        {icon}
      </div>
      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        {children}
      </p>
    </div>
  );
}
