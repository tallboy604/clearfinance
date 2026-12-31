import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Link2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import type {
  FireAssumptions,
  FireDocument,
  FireIncomeWorksheet,
} from "../types/fire";
import {
  WORLD_ASSUMPTION_PRESETS,
  type WorldAssumptionPresetId,
} from "../utils/fireDefaults";
import { InfoIconButton, InfoModal } from "./InfoModal";
import { NumericInput } from "./NumericInput";

interface LandmarkPreset {
  label: string;
  shortLabel?: string;
  value: number;
  displayValue: string;
}

interface AssumptionExplanation {
  title: string;
  whatItIs: string;
  howItAffects: string;
  reasonableRange: string;
}

const ASSUMPTION_EXPLANATIONS: Record<string, AssumptionExplanation> = {
  inflationRate: {
    title: "Inflation Rate (%/yr)",
    whatItIs:
      "The expected annual percentage increase in consumer prices and living expenses over your lifetime. ClearFIRE applies inflation each year to adjust nominal living expenses, milestone outlays, and inflation-indexed benefits like CPP and OAS.",
    howItAffects:
      "Higher inflation causes living expenses to escalate rapidly over decades. At 2.5% inflation, your cost of living doubles in approximately 29 years; at 4.0%, it doubles in just 18 years. Higher inflation requires larger annual portfolio withdrawals in your 70s and 80s, accelerating capital depletion unless offset by higher nominal investment returns.",
    reasonableRange:
      "Typically 1.5%–3.5%. The Bank of Canada and US Federal Reserve target 2.0% as their official midpoint; 2.5% is widely used for conservative planning.",
  },
  preRetirementReturn: {
    title: "Portfolio Growth (Pre-Retirement)",
    whatItIs:
      "The expected compound nominal annual return on your invested assets during your working and accumulation years before retirement.",
    howItAffects:
      "Higher growth compounds your portfolio faster, shrinking the number of working years needed to reach financial independence. A classic diversified 80/20 or global all-equity index portfolio has historically delivered 6.0%–7.5% long-term nominal returns. Assuming overly optimistic returns (e.g. 10%+) risks under-saving, while moderate assumptions (6.0%) bake in a prudent safety margin.",
    reasonableRange:
      "Typically 5.0%–8.0% nominal (roughly 3.0%–5.5% real return after inflation). Realistic is 6.0%.",
  },
  postRetirementReturn: {
    title: "Post-Retirement Return",
    whatItIs:
      "The expected compound nominal annual return on your portfolio after you retire and begin drawing down living expenses.",
    howItAffects:
      "By default, this matches your pre-retirement portfolio growth. However, many retirees intentionally de-risk by shifting a portion of their assets into fixed income, bonds, or cash reserves to defend against sequence-of-returns risk during market downturns. Lowering this return tests whether your portfolio can safely weather a more conservative retirement asset allocation.",
    reasonableRange:
      "Typically 4.0%–7.0% nominal, often 0.5%–1.5% lower than pre-retirement return if shifting to a conservative allocation.",
  },
  swr: {
    title: "Safe Withdrawal Rate (SWR)",
    whatItIs:
      "The percentage of your initial retirement nest egg you withdraw in your first year of retirement (adjusted for inflation each subsequent year). Your FI Target is calculated as Annual Expenses ÷ SWR (e.g. at 4%, you need 25× expenses).",
    howItAffects:
      "The famous 1998 Trinity Study found that a 4.0% withdrawal rate had a 95%+ historical success rate over a 30-year retirement. For early retirees planning for 40–50+ years of retirement, many modern analysts recommend 3.25%–3.75% to reduce failure risk across severe historic bear markets.",
    reasonableRange:
      "Typically 3.0%–4.5%. 4.0% is the traditional Trinity benchmark; 3.25%–3.5% is widely recommended for early retirements (40+ years).",
  },
  retireExpenseRatio: {
    title: "Retirement Expense Ratio",
    whatItIs:
      "The percentage of your current living expenses you project needing during retirement.",
    howItAffects:
      "Retirees typically spend less than working households (commonly 75%–85%) because mortgages are often paid off, commuting and payroll taxes disappear, and retirement savings contributions stop. Setting this above 100% models higher lifestyle spending, extensive travel, or healthcare contingencies during retirement.",
    reasonableRange:
      "Typically 70%–110%. 80% is the standard realistic benchmark if housing is paid down; 100%+ is common for travel-heavy early retirees.",
  },
  annualIncome: {
    title: "Annual Income (Today’s $)",
    whatItIs:
      "Your baseline gross household income from active employment or business earnings before retirement, expressed in today’s purchasing power.",
    howItAffects:
      "Drives your annual savings and surplus portfolio contributions each year until you reach your target retirement age. If you configured individual employment streams in the Income Worksheet, this value is automatically calculated from those active streams.",
    reasonableRange: "Your current household gross employment earnings.",
  },
  annualExpenses: {
    title: "Annual Expenses (Today’s $)",
    whatItIs:
      "Your baseline annual household living expenses in today’s dollars, excluding income tax.",
    howItAffects:
      "This is the single biggest driver of your financial independence number. Every $10,000 increase in annual expenses adds $250,000–$300,000 to your required nest egg at standard 3.5%–4.0% safe withdrawal rates. Pulling categories from the Expense Worksheet automatically incorporates multi-year amortized expenses.",
    reasonableRange:
      "Your annual household spending. Review bank and credit card statements or use the Expense Worksheet for accuracy.",
  },
  incomeGrowth: {
    title: "Income Growth (%/yr)",
    whatItIs:
      "The anticipated annual percentage increase in your employment earnings prior to retirement, representing real salary progression, promotions, and merit adjustments.",
    howItAffects:
      "Compounded annually on your employment income. Higher wage growth expands your annual savings rate in the years leading up to retirement, accelerating the date you achieve financial independence.",
    reasonableRange:
      "Typically 1.5%–4.0% nominal (matching or slightly exceeding general inflation).",
  },
  startPortfolioOverride: {
    title: "Start Portfolio Override",
    whatItIs:
      "An optional simulation override for your initial portfolio balance at Year 1 of the projection.",
    howItAffects:
      'When left blank, ClearFIRE automatically sums the live balances of all your registered and non-registered investment accounts. Entering an override lets you run "what-if" simulations without altering your actual account records.',
    reasonableRange:
      "Leave blank to use actual accounts, or enter any hypothetical portfolio balance to stress-test.",
  },
};

