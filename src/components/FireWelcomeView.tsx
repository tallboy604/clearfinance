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
import {
  SUITE_APP_SUBTITLES,
  type SuiteApp,
  SuiteAppSwitcher,
} from "./SuiteAppSwitcher";

interface FireWelcomeViewProps {
  isHydratingStorage: boolean;
  isLoadingFile?: boolean;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  onGetStarted: () => void;
  onStartWithChecklist?: () => void;
  onLoadFromFile: () => void;
  onSwitchApp: (app: SuiteApp) => void;
}

type FirePreviewTab = "projection" | "portfolio" | "people";

const PREVIEW_ROWS = [
  {
    age: 35,
    year: 2026,
    phase: "Accumulation",
    portfolio: "$734,000",
    fiPct: "36.7%",
  },
  {
    age: 40,
    year: 2031,
    phase: "Accumulation",
    portfolio: "$1,280,500",
    fiPct: "64.0%",
  },
  {
    age: 45,
    year: 2036,
    phase: "Accumulation",
    portfolio: "$1,940,200",
    fiPct: "97.0%",
  },
  {
    age: 50,
    year: 2041,
    phase: "Retirement",
    portfolio: "$2,495,800",
    fiPct: "124.8%",
  },
];

const PORTFOLIO_SAMPLE = [
  {
    inst: "Wealthsimple",
    owner: "Primary",
    name: "RRSP Index Portfolio",
    type: "RRSP",
    val: "$325,000",
  },
  {
    inst: "Wealthsimple",
    owner: "Primary",
    name: "TFSA Global Equity ETFs",
    type: "TFSA",
    val: "$198,000",
  },
  {
    inst: "Questrade",
    owner: "Primary",
    name: "Margin / Non-Registered ETFs",
    type: "Non-Registered",
    val: "$169,000",
  },
  {
    inst: "TD Bank",
    owner: "Primary",
    name: "High-Interest Emergency Cash",
    type: "Cash & Savings",
    val: "$24,000",
  },
];

const HOUSEHOLD_SAMPLE = [
  {
    role: "Primary Planner",
    birth: "1991",
    age: "35 yrs",
    note: "Salary + CPP/OAS at 65",
  },
  {
    role: "Spouse / Partner",
    birth: "1992",
    age: "34 yrs",
    note: "Optional spouse ages & pensions",
  },
  {
    role: "Wealthsimple",
    birth: "Institution",
    age: "2 accounts",
    note: "RRSP, TFSA",
  },
  {
    role: "Questrade",
    birth: "Institution",
    age: "1 account",
    note: "Non-Registered",
  },
];

