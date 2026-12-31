import {
  ArrowRight,
  ClipboardCheck,
  Database,
  FolderOpen,
  HardDrive,
  Moon,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { getAssetUrl } from "../utils/urlRouting";
import {
  AccountCashflowPreview,
  CategoryMonthPreview,
  OverviewPreview,
  YoyComparisonPreview,
} from "./SplashPreviews";
import {
  SUITE_APP_SUBTITLES,
  type SuiteApp,
  SuiteAppSwitcher,
} from "./SuiteAppSwitcher";

interface WelcomeViewProps {
  isHydratingStorage: boolean;
  isLoadingFile?: boolean;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  notice: string | null;
  onLoadFromFile: () => void;
  onGetStarted: () => void;
  onStartWithChecklist?: () => void;
  onSwitchApp?: (app: SuiteApp) => void;
}

type PreviewTab = "overview" | "categories" | "accounts" | "yoy";

const PREVIEW_TABS: { id: PreviewTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "categories", label: "Categories" },
  { id: "accounts", label: "Accounts" },
  { id: "yoy", label: "YoY" },
];

const KEY_BENEFITS = [
  {
    num: "01.",
    title: "Fast & easy data import and categorization",
    body: "Import CSV, Excel (.xlsx), OFX, QFX, and HomeBank (.xhb) statements with automatic duplicate detection and automation rules that classify transactions in seconds.",
  },
  {
    num: "02.",
    title: "You own your data — it never leaves your device",
    body: "No accounts, no cloud servers, and no tracking. Your financial records stay strictly on your own device in browser storage and Ledger Backups (.ccf.json).",
  },
  {
    num: "03.",
    title: "Any device — mobile, tablet, and desktop",
    body: "An optimized responsive layout adapts cleanly from compact phone views to full-width monthly cashflow matrices on tablet and desktop.",
  },
  {
    num: "04.",
    title: "No app to install or download",
    body: "Runs directly in your modern web browser with nothing to download, configure, or keep updated.",
  },
];

const HOW_TO_USE_STEPS = [
  {
    num: "01.",
    title: "Export transaction data from your bank or credit card provider",
    body: "Download your statement history directly from your bank or card portal—ideally as OFX or QFX, though CSV and Excel (.xlsx) work too.",
  },
  {
    num: "02.",
    title: "Import data into ClearCashflow",
    body: "Load one or more files into your ledger. Overlapping date ranges and duplicate entries are flagged automatically.",
  },
  {
    num: "03.",
    title: "Categorize your transactions",
    body: "Run automation rules or quickly assign parent categories and subcategories inline.",
  },
  {
    num: "04.",
    title: "Use reports to understand where your money is going",
    body: "Spot trends across Overview KPIs, Category Cashflow, Account Cashflow, and Year-over-Year comparisons.",
  },
];

export function StorageLoadingSpinner() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#0D1114] px-6">
      <div className="w-10 h-10 rounded-full border-2 border-blue-600/20 border-t-blue-700 dark:border-blue-400/20 dark:border-t-blue-400 animate-spin" />
      <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
        Loading your local ledger…
      </p>
    </div>
  );
}

