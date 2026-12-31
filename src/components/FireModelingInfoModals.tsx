import { Info, X } from "lucide-react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type { FireAssumptions } from "../types/fire";
import type {
  HistoricalBacktestSummary,
  ModelingYearPercentile,
  MonteCarloSummary,
} from "../utils/fireModeling";
import type { FireProjectionSummary } from "../utils/fireProjection";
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

export type ModelingInfoTopic =
  | "marketRegime"
  | "fanChart"
  | "milestoneCurve"
  | "milestoneTargetRetirement"
  | "milestoneHorizonAge"
  | "percentiles"
  | "histKpiSuccess"
  | "histKpiFiYear"
  | "histKpiMedian"
  | "histKpiWorst"
  | "histChart";

interface FireModelingInfoModalsProps {
  mode: "montecarlo" | "backtesting";
  activeInfoTopic: ModelingInfoTopic | null;
  onCloseInfoTopic: () => void;
  monteCarlo: MonteCarloSummary;
  historical: HistoricalBacktestSummary;
  deterministicProjection: FireProjectionSummary;
  effectiveAssumptions: FireAssumptions;
  effectiveWeights: { equityPct: number; bondPct: number; cashPct: number };
  isReal: boolean;
  fmt: (val: number) => string;
  retirementMilestoneRow: ModelingYearPercentile | null;
  horizonMilestoneRow: ModelingYearPercentile | null;
}

interface ModelingInfoContent {
  title: string;
  subtitle: string;
  items: Array<{ heading: string; body: string }>;
}

function buildMilestoneRetirementContent(
  monteCarlo: MonteCarloSummary,
  isReal: boolean,
  fmt: (val: number) => string,
  row: ModelingYearPercentile | null,
): ModelingInfoContent {
  const enteringBody = row
    ? `Your balance entering retirement determines how well your plan can absorb early market downturns once regular withdrawals begin. Your median entering balance is ${fmt(
        isReal ? row.p50Real : row.p50Nominal,
      )} (with a 10th-percentile downside of ${fmt(
        isReal ? row.p10Real : row.p10Nominal,
      )}).`
    : "Your balance entering retirement determines how well your plan absorbs early market downturns once withdrawals start.";

  return {
    title: "Target Retirement Milestone",
    subtitle: row
      ? `Age ${row.age} (${row.year}) · Transition from accumulation to drawdown`
      : "Transition from accumulation to retirement drawdown",
    items: [
      {
        heading: "What this milestone measures",
        body: row
          ? `Snapshots your projected portfolio across all ${monteCarlo.trialCount.toLocaleString()} trials in ${row.year} (Age ${row.age}), right as you reach your target retirement age after pre-retirement savings, investment growth, and early cashflows.`
          : "Snapshots your projected portfolio in the year you reach your target retirement age.",
      },
      {
        heading: "Why it matters (sequence-of-returns risk)",
        body: enteringBody,
      },
      {
        heading: "Funded Odds at Target Retirement",
        body: row
          ? `${row.survivalPct.toFixed(1)}% of simulated trials kept a positive balance through Age ${row.age}. Any shortfall before this age reflects pre-retirement spending or lumpy expenses exceeding savings.`
          : "Percentage of simulated trials that still hold a positive balance when reaching target retirement age.",
      },
    ],
  };
}