export function FireWelcomeView({
  isHydratingStorage,
  isLoadingFile = false,
  isDark,
  onSetDarkMode,
  onGetStarted,
  onStartWithChecklist,
  onLoadFromFile,
  onSwitchApp,
}: FireWelcomeViewProps) {
  const [previewTab, setPreviewTab] = useState<FirePreviewTab>("projection");

  if (isHydratingStorage) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#0D1114] px-6">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-600/20 border-t-emerald-600 dark:border-emerald-400/20 dark:border-t-emerald-400 animate-spin" />
        <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading your ClearFIRE plan…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] dark:bg-[#0D1114] text-slate-900 dark:text-slate-100">
      {/* Top Bar (3-zone contract matching ClearCashflow) */}
      <header className="sticky top-0 z-30 bg-[#F6F8F9]/90 dark:bg-[#0D1114]/90 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-8">
          <SuiteAppSwitcher
            activeApp="fire"
            onSwitchApp={onSwitchApp}
            variant="header"
          />

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#fire-features"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#fire-storage"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              Privacy &amp; Files
            </a>
            <button
              type="button"
              onClick={() => onSwitchApp("cashflow")}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Open ClearCashflow
            </button>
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
        <section className="py-10 sm:py-14 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5 lg:pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {SUITE_APP_SUBTITLES.fire}
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[44px] leading-[1.12] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Model your path to financial independence with clarity.
            </h1>
            <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
              Build a Future Forecast, organize portfolio assets across
              institutions and family members, and plan income and expense
              baselines—stored privately on your device.
            </p>

            <div className="pt-1 space-y-2.5 max-w-sm">
              <button
                type="button"
                onClick={onGetStarted}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Start blank FIRE plan</span>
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
                  {isLoadingFile ? "Loading file…" : "Load .cfire.json file"}
                </span>
              </button>

              <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5 leading-relaxed">
                Part of ClearFinance. Optionally sync annual expenses from
                ClearCashflow when available.
              </p>
            </div>
          </div>

          {/* Interactive Preview Card */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="ClearFIRE workspace previews"
                className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl"
              >
                {(
                  [
                    { id: "projection", label: "Projection" },
                    { id: "portfolio", label: "Portfolio" },
                    { id: "people", label: "People" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={previewTab === t.id}
                    onClick={() => setPreviewTab(t.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      previewTab === t.id
                        ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Sample preview · Real purchasing power
              </span>
            </div>

            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              {previewTab === "projection" && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        FI Target (4% SWR)
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-slate-900 dark:text-slate-100 mt-0.5">
                        $2,000,000
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Projected FI Age
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-emerald-700 dark:text-emerald-400 mt-0.5">
                        Age 49 (2040)
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Coast FI Status
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-blue-600 dark:text-blue-400 mt-0.5">
                        Age 44
                      </p>
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-[#13191D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">
                            Age · Year
                          </th>
                          <th className="text-left font-medium px-3 py-2">
                            Stage
                          </th>
                          <th className="text-right font-medium px-3 py-2">
                            Portfolio
                          </th>
                          <th className="text-right font-medium px-3 py-2">
                            FI Progress
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {PREVIEW_ROWS.map((r) => (
                          <tr key={r.age}>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {r.age} · {r.year}
                            </td>
                            <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                              {r.phase}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {r.portfolio}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {r.fiPct}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {previewTab === "portfolio" && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Starting Balance
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-slate-900 dark:text-slate-100 mt-0.5">
                        $716,000
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Registered
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-blue-600 dark:text-blue-400 mt-0.5">
                        $523,000
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/70 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Non-Reg &amp; Cash
                      </p>
                      <p className="font-mono tabular-nums font-bold text-base text-emerald-700 dark:text-emerald-400 mt-0.5">
                        $193,000
                      </p>
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-[#13191D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">
                            Institution · Asset
                          </th>
                          <th className="text-left font-medium px-3 py-2">
                            Type
                          </th>
                          <th className="text-right font-medium px-3 py-2">
                            Value
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {PORTFOLIO_SAMPLE.map((s) => (
                          <tr key={s.name}>
                            <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                              <span className="font-medium">{s.inst}</span> ·{" "}
                              {s.name}
                            </td>
                            <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                              {s.type}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {s.val}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {previewTab === "people" && (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>Household Members &amp; Financial Institutions</span>
                    <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                      Shared across ClearFIRE
                    </span>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-[#13191D] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">
                            Name / Institution
                          </th>
                          <th className="text-left font-medium px-3 py-2">
                            Year / Kind
                          </th>
                          <th className="text-right font-medium px-3 py-2">
                            Detail
                          </th>
                          <th className="text-right font-medium px-3 py-2">
                            Scope
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {HOUSEHOLD_SAMPLE.map((r) => (
                          <tr key={r.role}>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {r.role}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {r.birth}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {r.age}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
                              {r.note}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        <section
          id="fire-features"
          className="py-12 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
            <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
              01.
            </p>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Future forecast
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Adjust inflation, pre/post-retirement growth, safe withdrawal
              rate, tax drag, life events, and year overrides in real or nominal
              dollars.
            </p>
          </div>
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
            <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
              02.
            </p>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Portfolio &amp; institutions
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Organize Cash &amp; Savings, RRSP, TFSA, RESP, Non-Registered, and
              Term Deposit assets by financial institution and owner.
            </p>
          </div>
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
            <p className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
              03.
            </p>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Income &amp; expense worksheets
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Convert 12-month Cashflow history, infrequent expenses, employment
              streams, and CPP/OAS pensions directly into your projection.
            </p>
          </div>
        </section>

        <section
          id="fire-storage"
          className="py-12 border-t border-slate-200/80 dark:border-slate-800/80 grid md:grid-cols-2 gap-6"
        >
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Automatic Browser Storage
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Your projections, portfolio assets, and household worksheets
              auto-save locally inside your browser—kept cleanly separate from
              ClearCashflow storage.
            </p>
          </div>
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Portable FIRE Plan (.cfire.json)
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Back up or transfer your entire financial independence plan as a
              human-readable{" "}
              <span className="font-mono text-xs">.cfire.json</span> file
              anytime.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
