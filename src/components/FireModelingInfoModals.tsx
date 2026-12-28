import { HelpCircle, Info, X } from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { FireAssumptions } from '../types/fire';
import {
  HistoricalBacktestSummary,
  ModelingYearPercentile,
  MonteCarloSummary,
} from '../utils/fireModeling';
import { FireProjectionSummary } from '../utils/fireProjection';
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
} from './modalStyles';

export type ModelingInfoTopic =
  | 'marketRegime'
  | 'fanChart'
  | 'milestoneCurve'
  | 'milestoneTargetRetirement'
  | 'milestoneHorizonAge'
  | 'percentiles'
  | 'histKpiSuccess'
  | 'histKpiFiYear'
  | 'histKpiMedian'
  | 'histKpiWorst'
  | 'histChart';

interface FireModelingInfoModalsProps {
  mode: 'montecarlo' | 'backtesting';
  showMethodModal: boolean;
  activeInfoTopic: ModelingInfoTopic | null;
  onCloseMethodModal: () => void;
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

export function FireModelingInfoModals({
  mode,
  showMethodModal,
  activeInfoTopic,
  onCloseMethodModal,
  onCloseInfoTopic,
  monteCarlo,
  historical,
  deterministicProjection,
  effectiveAssumptions,
  effectiveWeights,
  isReal,
  fmt,
  retirementMilestoneRow,
  horizonMilestoneRow,
}: FireModelingInfoModalsProps) {
  useEscapeKey(showMethodModal || activeInfoTopic !== null, () => {
    onCloseMethodModal();
    onCloseInfoTopic();
  });

  const infoContent = activeInfoTopic
    ? ({
        marketRegime: {
          title: 'Market Regime Presets',
          subtitle: 'How return, volatility, and correlation assumptions shape Monte Carlo trials',
          items: [
            {
              heading: 'What a market regime controls',
              body: 'Each preset fills expected annual nominal returns (Equities, Bonds, Cash), annual volatility (σ%), inflation swings, and equity–bond correlation in one click while keeping your asset mix and trial count unchanged.',
            },
            {
              heading: 'Pessimistic, Moderate & Optimistic',
              body: 'Pessimistic (5.5% eq / 21% vol, 3.0% bond) stress-tests sluggish growth, deeper drawdowns, and higher inflation swings. Moderate (7.5% eq / 16% vol, 4.0% bond) reflects balanced forward expectations. Optimistic (10.0% eq / 14.5% vol, 5.0% bond) models strong market tailwinds with calmer volatility.',
            },
            {
              heading: 'Historical & stress benchmarks',
              body: 'Long-Term Average mirrors 20th-century nominal averages (8.5% eq / 4.2% bond), Moderated Forward pairs slightly lower equity returns with steadier bonds (7.2% / 4.5%), and High-Vol Stress models stagflation-style turbulence (6.5% / 3.5% with 2.5% inflation swings). You can fine-tune any field above after selecting a preset.',
            },
          ],
        },
        fanChart: {
          title: 'Monte Carlo Percentile Fan Chart',
          subtitle: `How to read the ${monteCarlo.trialCount.toLocaleString()} simulated paths`,
          items: [
            {
              heading: 'Shaded outcome cones',
              body: 'The dark inner band (P25–P75) holds the middle 50% of simulated outcomes. The lighter outer band (P10–P90) captures 80% of all trials—leaving only the worst 10% below and best 10% above.',
            },
            {
              heading: 'Median line & sample trials',
              body: 'The bold line tracks the median (50th percentile) portfolio each year. Toggle "Show sample trial paths" to see individual bumpy market sequences instead of smooth averages.',
            },
            {
              heading: 'FI Target & survival odds',
              body: 'The dashed green line marks your FI target. Hover or tap any year along the chart to inspect exact P10, P50, and P90 balances plus the percentage of trials still above $0.',
            },
          ],
        },
        milestoneCurve: {
          title: 'Distribution Milestone Curves',
          subtitle: 'Visualizing the range of possible balances at key ages',
          items: [
            {
              heading: 'What the bell shape shows',
              body: 'Each curve turns the simulated outcomes at Target Retirement and Horizon Age into a probability shape. Taller regions near the center represent the most likely balances, while lower tails show rarer downside or upside outcomes.',
            },
            {
              heading: 'Why it can look skewed',
              body: 'Compound returns naturally stretch upside tails further to the right while portfolio balances cannot drop below $0. The curve is anchored directly to your real P10, P25, P50, P75, and P90 values so its shape reflects that asymmetry.',
            },
            {
              heading: 'Reading the shaded bands',
              body: 'The dark center covers P25–P75 (middle 50%), the lighter band spans P10–P90 (80% of outcomes), rose marks the bottom 10% tail, and green marks the top 10% tail. Hover or tap anywhere along a curve to inspect the exact dollar balance and approximate percentile.',
            },
          ],
        },
        milestoneTargetRetirement: {
          title: 'Target Retirement Milestone',
          subtitle: retirementMilestoneRow
            ? `Age ${retirementMilestoneRow.age} (${retirementMilestoneRow.year}) · Transition from accumulation to drawdown`
            : 'Transition from accumulation to retirement drawdown',
          items: [
            {
              heading: 'What this milestone measures',
              body: retirementMilestoneRow
                ? `Snapshots your projected portfolio across all ${monteCarlo.trialCount.toLocaleString()} trials in ${retirementMilestoneRow.year} (Age ${retirementMilestoneRow.age}), right as you reach your target retirement age after pre-retirement savings, investment growth, and early cashflows.`
                : 'Snapshots your projected portfolio in the year you reach your target retirement age.',
            },
            {
              heading: 'Why it matters (sequence-of-returns risk)',
              body: retirementMilestoneRow
                ? `Your balance entering retirement determines how well your plan can absorb early market downturns once regular withdrawals begin. Your median entering balance is ${fmt(
                    isReal ? retirementMilestoneRow.p50Real : retirementMilestoneRow.p50Nominal
                  )} (with a 10th-percentile downside of ${fmt(
                    isReal ? retirementMilestoneRow.p10Real : retirementMilestoneRow.p10Nominal
                  )}).`
                : 'Your balance entering retirement determines how well your plan absorbs early market downturns once withdrawals start.',
            },
            {
              heading: 'Funded Odds at Target Retirement',
              body: retirementMilestoneRow
                ? `${retirementMilestoneRow.survivalPct.toFixed(1)}% of simulated trials kept a positive balance through Age ${retirementMilestoneRow.age}. Any shortfall before this age reflects pre-retirement spending or lumpy expenses exceeding savings.`
                : 'Percentage of simulated trials that still hold a positive balance when reaching target retirement age.',
            },
          ],
        },
        milestoneHorizonAge: {
          title: 'Horizon Age Milestone',
          subtitle: horizonMilestoneRow
            ? `Age ${horizonMilestoneRow.age} (${horizonMilestoneRow.year}) · End-of-plan legacy & longevity check`
            : 'End-of-plan portfolio longevity check',
          items: [
            {
              heading: 'What this milestone measures',
              body: horizonMilestoneRow
                ? `Shows the spread of ending balances in ${horizonMilestoneRow.year} (Age ${horizonMilestoneRow.age}), the final year of your Life Horizon plan after funding all retirement living expenses, infrequent costs, and pension/income offsets.`
                : 'Shows the spread of ending balances in the final year of your Life Horizon plan.',
            },
            {
              heading: 'Interpreting the ending range',
              body: horizonMilestoneRow
                ? `Multi-decade compounding creates a wide spread between tough markets (10th Pct: ${fmt(
                    isReal ? horizonMilestoneRow.p10Real : horizonMilestoneRow.p10Nominal
                  )}), typical markets (Median: ${fmt(
                    isReal ? horizonMilestoneRow.p50Real : horizonMilestoneRow.p50Nominal
                  )}), and strong markets (90th Pct: ${fmt(
                    isReal ? horizonMilestoneRow.p90Real : horizonMilestoneRow.p90Nominal
                  )}).`
                : 'Shows how multi-decade compounding widens the range between downside, median, and upside ending wealth.',
            },
            {
              heading: 'Funded Odds at Horizon Age',
              body: horizonMilestoneRow
                ? `${horizonMilestoneRow.survivalPct.toFixed(1)}% of trials finished Age ${horizonMilestoneRow.age} above $0—matching your overall Monte Carlo success rate. Anything above $0 here means your portfolio never depleted during your lifetime horizon.`
                : 'Percentage of simulated trials that stayed above $0 through your full horizon age.',
            },
          ],
        },
        percentiles: {
          title: 'Milestone Distribution Percentiles',
          subtitle: 'What P10, P25, P50, P75, and P90 mean for your plan',
          items: [
            {
              heading: '10th Pct (Downside)',
              body: '90% of simulated outcomes ended higher than this value, and only 10% ended lower. Think of it as a stressful market sequence.',
            },
            {
              heading: '25th Pct & 75th Pct',
              body: 'Together they frame the middle half of outcomes—25% finished below P25, 50% finished between P25 and P75, and 25% finished above P75.',
            },
            {
              heading: 'Median (50th Pct)',
              body: 'The exact midpoint: half of all simulations finished above this balance and half finished below. Unlike a simple average, the median is not skewed by extreme outlier booms.',
            },
            {
              heading: '90th Pct (Upside)',
              body: 'Only 10% of simulated outcomes finished higher than this balance—representing unusually favorable multi-decade market returns.',
            },
          ],
        },
        histKpiSuccess: {
          title: 'Historical Success Rate',
          subtitle: `Share of historical market eras funded through Age ${historical.horizonAge}`,
          items: [
            {
              heading: 'What it measures',
              body: `Replays your plan starting in ${historical.totalCohorts} historical market years from 1928–2024. The percentage shows how many of those eras kept your portfolio above $0 through your Horizon Age (${historical.survivedCount}/${historical.totalCohorts} survived).`,
            },
            {
              heading: 'Comparing to your SWR baseline',
              body: `The subtitle shows whether your steady-return baseline at ${effectiveAssumptions.safeWithdrawalRatePct}% SWR remains funded over the same horizon, so you can quickly compare steady expectations against real market history.`,
            },
          ],
        },
        histKpiFiYear: {
          title: 'Historical FI Year Range (P10–P90)',
          subtitle: 'When your portfolio reached Financial Independence across history',
          items: [
            {
              heading: 'Range across historical starts',
              body: `Shows the 10th to 90th percentile calendar year (and ages) when cohorts crossed your FI Target (${fmt(deterministicProjection.fiTargetToday)}). Early years reflect strong bull markets; later years reflect early downturns or high inflation.`,
            },
            {
              heading: 'Why cohorts differ',
              body: 'Even with identical savings and spending, the sequence of early market returns shifts when your portfolio first crosses the FI threshold.',
            },
          ],
        },
        histKpiMedian: {
          title: 'Median Terminal Balance',
          subtitle: `Middle historical outcome at Horizon Age ${historical.horizonAge}`,
          items: [
            {
              heading: 'Half above, half below',
              body: 'The median (50th percentile) is the middle ending balance across all tested historical start years—avoiding distortion from extreme historical boom decades.',
            },
            {
              heading: 'P10 and P90 range',
              body: 'P10 highlights a tough historical outcome (only 10% ended lower), while P90 highlights a strong historical outcome (only 10% ended higher).',
            },
          ],
        },
        histKpiWorst: {
          title: 'Worst Case Balance',
          subtitle: 'Lowest ending outcome across all tested historical eras',
          items: [
            {
              heading: 'Stress-test floor',
              body: historical.worstCohort
                ? `Highlights the ${historical.worstCohort.startYear} cohort—the single hardest historical sequence for your plan.${
                    !historical.worstCohort.survived && historical.worstCohort.depletionAge !== null
                      ? ` In that era, the portfolio depleted at Age ${historical.worstCohort.depletionAge}.`
                      : ' Even in that toughest historical era, your plan remained funded.'
                  }`
                : 'Highlights the single toughest historical sequence tested for your plan.',
            },
            {
              heading: 'Interactive highlight',
              body: 'Click the balance on this card to jump straight to that worst-case cohort on both the fan chart and distribution curves.',
            },
          ],
        },
        histChart: {
          title: 'Rolling Historical Market Cohorts',
          subtitle: `How to read the ${historical.totalCohorts} historical market paths`,
          items: [
            {
              heading: 'Historical percentile bands',
              body: 'Each vertical slice shows the spread of portfolio balances across real historical start years (1928–2024). The darker band covers P25–P75 (middle 50%), the lighter band covers P10–P90 (80%), and the solid teal line marks the median.',
            },
            {
              heading: 'Highlighting a specific era',
              body: 'Use the crisis buttons above the chart (like 1929, 1966, or 2008) or click any row in the cohorts table below to trace that exact historical path against the overall envelope.',
            },
            {
              heading: 'Include recent cohorts (wrap)',
              body: 'When checked, recent start years (such as 2000 or 2010) continue past 2024 by wrapping back into 1928 so they still run for your full horizon span. Uncheck it to inspect only uninterrupted sequential periods.',
            },
          ],
        },
      }[activeInfoTopic])
    : null;

  return (
    <>
      {/* Comprehensive Methodology Info Popout */}
      {showMethodModal && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modeling-method-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMethodModal();
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-2xl`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <HelpCircle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="modeling-method-modal-title" className={MODAL_TITLE}>
                    {mode === 'montecarlo'
                      ? 'How Monte Carlo Simulation Works'
                      : 'How Historical Back Testing Works'}
                  </h3>
                  <p className={MODAL_SUBTITLE}>
                    {mode === 'montecarlo'
                      ? 'Stochastic return sampling, cashflow replay, and percentile band interpretation'
                      : 'Rolling 1928–2024 market cohorts, sequence-of-returns stress testing, and wrapping'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMethodModal}
                aria-label="Close methodology explanation"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`${MODAL_BODY} space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
              {mode === 'montecarlo' ? (
                <>
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      1. Randomized Annual Return &amp; Inflation Trials
                    </h4>
                    <p>
                      Instead of applying a single smooth return every year, the simulator runs{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.trialCount.toLocaleString()}
                      </span>{' '}
                      independent lifetimes from your current age through Horizon Age{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.horizonAge}
                      </span>
                      . Each year draws correlated log-normal returns for Equities, Fixed Income/Bonds, and Cash plus stochastic CPI inflation around your configured regime.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      2. Portfolio Asset Mix &amp; Correlations
                    </h4>
                    <p>
                      Your portfolio&apos;s Equities, Bonds, and Cash weights ({effectiveWeights.equityPct.toFixed(0)}% /{' '}
                      {effectiveWeights.bondPct.toFixed(0)}% / {effectiveWeights.cashPct.toFixed(0)}%) set the blended expected return and volatility. Asset shocks preserve cross-asset behavior: equities carry the largest volatility, bonds cushion downturns with partial correlation, and inflation shocks lightly pressure real bond yields.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      3. Year-by-Year Cashflow &amp; Sequence Risk
                    </h4>
                    <p>
                      Every trial applies your actual employment streams, CPP/OAS or pensions, life events, expenses, retirement tax assumptions, and custom year overrides. When negative returns strike just before or right after retirement, withdrawals lock in losses — creating sequence-of-returns risk even if long-term average returns look healthy.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      4. Reading Percentiles &amp; Success Rate
                    </h4>
                    <p>
                      Success Rate is the share of simulated lifetimes that stay above zero all the way to Age{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.horizonAge}
                      </span>
                      . P10 represents the 10th percentile (90% of scenarios finished higher), P50 is the median path, and P90 represents strong favorable markets. Fixed-nominal pensions are discounted by each trial&apos;s cumulative CPI inflation.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      1. Rolling Historical Market Cohorts (1928–2024)
                    </h4>
                    <p>
                      Every starting year in our 97-year historical dataset launches a complete{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {historical.horizonYears}-year
                      </span>{' '}
                      cohort ({historical.totalCohorts} cohorts total). Each cohort applies actual year-by-year S&amp;P 500 equity total returns, US Treasury bond returns, 3-month T-bill cash yields, and CPI-U inflation in exact chronological order weighted by your Equities / Bonds / Cash split ({effectiveWeights.equityPct.toFixed(0)}% / {effectiveWeights.bondPct.toFixed(0)}% / {effectiveWeights.cashPct.toFixed(0)}%).
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      2. Inflation-Aware Cashflow Replay
                    </h4>
                    <p>
                      Living expenses and inflation-indexed pensions adjust alongside each historical year&apos;s CPI-U inflation, while fixed-nominal pensions lose purchasing power during high-inflation decades such as the 1970s. Because real market cycles show autocorrelation and fat tails, backtesting captures multi-year recessions and inflation spikes more realistically than independent coin flips.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      3. Historical Stress Scenarios
                    </h4>
                    <p>
                      Click any cohort row in the table (such as 1929 Great Depression, 1966 Stagflation, 1973 Oil Shock, 2000 Dot-Com Bust, or 2008 Global Financial Crisis) to trace its exact trajectory against the P10–P90 envelope.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      4. Rolling Wrap Mode (2024 → 1928)
                    </h4>
                    <p>
                      For horizons longer than the remaining years after a recent start year (for example starting in 2000 with a 50-year horizon), enabling wrapping seamlessly continues from 2024 into 1928 so recent start dates still receive full-length tests. Turn wrapping off in Assumptions to inspect only uninterrupted historical periods.
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className={MODAL_FOOTER}>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Horizon Age {mode === 'montecarlo' ? monteCarlo.horizonAge : historical.horizonAge} · Today&apos;s Dollars basis controls inflation display
              </span>
              <button
                type="button"
                onClick={onCloseMethodModal}
                className={MODAL_PRIMARY_BTN}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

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

            <div className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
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
