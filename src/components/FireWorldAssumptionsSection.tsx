import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Banknote,
  Check,
  Coins,
  Flame,
  HelpCircle,
  Landmark,
  Pencil,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  Link2,
  X,
} from 'lucide-react';
import { FireAssumptions, FireDocument, FireIncomeWorksheet } from '../types/fire';
import { formatCurrency } from '../utils/defaults';
import {
  WORLD_ASSUMPTION_PRESETS,
  WorldAssumptionPresetId,
} from '../utils/fireDefaults';
import { FireIncomeSubTab } from '../utils/urlRouting';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from './modalStyles';
import { NumericInput } from './NumericInput';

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

interface DraftWorldAssumptions {
  inflationRatePct: number;
  preRetirementReturnPct: number;
  postRetirementReturnPct: number;
  matchPreRetirementReturn: boolean;
  safeWithdrawalRatePct: number;
  retirementExpenseRatioPct: number;
  incomeGrowthRatePct: number;
  annualIncomeOverride: number | null;
  annualExpensesOverride: number | null;
  startingPortfolioOverride: number | null;
}

const ASSUMPTION_EXPLANATIONS: Record<string, AssumptionExplanation> = {
  inflationRate: {
    title: 'Inflation Rate (%/yr)',
    whatItIs:
      'The expected annual percentage increase in consumer prices and living expenses over your lifetime. ClearFIRE applies inflation each year to adjust nominal living expenses, milestone outlays, and inflation-indexed benefits like CPP and OAS.',
    howItAffects:
      'Higher inflation causes living expenses to escalate rapidly over decades. At 2.5% inflation, your cost of living doubles in approximately 29 years; at 4.0%, it doubles in just 18 years. Higher inflation requires larger annual portfolio withdrawals in your 70s and 80s, accelerating capital depletion unless offset by higher nominal investment returns.',
    reasonableRange:
      'Typically 1.5%–3.5%. The Bank of Canada and US Federal Reserve target 2.0% as their official midpoint; 2.5% is widely used for conservative planning.',
  },
  preRetirementReturn: {
    title: 'Portfolio Growth (Pre-Retirement)',
    whatItIs:
      'The expected compound nominal annual return on your invested assets during your working and accumulation years before retirement.',
    howItAffects:
      'Higher growth compounds your portfolio faster, shrinking the number of working years needed to reach financial independence. A classic diversified 80/20 or global all-equity index portfolio has historically delivered 6.0%–7.5% long-term nominal returns. Assuming overly optimistic returns (e.g. 10%+) risks under-saving, while moderate assumptions (6.0%) bake in a prudent safety margin.',
    reasonableRange:
      'Typically 5.0%–8.0% nominal (roughly 3.0%–5.5% real return after inflation). Realistic is 6.0%.',
  },
  postRetirementReturn: {
    title: 'Post-Retirement Return',
    whatItIs:
      'The expected compound nominal annual return on your portfolio after you retire and begin drawing down living expenses.',
    howItAffects:
      'By default, this matches your pre-retirement portfolio growth. However, many retirees intentionally de-risk by shifting a portion of their assets into fixed income, bonds, or cash reserves to defend against sequence-of-returns risk during market downturns. Lowering this return tests whether your portfolio can safely weather a more conservative retirement asset allocation.',
    reasonableRange:
      'Typically 4.0%–7.0% nominal, often 0.5%–1.5% lower than pre-retirement return if shifting to a conservative allocation.',
  },
  swr: {
    title: 'Safe Withdrawal Rate (SWR)',
    whatItIs:
      'The percentage of your initial retirement nest egg you withdraw in your first year of retirement (adjusted for inflation each subsequent year). Your FI Target is calculated as Annual Expenses ÷ SWR (e.g. at 4%, you need 25× expenses).',
    howItAffects:
      'The famous 1998 Trinity Study found that a 4.0% withdrawal rate had a 95%+ historical success rate over a 30-year retirement. For early retirees planning for 40–50+ years of retirement, many modern analysts recommend 3.25%–3.75% to reduce failure risk across severe historic bear markets.',
    reasonableRange:
      'Typically 3.0%–4.5%. 4.0% is the traditional Trinity benchmark; 3.25%–3.5% is widely recommended for early retirements (40+ years).',
  },
  retireExpenseRatio: {
    title: 'Retirement Expense Ratio',
    whatItIs:
      'The percentage of your current living expenses you project needing during retirement.',
    howItAffects:
      'Retirees typically spend less than working households (commonly 75%–85%) because mortgages are often paid off, commuting and payroll taxes disappear, and retirement savings contributions stop. Setting this above 100% models higher lifestyle spending, extensive travel, or healthcare contingencies during retirement.',
    reasonableRange:
      'Typically 70%–110%. 80% is the standard realistic benchmark if housing is paid down; 100%+ is common for travel-heavy early retirees.',
  },
  annualIncome: {
    title: 'Annual Income (Today’s $)',
    whatItIs:
      'Your baseline gross household income from active employment or business earnings before retirement, expressed in today’s purchasing power.',
    howItAffects:
      'Drives your annual savings and surplus portfolio contributions each year until you reach your target retirement age. If you configured individual employment streams in the Income Worksheet, this value is automatically calculated from those active streams.',
    reasonableRange: 'Your current household gross employment earnings.',
  },
  annualExpenses: {
    title: 'Annual Expenses (Today’s $)',
    whatItIs:
      'Your baseline annual household living expenses in today’s dollars, excluding income tax.',
    howItAffects:
      'This is the single biggest driver of your financial independence number. Every $10,000 increase in annual expenses adds $250,000–$300,000 to your required nest egg at standard 3.5%–4.0% safe withdrawal rates. Pulling categories from the Expense Worksheet automatically incorporates multi-year amortized expenses.',
    reasonableRange:
      'Your annual household spending. Review bank and credit card statements or use the Expense Worksheet for accuracy.',
  },
  incomeGrowth: {
    title: 'Income Growth (%/yr)',
    whatItIs:
      'The anticipated annual percentage increase in your employment earnings prior to retirement, representing real salary progression, promotions, and merit adjustments.',
    howItAffects:
      'Compounded annually on your employment income. Higher wage growth expands your annual savings rate in the years leading up to retirement, accelerating the date you achieve financial independence.',
    reasonableRange: 'Typically 1.5%–4.0% nominal (matching or slightly exceeding general inflation).',
  },
  startPortfolioOverride: {
    title: 'Start Portfolio Override',
    whatItIs:
      'An optional simulation override for your initial portfolio balance at Year 1 of the projection.',
    howItAffects:
      'When left blank, ClearFIRE automatically sums the live balances of all your registered and non-registered investment accounts. Entering an override lets you run "what-if" simulations without altering your actual account records.',
    reasonableRange:
      'Leave blank to use actual accounts, or enter any hypothetical portfolio balance to stress-test.',
  },
};

