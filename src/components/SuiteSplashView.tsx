import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Laptop,
  Layers,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { getAssetUrl } from "../utils/urlRouting";
import { ClearFireLogo, SUITE_APP_SUBTITLES } from "./SuiteAppSwitcher";

interface SuiteSplashViewProps {
  isHydrating: boolean;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  hasCashflowStarted: boolean;
  hasFireStarted: boolean;
  onOpenCashflow: () => void;
  onOpenFire: () => void;
  onLoadCashflowFile: () => void;
  onLoadFireFile: () => void;
}

export function SuiteSplashView({
  isHydrating,
  isDark,
  onSetDarkMode,
  hasCashflowStarted: _hasCashflowStarted,
  hasFireStarted: _hasFireStarted,
  onOpenCashflow,
  onOpenFire,
  onLoadCashflowFile,
  onLoadFireFile,
}: SuiteSplashViewProps) {
  const [showModels, setShowModels] = useState(false);

  if (isHydrating) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#0D1114] px-6">
        <div className="w-10 h-10 rounded-full border-2 border-blue-600/20 border-t-blue-700 dark:border-blue-400/20 dark:border-t-blue-400 animate-spin" />
        <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading ClearFinance…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] dark:bg-[#0D1114] text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F6F8F9]/90 dark:bg-[#0D1114]/90 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3 sm:gap-8">
          <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            ClearFinance
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCashflow}
              aria-label="Open ClearCashflow"
              title="Open ClearCashflow"
              className="group w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <img
                src={getAssetUrl("assets/clear-cashflow-logo.png")}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-5 h-5 object-contain grayscale opacity-60 group-hover:grayscale-0 group-hover:opacity-100 transition-all"
              />
            </button>
            <button
              type="button"
              onClick={onOpenFire}
              aria-label="Open ClearFIRE"
              title="Open ClearFIRE"
              className="group w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <img
                src={getAssetUrl("assets/clear-fire-logo.png")}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-5 h-5 object-contain grayscale opacity-60 group-hover:grayscale-0 group-hover:opacity-100 transition-all"
              />
            </button>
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
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8">
        {/* Hero Headline */}
        <section className="pt-10 sm:pt-14 pb-6 max-w-3xl space-y-3">
          <p className="text-sm sm:text-base font-medium text-slate-500 dark:text-slate-400">
            Take control of your finances.
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.12] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Inspect the past. Plan the future.{" "}
            <span className="inline-block whitespace-nowrap pb-1 -mb-1 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-400 dark:via-emerald-300 dark:to-teal-300 bg-clip-text text-transparent">
              Retire early.
            </span>
          </h1>
        </section>

        {/* Key Suite Benefits */}
        <section aria-label="Key benefits" className="pb-6 sm:pb-7">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2 sm:gap-3.5">
              <Layers
                className="w-8 h-8 sm:w-10 sm:h-10 text-blue-600 dark:text-blue-400 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  All your finances in one place
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Past spending, portfolio assets, and retirement forecasts
                  connected in one suite.
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2 sm:gap-3.5">
              <ShieldCheck
                className="w-8 h-8 sm:w-10 sm:h-10 text-emerald-600 dark:text-emerald-400 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  Private by design
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Your data stays on your device—no accounts, no tracking, and
                  nothing in the cloud.
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2 sm:gap-3.5">
              <Laptop
                className="w-8 h-8 sm:w-10 sm:h-10 text-slate-700 dark:text-slate-200 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  Works on any device
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Use any desktop, tablet, or mobile browser and move plans with
                  portable backup files.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Primary Entry Points for Both Applications */}
        <section id="applications" className="pb-12 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* ClearCashflow Entry Card */}
            <article className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={getAssetUrl("assets/clear-cashflow-logo.png")}
                      alt="ClearCashflow logo"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50">
                        ClearCashflow
                      </h2>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-0.5">
                        {SUITE_APP_SUBTITLES.cashflow}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Take control of your personal cash flow. Import bank and
                  credit card statements, auto-categorize transactions, and
                  visualize your income and spending.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenCashflow}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-sky-600 to-blue-700 hover:from-blue-700 hover:via-sky-700 hover:to-blue-800 animate-cta-gradient text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <span>Track your cashflow</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={onLoadCashflowFile}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-50 dark:bg-[#13191D] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Load your existing data file</span>
                </button>
              </div>
            </article>

            {/* ClearFIRE Entry Card */}
            <article className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ClearFireLogo className="w-11 h-11 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50">
                        ClearFIRE
                      </h2>
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {SUITE_APP_SUBTITLES.fire}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Track and organize portfolio assets, plan income and expense
                    streams, then forecast your future finances using de facto
                    standard simulation models.{" "}
                    <button
                      type="button"
                      onClick={() => setShowModels((prev) => !prev)}
                      aria-expanded={showModels}
                      className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
                    >
                      <span>Models included</span>
                      {showModels ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </p>
                  {showModels && (
                    <div className="rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Includes deterministic steady-return projections, Monte
                      Carlo simulation, historical backtesting (since 1928), and
                      the Trinity study (4% rule).
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenFire}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:via-teal-700 hover:to-emerald-800 animate-cta-gradient text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <span>Model your retirement</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={onLoadFireFile}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-50 dark:bg-[#13191D] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Load your existing data file</span>
                </button>
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
}