function getInflationLabel(pct: number): string {
  if (pct < 1.8) return "Very Low";
  if (pct <= 2.2) return "Low";
  if (pct <= 3.0) return "Average";
  if (pct <= 4.2) return "High";
  return "Very High";
}

function getGrowthLabel(pct: number): string {
  if (pct < 5.3) return "Conservative";
  if (pct <= 6.4) return "Moderate";
  if (pct <= 7.9) return "Growth";
  return "Aggressive";
}

function getExpenseRatioLabel(pct: number): string {
  if (pct <= 75) return "Downsized";
  if (pct <= 89) return "Standard";
  if (pct <= 105) return "Full";
  return "Active";
}

function detectPreset(values: {
  inflationRatePct: number;
  preRetirementReturnPct: number;
  postRetirementReturnPct: number;
  matchPreRetirementReturn: boolean;
  retirementExpenseRatioPct: number;
}): WorldAssumptionPresetId | "custom" {
  const ids: WorldAssumptionPresetId[] = [
    "pessimistic",
    "realistic",
    "optimistic",
  ];
  for (const id of ids) {
    const p = WORLD_ASSUMPTION_PRESETS[id].values;
    const postMatch =
      (p.matchPreRetirementReturn && values.matchPreRetirementReturn) ||
      Math.abs(values.postRetirementReturnPct - p.postRetirementReturnPct) <
        0.06;
    if (
      Math.abs(values.inflationRatePct - p.inflationRatePct) < 0.06 &&
      Math.abs(values.preRetirementReturnPct - p.preRetirementReturnPct) <
        0.06 &&
      postMatch &&
      Math.abs(values.retirementExpenseRatioPct - p.retirementExpenseRatioPct) <
        1
    ) {
      return id;
    }
  }
  return "custom";
}

const PRESET_BADGE_STYLES: Record<WorldAssumptionPresetId | "custom", string> =
  {
    pessimistic:
      "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-700 dark:text-amber-300",
    realistic:
      "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300",
    optimistic:
      "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/80 text-sky-700 dark:text-sky-300",
    custom:
      "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300",
  };

const PRESET_BUTTON_ACTIVE: Record<WorldAssumptionPresetId, string> = {
  pessimistic:
    "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 shadow-2xs",
  realistic:
    "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 shadow-2xs",
  optimistic:
    "bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 shadow-2xs",
};