function getInflationLabel(pct: number): string {
  if (pct < 1.8) return 'Very Low';
  if (pct <= 2.2) return 'Low';
  if (pct <= 3.0) return 'Average';
  if (pct <= 4.2) return 'High';
  return 'Very High';
}

function getGrowthLabel(pct: number): string {
  if (pct < 5.3) return 'Conservative';
  if (pct <= 6.4) return 'Moderate';
  if (pct <= 7.9) return 'Growth';
  return 'Aggressive';
}

function getSwrLabel(pct: number): string {
  if (pct <= 3.2) return 'Ultra Safe';
  if (pct <= 3.8) return 'Conservative';
  if (pct <= 4.2) return 'Trinity';
  return 'Aggressive';
}

function getExpenseRatioLabel(pct: number): string {
  if (pct <= 75) return 'Downsized';
  if (pct <= 89) return 'Standard';
  if (pct <= 105) return 'Full';
  return 'Active';
}

function detectPreset(values: {
  inflationRatePct: number;
  preRetirementReturnPct: number;
  postRetirementReturnPct: number;
  matchPreRetirementReturn: boolean;
  safeWithdrawalRatePct: number;
  retirementExpenseRatioPct: number;
}): WorldAssumptionPresetId | 'custom' {
  const ids: WorldAssumptionPresetId[] = ['pessimistic', 'realistic', 'optimistic'];
  for (const id of ids) {
    const p = WORLD_ASSUMPTION_PRESETS[id].values;
    const postMatch =
      (p.matchPreRetirementReturn && values.matchPreRetirementReturn) ||
      Math.abs(values.postRetirementReturnPct - p.postRetirementReturnPct) < 0.06;
    if (
      Math.abs(values.inflationRatePct - p.inflationRatePct) < 0.06 &&
      Math.abs(values.preRetirementReturnPct - p.preRetirementReturnPct) < 0.06 &&
      postMatch &&
      Math.abs(values.safeWithdrawalRatePct - p.safeWithdrawalRatePct) < 0.06 &&
      Math.abs(values.retirementExpenseRatioPct - p.retirementExpenseRatioPct) < 1
    ) {
      return id;
    }
  }
  return 'custom';
}

const PRESET_BADGE_STYLES: Record<WorldAssumptionPresetId | 'custom', string> = {
  pessimistic:
    'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-700 dark:text-amber-300',
  realistic:
    'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300',
  optimistic:
    'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/80 text-sky-700 dark:text-sky-300',
  custom:
    'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
};

const PRESET_BUTTON_ACTIVE: Record<WorldAssumptionPresetId, string> = {
  pessimistic:
    'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 shadow-2xs',
  realistic:
    'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 shadow-2xs',
  optimistic:
    'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 shadow-2xs',
};