export function WelcomeView({
  isHydratingStorage,
  isLoadingFile = false,
  isDark,
  onSetDarkMode,
  notice,
  onLoadFromFile,
  onGetStarted,
  onStartWithChecklist,
  onSwitchApp,
}: WelcomeViewProps) {
  const [activePreview, setActivePreview] = useState<PreviewTab>("overview");

  if (isHydratingStorage) {
    return <StorageLoadingSpinner />;
  }

  const renderHeroPreview = () => {
    switch (activePreview) {
      case "categories":
        return <CategoryMonthPreview />;
      case "accounts":
        return <AccountCashflowPreview />;
      case "yoy":
        return <YoyComparisonPreview />;
      default:
        return <OverviewPreview />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] dark:bg-[#0D1114] text-slate-900 dark:text-slate-100">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#F6F8F9]/90 dark:bg-[#0D1114]/90 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-8">
          {onSwitchApp ? (
            <SuiteAppSwitcher
              activeApp="cashflow"
              onSwitchApp={onSwitchApp}
              variant="header"
            />
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <img
                src={getAssetUrl("assets/clear-cashflow-logo.png")}
                alt="ClearCashflow logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-contain shrink-0"
              />
              <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                ClearCashflow
              </span>
            </div>
          )}

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#benefits"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Benefits
            </a>
            <a
              href="#how-to-use"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              How to use
            </a>
            <a
              href="#previews"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Previews
            </a>
            <a
              href="#storage"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Storage
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSetDarkMode(!isDark)}
              aria-label={
                isDark ? "Switch to light mode" : "Switch to dark mode"
              }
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

      <main className="max-w-6xl mx-auto px-4 sm:px-8">
        {/* Hero Split */}
        <section className="py-10 sm:py-14 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5 lg:pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {SUITE_APP_SUBTITLES.cashflow}
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[44px] leading-[1.12] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              See where your money goes across every account and year.
            </h1>
            <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
              Import statements, auto-categorize spending, and explore cashflow
              reports—all stored privately on your device.
            </p>

            <div className="pt-1 space-y-2.5 max-w-sm">
              <button
                type="button"
                onClick={onGetStarted}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Get started</span>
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
                <span>
                  {isLoadingFile ? "Loading file…" : "Load existing data file"}
                </span>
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
                No app to install or account required. Everything stays on your
                own device!
              </p>
            </div>
          </div>

          {/* Interactive Hero Preview Frame */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Sample report previews"
                className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl"
              >
                {PREVIEW_TABS.map((tab) => {
                  const isActive = activePreview === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActivePreview(tab.id)}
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
                Sample preview · illustrative 2025 figures
              </span>
            </div>

            {renderHeroPreview()}
          </div>
        </section>

        {/* Key Benefits */}
        <section
          id="benefits"
          className="py-12 sm:py-16 border-t border-slate-200/80 dark:border-slate-800/80 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Key benefits
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400">
              Private personal cashflow tracking without subscriptions,
              installs, or handing over bank credentials.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {KEY_BENEFITS.map((benefit) => (
              <div
                key={benefit.num}
                className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2 flex flex-col"
              >
                <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {benefit.num}
                </p>
                <h3 className="font-display font-semibold text-base leading-snug text-slate-900 dark:text-slate-100">
                  {benefit.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {benefit.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* How to Use */}
        <section
          id="how-to-use"
          className="py-12 sm:py-16 border-t border-slate-200/80 dark:border-slate-800/80 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              How to use
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Go from raw bank exports to a clear picture of your spending and
              savings rate in minutes.
            </p>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {HOW_TO_USE_STEPS.map((step) => (
              <li
                key={step.num}
                className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2 flex flex-col"
              >
                <span className="font-mono tabular-nums text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {step.num}
                </span>
                <h3 className="font-display font-semibold text-base leading-snug text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>

          <div className="flex flex-col sm:flex-row sm:items-center justify-center gap-2 sm:gap-3 pt-1 text-center sm:text-left">
            <span
              className="text-sm font-mono tracking-widest text-slate-400 dark:text-slate-500 select-none"
              aria-hidden="true"
            >
              …
            </span>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 mr-1.5">
                05.
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-50">
                Profit / FIRE
              </span>
              <span
                className="text-slate-400 dark:text-slate-500 mx-1.5"
                aria-hidden="true"
              >
                ·
              </span>
              <span className="text-slate-600 dark:text-slate-400">
                Spot what moves the needle, raise your savings rate, and stay on
                track toward financial independence.
              </span>
            </p>
          </div>
        </section>

        {/* Detailed Sample Screenshot Tour */}
        <section
          id="previews"
          className="py-12 sm:py-16 border-t border-slate-200/80 dark:border-slate-800/80 space-y-14 sm:space-y-16"
        >
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Sample views from the ledger
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400">
              Every figure below uses realistic mock data for a sample 2025
              household so you can see how reports, filters, and drill-downs
              work before importing your own statements.
            </p>
          </div>

          {/* Row 1: Categories by Month + Drill-Down */}
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
                01. Category Cashflow
              </p>
              <h3 className="font-display font-semibold text-xl text-slate-900 dark:text-slate-50 [text-wrap:balance]">
                Compare categories month by month and drill straight into
                transactions
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Unstacked horizontal bars grouped by month make seasonal spikes
                easy to spot. Filter independently across top-level categories
                and subcategories, then click any bar or matrix cell to inspect
                transactions, read notes, and recategorize inline.
              </p>
            </div>
            <div className="lg:col-span-8">
              <CategoryMonthPreview />
            </div>
          </div>

          {/* Row 2: Cashflow by Account + Credit/Debit Bars */}
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 order-2 lg:order-1">
              <AccountCashflowPreview />
            </div>
            <div className="lg:col-span-4 space-y-3 order-1 lg:order-2">
              <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
                02. Account Cashflow
              </p>
              <h3 className="font-display font-semibold text-xl text-slate-900 dark:text-slate-50 [text-wrap:balance]">
                Separate Physical Cash, Chequing/Savings, Credit, and Investment
                accounts
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Assign an editable type to every account, mark older accounts as
                closed, and filter the account matrix by type. Below the table,
                each account gets its own monthly chart comparing Credit and
                Debit side by side.
              </p>
            </div>
          </div>

          {/* Row 3: YoY Comparison & PDF Export */}
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
                03. Year-over-Year &amp; PDF Export
              </p>
              <h3 className="font-display font-semibold text-xl text-slate-900 dark:text-slate-50 [text-wrap:balance]">
                Benchmark monthly averages across multiple years and share clean
                PDFs
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Compare your focus year against any prior years in your ledger,
                sort by biggest increases or savings, and export any filtered
                report view to PDF or CSV in one click.
              </p>
            </div>
            <div className="lg:col-span-8">
              <YoyComparisonPreview />
            </div>
          </div>
        </section>

        {/* Storage & Privacy */}
        <section
          id="storage"
          className="py-12 sm:py-16 border-t border-slate-200/80 dark:border-slate-800/80 space-y-8"
        >
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Database className="w-4 h-4" />
              </div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Automatic Browser Storage
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every edit, import, and categorization rule saves automatically
                inside your browser&apos;s local storage so refreshing or
                restarting picks up right where you left off—and you can clear
                browser storage completely whenever you want.
              </p>
            </div>

            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                <HardDrive className="w-4 h-4" />
              </div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Portable Ledger Backup (.ccf.json)
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Open and back up your readable Ledger Backup using your
                computer&apos;s standard file selector dialog—no login, no
                server database, and your categories, automation rules, export
                settings, closed accounts, and account types all travel together
                in one <span className="font-mono text-xs">.ccf.json</span>{" "}
                file.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Ready to explore your own cashflow?
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onLoadFromFile}
                disabled={isLoadingFile}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-medium text-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {isLoadingFile ? "Loading file…" : "Load existing data file"}
                </span>
              </button>
              <button
                type="button"
                onClick={onGetStarted}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Get started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            ClearCashflow · No server database · Stored privately on your
            device.
          </span>
        </div>
      </footer>
    </div>
  );
}
