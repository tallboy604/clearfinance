import {
  ArrowRight,
  Banknote,
  Hourglass,
  Info,
  Landmark,
  PieChart,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Sunset,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type { FireAssumptions, FireModelingSettings } from "../types/fire";
import type {
  HistoricalBacktestSummary,
  MonteCarloSummary,
  TrinitySummary,
} from "../utils/fireModeling";
import type { FireProjectionSummary } from "../utils/fireProjection";
import type { FireProjectionSubTab } from "../utils/urlRouting";
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";

export type ProjectionControlInfoKey =
  | "retirementAge"
  | "horizonAge"
  | "startingBalance"
  | "annualIncome"
  | "annualExpenses"
  | "swr"
  | "dollarBasis"
  | "assetMix";

export type ProjectionModelInfoKey =
  "basic" | "trinity" | "montecarlo" | "backtesting";

interface FireProjectionInfoModalsProps {
  activeControlInfo: ProjectionControlInfoKey | null;
  activeModelInfo: ProjectionModelInfoKey | null;
  isModelsDetailOpen: boolean;
  onCloseControlInfo: () => void;
  onCloseModelInfo: () => void;
  onCloseModelsDetail: () => void;
  onSelectSubTab: (tab: FireProjectionSubTab) => void;
  displayedHorizonAge: number;
  horizonYear: number;
  horizonSpanYears: number;
  minHorizonAge: number;
  effectiveAssumptions: FireAssumptions;
  effectiveStartingPortfolio: number;
  portfolioBalance: number;
  currentMaxWithdrawal: number;
  isReal: boolean;
  modelingSettings: FireModelingSettings;
  effectiveWeights: { equityPct: number; bondPct: number; cashPct: number };
  projection: FireProjectionSummary;
  trinity: TrinitySummary;
  monteCarlo: MonteCarloSummary;
  historical: HistoricalBacktestSummary;
  sources: {
    incomeOverridden: boolean;
    incomeFromEmployment: boolean;
    hasEmploymentWorksheet: boolean;
    activeEmploymentCount: number;
    normalAnnualIncome: number;
    expensesOverridden: boolean;
    expensesFromWorksheet: boolean;
    hasExpenseWorksheet: boolean;
    normalAnnualExpenses: number;
  };
  fmt: (val: number) => string;
}

function buildInfoMaps({
  displayedHorizonAge,
  horizonYear,
  horizonSpanYears,
  minHorizonAge,
  effectiveAssumptions,
  effectiveStartingPortfolio,
  portfolioBalance,
  currentMaxWithdrawal,
  isReal,
  modelingSettings,
  effectiveWeights,
  projection,
  trinity,
  monteCarlo,
  historical,
  sources,
  fmt,
}: FireProjectionInfoModalsProps) {
  const controlInfoMap: Record<
    ProjectionControlInfoKey,
    {
      title: string;
      subtitle: string;
      icon: ReactNode;
      overview: string;
      modelUsage: Array<{ model: string; detail: string }>;
      note?: string;
    }
  > = {
    retirementAge: {
      title: "Retirement Age",
      subtitle: `Target retirement at Age ${effectiveAssumptions.targetRetirementAge} (${new Date().getFullYear() + Math.max(0, Math.round(effectiveAssumptions.targetRetirementAge - effectiveAssumptions.currentAge))} · ${trinity.retirementSpanYears}-yr retirement span)`,
      icon: <Sunset className="w-4 h-4" />,
      overview: `Marks the age when you transition from working/accumulating into retirement (defaults to 60). Raising it above Horizon Age automatically extends Horizon Age. Individual employment streams on the Income Worksheet stop at this age unless you enable "Continue after retirement" on a stream.`,
      modelUsage: [
        {
          model: "Basic",
          detail: `Stops employment streams (unless marked "Continue after retirement"), switches recurring spending to your Retire Spending % (${effectiveAssumptions.retirementExpenseRatioPct}%), switches growth from Pre- to Post-Retirement Return, and drives the At Retirement KPI.`,
        },
        {
          model: "Trinity Study",
          detail: `Picks the projected Portfolio at Retirement balance and sets the rolling historical withdrawal duration to ${trinity.retirementSpanYears} years (Age ${trinity.targetRetirementAge} through Age ${displayedHorizonAge}).`,
        },
        {
          model: "Monte Carlo",
          detail: `Used inside the year-by-year net cashflow schedule to toggle Retire Spending %, stop default employment income, and measure portfolio balance at Age ${effectiveAssumptions.targetRetirementAge}.`,
        },
        {
          model: "Back Test",
          detail: `Used inside the exact same annual net cashflow schedule replayed across all ${historical.totalCohorts} historical eras to toggle Retire Spending % and stop default employment income.`,
        },
      ],
      note: 'Want to model part-time consulting, phased retirement, or a spouse working longer? Edit that stream on the Income Worksheet and turn on "Continue after retirement" (with an optional End Year).',
    },
    horizonAge: {
      title: "Horizon Age",
      subtitle: `Shared finish line at Age ${displayedHorizonAge} (${horizonYear} · ${horizonSpanYears} yrs)`,
      icon: <Hourglass className="w-4 h-4" />,
      overview: `Sets the final age your portfolio must support—currently Age ${displayedHorizonAge} (${horizonYear}), spanning ${horizonSpanYears} years from today. Must stay at or above your Retirement Age (Age ${minHorizonAge}).`,
      modelUsage: [
        {
          model: "Basic",
          detail: `Simulates steady returns year-by-year from today through Age ${displayedHorizonAge} and checks whether your balance survives every year or hits a depletion age.`,
        },
        {
          model: "Trinity Study",
          detail: `Sets the retirement withdrawal duration to ${trinity.retirementSpanYears} years (Age ${trinity.targetRetirementAge} through Age ${displayedHorizonAge}) when scoring rolling historical SWR survival.`,
        },
        {
          model: "Monte Carlo",
          detail: `Sets the ${horizonSpanYears}-year simulation length for all ${monteCarlo.trialCount.toLocaleString()} trials; a trial counts as successful only if wealth stays above $0 through Age ${displayedHorizonAge}.`,
        },
        {
          model: "Back Test",
          detail: `Sets each historical cohort window to ${horizonSpanYears} years from your current age through Age ${displayedHorizonAge}, wrapping past the dataset end if needed.`,
        },
      ],
    },
    startingBalance: {
      title: "Starting Balance",
      subtitle:
        effectiveAssumptions.startingPortfolioOverride !== null
          ? `Custom override (${fmt(effectiveStartingPortfolio)}) vs live Portfolio (${fmt(portfolioBalance)})`
          : `Synced to live Portfolio balance (${fmt(portfolioBalance)})`,
      icon: <Landmark className="w-4 h-4" />,
      overview:
        effectiveAssumptions.startingPortfolioOverride !== null
          ? `Using a custom what-if starting balance of ${fmt(effectiveStartingPortfolio)} instead of your live Portfolio total (${fmt(portfolioBalance)}). Clear or click Reset anytime to restore your live accounts.`
          : `Synced automatically from your live Portfolio balance (${fmt(portfolioBalance)}). Enter any custom amount to run temporary what-if tests without changing saved accounts.`,
      modelUsage: [
        {
          model: "Basic",
          detail:
            "Sets the Year 1 opening balance before applying annual cashflows, life events, and steady expected investment growth.",
        },
        {
          model: "Trinity Study",
          detail:
            "Compares your current balance directly against your FI Target today and anchors the projection used to estimate your Portfolio at Retirement.",
        },
        {
          model: "Monte Carlo",
          detail: `Initializes every one of the ${monteCarlo.trialCount.toLocaleString()} randomized lifetime trials at this exact Year 1 balance.`,
        },
        {
          model: "Back Test",
          detail: `Sets the identical Year 1 starting portfolio across all ${historical.totalCohorts} historical market starting years.`,
        },
      ],
    },
    annualIncome: {
      title: "Annual Income",
      subtitle: sources.incomeOverridden
        ? `Custom override (${fmt(effectiveAssumptions.annualIncome)}/yr)`
        : sources.incomeFromEmployment
          ? `Synced from Income Worksheet (${sources.activeEmploymentCount} stream${sources.activeEmploymentCount === 1 ? "" : "s"})`
          : `Pre-retirement baseline (${fmt(effectiveAssumptions.annualIncome)}/yr)`,
      icon: <Banknote className="w-4 h-4" />,
      overview: sources.hasEmploymentWorksheet
        ? `Your baseline employment income comes from your Income Worksheet streams (${fmt(sources.normalAnnualIncome)}/yr). Enter a custom value here for quick what-if scenarios, or click Reset to return to your sheet.`
        : `Your baseline pre-retirement gross annual employment income in today's dollars (${fmt(effectiveAssumptions.annualIncome)}/yr), growing at ${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%/yr until retirement—or add itemized streams in the Income Worksheet.`,
      modelUsage: [
        {
          model: "Basic",
          detail:
            "Combined with pensions, windfalls, and taxes to calculate how much surplus cash gets invested each working year (or any pre-retirement shortfall withdrawn).",
        },
        {
          model: "Trinity Study",
          detail:
            "Not added directly inside the post-retirement Trinity withdrawal table, but shapes your projected Portfolio at Retirement via pre-retirement savings.",
        },
        {
          model: "Monte Carlo",
          detail:
            "Feeds your real annual net cashflow schedule so pre-retirement savings compound across randomized returns and inflation before withdrawals begin.",
        },
        {
          model: "Back Test",
          detail:
            "Feeds the same annual net cashflow schedule into every historical cohort, testing how working-year savings interact with real historical crashes and booms.",
        },
      ],
    },
    annualExpenses: {
      title: "Annual Expenses",
      subtitle: sources.expensesOverridden
        ? `Custom override (${fmt(effectiveAssumptions.annualExpenses)}/yr)`
        : sources.expensesFromWorksheet
          ? `Synced from Expense Worksheet (${fmt(effectiveAssumptions.annualExpenses)}/yr)`
          : `Living expenses baseline (${fmt(effectiveAssumptions.annualExpenses)}/yr)`,
      icon: <ReceiptText className="w-4 h-4" />,
      overview: sources.hasExpenseWorksheet
        ? `Pulled from your Expense Worksheet recurring and amortized periodic spending (${fmt(sources.normalAnnualExpenses)}/yr). Set an override here to test a leaner or fuller lifestyle budget.`
        : `Your baseline annual household spending in today's dollars (${fmt(effectiveAssumptions.annualExpenses)}/yr), scaled in retirement by Retire Spending (${effectiveAssumptions.retirementExpenseRatioPct}%) and Retirement Tax (${effectiveAssumptions.retirementTaxRatePct}%).`,
      modelUsage: [
        {
          model: "Basic",
          detail: `Subtracted annually from cashflow (including Expense Worksheet periodic costs) and sets your FI Target (${fmt(projection.fiTargetToday)} = Annual Retirement Need ÷ ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% SWR).`,
        },
        {
          model: "Trinity Study",
          detail: `Directly sets your projected retirement spending need (${fmt(trinity.annualRetirementNeedToday)}/yr after tax) and required withdrawal rate (WR) compared against your ${trinity.swrPct}% SWR capacity.`,
        },
        {
          model: "Monte Carlo",
          detail:
            "Drives annual retirement withdrawals across every simulated path and sets the FI Target milestone tracked for FI Success % and FI timing percentiles.",
        },
        {
          model: "Back Test",
          detail:
            "Drives real cash outflows replayed through historical bear markets and inflation spikes, and defines the FI Target milestone across every historical cohort.",
        },
      ],
    },
    swr: {
      title: "Withdrawal Rate (SWR)",
      subtitle: `Currently ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% (${(100 / Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct)).toFixed(1)}× expenses FI target)`,
      icon: <ShieldCheck className="w-4 h-4" />,
      overview: `Defines your target Safe Withdrawal Rate—currently ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% (${fmt(currentMaxWithdrawal)}/yr initial draw on today's balance). Lower rates increase safety margins; higher rates lower your FI Target.`,
      modelUsage: [
        {
          model: "Basic",
          detail: `Sets your FI Target (${fmt(projection.fiTargetToday)}), Coast FIRE target, FI progress percentage, and projected FI Year/Age. Year-by-year table cashflows still follow your actual modeled expenses.`,
        },
        {
          model: "Trinity Study",
          detail: `Core benchmark input: computes your Safe Withdrawal Capacity at retirement (${fmt(trinity.retirementSwrCapacity)}/yr) and scores how often a fixed inflation-adjusted ${trinity.swrPct}% draw survived ${trinity.retirementSpanYears}-year historical spans.`,
        },
        {
          model: "Monte Carlo",
          detail:
            "Sets the FI Target wealth threshold used to measure FI Success % and P10/Median/P90 FI Years; trial withdrawals still use your modeled cashflows.",
        },
        {
          model: "Back Test",
          detail:
            "Sets the FI Target threshold tracked across historical cohorts (FI Success % and Median FI Year); cohort withdrawals still use your modeled cashflows.",
        },
      ],
    },
    dollarBasis: {
      title: "Dollar Basis",
      subtitle: isReal
        ? "Currently viewing Today's Dollars (real purchasing power)"
        : "Currently viewing Future Nominal dollars (includes inflation)",
      icon: <SlidersHorizontal className="w-4 h-4" />,
      overview: isReal
        ? "Today's Dollars strip out future inflation so every projected balance, income, and expense figure reflects what money buys right now."
        : "Future Nominal shows the actual larger future dollar numbers you would expect on future statements after compounding inflation.",
      modelUsage: [
        {
          model: "Basic",
          detail:
            "Converts projected portfolio balances, cashflows, and FI Target lines in charts and tables using your Parameters Inflation Rate without altering depletion or FI timing.",
        },
        {
          model: "Trinity Study",
          detail:
            "Formats FI Target, Retirement Portfolio, and SWR budgets in real or nominal dollars; SWR percentages and historical success rates remain unchanged.",
        },
        {
          model: "Monte Carlo",
          detail:
            "Displays percentile bands (P10–P90), sample trajectories, and terminal balances in either constant purchasing power or each trial’s compounded random inflation.",
        },
        {
          model: "Back Test",
          detail:
            "Scales every historical cohort trajectory and FI Target line by either constant today’s dollars or cumulative historical inflation for that era.",
        },
      ],
      note: "Switching Dollar Basis changes display units only—survival odds and FI readiness never change.",
    },
    assetMix: {
      title: "Asset Mix",
      subtitle: `${effectiveWeights.equityPct.toFixed(0)}% Equities · ${effectiveWeights.bondPct.toFixed(0)}% Bonds · ${effectiveWeights.cashPct.toFixed(0)}% Cash (${modelingSettings.usePortfolioMix ? "Portfolio-synced" : "Custom override"})`,
      icon: <PieChart className="w-4 h-4" />,
      overview: `Your allocation across Equities (${effectiveWeights.equityPct.toFixed(0)}%), Bonds (${effectiveWeights.bondPct.toFixed(0)}%), and Cash (${effectiveWeights.cashPct.toFixed(0)}%). Custom Override lets you stress-test different allocations without touching your saved holdings (auto-normalized to 100%).`,
      modelUsage: [
        {
          model: "Basic",
          detail:
            "Shown as portfolio context only—Basic calculates growth directly from your explicit Pre-Retirement and Post-Retirement Return settings in Parameters rather than blending asset weights.",
        },
        {
          model: "Trinity Study",
          detail:
            "Weights historical annual Equity, Bond, and Cash returns directly when scoring historical survival for both your target SWR and implied retirement withdrawal rate.",
        },
        {
          model: "Monte Carlo",
          detail:
            "Blends expected returns, standard deviations, and equity-bond correlation across these three asset classes to generate randomized annual returns in every trial.",
        },
        {
          model: "Back Test",
          detail:
            "Blends actual historical annual Equity, Bond, and Cash returns year-by-year across every historical market cohort.",
        },
      ],
    },
  };

  const modelInfoMap: Record<
    ProjectionModelInfoKey,
    {
      title: string;
      subtitle: string;
      paragraphs: string[];
      ctaLabel?: string;
      ctaTab?: FireProjectionSubTab;
    }
  > = {
    basic: {
      title: "Basic Projection",
      subtitle: `Deterministic steady-return forecast through Age ${displayedHorizonAge}`,
      paragraphs: [
        "Applies your expected pre- and post-retirement returns, fixed inflation, tax rate, income streams, expenses, and one-time life events evenly each year.",
        "Best for understanding your year-by-year budget baseline and checking exact cashflows. Because real markets swing up and down, always cross-check this result against Monte Carlo and Back Test.",
      ],
      ctaLabel: "Explore Basic",
      ctaTab: "basic",
    },
    trinity: {
      title: `Trinity Study (${trinity.swrPct}% Rule)`,
      subtitle: `${trinity.retirementSpanYears}-year safe withdrawal benchmark`,
      paragraphs: [
        `Tests the classic Safe Withdrawal Rate (SWR) rule: withdrawing ${trinity.swrPct}% of your portfolio at retirement (Age ${trinity.targetRetirementAge}), then adjusting that amount for inflation each year.`,
        `SWR (${trinity.swrPct}% at Ret.) shows your annual safe withdrawal budget (${fmt(trinity.retirementSwrCapacity)}/yr in today's dollars), while WR shows your projected annual retirement spending need including tax (${fmt(trinity.annualRetirementNeedToday)}/yr).`,
        `Historic @ ${trinity.swrPct}% SWR shows how often this withdrawal rate survived rolling historical market periods (${trinity.historicalBenchmarkSuccessPct.toFixed(1)}%).`,
      ],
      ctaLabel: "Adjust SWR",
      ctaTab: "basic",
    },
    montecarlo: {
      title: "Monte Carlo Simulation",
      subtitle: `${monteCarlo.trialCount.toLocaleString()} randomized return paths through Age ${displayedHorizonAge}`,
      paragraphs: [
        `Generates ${monteCarlo.trialCount.toLocaleString()} randomized lifetime market sequences based on your portfolio mix (${effectiveWeights.equityPct.toFixed(0)}% equities, ${effectiveWeights.bondPct.toFixed(0)}% bonds, ${effectiveWeights.cashPct.toFixed(0)}% cash), expected returns, volatility, and inflation variance.`,
        "Captures sequence-of-returns risk—how early downturns during retirement affect longevity. Your success rate is the share of simulated lifetimes that stay above zero through your Horizon Age.",
      ],
      ctaLabel: "Explore Monte Carlo",
      ctaTab: "montecarlo",
    },
    backtesting: {
      title: "Back Test",
      subtitle: `${historical.totalCohorts} real-world market cohorts through Age ${displayedHorizonAge}`,
      paragraphs: [
        `Replays your exact plan starting in ${historical.totalCohorts} historical market years across nearly a century of actual returns and inflation—including crashes, stagflation, and bull markets.`,
        `Instead of assuming random curves, this stress-tests whether your savings and withdrawal plan would have survived real historical sequences (${historical.survivedCount}/${historical.totalCohorts} eras survived).`,
      ],
      ctaLabel: "Explore Back Test",
      ctaTab: "backtesting",
    },
  };
  return { controlInfoMap, modelInfoMap };
}

export function FireProjectionInfoModals(props: FireProjectionInfoModalsProps) {
  const {
    activeControlInfo,
    activeModelInfo,
    isModelsDetailOpen,
    onCloseControlInfo,
    onCloseModelInfo,
    onCloseModelsDetail,
    onSelectSubTab,
  } = props;

  useEscapeKey(
    activeControlInfo !== null ||
      activeModelInfo !== null ||
      isModelsDetailOpen,
    () => {
      onCloseControlInfo();
      onCloseModelInfo();
      onCloseModelsDetail();
    },
  );

  const { controlInfoMap, modelInfoMap } = buildInfoMaps(props);
  const controlInfo = activeControlInfo
    ? controlInfoMap[activeControlInfo]
    : null;
  const modelInfo = activeModelInfo ? modelInfoMap[activeModelInfo] : null;

  return (
    <>
      {controlInfo && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="control-info-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseControlInfo();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCloseControlInfo();
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-xl`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>{controlInfo.icon}</span>
                <div className="min-w-0">
                  <h3 id="control-info-modal-title" className={MODAL_TITLE}>
                    About {controlInfo.title}
                  </h3>
                  <p className={MODAL_SUBTITLE}>{controlInfo.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseControlInfo}
                aria-label={`Close ${controlInfo.title} explanation`}
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`${MODAL_BODY} space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}
            >
              <p>{controlInfo.overview}</p>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  How each model uses this
                </p>
                <div className="space-y-1.5">
                  {controlInfo.modelUsage.map((entry) => (
                    <div
                      key={entry.model}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] px-3 py-2"
                    >
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        {entry.model}
                      </p>
                      <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                        {entry.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {controlInfo.note && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {controlInfo.note}
                </p>
              )}
            </div>

            <div className={MODAL_FOOTER}>
              <span />
              <button
                type="button"
                onClick={onCloseControlInfo}
                className={MODAL_PRIMARY_BTN}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {modelInfo && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="model-info-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseModelInfo();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCloseModelInfo();
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-md`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <Info className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="model-info-modal-title" className={MODAL_TITLE}>
                    {modelInfo.title}
                  </h3>
                  <p className={MODAL_SUBTITLE}>{modelInfo.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModelInfo}
                aria-label="Close model explanation"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}
            >
              {modelInfo.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>

            <div className={MODAL_FOOTER}>
              {modelInfo.ctaTab && modelInfo.ctaLabel ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetTab = modelInfo.ctaTab;
                    if (!targetTab) return;
                    onCloseModelInfo();
                    onSelectSubTab(targetTab);
                  }}
                  className="min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>{modelInfo.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onCloseModelInfo}
                className={MODAL_PRIMARY_BTN}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {isModelsDetailOpen && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="models-detail-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseModelsDetail();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCloseModelsDetail();
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-5xl`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <Info className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="models-detail-modal-title" className={MODAL_TITLE}>
                    Projection Models &amp; Input Guide
                  </h3>
                  <p className={MODAL_SUBTITLE}>
                    Strengths, weaknesses, and how every parameter feeds each
                    model
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModelsDetail}
                aria-label="Close projection models guide"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`${MODAL_BODY} space-y-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}
            >
              <div className="space-y-2.5">
                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Model Strengths &amp; Weaknesses
                  </h4>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    No single forecast predicts the future. Reviewing all four
                    lenses together separates clean budget math from market
                    volatility and real historical stress.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      title: "Basic Projection",
                      subtitle: "Deterministic steady returns & cashflows",
                      strengths:
                        "Transparent year-by-year accounting of exact employment streams, taxes, CPP/OAS pensions, periodic expenses, windfalls, and per-year overrides. Ideal for verifying budget mechanics and FI math.",
                      weaknesses:
                        "Assumes identical smooth returns and fixed inflation every year—completely hides market volatility and sequence-of-returns risk.",
                      tab: "basic" as FireProjectionSubTab,
                      actionLabel: "Open Basic",
                    },
                    {
                      title: "Trinity Study (SWR)",
                      subtitle:
                        "Historical fixed safe withdrawal rate benchmark",
                      strengths:
                        "Grounds your FI Target (Need ÷ SWR) in classic empirical safe withdrawal research. Simple pass/fail benchmark against long rolling historical periods.",
                      weaknesses:
                        "Assumes rigid inflation-adjusted withdrawals from retirement onward—ignores dynamic spending, changing post-retirement pensions, or uneven one-time outflows inside the SWR rule loop itself.",
                      tab: "basic" as FireProjectionSubTab,
                      actionLabel: "Check Basic & FI Target",
                    },
                    {
                      title: "Monte Carlo Simulation",
                      subtitle: "Stochastic probability paths by Asset Mix",
                      strengths:
                        "Quantifies sequence-of-returns risk across 1,000+ randomized return and inflation trajectories, revealing P10–P90 wealth bands, failure odds, and likely FI timing.",
                      weaknesses:
                        "Depends on assumed expected returns, volatilities, correlations, and log-normal curves; severe prolonged regimes or structural economic shifts can exceed modeled tails.",
                      tab: "montecarlo" as FireProjectionSubTab,
                      actionLabel: "Open Monte Carlo",
                    },
                    {
                      title: "Back Test",
                      subtitle: "Century of actual annual returns & CPI",
                      strengths:
                        "Stress-tests your real plan against authentic historical crises—1929 Depression, 1970s stagflation, dot-com bust, 2008—preserving real multi-year crash and inflation clusters.",
                      weaknesses:
                        "Past market regimes may not repeat identically; overlapping historical eras share major shocks, and long horizons wrap around when datasets reach the latest year.",
                      tab: "backtesting" as FireProjectionSubTab,
                      actionLabel: "Open Back Test",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h5 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {item.title}
                            </h5>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.subtitle}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onCloseModelsDetail();
                              onSelectSubTab(item.tab);
                            }}
                            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="space-y-1.5 text-[11.5px] leading-snug">
                          <div className="rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40 px-2.5 py-1.5">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                              Strengths:{" "}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {item.strengths}
                            </span>
                          </div>
                          <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 px-2.5 py-1.5">
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              Weaknesses:{" "}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {item.weaknesses}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    How Each Input Is Used Across Models
                  </h4>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Projection Parameters apply across models, while
                    market-return and Asset Mix inputs behave differently
                    depending on the methodology.
                  </p>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#161D22]">
                  <div className="overflow-x-auto thin-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[740px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3 w-[16%]">
                            Input / Parameter
                          </th>
                          <th className="py-2.5 px-3 w-[21%]">
                            Basic Projection
                          </th>
                          <th className="py-2.5 px-3 w-[21%]">Trinity Study</th>
                          <th className="py-2.5 px-3 w-[21%]">Monte Carlo</th>
                          <th className="py-2.5 px-3 w-[21%]">Back Test</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px] leading-snug align-top">
                        {[
                          {
                            input: "Retirement Age",
                            basic:
                              "Transitions spending to Retire Spending %, switches Pre→Post return, stops default employment streams, and anchors the At Retirement KPI.",
                            trinity:
                              "Picks Portfolio at Retirement and sets withdrawal span (Horizon Age − Retire Age + 1 years).",
                            mc: "Toggles Retire Spending % and stops default employment streams in the net cashflow schedule.",
                            bt: "Toggles Retire Spending % and stops default employment streams in the net cashflow schedule.",
                          },
                          {
                            input: "Horizon Age",
                            basic:
                              "End age of the deterministic year-by-year table; checks if balance lasts or depletes.",
                            trinity:
                              "Sets retirement benchmark duration (Horizon Age − Retire Age + 1 years).",
                            mc: "Simulation length from current age through Horizon Age for all randomized trials.",
                            bt: "Length of each historical cohort window (wraps to start of dataset if enabled).",
                          },
                          {
                            input: "Starting Balance",
                            basic:
                              "Sets Year 1 opening balance before annual cashflows and steady returns.",
                            trinity:
                              "Checked vs current FI Target; anchors projected Portfolio at Retirement.",
                            mc: "Identical Year 1 starting portfolio for every randomized trial.",
                            bt: "Identical Year 1 starting portfolio for every historical starting year.",
                          },
                          {
                            input: "Annual Income / Income Sheet",
                            basic:
                              'Applies employment streams until Retirement Age (unless marked "Continue after retirement") to compute annual surplus savings.',
                            trinity:
                              "Not added inside the post-retirement SWR loop; indirectly shapes projected Portfolio at Retirement.",
                            mc: "Feeds real annual net cashflow while random market returns apply.",
                            bt: "Feeds exact same annual net cashflow schedule into every historical era.",
                          },
                          {
                            input: "Annual Expenses / Expense Sheet",
                            basic:
                              "Drives living & periodic outflows each year and sets FI Target (Annual Retirement Need ÷ SWR).",
                            trinity:
                              "Sets projected retirement spending need (after Retire Spending % & tax) and implied withdrawal rate (WR).",
                            mc: "Drives annual retirement withdrawals and sets the FI Target wealth milestone.",
                            bt: "Drives real cash outflows replayed through historical bear markets and sets FI Target.",
                          },
                          {
                            input: "Withdrawal Rate (SWR)",
                            basic:
                              "Computes FI Target, Coast FIRE target, and FI progress % (table draws still use modeled expenses).",
                            trinity:
                              "Core benchmark rule: calculates SWR capacity and tests historical survival at that fixed rate.",
                            mc: "Sets FI Target line used for FI Success % and FI timing percentiles (draws follow expenses).",
                            bt: "Sets FI Target line used for historical FI Success % and median FI Year (draws follow expenses).",
                          },
                          {
                            input: "Dollar Basis (Today’s $ vs Nominal)",
                            basic:
                              "Converts charts & table figures via Parameters inflation; never changes FI age or survival.",
                            trinity:
                              "Formats FI Target, Retirement Portfolio, and SWR capacity without altering survival %.",
                            mc: "Converts percentile bands & sample trajectories using each trial’s simulated inflation.",
                            bt: "Converts cohort trajectories using cumulative historical CPI for each era.",
                          },
                          {
                            input: "Asset Mix (Eq / Bd / Cash)",
                            basic:
                              "Context only—Basic uses explicit Parameters Pre/Post returns instead of blending asset weights.",
                            trinity:
                              "Blends historical Equity, Bond, and Cash returns directly in rolling SWR tests.",
                            mc: "Weights expected returns, volatilities, and correlation to synthesize random returns.",
                            bt: "Blends actual historical annual Equity, Bond, and Cash returns year-by-year.",
                          },
                          {
                            input:
                              "Parameters (Inflation, Pre/Post Return, Retire Spending %)",
                            basic:
                              "Uses all four directly: Pre/Post returns grow wealth, Inflation scales nominal columns, Retire Spending scales retirement draws.",
                            trinity:
                              "Uses Retire Spending % for WR and fixed inflation/returns before retirement; post-retirement loop uses historical CPI & Asset Mix.",
                            mc: "Uses Inflation mean & Retire Spending %; ignores Basic Pre/Post returns (uses Asset Mix + Market Conditions).",
                            bt: "Uses Retire Spending % & pre-retirement timing; ignores Basic returns & fixed inflation (uses empirical returns & CPI).",
                          },
                          {
                            input: "Pensions, Windfalls & Taxes",
                            basic:
                              "Applies CPP/OAS/DB pensions, lump sums, retirement tax gross-up, and per-year overrides directly.",
                            trinity:
                              "Captured inside Portfolio at Retirement build-up; tax scales WR need, while rolling SWR loop tests pure constant portfolio draws.",
                            mc: "Included year-by-year in the cashflow schedule passed to every Monte Carlo trial.",
                            bt: "Included year-by-year in the cashflow schedule replayed across historical cohorts.",
                          },
                        ].map((row) => (
                          <tr
                            key={row.input}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-900/30 transition-colors"
                          >
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                              {row.input}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.basic}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.trinity}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.mc}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.bt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className={MODAL_FOOTER}>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any info icon inside Projection Parameters for live values
                from your plan.
              </span>
              <button
                type="button"
                onClick={onCloseModelsDetail}
                className={MODAL_PRIMARY_BTN}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