const PRESET_DOT: Record<WorldAssumptionPresetId | 'custom', string> = {
  pessimistic: 'bg-amber-500',
  realistic: 'bg-emerald-500',
  optimistic: 'bg-sky-500',
  custom: 'bg-slate-400',
};

const PRESET_ORDER: WorldAssumptionPresetId[] = ['pessimistic', 'realistic', 'optimistic'];

interface FireWorldAssumptionsSectionProps {
  fireDoc: FireDocument;
  effectiveAssumptions: FireAssumptions;
  portfolioBalance: number;
  sources: {
    incomeFromEmployment: boolean;
    hasEmploymentWorksheet: boolean;
    incomeOverridden: boolean;
    normalAnnualIncome: number;
    expensesFromWorksheet: boolean;
    hasExpenseWorksheet: boolean;
    expensesOverridden: boolean;
    normalAnnualExpenses: number;
    growthFromInvestment: boolean;
    activeEmploymentCount: number;
    activeExpensePeriodicCount: number;
    expenseRecurringTotal: number;
  };
  headerExtra?: React.ReactNode;
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string
  ) => void;
  onUpdateIncomeWorksheet?: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string
  ) => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

export function FireWorldAssumptionsSection({
  fireDoc,
  effectiveAssumptions,
  portfolioBalance,
  sources,
  headerExtra,
  onUpdateAssumptions,
  onUpdateIncomeWorksheet,
  onGoToIncome,
  onGoToExpenses,
}: FireWorldAssumptionsSectionProps) {
  const { assumptions, currency } = fireDoc;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeHelpKey, setActiveHelpKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftWorldAssumptions | null>(null);

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const isCurrentPostReturnMatched =
    assumptions.matchPreRetirementReturn ??
    (sources.growthFromInvestment
      ? Boolean(fireDoc.incomeWorksheet?.applyGrowthToPostRetirement)
      : Math.abs(assumptions.postRetirementReturnPct - assumptions.preRetirementReturnPct) < 0.001);

  const currentPreset = useMemo(
    () =>
      detectPreset({
        inflationRatePct: assumptions.inflationRatePct,
        preRetirementReturnPct: effectiveAssumptions.preRetirementReturnPct,
        postRetirementReturnPct: effectiveAssumptions.postRetirementReturnPct,
        matchPreRetirementReturn: isCurrentPostReturnMatched,
        safeWithdrawalRatePct: assumptions.safeWithdrawalRatePct,
        retirementExpenseRatioPct: assumptions.retirementExpenseRatioPct,
      }),
    [
      assumptions.inflationRatePct,
      assumptions.retirementExpenseRatioPct,
      assumptions.safeWithdrawalRatePct,
      effectiveAssumptions.postRetirementReturnPct,
      effectiveAssumptions.preRetirementReturnPct,
      isCurrentPostReturnMatched,
    ]
  );

  const openEditModal = () => {
    setDraft({
      inflationRatePct: assumptions.inflationRatePct,
      preRetirementReturnPct: effectiveAssumptions.preRetirementReturnPct,
      postRetirementReturnPct: isCurrentPostReturnMatched
        ? effectiveAssumptions.preRetirementReturnPct
        : effectiveAssumptions.postRetirementReturnPct,
      matchPreRetirementReturn: isCurrentPostReturnMatched,
      safeWithdrawalRatePct: assumptions.safeWithdrawalRatePct,
      retirementExpenseRatioPct: assumptions.retirementExpenseRatioPct,
      incomeGrowthRatePct: effectiveAssumptions.incomeGrowthRatePct,
      annualIncomeOverride: assumptions.annualIncomeOverride ?? null,
      annualExpensesOverride: assumptions.annualExpensesOverride ?? null,
      startingPortfolioOverride: assumptions.startingPortfolioOverride,
    });
    setActiveHelpKey(null);
    setIsModalOpen(true);
  };

  const closeEditModal = () => {
    setActiveHelpKey(null);
    setIsModalOpen(false);
    setDraft(null);
  };

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (activeHelpKey) {
        setActiveHelpKey(null);
      } else {
        closeEditModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen, activeHelpKey]);

  const draftPreset = useMemo(() => {
    if (!draft) return 'custom';
    return detectPreset(draft);
  }, [draft]);

  const applyPresetToDraft = (presetId: WorldAssumptionPresetId) => {
    const preset = WORLD_ASSUMPTION_PRESETS[presetId].values;
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            inflationRatePct: preset.inflationRatePct,
            preRetirementReturnPct: preset.preRetirementReturnPct,
            postRetirementReturnPct: preset.postRetirementReturnPct,
            matchPreRetirementReturn: preset.matchPreRetirementReturn ?? true,
            safeWithdrawalRatePct: preset.safeWithdrawalRatePct,
            retirementExpenseRatioPct: preset.retirementExpenseRatioPct,
            incomeGrowthRatePct:
              sources.hasEmploymentWorksheet && prev.annualIncomeOverride === null
                ? prev.incomeGrowthRatePct
                : preset.incomeGrowthRatePct,
          }
        : prev
    );
  };

  const handleDraftPreReturn = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        preRetirementReturnPct: clean,
        postRetirementReturnPct: prev.matchPreRetirementReturn
          ? clean
          : prev.postRetirementReturnPct,
      };
    });
  };

  const handleDraftPostReturn = (val: number) => {
    const clean = Math.round(val * 100) / 100;
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        matchPreRetirementReturn: false,
        postRetirementReturnPct: clean,
      };
    });
  };

  const handleDraftMatchToggle = (match: boolean) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        matchPreRetirementReturn: match,
        postRetirementReturnPct: match
          ? prev.preRetirementReturnPct
          : prev.postRetirementReturnPct,
      };
    });
  };

  const handleSave = () => {
    if (!draft) return;
    const presetUsed = detectPreset(draft);
    const label =
      presetUsed !== 'custom'
        ? `Apply ${WORLD_ASSUMPTION_PRESETS[presetUsed].label} world assumptions`
        : 'Update world assumptions';

    if (onUpdateIncomeWorksheet) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          portfolioGrowthPct: draft.preRetirementReturnPct,
          applyGrowthToPostRetirement: draft.matchPreRetirementReturn,
        }),
        label
      );
    }

    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        inflationRatePct: Math.round(draft.inflationRatePct * 100) / 100,
        preRetirementReturnPct: draft.preRetirementReturnPct,
        postRetirementReturnPct: draft.matchPreRetirementReturn
          ? draft.preRetirementReturnPct
          : draft.postRetirementReturnPct,
        matchPreRetirementReturn: draft.matchPreRetirementReturn,
        safeWithdrawalRatePct: Math.round(draft.safeWithdrawalRatePct * 100) / 100,
        retirementExpenseRatioPct: Math.round(draft.retirementExpenseRatioPct * 10) / 10,
        incomeGrowthRatePct:
          sources.hasEmploymentWorksheet && draft.annualIncomeOverride === null
            ? prev.incomeGrowthRatePct
            : Math.round(draft.incomeGrowthRatePct * 100) / 100,
        annualIncomeOverride:
          draft.annualIncomeOverride === null
            ? null
            : Math.max(0, draft.annualIncomeOverride),
        annualExpensesOverride:
          draft.annualExpensesOverride === null
            ? null
            : Math.max(0, draft.annualExpensesOverride),
        startingPortfolioOverride:
          draft.startingPortfolioOverride === null
            ? null
            : Math.max(0, draft.startingPortfolioOverride),
      }),
      label
    );

    closeEditModal();
  };

  const activeExplanation = activeHelpKey ? ASSUMPTION_EXPLANATIONS[activeHelpKey] : null;

  const renderHelpButton = (key: string) => {
    const explanation = ASSUMPTION_EXPLANATIONS[key];
    if (!explanation) return null;
    const isShowing = activeHelpKey === key;

    return (
      <button
        type="button"
        onClick={() => setActiveHelpKey((prev) => (prev === key ? null : key))}
        aria-expanded={isShowing}
        aria-label={`About ${explanation.title}`}
        title={`About ${explanation.title}`}
        className={`w-4 h-4 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          isShowing
            ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300'
            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
    );
  };

  const renderScaleCard = (props: {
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
  }) => {
    const {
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
    } = props;

    const clampedSliderValue = Math.min(sliderMax, Math.max(sliderMin, currentValue));
    const isOutsideScale = currentValue < sliderMin || currentValue > sliderMax;

    return (
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {icon}
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </span>
            {renderHelpButton(helpKey)}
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
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'bg-slate-50 dark:bg-[#1B2329] border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={`${p.label} (${p.displayValue})`}
              >
                <span className="sm:hidden">{p.shortLabel ?? p.label}</span>
                <span className="hidden sm:inline">
                  {p.label} <span className="font-mono opacity-75">{p.displayValue}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const presetLabel =
    currentPreset === 'custom'
      ? 'Custom'
      : WORLD_ASSUMPTION_PRESETS[currentPreset].label;

  const balanceOverridden = assumptions.startingPortfolioOverride !== null;
  const activeOverrideCount =
    (sources.incomeOverridden ? 1 : 0) +
    (sources.expensesOverridden ? 1 : 0) +
    (balanceOverridden ? 1 : 0);
  const displayedStartingBalance = balanceOverridden
    ? assumptions.startingPortfolioOverride!
    : portfolioBalance;

  return (
    <>
      {/* READ-ONLY WORLD ASSUMPTIONS PANEL */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3 py-2.5 sm:px-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              World Assumptions
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${PRESET_BADGE_STYLES[currentPreset]}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${PRESET_DOT[currentPreset]}`} />
              {presetLabel}
            </span>
            {activeOverrideCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 shrink-0">
                {activeOverrideCount} override{activeOverrideCount === 1 ? '' : 's'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {headerExtra}
            <button
              type="button"
              onClick={openEditModal}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              <span>Edit</span>
            </button>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 space-y-2">
          {/* 5 World Assumption Scales */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2">
            <div className="rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 h-4 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <Flame className="w-2.5 h-2.5" />
                </span>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Inflation
                </p>
              </div>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {assumptions.inflationRatePct}%
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {getInflationLabel(assumptions.inflationRatePct)}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 h-4 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-2.5 h-2.5" />
                </span>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Portfolio Growth
                </p>
              </div>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {effectiveAssumptions.preRetirementReturnPct}%
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {getGrowthLabel(effectiveAssumptions.preRetirementReturnPct)}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 h-4 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-2.5 h-2.5" />
                </span>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Post-Retire Return
                </p>
              </div>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {effectiveAssumptions.postRetirementReturnPct}%
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {isCurrentPostReturnMatched ? 'Same as growth' : 'Custom'}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 h-4 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Coins className="w-2.5 h-2.5" />
                </span>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Safe Withdrawal
                </p>
              </div>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {assumptions.safeWithdrawalRatePct}%
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {getSwrLabel(assumptions.safeWithdrawalRatePct)}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 h-4 rounded bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-2.5 h-2.5" />
                </span>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Retire Spending
                </p>
              </div>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {assumptions.retirementExpenseRatioPct}%
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {getExpenseRatioLabel(assumptions.retirementExpenseRatioPct)}
              </p>
            </div>
          </div>

          {/* 3 Overridable Plan Baseline Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2">
            {/* Annual Income */}
            <div
              className={`rounded-lg border px-2.5 py-1.5 min-w-0 ${
                sources.incomeOverridden
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-4 h-4 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Banknote className="w-2.5 h-2.5" />
                  </span>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Annual Income
                  </p>
                </div>
                {sources.incomeOverridden && (
                  <span className="px-1.5 py-0.25 rounded-full text-[9px] font-semibold uppercase tracking-wide bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
                    Override
                  </span>
                )}
              </div>
              <p
                className={`font-mono tabular-nums text-xs sm:text-sm font-semibold truncate mt-0.5 ${
                  sources.incomeOverridden
                    ? 'text-amber-900 dark:text-amber-200'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(effectiveAssumptions.annualIncome)}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {sources.incomeOverridden ? (
                  <>
                    Normal:{' '}
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {fmt(sources.normalAnnualIncome)}
                    </span>
                  </>
                ) : sources.incomeFromEmployment ? (
                  `${sources.activeEmploymentCount} stream${sources.activeEmploymentCount === 1 ? '' : 's'}`
                ) : (
                  `${effectiveAssumptions.incomeGrowthRatePct}%/yr growth`
                )}
              </p>
            </div>

            {/* Annual Expenses */}
            <div
              className={`rounded-lg border px-2.5 py-1.5 min-w-0 ${
                sources.expensesOverridden
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-4 h-4 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <ReceiptText className="w-2.5 h-2.5" />
                  </span>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Annual Expenses
                  </p>
                </div>
                {sources.expensesOverridden && (
                  <span className="px-1.5 py-0.25 rounded-full text-[9px] font-semibold uppercase tracking-wide bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
                    Override
                  </span>
                )}
              </div>
              <p
                className={`font-mono tabular-nums text-xs sm:text-sm font-semibold truncate mt-0.5 ${
                  sources.expensesOverridden
                    ? 'text-amber-900 dark:text-amber-200'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(effectiveAssumptions.annualExpenses)}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {sources.expensesOverridden ? (
                  <>
                    Normal:{' '}
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {fmt(sources.normalAnnualExpenses)}
                    </span>
                  </>
                ) : sources.expensesFromWorksheet ? (
                  'Synced sheet'
                ) : (
                  'Direct entry'
                )}
              </p>
            </div>

            {/* Starting Balance */}
            <div
              className={`rounded-lg border px-2.5 py-1.5 min-w-0 ${
                balanceOverridden
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-4 h-4 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Landmark className="w-2.5 h-2.5" />
                  </span>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Starting Balance
                  </p>
                </div>
                {balanceOverridden && (
                  <span className="px-1.5 py-0.25 rounded-full text-[9px] font-semibold uppercase tracking-wide bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
                    Override
                  </span>
                )}
              </div>
              <p
                className={`font-mono tabular-nums text-xs sm:text-sm font-semibold truncate mt-0.5 ${
                  balanceOverridden
                    ? 'text-amber-900 dark:text-amber-200'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(displayedStartingBalance)}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {balanceOverridden ? (
                  <>
                    Normal:{' '}
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {fmt(portfolioBalance)}
                    </span>
                  </>
                ) : (
                  'Live portfolio'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* EDIT WORLD ASSUMPTIONS MODAL */}
      {isModalOpen && draft && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="world-assumptions-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditModal();
          }}
        >
          <div className={`relative max-w-4xl ${MODAL_PANEL_BASE}`}>
            {/* Header */}
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={MODAL_ICON_BLUE}>
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="world-assumptions-modal-title" className={MODAL_TITLE}>
                    World Assumptions
                  </h2>
                  <p className={`${MODAL_SUBTITLE} truncate`}>
                    Pick a scenario preset or fine-tune with scales and custom values
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Close world assumptions modal"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scenario Presets Toolbar */}
            <div className="px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 shrink-0 space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {PRESET_ORDER.map((id) => {
                  const preset = WORLD_ASSUMPTION_PRESETS[id];
                  const isActive = draftPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyPresetToDraft(id)}
                      className={`px-2 py-1.5 sm:px-3 sm:py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isActive
                          ? PRESET_BUTTON_ACTIVE[id]
                          : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRESET_DOT[id]}`} />
                          {preset.label}
                        </span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                      <p className="hidden sm:block text-[10px] opacity-80 mt-0.5 leading-snug">
                        {preset.description}
                      </p>
                      <p className="sm:hidden text-[10px] font-mono opacity-75 mt-0.5 truncate">
                        {preset.values.preRetirementReturnPct}% · {preset.values.inflationRatePct}% infl
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body: Scales + Baseline Overrides */}
            <div className={`${MODAL_BODY} !p-3 sm:!p-4 space-y-3`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5">
                {renderScaleCard({
                  helpKey: 'inflationRate',
                  title: 'Inflation Rate',
                  icon: (
                    <span className="w-5 h-5 rounded-md bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                      <Flame className="w-3 h-3" />
                    </span>
                  ),
                  unit: '%/yr',
                  currentValue: draft.inflationRatePct,
                  sliderMin: 1.0,
                  sliderMax: 6.0,
                  sliderStep: 0.1,
                  min: -5,
                  max: 25,
                  presets: [
                    { label: 'Very Low', shortLabel: 'V.Low', value: 1.5, displayValue: '1.5%' },
                    { label: 'Low', value: 2.0, displayValue: '2.0%' },
                    { label: 'Average', shortLabel: 'Avg', value: 2.5, displayValue: '2.5%' },
                    { label: 'High', value: 3.5, displayValue: '3.5%' },
                    { label: 'Very High', shortLabel: 'V.High', value: 5.0, displayValue: '5.0%' },
                  ],
                  onChangeValue: (val) =>
                    setDraft((prev) => (prev ? { ...prev, inflationRatePct: val } : prev)),
                })}

                {renderScaleCard({
                  helpKey: 'preRetirementReturn',
                  title: 'Portfolio Growth',
                  icon: (
                    <span className="w-5 h-5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <TrendingUp className="w-3 h-3" />
                    </span>
                  ),
                  unit: '%/yr',
                  currentValue: draft.preRetirementReturnPct,
                  sliderMin: 3.0,
                  sliderMax: 10.0,
                  sliderStep: 0.25,
                  min: -20,
                  max: 50,
                  presets: [
                    { label: 'Conservative', shortLabel: 'Cons', value: 4.5, displayValue: '4.5%' },
                    { label: 'Moderate', shortLabel: 'Mod', value: 6.0, displayValue: '6.0%' },
                    { label: 'Growth', value: 7.0, displayValue: '7.0%' },
                    { label: 'Aggressive', shortLabel: 'Aggr', value: 9.0, displayValue: '9.0%' },
                  ],
                  onChangeValue: handleDraftPreReturn,
                })}

                {renderScaleCard({
                  helpKey: 'postRetirementReturn',
                  title: 'Post-Retire Return',
                  icon: (
                    <span className="w-5 h-5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-3 h-3" />
                    </span>
                  ),
                  unit: '%/yr',
                  currentValue: draft.matchPreRetirementReturn
                    ? draft.preRetirementReturnPct
                    : draft.postRetirementReturnPct,
                  sliderMin: 3.0,
                  sliderMax: 9.0,
                  sliderStep: 0.25,
                  min: -20,
                  max: 50,
                  subBanner: draft.matchPreRetirementReturn ? (
                    <div className="flex items-center justify-between text-[10px] bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 rounded-lg px-2 py-0.5 text-blue-700 dark:text-blue-300">
                      <span className="truncate">
                        Matching Portfolio Growth ({draft.preRetirementReturnPct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDraftMatchToggle(false)}
                        className="font-semibold hover:underline cursor-pointer ml-1.5 shrink-0"
                      >
                        Customize
                      </button>
                    </div>
                  ) : null,
                  headerExtra: !draft.matchPreRetirementReturn ? (
                    <button
                      type="button"
                      onClick={() => handleDraftMatchToggle(true)}
                      className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-0.5 font-medium"
                      title="Use same value as Portfolio Growth"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Match</span>
                    </button>
                  ) : null,
                  presets: [
                    { label: 'Conservative', shortLabel: 'Cons', value: 4.0, displayValue: '4.0%' },
                    { label: 'Moderate', shortLabel: 'Mod', value: 5.0, displayValue: '5.0%' },
                    { label: 'Growth', value: 6.5, displayValue: '6.5%' },
                    { label: 'Aggressive', shortLabel: 'Aggr', value: 8.0, displayValue: '8.0%' },
                  ],
                  onChangeValue: handleDraftPostReturn,
                })}

                {renderScaleCard({
                  helpKey: 'swr',
                  title: 'Safe Withdrawal',
                  icon: (
                    <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Coins className="w-3 h-3" />
                    </span>
                  ),
                  unit: '%',
                  currentValue: draft.safeWithdrawalRatePct,
                  sliderMin: 2.5,
                  sliderMax: 5.5,
                  sliderStep: 0.05,
                  min: 0.5,
                  max: 20,
                  presets: [
                    { label: 'Ultra Safe', shortLabel: 'Safe', value: 3.0, displayValue: '3.0%' },
                    { label: 'Conservative', shortLabel: 'Cons', value: 3.5, displayValue: '3.5%' },
                    { label: 'Trinity', value: 4.0, displayValue: '4.0%' },
                    { label: 'Aggressive', shortLabel: 'Aggr', value: 4.5, displayValue: '4.5%' },
                  ],
                  onChangeValue: (val) =>
                    setDraft((prev) => (prev ? { ...prev, safeWithdrawalRatePct: val } : prev)),
                })}

                {renderScaleCard({
                  helpKey: 'retireExpenseRatio',
                  title: 'Retire Spending',
                  icon: (
                    <span className="w-5 h-5 rounded-md bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-3 h-3" />
                    </span>
                  ),
                  unit: '%',
                  currentValue: draft.retirementExpenseRatioPct,
                  sliderMin: 50,
                  sliderMax: 130,
                  sliderStep: 5,
                  min: 10,
                  max: 200,
                  presets: [
                    { label: 'Downsized', shortLabel: 'Low', value: 70, displayValue: '70%' },
                    { label: 'Standard', shortLabel: 'Std', value: 80, displayValue: '80%' },
                    { label: 'Full', value: 100, displayValue: '100%' },
                    { label: 'Active', value: 115, displayValue: '115%' },
                  ],
                  onChangeValue: (val) =>
                    setDraft((prev) =>
                      prev ? { ...prev, retirementExpenseRatioPct: val } : prev
                    ),
                })}
              </div>

              {/* Financial Baseline & Overrides */}
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Baseline &amp; Overrides
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {/* Income Override */}
                  <div
                    className={`border rounded-xl p-2 sm:p-2.5 space-y-1 ${
                      draft.annualIncomeOverride !== null
                        ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-4 h-4 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Banknote className="w-2.5 h-2.5" />
                        </span>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          Income
                        </span>
                        {renderHelpButton('annualIncome')}
                      </div>
                      {draft.annualIncomeOverride !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) =>
                              prev ? { ...prev, annualIncomeOverride: null } : prev
                            )
                          }
                          className="text-[10px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                      ) : (
                        onGoToIncome && (
                          <button
                            type="button"
                            onClick={() => {
                              closeEditModal();
                              onGoToIncome('employment');
                            }}
                            className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                          >
                            {sources.hasEmploymentWorksheet ? 'Sheet' : 'Add'}
                          </button>
                        )
                      )}
                    </div>
                    <NumericInput
                      value={draft.annualIncomeOverride}
                      onChange={(val) =>
                        setDraft((prev) =>
                          prev ? { ...prev, annualIncomeOverride: Math.max(0, val) } : prev
                        )
                      }
                      min={0}
                      step={1000}
                      placeholder={fmt(sources.normalAnnualIncome)}
                      className="w-full"
                      inputClassName="min-h-[28px] h-7 text-right"
                      ariaLabel="Annual Income Override"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Normal:{' '}
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fmt(sources.normalAnnualIncome)}
                      </span>
                    </p>
                  </div>

                  {/* Expenses Override */}
                  <div
                    className={`border rounded-xl p-2 sm:p-2.5 space-y-1 ${
                      draft.annualExpensesOverride !== null
                        ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-4 h-4 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <ReceiptText className="w-2.5 h-2.5" />
                        </span>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          Expenses
                        </span>
                        {renderHelpButton('annualExpenses')}
                      </div>
                      {draft.annualExpensesOverride !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) =>
                              prev ? { ...prev, annualExpensesOverride: null } : prev
                            )
                          }
                          className="text-[10px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                      ) : (
                        onGoToExpenses && (
                          <button
                            type="button"
                            onClick={() => {
                              closeEditModal();
                              onGoToExpenses();
                            }}
                            className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                          >
                            {sources.hasExpenseWorksheet ? 'Sheet' : 'Add'}
                          </button>
                        )
                      )}
                    </div>
                    <NumericInput
                      value={draft.annualExpensesOverride}
                      onChange={(val) =>
                        setDraft((prev) =>
                          prev ? { ...prev, annualExpensesOverride: Math.max(0, val) } : prev
                        )
                      }
                      min={0}
                      step={1000}
                      placeholder={fmt(sources.normalAnnualExpenses)}
                      className="w-full"
                      inputClassName="min-h-[28px] h-7 text-right"
                      ariaLabel="Annual Expenses Override"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Normal:{' '}
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fmt(sources.normalAnnualExpenses)}
                      </span>
                    </p>
                  </div>

                  {/* Starting Balance Override */}
                  <div
                    className={`border rounded-xl p-2 sm:p-2.5 space-y-1 ${
                      draft.startingPortfolioOverride !== null
                        ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-4 h-4 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Landmark className="w-2.5 h-2.5" />
                        </span>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          Starting Balance
                        </span>
                        {renderHelpButton('startPortfolioOverride')}
                      </div>
                      {draft.startingPortfolioOverride !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) =>
                              prev ? { ...prev, startingPortfolioOverride: null } : prev
                            )
                          }
                          className="text-[10px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                    <NumericInput
                      value={draft.startingPortfolioOverride}
                      onChange={(val) =>
                        setDraft((prev) =>
                          prev ? { ...prev, startingPortfolioOverride: Math.max(0, val) } : prev
                        )
                      }
                      min={0}
                      step={5000}
                      placeholder={fmt(portfolioBalance)}
                      className="w-full"
                      inputClassName="min-h-[28px] h-7 text-right"
                      ariaLabel="Starting Balance Override"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Normal:{' '}
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fmt(portfolioBalance)}
                      </span>
                    </p>
                  </div>

                  {/* Income Growth */}
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-4 h-4 rounded bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                        <ArrowUpRight className="w-2.5 h-2.5" />
                      </span>
                      <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Income Growth
                      </span>
                      {renderHelpButton('incomeGrowth')}
                    </div>
                    {sources.hasEmploymentWorksheet && draft.annualIncomeOverride === null ? (
                      <>
                        <p className="min-h-[28px] flex items-center text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {effectiveAssumptions.incomeGrowthRatePct.toFixed(2)}%
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          From income sheet
                        </p>
                      </>
                    ) : (
                      <>
                        <NumericInput
                          value={draft.incomeGrowthRatePct}
                          onChange={(val) =>
                            setDraft((prev) =>
                              prev ? { ...prev, incomeGrowthRatePct: val } : prev
                            )
                          }
                          min={-20}
                          max={50}
                          step={0.25}
                          unit="%"
                          className="w-full"
                          inputClassName="min-h-[28px] h-7 text-right"
                          ariaLabel="Income Growth Rate"
                        />
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {draft.annualIncomeOverride !== null
                            ? 'Applied to override'
                            : 'Annual wage growth'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className={MODAL_FOOTER}>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${PRESET_BADGE_STYLES[draftPreset]}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${PRESET_DOT[draftPreset]}`} />
                {draftPreset === 'custom'
                  ? 'Custom'
                  : `${WORLD_ASSUMPTION_PRESETS[draftPreset].label} Preset`}
              </span>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className={MODAL_SECONDARY_BTN}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className={MODAL_PRIMARY_BTN}
                >
                  Save Changes
                </button>
              </div>
            </div>

            {/* Help Explanation Popover (centered inside modal to avoid clipping on mobile) */}
            {activeExplanation && (
              <div
                className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 dark:bg-black/60 backdrop-blur-[1px] p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setActiveHelpKey(null);
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`About ${activeExplanation.title}`}
                  className="w-full max-w-sm bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <HelpCircle className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-slate-50 truncate">
                        {activeExplanation.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveHelpKey(null)}
                      aria-label="Close explanation"
                      className={MODAL_CLOSE_BTN}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50/50 dark:bg-[#11161A]">
                    <p>{activeExplanation.whatItIs}</p>
                    <p className="text-slate-600 dark:text-slate-400">
                      {activeExplanation.howItAffects}
                    </p>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-blue-700 dark:text-blue-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Guideline:{' '}
                      </span>
                      {activeExplanation.reasonableRange}
                    </div>
                  </div>
                  <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-end bg-white dark:bg-[#161D22]">
                    <button
                      type="button"
                      onClick={() => setActiveHelpKey(null)}
                      className={MODAL_PRIMARY_BTN}
                    >
                      Got it
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