function buildMilestoneHorizonContent(
  isReal: boolean,
  fmt: (val: number) => string,
  row: ModelingYearPercentile | null,
): ModelingInfoContent {
  const rangeBody = row
    ? `Multi-decade compounding creates a wide spread between tough markets (10th Pct: ${fmt(
        isReal ? row.p10Real : row.p10Nominal,
      )}), typical markets (Median: ${fmt(
        isReal ? row.p50Real : row.p50Nominal,
      )}), and strong markets (90th Pct: ${fmt(
        isReal ? row.p90Real : row.p90Nominal,
      )}).`
    : "Shows how multi-decade compounding widens the range between downside, median, and upside ending wealth.";

  return {
    title: "Horizon Age Milestone",
    subtitle: row
      ? `Age ${row.age} (${row.year}) · End-of-plan legacy & longevity check`
      : "End-of-plan portfolio longevity check",
    items: [
      {
        heading: "What this milestone measures",
        body: row
          ? `Shows the spread of ending balances in ${row.year} (Age ${row.age}), the final year of your Future Forecast plan after funding all retirement living expenses, infrequent costs, and pension/income offsets.`
          : "Shows the spread of ending balances in the final year of your Future Forecast plan.",
      },
      {
        heading: "Interpreting the ending range",
        body: rangeBody,
      },
      {
        heading: "Funded Odds at Horizon Age",
        body: row
          ? `${row.survivalPct.toFixed(1)}% of trials finished Age ${row.age} above $0—matching your overall Monte Carlo success rate. Anything above $0 here means your portfolio never depleted during your lifetime horizon.`
          : "Percentage of simulated trials that stayed above $0 through your full horizon age.",
      },
    ],
  };
}

function buildWorstCaseBody(
  worstCohort: HistoricalBacktestSummary["worstCohort"],
): string {
  if (!worstCohort) {
    return "Highlights the single toughest historical sequence tested for your plan.";
  }
  const suffix =
    !worstCohort.survived && worstCohort.depletionAge !== null
      ? ` In that era, the portfolio depleted at Age ${worstCohort.depletionAge}.`
      : " Even in that toughest historical era, your plan remained funded.";
  return `Highlights the ${worstCohort.startYear} cohort—the single hardest historical sequence for your plan.${suffix}`;
}

