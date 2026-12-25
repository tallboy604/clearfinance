import {
  ArrowRight,
  FolderOpen,
  Moon,
  Sun,
} from 'lucide-react';
import { getAssetUrl } from '../utils/urlRouting';
import { ClearFireLogo } from './SuiteAppSwitcher';

interface SuiteSplashViewProps {
  isHydrating: boolean;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  hasCashflowStarted: boolean;
  cashflowTxCount: number;
  cashflowCategoryCount: number;
  hasFireStarted: boolean;
  firePortfolioCount: number;
  fireAccountCount: number;
  onOpenCashflow: () => void;
  onOpenFire: () => void;
  onLoadCashflowFile: () => void;
  onLoadFireFile: () => void;
}

const WORKFLOW_STEPS = [
  {
    num: '01.',
    app: 'ClearCashflow',
    title: 'Import and categorize everyday spending',
    body: 'Bring in CSV, Excel (.xlsx), OFX, QFX, or HomeBank statements, apply keyword rules, and inspect annual totals by category and account.',
  },
  {
    num: '02.',
    app: 'ClearFIRE · Income & Expense Worksheets',
    title: 'Turn 12-month history into a real retirement budget',
    body: 'Seed your expenses from the previous 12 full months of top-level categories, add infrequent multi-year items, and model household income and pensions.',
  },
  {
    num: '03.',
    app: 'ClearFIRE · Portfolio & Horizon Projection',
    title: 'Track starting assets and model your life horizon',
    body: 'List financial assets across institutions and owners in Portfolio, then project inflation, returns, taxes, and milestones year by year.',
  },
];

export function SuiteSplashView({
  isHydrating,
  isDark,
  onSetDarkMode,
  hasCashflowStarted,
  cashflowTxCount,
  cashflowCategoryCount,
  hasFireStarted,
  firePortfolioCount,
  fireAccountCount,
  onOpenCashflow,
  onOpenFire,
  onLoadCashflowFile,
  onLoadFireFile,
}: SuiteSplashViewProps) {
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCashflow}
              className="min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-4 h-4 rounded-xs bg-white/95 p-[1px] flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/clear-cashflow-logo.png')}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </span>
              <span>Open ClearCashflow</span>
            </button>
            <button
              type="button"
              onClick={onOpenFire}
              className="min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-4 h-4 rounded-xs bg-white/95 p-[1px] flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/clear-fire-logo.png')}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </span>
              <span>Open ClearFIRE</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8">
        {/* Hero Headline */}
        <section className="pt-10 sm:pt-14 pb-8 max-w-3xl space-y-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Modern and secure personal finance
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Track every transaction today and plan financial independence for the decades ahead.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            Simplify your personal finance, securely. Your data never leaves your own device.
          </p>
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
                      src={getAssetUrl('assets/clear-cashflow-logo.png')}
                      alt="ClearCashflow logo"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50">
                        ClearCashflow
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        {hasCashflowStarted && cashflowTxCount > 0
                          ? `${cashflowTxCount.toLocaleString()} transactions · ${cashflowCategoryCount} categories`
                          : 'Expense tracking · CSV, XLSX, OFX, QFX & HomeBank'}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Get a clear view of your cashflow—income and expenses. Import and categorize transactions from your banks and credit cards quickly and easily, then visualize how your money is flowing with intuitive visualizations.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenCashflow}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {hasCashflowStarted ? 'Open ClearCashflow' : 'Launch ClearCashflow'}
                  </span>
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        {hasFireStarted
                          ? `${firePortfolioCount} asset${firePortfolioCount === 1 ? '' : 's'} · ${fireAccountCount} account${fireAccountCount === 1 ? '' : 's'}`
                          : 'Retirement planning · Portfolio & horizon projection'}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Build a plan towards Financial Independence and Retire Early! Project your financial trajectory using the Monte Carlo simulation, back testing using a century of past economic data, and the Trinity study 4% rule. Build an income and expense baseline and organize portfolio assets across institutions and family members.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenFire}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{hasFireStarted ? 'Open ClearFIRE' : 'Launch ClearFIRE'}</span>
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

        {/* How Both Apps Work Together */}
        <section
          id="workflow"
          className="py-12 border-t border-slate-200/80 dark:border-slate-800/80 space-y-6"
        >
          <div className="max-w-2xl space-y-1.5">
            <h2 className="font-display font-bold text-2xl tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              How ClearCashflow and ClearFIRE connect
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Switch between apps anytime using the top-left suite launcher without leaving your browser session.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                    {step.num}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{step.app}</span>
                </div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>ClearFinance · Local-first cashflow &amp; FIRE planning</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSetDarkMode(!isDark)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