const PRESET_DOT: Record<WorldAssumptionPresetId | "custom", string> = {
  pessimistic: "bg-amber-500",
  realistic: "bg-emerald-500",
  optimistic: "bg-sky-500",
  custom: "bg-slate-400",
};

const PRESET_ORDER: WorldAssumptionPresetId[] = [
  "pessimistic",
  "realistic",
  "optimistic",
];

function WorldAssumptionScaleCard({
  helpKey,
  title,
  icon,
  unit,
  currentValue,
  sliderMin,
  sliderMax,
  sliderStep,
  min,
  max,
  presets,
  onChangeValue,
  headerExtra,
  subBanner,
  activeHelpKey,
  onToggleHelp,
}: {
  helpKey: string;
  title: string;
  icon: React.ReactNode;
  unit: string;
  currentValue: number;
  sliderMin: number;
  sliderMax: number;
  sliderStep: number;
  min?: number;
  max?: number;
  presets: LandmarkPreset[];
  onChangeValue: (val: number) => void;
  headerExtra?: React.ReactNode;
  subBanner?: React.ReactNode;
  activeHelpKey: string | null;
  onToggleHelp: (key: string) => void;
}) {
  const clampedSliderValue = Math.min(
    sliderMax,
    Math.max(sliderMin, currentValue),
  );
  const isOutsideScale = currentValue < sliderMin || currentValue > sliderMax;
  const explanation = ASSUMPTION_EXPLANATIONS[helpKey];
  const isShowing = activeHelpKey === helpKey;

  return (
    <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {title}
          </span>
          {explanation && (
            <InfoIconButton
              label={`About ${explanation.title}`}
              expanded={isShowing}
              active={isShowing}
              onClick={() => onToggleHelp(helpKey)}
            />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerExtra}
          <NumericInput
            value={currentValue}
            onChange={onChangeValue}
            min={min}
            max={max}
            step={sliderStep}
            unit={unit}
            className="w-[84px] sm:w-24"
            inputClassName="min-h-[28px] h-7 px-2 text-right"
            ariaLabel={title}
          />
        </div>
      </div>

      {subBanner}

      <div className="space-y-0.5">
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={sliderStep}
          value={clampedSliderValue}
          onChange={(e) => onChangeValue(Number(e.target.value))}
          aria-label={`${title} scale`}
          className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
        />
        {isOutsideScale && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400 font-mono tabular-nums leading-tight">
            Outside typical scale ({sliderMin}–{sliderMax})
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        {presets.map((p) => {
          const isMatch = Math.abs(currentValue - p.value) < 0.05;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => onChangeValue(p.value)}
              className={`flex-1 min-w-0 px-1.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer border whitespace-nowrap text-center ${
                isMatch
                  ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold"
                  : "bg-slate-50 dark:bg-[#1B2329] border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={`${p.label} (${p.displayValue})`}
            >
              <span className="sm:hidden">{p.shortLabel ?? p.label}</span>
              <span className="hidden sm:inline">
                {p.label}{" "}
                <span className="font-mono opacity-75">{p.displayValue}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CollapsedWorldAssumptionsBar({
  inflationRatePct,
  preRetirementReturnPct,
  postRetirementReturnPct,
  retirementExpenseRatioPct,
  isCurrentPostReturnMatched,
  currentPreset,
  presetLabel,
  onExpand,
}: {
  inflationRatePct: number;
  preRetirementReturnPct: number;
  postRetirementReturnPct: number;
  retirementExpenseRatioPct: number;
  isCurrentPostReturnMatched: boolean;
  currentPreset: WorldAssumptionPresetId | "custom";
  presetLabel: string;
  onExpand: () => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs">
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 text-[11px] sm:text-xs leading-tight min-w-0 flex-1">
        <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 shrink-0">
          Basic
        </span>
        <div className="flex items-center gap-1 min-w-0 truncate">
          <Flame
            className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Inflation
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {inflationRatePct}%
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
            ({getInflationLabel(inflationRatePct)})
          </span>
        </div>

        <span
          className="hidden sm:inline text-slate-200 dark:text-slate-700"
          aria-hidden="true"
        >
          |
        </span>

        <div className="flex items-center gap-1 min-w-0 truncate">
          <TrendingUp
            className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Growth</span>
            <span className="hidden sm:inline">Portfolio Growth</span>
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {preRetirementReturnPct}%
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
            ({getGrowthLabel(preRetirementReturnPct)})
          </span>
        </div>

        <span
          className="hidden sm:inline text-slate-200 dark:text-slate-700"
          aria-hidden="true"
        >
          |
        </span>

        <div className="flex items-center gap-1 min-w-0 truncate">
          <ShieldCheck
            className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Post-Ret.</span>
            <span className="hidden sm:inline">Post-Retire</span>
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {postRetirementReturnPct}%
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
            ({isCurrentPostReturnMatched ? "matched" : "custom"})
          </span>
        </div>

        <span
          className="hidden sm:inline text-slate-200 dark:text-slate-700"
          aria-hidden="true"
        >
          |
        </span>

        <div className="flex items-center gap-1 min-w-0 truncate">
          <ShoppingBag
            className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Spending</span>
            <span className="hidden sm:inline">Retire Spending</span>
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {retirementExpenseRatioPct}%
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
            ({getExpenseRatioLabel(retirementExpenseRatioPct)})
          </span>
        </div>

        <span
          className="hidden lg:inline text-slate-200 dark:text-slate-700"
          aria-hidden="true"
        >
          |
        </span>

        <div className="col-span-2 sm:col-span-1 hidden sm:flex items-center gap-1.5 min-w-0 truncate">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRESET_DOT[currentPreset]}`}
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Preset
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
            {presetLabel}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onExpand}
        aria-expanded={false}
        aria-label="Edit Basic Parameters"
        className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
      >
        <SlidersHorizontal className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>Edit</span>
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
      </button>
    </div>
  );
}

function IncomeGrowthSummaryRow({
  sources,
  incomeGrowthRatePct,
  activeHelpKey,
  onToggleHelp,
  onChangeIncomeGrowth,
}: {
  sources: {
    hasEmploymentWorksheet: boolean;
    incomeOverridden: boolean;
    growthFromInvestment: boolean;
  };
  incomeGrowthRatePct: number;
  activeHelpKey: string | null;
  onToggleHelp: (key: string) => void;
  onChangeIncomeGrowth: (val: number) => void;
}) {
  const explanation = ASSUMPTION_EXPLANATIONS.incomeGrowth;
  const isShowing = activeHelpKey === "incomeGrowth";
  let subtitleText =
    "Applied annually to baseline Annual Income until retirement";
  if (sources.hasEmploymentWorksheet && !sources.incomeOverridden) {
    subtitleText = "Weighted average from Income Worksheet employment streams";
  } else if (sources.incomeOverridden) {
    subtitleText =
      "Applied annually to your Annual Income override until retirement";
  }

  return (
    <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-5 h-5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
          <ArrowUpRight className="w-3 h-3" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Income Growth Rate
            </span>
            {explanation && (
              <InfoIconButton
                label={`About ${explanation.title}`}
                expanded={isShowing}
                active={isShowing}
                onClick={() => onToggleHelp("incomeGrowth")}
              />
            )}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {subtitleText}
          </p>
        </div>
      </div>
      {sources.hasEmploymentWorksheet && !sources.incomeOverridden ? (
        <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
          {incomeGrowthRatePct.toFixed(2)}%/yr
        </span>
      ) : (
        <NumericInput
          value={incomeGrowthRatePct}
          onChange={onChangeIncomeGrowth}
          min={-20}
          max={50}
          step={0.25}
          unit="%/yr"
          className="w-28 shrink-0"
          inputClassName="min-h-[28px] h-7 text-right"
          ariaLabel="Income Growth Rate"
        />
      )}
    </div>
  );
}

interface FireWorldAssumptionsSectionProps {
  fireDoc: FireDocument;
  effectiveAssumptions: FireAssumptions;
  sources: {
    hasEmploymentWorksheet: boolean;
    incomeOverridden: boolean;
    growthFromInvestment: boolean;
  };
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
  onUpdateIncomeWorksheet?: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string,
  ) => void;
}

export function FireWorldAssumptionsSection({
  fireDoc,
  effectiveAssumptions,
  sources,
  onUpdateAssumptions,
  onUpdateIncomeWorksheet,
}: FireWorldAssumptionsSectionProps) {
  const { assumptions } = fireDoc;
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeHelpKey, setActiveHelpKey] = useState<string | null>(null);

  const isCurrentPostReturnMatched =
    assumptions.matchPreRetirementReturn ??
    (sources.growthFromInvestment
      ? Boolean(fireDoc.incomeWorksheet?.applyGrowthToPostRetirement)
      : Math.abs(
          assumptions.postRetirementReturnPct -
            assumptions.preRetirementReturnPct,
        ) < 0.001);

  const currentPreset = useMemo(
    () =>
      detectPreset({
        inflationRatePct: assumptions.inflationRatePct,
        preRetirementReturnPct: effectiveAssumptions.preRetirementReturnPct,
        postRetirementReturnPct: effectiveAssumptions.postRetirementReturnPct,
        matchPreRetirementReturn: isCurrentPostReturnMatched,
        retirementExpenseRatioPct: assumptions.retirementExpenseRatioPct,
      }),
    [
      assumptions.inflationRatePct,
      assumptions.retirementExpenseRatioPct,
      effectiveAssumptions.postRetirementReturnPct,
      effectiveAssumptions.preRetirementReturnPct,
      isCurrentPostReturnMatched,
    ],
  );

  const applyPreset = (presetId: WorldAssumptionPresetId) => {
    const preset = WORLD_ASSUMPTION_PRESETS[presetId];
    const values = preset.values;
    const matchPre = values.matchPreRetirementReturn ?? true;
    const label = `Apply ${preset.label} parameters`;

    if (onUpdateIncomeWorksheet) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          portfolioGrowthPct: values.preRetirementReturnPct,
          applyGrowthToPostRetirement: matchPre,
        }),
        label,
      );
    }

    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        inflationRatePct: Math.round(values.inflationRatePct * 100) / 100,
        preRetirementReturnPct: values.preRetirementReturnPct,
        postRetirementReturnPct: matchPre
          ? values.preRetirementReturnPct
          : values.postRetirementReturnPct,
        matchPreRetirementReturn: matchPre,
        retirementExpenseRatioPct:
          Math.round(values.retirementExpenseRatioPct * 10) / 10,
        incomeGrowthRatePct:
          sources.hasEmploymentWorksheet && !sources.incomeOverridden
            ? prev.incomeGrowthRatePct
            : Math.round(values.incomeGrowthRatePct * 100) / 100,
      }),
      label,
    );
  };

  const handleInflationChange = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    onUpdateAssumptions(
      (prev) => ({ ...prev, inflationRatePct: clean }),
      "Update inflation rate",
    );
  };

  const handlePreReturnChange = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    if (onUpdateIncomeWorksheet) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          portfolioGrowthPct: clean,
          applyGrowthToPostRetirement: isCurrentPostReturnMatched,
        }),
        "Update portfolio growth",
      );
    }
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        preRetirementReturnPct: clean,
        postRetirementReturnPct: isCurrentPostReturnMatched
          ? clean
          : prev.postRetirementReturnPct,
        matchPreRetirementReturn: isCurrentPostReturnMatched,
      }),
      "Update portfolio growth",
    );
  };

  const handlePostReturnChange = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    if (onUpdateIncomeWorksheet) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          portfolioGrowthPct: effectiveAssumptions.preRetirementReturnPct,
          applyGrowthToPostRetirement: false,
        }),
        "Update post-retirement return",
      );
    }
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        preRetirementReturnPct: effectiveAssumptions.preRetirementReturnPct,
        matchPreRetirementReturn: false,
        postRetirementReturnPct: clean,
      }),
      "Update post-retirement return",
    );
  };

  const handleMatchToggle = (match: boolean) => {
    const preVal = effectiveAssumptions.preRetirementReturnPct;
    const postVal = effectiveAssumptions.postRetirementReturnPct;
    if (onUpdateIncomeWorksheet) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          portfolioGrowthPct: preVal,
          applyGrowthToPostRetirement: match,
        }),
        match
          ? "Match post-retirement return"
          : "Customize post-retirement return",
      );
    }
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        preRetirementReturnPct: preVal,
        matchPreRetirementReturn: match,
        postRetirementReturnPct: match ? preVal : postVal,
      }),
      match
        ? "Match post-retirement return"
        : "Customize post-retirement return",
    );
  };

  const handleRetireSpendingChange = (val: number) => {
    const clean = Math.round(val * 10) / 10;
    onUpdateAssumptions(
      (prev) => ({ ...prev, retirementExpenseRatioPct: clean }),
      "Update retirement spending ratio",
    );
  };

  const handleIncomeGrowthChange = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    onUpdateAssumptions(
      (prev) => ({ ...prev, incomeGrowthRatePct: clean }),
      "Update income growth rate",
    );
  };

  const activeExplanation = activeHelpKey
    ? ASSUMPTION_EXPLANATIONS[activeHelpKey]
    : null;

  const toggleHelp = (key: string) =>
    setActiveHelpKey((prev) => (prev === key ? null : key));

  const presetLabel =
    currentPreset === "custom"
      ? "Custom"
      : WORLD_ASSUMPTION_PRESETS[currentPreset].label;

  return (
    <>
      {!isExpanded ? (
        <CollapsedWorldAssumptionsBar
          inflationRatePct={assumptions.inflationRatePct}
          preRetirementReturnPct={effectiveAssumptions.preRetirementReturnPct}
          postRetirementReturnPct={effectiveAssumptions.postRetirementReturnPct}
          retirementExpenseRatioPct={assumptions.retirementExpenseRatioPct}
          isCurrentPostReturnMatched={isCurrentPostReturnMatched}
          currentPreset={currentPreset}
          presetLabel={presetLabel}
          onExpand={() => setIsExpanded(true)}
        />
      ) : (
        /* INLINE EXPANDED BASIC PARAMETERS EDITOR (matches Projection Parameters card) */
        <div className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-xl p-2.5 sm:p-4 space-y-2.5 sm:space-y-3 shadow-sm transition-all">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2 sm:pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                  Basic Parameters
                </h3>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Pick a scenario preset or fine-tune values live
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${PRESET_BADGE_STYLES[currentPreset]}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${PRESET_DOT[currentPreset]}`}
                />
                {currentPreset === "custom"
                  ? "Custom"
                  : `${WORLD_ASSUMPTION_PRESETS[currentPreset].label} Preset`}
              </span>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-expanded={true}
                className="min-h-[34px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Done</span>
                <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          {/* Scenario Presets Toolbar */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {PRESET_ORDER.map((id) => {
              const preset = WORLD_ASSUMPTION_PRESETS[id];
              const isActive = currentPreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPreset(id)}
                  className={`px-2 py-1.5 sm:px-3 sm:py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    isActive
                      ? PRESET_BUTTON_ACTIVE[id]
                      : "bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRESET_DOT[id]}`}
                      />
                      {preset.label}
                    </span>
                    {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </div>
                  <p className="hidden sm:block text-[10px] opacity-80 mt-0.5 leading-snug">
                    {preset.description}
                  </p>
                  <p className="sm:hidden text-[10px] font-mono opacity-75 mt-0.5 truncate">
                    {preset.values.preRetirementReturnPct}% ·{" "}
                    {preset.values.inflationRatePct}% infl
                  </p>
                </button>
              );
            })}
          </div>

          {/* Inline Scales Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
            <WorldAssumptionScaleCard
              helpKey="inflationRate"
              title="Inflation Rate"
              activeHelpKey={activeHelpKey}
              onToggleHelp={toggleHelp}
              icon={
                <span className="w-5 h-5 rounded-md bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <Flame className="w-3 h-3" />
                </span>
              }
              unit="%/yr"
              currentValue={assumptions.inflationRatePct}
              sliderMin={1.0}
              sliderMax={6.0}
              sliderStep={0.1}
              min={-5}
              max={25}
              presets={[
                {
                  label: "Very Low",
                  shortLabel: "V.Low",
                  value: 1.5,
                  displayValue: "1.5%",
                },
                { label: "Low", value: 2.0, displayValue: "2.0%" },
                {
                  label: "Average",
                  shortLabel: "Avg",
                  value: 2.5,
                  displayValue: "2.5%",
                },
                { label: "High", value: 3.5, displayValue: "3.5%" },
                {
                  label: "Very High",
                  shortLabel: "V.High",
                  value: 5.0,
                  displayValue: "5.0%",
                },
              ]}
              onChangeValue={handleInflationChange}
            />

            <WorldAssumptionScaleCard
              helpKey="preRetirementReturn"
              title="Portfolio Growth"
              activeHelpKey={activeHelpKey}
              onToggleHelp={toggleHelp}
              icon={
                <span className="w-5 h-5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3 h-3" />
                </span>
              }
              unit="%/yr"
              currentValue={effectiveAssumptions.preRetirementReturnPct}
              sliderMin={3.0}
              sliderMax={10.0}
              sliderStep={0.25}
              min={-20}
              max={50}
              presets={[
                {
                  label: "Conservative",
                  shortLabel: "Cons",
                  value: 4.5,
                  displayValue: "4.5%",
                },
                {
                  label: "Moderate",
                  shortLabel: "Mod",
                  value: 6.0,
                  displayValue: "6.0%",
                },
                { label: "Growth", value: 7.0, displayValue: "7.0%" },
                {
                  label: "Aggressive",
                  shortLabel: "Aggr",
                  value: 9.0,
                  displayValue: "9.0%",
                },
              ]}
              onChangeValue={handlePreReturnChange}
            />

            <WorldAssumptionScaleCard
              helpKey="postRetirementReturn"
              title="Post-Retire Return"
              activeHelpKey={activeHelpKey}
              onToggleHelp={toggleHelp}
              icon={
                <span className="w-5 h-5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                </span>
              }
              unit="%/yr"
              currentValue={
                isCurrentPostReturnMatched
                  ? effectiveAssumptions.preRetirementReturnPct
                  : effectiveAssumptions.postRetirementReturnPct
              }
              sliderMin={3.0}
              sliderMax={9.0}
              sliderStep={0.25}
              min={-20}
              max={50}
              subBanner={
                isCurrentPostReturnMatched ? (
                  <div className="flex items-center justify-between text-[10px] bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 rounded-lg px-2 py-0.5 text-blue-700 dark:text-blue-300">
                    <span className="truncate">
                      Matching Portfolio Growth (
                      {effectiveAssumptions.preRetirementReturnPct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMatchToggle(false)}
                      className="font-semibold hover:underline cursor-pointer ml-1.5 shrink-0"
                    >
                      Customize
                    </button>
                  </div>
                ) : null
              }
              headerExtra={
                !isCurrentPostReturnMatched ? (
                  <button
                    type="button"
                    onClick={() => handleMatchToggle(true)}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-0.5 font-medium"
                    title="Use same value as Portfolio Growth"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Match</span>
                  </button>
                ) : null
              }
              presets={[
                {
                  label: "Conservative",
                  shortLabel: "Cons",
                  value: 4.0,
                  displayValue: "4.0%",
                },
                {
                  label: "Moderate",
                  shortLabel: "Mod",
                  value: 5.0,
                  displayValue: "5.0%",
                },
                { label: "Growth", value: 6.5, displayValue: "6.5%" },
                {
                  label: "Aggressive",
                  shortLabel: "Aggr",
                  value: 8.0,
                  displayValue: "8.0%",
                },
              ]}
              onChangeValue={handlePostReturnChange}
            />

            <WorldAssumptionScaleCard
              helpKey="retireExpenseRatio"
              title="Retire Spending"
              activeHelpKey={activeHelpKey}
              onToggleHelp={toggleHelp}
              icon={
                <span className="w-5 h-5 rounded-md bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-3 h-3" />
                </span>
              }
              unit="%"
              currentValue={assumptions.retirementExpenseRatioPct}
              sliderMin={50}
              sliderMax={130}
              sliderStep={5}
              min={10}
              max={200}
              presets={[
                {
                  label: "Downsized",
                  shortLabel: "Low",
                  value: 70,
                  displayValue: "70%",
                },
                {
                  label: "Standard",
                  shortLabel: "Std",
                  value: 80,
                  displayValue: "80%",
                },
                { label: "Full", value: 100, displayValue: "100%" },
                { label: "Active", value: 115, displayValue: "115%" },
              ]}
              onChangeValue={handleRetireSpendingChange}
            />
          </div>

          {/* Income Growth Row */}
          <IncomeGrowthSummaryRow
            sources={sources}
            incomeGrowthRatePct={effectiveAssumptions.incomeGrowthRatePct}
            activeHelpKey={activeHelpKey}
            onToggleHelp={toggleHelp}
            onChangeIncomeGrowth={handleIncomeGrowthChange}
          />
        </div>
      )}

      {/* Unified Info Modal */}
      <InfoModal
        open={Boolean(activeExplanation)}
        title={activeExplanation?.title ?? ""}
        maxWidthClass="max-w-md"
        zIndexClass="z-[60]"
        onClose={() => setActiveHelpKey(null)}
        sections={
          activeExplanation
            ? [
                { heading: "What it is", body: activeExplanation.whatItIs },
                {
                  heading: "How it affects your forecast",
                  body: activeExplanation.howItAffects,
                },
              ]
            : undefined
        }
        guideline={activeExplanation?.reasonableRange}
      />
    </>
  );
}