function buildModelingInfoContent(
  topic: ModelingInfoTopic,
  params: {
    monteCarlo: MonteCarloSummary;
    historical: HistoricalBacktestSummary;
    deterministicProjection: FireProjectionSummary;
    effectiveAssumptions: FireAssumptions;
    isReal: boolean;
    fmt: (val: number) => string;
    retirementMilestoneRow: ModelingYearPercentile | null;
    horizonMilestoneRow: ModelingYearPercentile | null;
  },
): ModelingInfoContent {
  const {
    monteCarlo,
    historical,
    deterministicProjection,
    effectiveAssumptions,
    isReal,
    fmt,
    retirementMilestoneRow,
    horizonMilestoneRow,
  } = params;

  switch (topic) {
    case "marketRegime":
      return {
        title: "Market Regime Presets",
        subtitle:
          "How return, volatility, and correlation assumptions shape Monte Carlo trials",
        items: [
          {
            heading: "What a market regime controls",
            body: "Each preset fills expected annual nominal returns (Equities, Bonds, Cash), annual volatility (σ%), inflation swings, and equity–bond correlation in one click while keeping your asset mix and trial count unchanged.",
          },
          {
            heading: "Pessimistic, Moderate & Optimistic",
            body: "Pessimistic (5.5% eq / 21% vol, 3.0% bond) stress-tests sluggish growth, deeper drawdowns, and higher inflation swings. Moderate (7.5% eq / 16% vol, 4.0% bond) reflects balanced forward expectations. Optimistic (10.0% eq / 14.5% vol, 5.0% bond) models strong market tailwinds with calmer volatility.",
          },
          {
            heading: "Historical & stress benchmarks",
            body: "Long-Term Average mirrors 20th-century nominal averages (8.5% eq / 4.2% bond), Moderated Forward pairs slightly lower equity returns with steadier bonds (7.2% / 4.5%), and High-Vol Stress models stagflation-style turbulence (6.5% / 3.5% with 2.5% inflation swings). You can fine-tune any field above after selecting a preset.",
          },
        ],
      };
    case "fanChart":
      return {
        title: "Monte Carlo Percentile Fan Chart",
        subtitle: `How to read the ${monteCarlo.trialCount.toLocaleString()} simulated paths`,
        items: [
          {
            heading: "Shaded outcome cones",
            body: "The dark inner band (P25–P75) holds the middle 50% of simulated outcomes. The lighter outer band (P10–P90) captures 80% of all trials—leaving only the worst 10% below and best 10% above.",
          },
          {
            heading: "Median line & sample trials",
            body: 'The bold line tracks the median (50th percentile) portfolio each year. Toggle "Show sample trial paths" to see individual bumpy market sequences instead of smooth averages.',
          },
          {
            heading: "FI Target & survival odds",
            body: "The dashed green line marks your FI target. Hover or tap any year along the chart to inspect exact P10, P50, and P90 balances plus the percentage of trials still above $0.",
          },
        ],
      };
    case "milestoneCurve":
      return {
        title: "Distribution Milestone Curves",
        subtitle: "Visualizing the range of possible balances at key ages",
        items: [
          {
            heading: "What the bell shape shows",
            body: "Each curve turns the simulated outcomes at Target Retirement and Horizon Age into a probability shape. Taller regions near the center represent the most likely balances, while lower tails show rarer downside or upside outcomes.",
          },
          {
            heading: "Why it can look skewed",
            body: "Compound returns naturally stretch upside tails further to the right while portfolio balances cannot drop below $0. The curve is anchored directly to your real P10, P25, P50, P75, and P90 values so its shape reflects that asymmetry.",
          },
          {
            heading: "Reading the shaded bands",
            body: "The dark center covers P25–P75 (middle 50%), the lighter band spans P10–P90 (80% of outcomes), rose marks the bottom 10% tail, and green marks the top 10% tail. Hover or tap anywhere along a curve to inspect the exact dollar balance and approximate percentile.",
          },
        ],
      };
    case "milestoneTargetRetirement":
      return buildMilestoneRetirementContent(
        monteCarlo,
        isReal,
        fmt,
        retirementMilestoneRow,
      );
    case "milestoneHorizonAge":
      return buildMilestoneHorizonContent(isReal, fmt, horizonMilestoneRow);
    case "percentiles":
      return {
        title: "Milestone Distribution Percentiles",
        subtitle: "What P10, P25, P50, P75, and P90 mean for your plan",
        items: [
          {
            heading: "10th Pct (Downside)",
            body: "90% of simulated outcomes ended higher than this value, and only 10% ended lower. Think of it as a stressful market sequence.",
          },
          {
            heading: "25th Pct & 75th Pct",
            body: "Together they frame the middle half of outcomes—25% finished below P25, 50% finished between P25 and P75, and 25% finished above P75.",
          },
          {
            heading: "Median (50th Pct)",
            body: "The exact midpoint: half of all simulations finished above this balance and half finished below. Unlike a simple average, the median is not skewed by extreme outlier booms.",
          },
          {
            heading: "90th Pct (Upside)",
            body: "Only 10% of simulated outcomes finished higher than this balance—representing unusually favorable multi-decade market returns.",
          },
        ],
      };
    case "histKpiSuccess":
      return {
        title: "Historical Success Rate",
        subtitle: `Share of historical market eras funded through Age ${historical.horizonAge}`,
        items: [
          {
            heading: "What it measures",
            body: `Replays your plan starting in ${historical.totalCohorts} historical market years from 1928–2024. The percentage shows how many of those eras kept your portfolio above $0 through your Horizon Age (${historical.survivedCount}/${historical.totalCohorts} survived).`,
          },
          {
            heading: "Comparing to your SWR baseline",
            body: `The subtitle shows whether your steady-return baseline at ${effectiveAssumptions.safeWithdrawalRatePct}% SWR remains funded over the same horizon, so you can quickly compare steady expectations against real market history.`,
          },
        ],
      };
    case "histKpiFiYear":
      return {
        title: "Historical FI Year Range (P10–P90)",
        subtitle:
          "When your portfolio reached Financial Independence across history",
        items: [
          {
            heading: "Range across historical starts",
            body: `Shows the 10th to 90th percentile calendar year (and ages) when cohorts crossed your FI Target (${fmt(deterministicProjection.fiTargetToday)}). Early years reflect strong bull markets; later years reflect early downturns or high inflation.`,
          },
          {
            heading: "Why cohorts differ",
            body: "Even with identical savings and spending, the sequence of early market returns shifts when your portfolio first crosses the FI threshold.",
          },
        ],
      };
    case "histKpiMedian":
      return {
        title: "Median Terminal Balance",
        subtitle: `Middle historical outcome at Horizon Age ${historical.horizonAge}`,
        items: [
          {
            heading: "Half above, half below",
            body: "The median (50th percentile) is the middle ending balance across all tested historical start years—avoiding distortion from extreme historical boom decades.",
          },
          {
            heading: "P10 and P90 range",
            body: "P10 highlights a tough historical outcome (only 10% ended lower), while P90 highlights a strong historical outcome (only 10% ended higher).",
          },
        ],
      };
    case "histKpiWorst":
      return {
        title: "Worst Case Balance",
        subtitle: "Lowest ending outcome across all tested historical eras",
        items: [
          {
            heading: "Stress-test floor",
            body: buildWorstCaseBody(historical.worstCohort),
          },
          {
            heading: "Interactive highlight",
            body: "Click the balance on this card to jump straight to that worst-case cohort on both the fan chart and distribution curves.",
          },
        ],
      };
    case "histChart":
      return {
        title: "Rolling Historical Market Cohorts",
        subtitle: `How to read the ${historical.totalCohorts} historical market paths`,
        items: [
          {
            heading: "Historical percentile bands",
            body: "Each vertical slice shows the spread of portfolio balances across real historical start years (1928–2024). The darker band covers P25–P75 (middle 50%), the lighter band covers P10–P90 (80%), and the solid teal line marks the median.",
          },
          {
            heading: "Highlighting a specific era",
            body: "Use the crisis buttons above the chart (like 1929, 1966, or 2008) or click any row in the cohorts table below to trace that exact historical path against the overall envelope.",
          },
          {
            heading: "Include recent cohorts (wrap)",
            body: "When checked, recent start years (such as 2000 or 2010) continue past 2024 by wrapping back into 1928 so they still run for your full horizon span. Uncheck it to inspect only uninterrupted sequential periods.",
          },
        ],
      };
  }
}

export function FireModelingInfoModals({
  mode: _mode,
  activeInfoTopic,
  onCloseInfoTopic,
  monteCarlo,
  historical,
  deterministicProjection,
  effectiveAssumptions,
  effectiveWeights: _effectiveWeights,
  isReal,
  fmt,
  retirementMilestoneRow,
  horizonMilestoneRow,
}: FireModelingInfoModalsProps) {
  useEscapeKey(activeInfoTopic !== null, () => {
    onCloseInfoTopic();
  });

  const infoContent = activeInfoTopic
    ? buildModelingInfoContent(activeInfoTopic, {
        monteCarlo,
        historical,
        deterministicProjection,
        effectiveAssumptions,
        isReal,
        fmt,
        retirementMilestoneRow,
        horizonMilestoneRow,
      })
    : null;

  return (
    <>
      {/* Comprehensive Methodology Info Popout */}
      {/* Contextual Chart & Percentile Info Popover */}
      {infoContent && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modeling-info-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseInfoTopic();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCloseInfoTopic();
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-lg`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <Info className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="modeling-info-modal-title" className={MODAL_TITLE}>
                    {infoContent.title}
                  </h3>
                  <p className={MODAL_SUBTITLE}>{infoContent.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseInfoTopic}
                aria-label="Close explanation"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}
            >
              {infoContent.items.map((item) => (
                <div
                  key={item.heading}
                  className="bg-slate-50/70 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1"
                >
                  <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                    {item.heading}
                  </h4>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>

            <div className={MODAL_FOOTER}>
              <span />
              <button
                type="button"
                onClick={onCloseInfoTopic}
                className={MODAL_PRIMARY_BTN}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
