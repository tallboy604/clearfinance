import {
  ArrowDownToLine,
  Banknote,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Hourglass,
  Info,
  Landmark,
  Lock,
  type LucideIcon,
  Minus,
  PieChart,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sunset,
  Unlock,
  X,
} from "lucide-react";
import { type ReactNode, type RefObject, useId } from "react";
import type {
  FireAssumptions,
  FireModelingSettings,
  FireYearOverride,
} from "../types/fire";
import { formatCompactAxis } from "../utils/chartHelpers";
import type { FirePageTodoTarget } from "../utils/fireChecklist";
import type {
  DerivedPortfolioMix,
  resolveEffectiveWeights,
} from "../utils/fireModeling";
import type {
  FireProjectionRow,
  ResolvedProjectionInputs,
} from "../utils/fireProjection";
import { evaluateBasicArithmetic } from "../utils/mathEval";
import type { FireIncomeSubTab } from "../utils/urlRouting";
import type { ProjectionControlInfoKey } from "./FireProjectionInfoModals";
import { NumericInput } from "./NumericInput";
import { TodoBadge } from "./TodoMarker";

type EffectiveAssetWeights = ReturnType<typeof resolveEffectiveWeights>;
type ProjectionInputSources = ResolvedProjectionInputs["sources"];

interface ArithmeticExpressionHintProps {
  focused: boolean;
  draft: string;
}

export function ArithmeticExpressionHint({
  focused,
  draft,
}: ArithmeticExpressionHintProps) {
  if (!focused) return null;
  const cleaned = draft.replace(/[$,\s]/g, "").trim();
  const evalRes = evaluateBasicArithmetic(cleaned);
  if (!evalRes.isExpression) return null;
  const previewVal =
    evalRes.value !== null ? Math.max(0, Math.round(evalRes.value)) : null;

  const toneClass = evalRes.hasUnsupportedSyntax
    ? "bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
    : previewVal !== null
      ? "bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900 privacy-blur"
      : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300";

  const label = evalRes.hasUnsupportedSyntax
    ? "Use + - * / only"
    : previewVal !== null
      ? `= ${previewVal.toLocaleString()}`
      : "…";

  return (
    <div
      aria-live="polite"
      className={`absolute right-0 top-full mt-1 z-30 pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums shadow-md border ${toneClass}`}
    >
      {label}
    </div>
  );
}

interface SetupChecklistBannerProps {
  completed: number;
  total: number;
  summaryText?: string;
  onOpenChecklist: () => void;
  onDismissChecklistBanner?: () => void;
  todoTargets?: FirePageTodoTarget[];
  onNavigateTodoTarget?: (target: FirePageTodoTarget) => void;
}

export function SetupChecklistBanner({
  completed,
  total,
  summaryText,
  onOpenChecklist,
  onDismissChecklistBanner,
  todoTargets,
  onNavigateTodoTarget,
}: SetupChecklistBannerProps) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <ClipboardCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Getting started?
            </span>{" "}
            {summaryText
              ? summaryText
              : "Gather your T4s, bank/investment balances, and credit card statements, then follow the setup checklist"}{" "}
            (
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {completed}/{total}
            </span>{" "}
            steps).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenChecklist}
            className="min-h-[30px] px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Open Setup Checklist
          </button>
          {onDismissChecklistBanner && (
            <button
              type="button"
              onClick={onDismissChecklistBanner}
              aria-label="Dismiss setup checklist banner"
              title="Dismiss"
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {todoTargets && todoTargets.length > 0 && onNavigateTodoTarget && (
        <div className="pl-6 flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
            Pages needing data:
          </span>
          {todoTargets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => onNavigateTodoTarget(target)}
              className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <TodoBadge label="Todo" />
              <span>
                {target.label}: {target.actionLabel}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface EmptyPlanNoticeProps {
  message: string;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

export function EmptyPlanNotice({
  message,
  onGoToPortfolio,
  onGoToIncome,
  onGoToExpenses,
}: EmptyPlanNoticeProps) {
  return (
    <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
      <div className="flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>{message}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => onGoToPortfolio("assets")}
          className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
        >
          Manage Portfolio
        </button>
        {onGoToIncome && (
          <button
            type="button"
            onClick={() => onGoToIncome("employment")}
            className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage Income
          </button>
        )}
        {onGoToExpenses && (
          <button
            type="button"
            onClick={onGoToExpenses}
            className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage Expenses
          </button>
        )}
      </div>
    </div>
  );
}

function SummaryPipe() {
  return (
    <span
      className="hidden sm:inline text-slate-200 dark:text-slate-700"
      aria-hidden="true"
    >
      |
    </span>
  );
}

interface SummaryAmountMetricProps {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  valueClass: string;
  compactText: string;
  fullText: string;
  suffix?: string;
}

function SummaryAmountMetric({
  icon: Icon,
  iconClass,
  label,
  valueClass,
  compactText,
  fullText,
  suffix,
}: SummaryAmountMetricProps) {
  return (
    <div className="flex items-center gap-1 min-w-0 truncate">
      <Icon className={`w-3 h-3 shrink-0 ${iconClass}`} aria-hidden="true" />
      <span className="text-slate-500 dark:text-slate-400 shrink-0">
        {label}
      </span>
      <span
        className={`font-semibold font-mono tabular-nums truncate privacy-blur sm:hidden ${valueClass}`}
      >
        {compactText}
      </span>
      <span
        className={`hidden sm:inline font-semibold font-mono tabular-nums truncate privacy-blur ${valueClass}`}
      >
        {fullText}
      </span>
      {suffix && (
        <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
          {suffix}
        </span>
      )}
    </div>
  );
}

interface ProjectionCompactSummaryBarProps {
  targetRetirementAge: number;
  retirementYear: number;
  displayedHorizonAge: number;
  horizonYear: number;
  horizonSpanYears: number;
  effectiveStartingPortfolio: number;
  effectiveAssumptions: FireAssumptions;
  sources: ProjectionInputSources;
  currency: string;
  currentMaxWithdrawal: number;
  isReal: boolean;
  modelingSettings: FireModelingSettings;
  effectiveWeights: EffectiveAssetWeights;
  fmt: (val: number) => string;
  onExpand: () => void;
}

export function ProjectionCompactSummaryBar({
  targetRetirementAge,
  retirementYear,
  displayedHorizonAge,
  horizonYear,
  horizonSpanYears,
  effectiveStartingPortfolio,
  effectiveAssumptions,
  sources,
  currency,
  currentMaxWithdrawal,
  isReal,
  modelingSettings,
  effectiveWeights,
  fmt,
  onExpand,
}: ProjectionCompactSummaryBarProps) {
  const startOverridden =
    effectiveAssumptions.startingPortfolioOverride !== null;
  const overrideAmberText = "text-amber-700 dark:text-amber-300";
  const defaultValueText = "text-slate-900 dark:text-slate-100";

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs">
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 text-[11px] sm:text-xs leading-tight min-w-0 flex-1">
        <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300 shrink-0">
          Global
        </span>

        <div className="flex items-center gap-1 min-w-0 truncate">
          <Sunset
            className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Retire
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {targetRetirementAge}
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            ({retirementYear})
          </span>
        </div>

        <SummaryPipe />

        <div className="flex items-center gap-1 min-w-0 truncate">
          <Hourglass
            className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Horizon
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {displayedHorizonAge}
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            ({horizonYear} · {horizonSpanYears} yrs)
          </span>
        </div>

        <SummaryPipe />

        <SummaryAmountMetric
          icon={Landmark}
          iconClass={
            startOverridden
              ? "text-amber-600 dark:text-amber-400"
              : "text-sky-600 dark:text-sky-400"
          }
          label="Start"
          valueClass={startOverridden ? overrideAmberText : defaultValueText}
          compactText={formatCompactAxis(effectiveStartingPortfolio, currency)}
          fullText={fmt(effectiveStartingPortfolio)}
          suffix={startOverridden ? "(custom)" : "(live)"}
        />

        <SummaryPipe />

        <SummaryAmountMetric
          icon={Banknote}
          iconClass={
            sources.incomeOverridden
              ? "text-amber-600 dark:text-amber-400"
              : "text-emerald-600 dark:text-emerald-400"
          }
          label="Income"
          valueClass={
            sources.incomeOverridden ? overrideAmberText : defaultValueText
          }
          compactText={formatCompactAxis(
            effectiveAssumptions.annualIncome,
            currency,
          )}
          fullText={fmt(effectiveAssumptions.annualIncome)}
        />

        <SummaryPipe />

        <SummaryAmountMetric
          icon={ReceiptText}
          iconClass={
            sources.expensesOverridden
              ? "text-amber-600 dark:text-amber-400"
              : "text-rose-600 dark:text-rose-400"
          }
          label="Expenses"
          valueClass={
            sources.expensesOverridden ? overrideAmberText : defaultValueText
          }
          compactText={formatCompactAxis(
            effectiveAssumptions.annualExpenses,
            currency,
          )}
          fullText={fmt(effectiveAssumptions.annualExpenses)}
        />

        <SummaryPipe />

        <div className="flex items-center gap-1 min-w-0 truncate">
          <ShieldCheck
            className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            SWR
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}%
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums privacy-blur">
            ({fmt(currentMaxWithdrawal)}/yr)
          </span>
        </div>

        <SummaryPipe />

        <div className="flex items-center gap-1 min-w-0 truncate">
          <SlidersHorizontal
            className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Basis
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate sm:hidden">
            {isReal ? "Today's $" : "Nominal"}
          </span>
          <span className="hidden sm:inline font-semibold text-slate-900 dark:text-slate-100 truncate">
            {isReal ? "Today's Dollars" : "Future Nominal"}
          </span>
        </div>

        <SummaryPipe />

        <div className="flex items-center gap-1 min-w-0 truncate col-span-2 sm:col-span-1">
          {modelingSettings.usePortfolioMix ? (
            <Lock
              className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <Unlock
              className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            Mix
          </span>
          <span
            className={`font-semibold font-mono tabular-nums truncate ${
              !modelingSettings.usePortfolioMix
                ? overrideAmberText
                : defaultValueText
            }`}
          >
            {effectiveWeights.equityPct.toFixed(0)}/
            {effectiveWeights.bondPct.toFixed(0)}/
            {effectiveWeights.cashPct.toFixed(0)}
          </span>
          <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
            ({modelingSettings.usePortfolioMix ? "portfolio" : "custom"})
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onExpand}
        aria-expanded={false}
        aria-label="Edit Projection Parameters"
        className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
      >
        <SlidersHorizontal className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>Edit</span>
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
      </button>
    </div>
  );
}

interface AgeStepperCardProps {
  inputId: string;
  icon: LucideIcon;
  iconClass: string;
  shortLabel: string;
  fullLabel: string;
  infoAriaLabel: string;
  onOpenInfo: () => void;
  minBadge: string;
  description: string;
  value: number;
  min: number;
  decreaseLabel: string;
  increaseLabel: string;
  onChange: (nextAge: number) => void;
  footerMobile: string;
  footerDesktop: string;
}

function AgeStepperCard({
  inputId,
  icon: Icon,
  iconClass,
  shortLabel,
  fullLabel,
  infoAriaLabel,
  onOpenInfo,
  minBadge,
  description,
  value,
  min,
  decreaseLabel,
  increaseLabel,
  onChange,
  footerMobile,
  footerDesktop,
}: AgeStepperCardProps) {
  return (
    <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
      <div>
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
            <label
              htmlFor={inputId}
              className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
            >
              <Icon
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${iconClass}`}
              />
              <span className="sm:hidden truncate">{shortLabel}</span>
              <span className="hidden sm:inline truncate">{fullLabel}</span>
            </label>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label={infoAriaLabel}
              title={infoAriaLabel}
              className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            {minBadge}
          </span>
        </div>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {description}
        </p>
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={value <= min}
            onClick={() => onChange(value - 1)}
            aria-label={decreaseLabel}
            className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <NumericInput
            id={inputId}
            value={value}
            min={min}
            max={120}
            step={1}
            noPrivacy
            onChange={(val) => onChange(Math.round(val))}
            className="flex-1 min-w-0 sm:min-w-[60px]"
            inputClassName="h-8 sm:h-9 text-center rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm"
          />
          <button
            type="button"
            disabled={value >= 120}
            onClick={() => onChange(value + 1)}
            aria-label={increaseLabel}
            className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
        <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate">
          <span className="sm:hidden">{footerMobile}</span>
          <span className="hidden sm:inline">{footerDesktop}</span>
        </p>
      </div>
    </div>
  );
}

interface CurrencyOverrideCardProps {
  inputId: string;
  icon: LucideIcon;
  iconClass: string;
  shortLabel: string;
  fullLabel: string;
  infoLabel: string;
  onOpenInfo: () => void;
  isOverridden: boolean;
  onReset: () => void;
  secondaryAction?: ReactNode;
  description: string;
  placeholder: string;
  draft: string;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
  onDraftChange: (raw: string) => void;
  onCommit: (raw: string) => void;
  footerMobile: string;
  footerDesktop: string;
}

function CurrencyOverrideCard({
  inputId,
  icon: Icon,
  iconClass,
  shortLabel,
  fullLabel,
  infoLabel,
  onOpenInfo,
  isOverridden,
  onReset,
  secondaryAction,
  description,
  placeholder,
  draft,
  focused,
  onFocusChange,
  onDraftChange,
  onCommit,
  footerMobile,
  footerDesktop,
}: CurrencyOverrideCardProps) {
  return (
    <div
      className={`border rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0 ${
        isOverridden
          ? "bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80"
          : "bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
            <label
              htmlFor={inputId}
              className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
            >
              <Icon
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${iconClass}`}
              />
              <span className="sm:hidden truncate">{shortLabel}</span>
              <span className="hidden sm:inline">{fullLabel}</span>
            </label>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label={infoLabel}
              title={infoLabel}
              className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          {isOverridden ? (
            <button
              type="button"
              onClick={onReset}
              className="text-[10px] sm:text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              <span>Reset</span>
            </button>
          ) : (
            secondaryAction
          )}
        </div>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {description}
        </p>
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        <div className="relative">
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            placeholder={placeholder}
            value={draft}
            onFocus={() => onFocusChange(true)}
            onChange={(e) => onDraftChange(e.target.value)}
            onBlur={() => {
              onFocusChange(false);
              onCommit(draft);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const res = evaluateBasicArithmetic(
                  draft.replace(/[$,\s]/g, "").trim(),
                );
                if (res.isExpression) {
                  e.preventDefault();
                  onCommit(draft);
                  return;
                }
                e.currentTarget.blur();
              }
            }}
            className="w-full h-8 sm:h-9 px-2 sm:px-3 text-right bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl font-mono tabular-nums font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-600/30 privacy-blur"
          />
          <ArithmeticExpressionHint focused={focused} draft={draft} />
        </div>
        <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
          <span className="sm:hidden">{footerMobile}</span>
          <span className="hidden sm:inline">{footerDesktop}</span>
        </p>
      </div>
    </div>
  );
}

interface SwrSliderCardProps {
  draftSwr: number;
  currentMaxWithdrawal: number;
  currency: string;
  fmt: (val: number) => string;
  onCommitSwr: (val: number) => void;
  onOpenInfo: () => void;
}

function SwrSliderCard({
  draftSwr,
  currentMaxWithdrawal,
  currency,
  fmt,
  onCommitSwr,
  onOpenInfo,
}: SwrSliderCardProps) {
  return (
    <div className="col-span-2 lg:col-span-2 bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
            <label
              htmlFor="swr-slider"
              className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
            >
              <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">Withdrawal Rate (SWR)</span>
            </label>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label="About Withdrawal Rate (SWR)"
              title="About Withdrawal Rate (SWR)"
              className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="sm:hidden text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 privacy-blur">
              {formatCompactAxis(currentMaxWithdrawal, currency)}/yr
            </span>
            <span className="font-mono tabular-nums font-bold text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 shrink-0">
              {draftSwr.toFixed(1)}%
            </span>
          </div>
        </div>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {(100 / Math.max(0.5, draftSwr)).toFixed(1)}× expenses target
        </p>
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        <input
          id="swr-slider"
          type="range"
          min={2.0}
          max={7.0}
          step={0.1}
          value={draftSwr}
          onChange={(e) => onCommitSwr(parseFloat(e.target.value))}
          className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600 dark:accent-emerald-400"
        />
        <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
          <span>2.0%</span>
          {[3.5, 4.0, 4.5].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onCommitSwr(preset)}
              className={`hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer ${
                Math.abs(draftSwr - preset) < 0.05
                  ? "text-emerald-600 dark:text-emerald-400 font-bold"
                  : ""
              }`}
            >
              {preset.toFixed(1)}%
            </button>
          ))}
          <span>7.0%</span>
        </div>
        <p className="hidden sm:block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
          {fmt(currentMaxWithdrawal)}/yr initial draw
        </p>
      </div>
    </div>
  );
}

interface DollarBasisCardProps {
  isReal: boolean;
  onSelectReal: (nextIsReal: boolean) => void;
  onOpenInfo: () => void;
}

function DollarBasisCard({
  isReal,
  onSelectReal,
  onOpenInfo,
}: DollarBasisCardProps) {
  return (
    <div className="col-span-2 lg:col-span-1 bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5">
              <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Dollar Basis</span>
            </span>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label="About Dollar Basis"
              title="About Dollar Basis"
              className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <span className="sm:hidden text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isReal ? "Real value" : "Incl. inflation"}
          </span>
        </div>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Inflation view for charts and tables
        </p>
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        <fieldset
          aria-label="Dollar basis"
          className="grid grid-cols-2 gap-1 p-0.5 m-0 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl"
        >
          <button
            type="button"
            onClick={() => onSelectReal(true)}
            className={`py-1 sm:py-1.5 px-2 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
              isReal
                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 shadow-2xs font-semibold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            Today&apos;s Dollars
          </button>
          <button
            type="button"
            onClick={() => onSelectReal(false)}
            className={`py-1 sm:py-1.5 px-2 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
              !isReal
                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 shadow-2xs font-semibold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            Future Nominal
          </button>
        </fieldset>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 text-center truncate">
          {isReal ? "Real purchasing power" : "Includes future inflation"}
        </p>
      </div>
    </div>
  );
}

interface CustomMixSliderProps {
  label: string;
  swatchClass: string;
  accentClass: string;
  value: number;
  onChange: (nextVal: number) => void;
}

function CustomMixSlider({
  label,
  swatchClass,
  accentClass,
  value,
  onChange,
}: CustomMixSliderProps) {
  return (
    <label className="space-y-0.5 sm:space-y-1 block">
      <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
        <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-xs inline-block ${swatchClass}`} />
          {label}
        </span>
        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {value}%
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer ${accentClass}`}
      />
    </label>
  );
}

interface AssetMixPanelProps {
  modelingSettings: FireModelingSettings;
  derivedMix: DerivedPortfolioMix;
  effectiveWeights: EffectiveAssetWeights;
  customMixRawSum: number;
  onOpenInfo: () => void;
  onUpdateModelingSettings?: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string,
  ) => void;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
}

function AssetMixPanel({
  modelingSettings,
  derivedMix,
  effectiveWeights,
  customMixRawSum,
  onOpenInfo,
  onUpdateModelingSettings,
  onGoToPortfolio,
}: AssetMixPanelProps) {
  const isLocked = modelingSettings.usePortfolioMix;

  return (
    <div
      className={`border rounded-xl p-2 sm:p-3 space-y-1.5 sm:space-y-2.5 ${
        !isLocked
          ? "bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80"
          : "bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 sm:gap-2">
            <PieChart
              className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                !isLocked
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-indigo-600 dark:text-indigo-400"
              }`}
            />
            <span className="inline-flex items-center gap-0.5 sm:gap-1">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100">
                Asset Mix
              </span>
              <button
                type="button"
                onClick={onOpenInfo}
                aria-label="About Asset Mix"
                title="About Asset Mix"
                className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </span>
            <span className="text-[11px] sm:text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span className="sm:hidden">
                {effectiveWeights.equityPct.toFixed(0)}E ·{" "}
                {effectiveWeights.bondPct.toFixed(0)}B ·{" "}
                {effectiveWeights.cashPct.toFixed(0)}C
              </span>
              <span className="hidden sm:inline">
                {effectiveWeights.equityPct.toFixed(0)}% Equities ·{" "}
                {effectiveWeights.bondPct.toFixed(0)}% Bonds ·{" "}
                {effectiveWeights.cashPct.toFixed(0)}% Cash
              </span>
            </span>
            {!isLocked && Math.abs(customMixRawSum - 100) > 0.5 && (
              <span className="text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                (Raw {customMixRawSum.toFixed(0)}% · norm.)
              </span>
            )}
          </div>
          <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {isLocked
              ? derivedMix.sourceDescription
              : "Custom mix override active across all retirement models"}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <fieldset
            aria-label="Asset mix lock"
            className="inline-flex items-center gap-0.5 p-0.5 m-0 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl"
          >
            <button
              type="button"
              onClick={() =>
                onUpdateModelingSettings?.(
                  (prev) => ({ ...prev, usePortfolioMix: true }),
                  "Lock asset mix to Portfolio",
                )
              }
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                isLocked
                  ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900 shadow-2xs font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              <span className="sm:hidden">Portfolio</span>
              <span className="hidden sm:inline">Locked to Portfolio</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateModelingSettings?.(
                  (prev) => ({
                    ...prev,
                    usePortfolioMix: false,
                    customEquityPct: prev.usePortfolioMix
                      ? derivedMix.equityPct
                      : prev.customEquityPct,
                    customBondPct: prev.usePortfolioMix
                      ? derivedMix.bondPct
                      : prev.customBondPct,
                    customCashPct: prev.usePortfolioMix
                      ? derivedMix.cashPct
                      : prev.customCashPct,
                  }),
                  "Unlock custom asset mix override",
                )
              }
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                !isLocked
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shadow-2xs font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Unlock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              <span className="sm:hidden">Custom</span>
              <span className="hidden sm:inline">Custom Override</span>
            </button>
          </fieldset>

          <button
            type="button"
            onClick={() => onGoToPortfolio("assets")}
            className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Edit</span>
            <span className="hidden sm:inline">Edit Portfolio</span>
          </button>
        </div>
      </div>

      <div className="w-full h-1.5 sm:h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
        {effectiveWeights.equityPct > 0 && (
          <div
            className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-200"
            style={{ width: `${effectiveWeights.equityPct}%` }}
            title={`Equities: ${effectiveWeights.equityPct.toFixed(1)}%`}
          />
        )}
        {effectiveWeights.bondPct > 0 && (
          <div
            className="h-full bg-teal-500 dark:bg-teal-400 transition-all duration-200"
            style={{ width: `${effectiveWeights.bondPct}%` }}
            title={`Bonds: ${effectiveWeights.bondPct.toFixed(1)}%`}
          />
        )}
        {effectiveWeights.cashPct > 0 && (
          <div
            className="h-full bg-slate-400 dark:bg-slate-500 transition-all duration-200"
            style={{ width: `${effectiveWeights.cashPct}%` }}
            title={`Cash: ${effectiveWeights.cashPct.toFixed(1)}%`}
          />
        )}
      </div>

      {isLocked ? (
        derivedMix.geographyMix.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 sm:gap-y-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
            <span className="hidden sm:inline font-medium text-slate-600 dark:text-slate-300">
              Geography Mix:
            </span>
            {derivedMix.geographyMix.map((g) => (
              <span
                key={g.id}
                className="inline-flex items-center gap-1 font-mono tabular-nums"
              >
                <span
                  className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: g.color }}
                />
                <span className="font-sans text-slate-600 dark:text-slate-300">
                  {g.shortName}
                </span>
                <span className="text-slate-800 dark:text-slate-100 font-medium">
                  {g.pct.toFixed(0)}%
                </span>
              </span>
            ))}
            {derivedMix.geographyClassifiedPct < 99.5 && (
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                ({(100 - derivedMix.geographyClassifiedPct).toFixed(0)}%
                unspec.)
              </span>
            )}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 pt-0.5 sm:pt-1">
          <CustomMixSlider
            label="Equities %"
            swatchClass="bg-indigo-600"
            accentClass="accent-indigo-600"
            value={modelingSettings.customEquityPct}
            onChange={(val) =>
              onUpdateModelingSettings?.(
                (prev) => ({ ...prev, customEquityPct: val }),
                "Adjust custom equity weight",
              )
            }
          />
          <CustomMixSlider
            label="Bonds / Fixed Income %"
            swatchClass="bg-teal-500"
            accentClass="accent-teal-600"
            value={modelingSettings.customBondPct}
            onChange={(val) =>
              onUpdateModelingSettings?.(
                (prev) => ({ ...prev, customBondPct: val }),
                "Adjust custom bond weight",
              )
            }
          />
          <CustomMixSlider
            label="Cash / T-Bills %"
            swatchClass="bg-slate-400"
            accentClass="accent-slate-600"
            value={modelingSettings.customCashPct}
            onChange={(val) =>
              onUpdateModelingSettings?.(
                (prev) => ({ ...prev, customCashPct: val }),
                "Adjust custom cash weight",
              )
            }
          />
        </div>
      )}
    </div>
  );
}

interface ProjectionParametersPanelProps {
  parametersSectionRef: RefObject<HTMLDivElement | null>;
  cashflowAnnualSummary: {
    year: number;
    expenses: number;
    income: number;
    txCount: number;
  } | null;
  effectiveAssumptions: FireAssumptions;
  sources: ProjectionInputSources;
  portfolioBalance: number;
  fiTargetToday: number;
  currency: string;
  targetRetirementAge: number;
  minRetirementAge: number;
  yearsToRetirement: number;
  retirementYear: number;
  displayedHorizonAge: number;
  minHorizonAge: number;
  horizonYear: number;
  horizonSpanYears: number;
  currentMaxWithdrawal: number;
  draftSwr: number;
  isReal: boolean;
  startingBalanceDraft: string;
  isStartingBalanceFocused: boolean;
  annualIncomeDraft: string;
  isAnnualIncomeFocused: boolean;
  annualExpensesDraft: string;
  isAnnualExpensesFocused: boolean;
  modelingSettings: FireModelingSettings;
  derivedMix: DerivedPortfolioMix;
  effectiveWeights: EffectiveAssetWeights;
  customMixRawSum: number;
  fmt: (val: number) => string;
  onCollapse: () => void;
  onOpenControlInfo: (key: ProjectionControlInfoKey) => void;
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
  onUpdateModelingSettings?: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string,
  ) => void;
  onUpdateRetirementAge: (nextAge: number) => void;
  onUpdateHorizonAge: (nextAge: number) => void;
  onCommitSwr: (val: number) => void;
  onStartingBalanceFocusChange: (focused: boolean) => void;
  onStartingBalanceDraftChange: (raw: string) => void;
  onCommitStartingBalance: (raw: string) => void;
  onResetStartingBalance: () => void;
  onAnnualIncomeFocusChange: (focused: boolean) => void;
  onAnnualIncomeDraftChange: (raw: string) => void;
  onCommitAnnualIncome: (raw: string) => void;
  onResetAnnualIncome: () => void;
  onAnnualExpensesFocusChange: (focused: boolean) => void;
  onAnnualExpensesDraftChange: (raw: string) => void;
  onCommitAnnualExpenses: (raw: string) => void;
  onResetAnnualExpenses: () => void;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

function getIncomeFooterText(
  sources: ProjectionInputSources,
  incomeGrowthRatePct: number,
  currency: string,
  fmt: (val: number) => string,
): { mobile: string; desktop: string } {
  const rate = incomeGrowthRatePct.toFixed(1);
  if (sources.incomeOverridden) {
    return {
      mobile: `Sheet ${formatCompactAxis(sources.normalAnnualIncome, currency)}`,
      desktop: `Custom override · Sheet ${fmt(sources.normalAnnualIncome)}`,
    };
  }
  if (sources.incomeFromEmployment) {
    const plural = sources.activeEmploymentCount === 1 ? "" : "s";
    return {
      mobile: `${sources.activeEmploymentCount} stream${plural} · ${rate}%`,
      desktop: `Synced from ${sources.activeEmploymentCount} stream${plural} · ${rate}%/yr`,
    };
  }
  return {
    mobile: `${rate}%/yr growth`,
    desktop: `Direct baseline · ${rate}%/yr growth`,
  };
}

function getExpensesFooterText(
  sources: ProjectionInputSources,
  fiTargetToday: number,
  retirementExpenseRatioPct: number,
  currency: string,
  fmt: (val: number) => string,
): { mobile: string; desktop: string } {
  if (sources.expensesOverridden) {
    return {
      mobile: `Sheet ${formatCompactAxis(sources.normalAnnualExpenses, currency)}`,
      desktop: `Custom override · Sheet ${fmt(sources.normalAnnualExpenses)}`,
    };
  }
  return {
    mobile: `FI ${formatCompactAxis(fiTargetToday, currency)}`,
    desktop: sources.expensesFromWorksheet
      ? `Synced sheet · FI ${fmt(fiTargetToday)}`
      : `Retire ${retirementExpenseRatioPct}% · FI ${fmt(fiTargetToday)}`,
  };
}

export function ProjectionParametersPanel({
  parametersSectionRef,
  cashflowAnnualSummary,
  effectiveAssumptions,
  sources,
  portfolioBalance,
  fiTargetToday,
  currency,
  targetRetirementAge,
  minRetirementAge,
  yearsToRetirement,
  retirementYear,
  displayedHorizonAge,
  minHorizonAge,
  horizonYear,
  horizonSpanYears,
  currentMaxWithdrawal,
  draftSwr,
  isReal,
  startingBalanceDraft,
  isStartingBalanceFocused,
  annualIncomeDraft,
  isAnnualIncomeFocused,
  annualExpensesDraft,
  isAnnualExpensesFocused,
  modelingSettings,
  derivedMix,
  effectiveWeights,
  customMixRawSum,
  fmt,
  onCollapse,
  onOpenControlInfo,
  onUpdateAssumptions,
  onUpdateModelingSettings,
  onUpdateRetirementAge,
  onUpdateHorizonAge,
  onCommitSwr,
  onStartingBalanceFocusChange,
  onStartingBalanceDraftChange,
  onCommitStartingBalance,
  onResetStartingBalance,
  onAnnualIncomeFocusChange,
  onAnnualIncomeDraftChange,
  onCommitAnnualIncome,
  onResetAnnualIncome,
  onAnnualExpensesFocusChange,
  onAnnualExpensesDraftChange,
  onCommitAnnualExpenses,
  onResetAnnualExpenses,
  onGoToPortfolio,
  onGoToIncome,
  onGoToExpenses,
}: ProjectionParametersPanelProps) {
  const canSyncCashflow =
    Boolean(cashflowAnnualSummary) &&
    (!sources.hasExpenseWorksheet || !sources.hasEmploymentWorksheet);
  const startOverridden =
    effectiveAssumptions.startingPortfolioOverride !== null;
  const incomeFooter = getIncomeFooterText(
    sources,
    effectiveAssumptions.incomeGrowthRatePct,
    currency,
    fmt,
  );
  const expensesFooter = getExpensesFooterText(
    sources,
    fiTargetToday,
    effectiveAssumptions.retirementExpenseRatioPct,
    currency,
    fmt,
  );

  return (
    <div
      ref={parametersSectionRef}
      className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-xl p-2.5 sm:p-4 space-y-2 sm:space-y-3.5 shadow-sm transition-all"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2 sm:pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              Projection Parameters
            </h3>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Shared assumptions across Overview, Basic, Monte Carlo, and Back
              Test
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {canSyncCashflow && cashflowAnnualSummary && (
            <button
              type="button"
              onClick={() =>
                onUpdateAssumptions(
                  (prev) => ({
                    ...prev,
                    annualExpenses: Math.round(cashflowAnnualSummary.expenses),
                    annualIncome:
                      cashflowAnnualSummary.income > 0
                        ? Math.round(cashflowAnnualSummary.income)
                        : prev.annualIncome,
                  }),
                  `Sync income & expenses from ClearCashflow (${cashflowAnnualSummary.year})`,
                )
              }
              title={`Apply ${cashflowAnnualSummary.year} ClearCashflow totals`}
              className="min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowDownToLine className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="sm:hidden">
                Sync {cashflowAnnualSummary.year}
              </span>
              <span className="hidden sm:inline">
                Sync {cashflowAnnualSummary.year} Cashflow
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            aria-expanded={true}
            className="min-h-[34px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>Done</span>
            <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <AgeStepperCard
          inputId="retirement-age-input"
          icon={Sunset}
          iconClass="text-teal-600 dark:text-teal-400"
          shortLabel="Retire Age"
          fullLabel="Retirement Age"
          infoAriaLabel="About Retirement Age"
          onOpenInfo={() => onOpenControlInfo("retirementAge")}
          minBadge={`Min ${minRetirementAge}`}
          description="Starts retirement spending & SWR span"
          value={targetRetirementAge}
          min={minRetirementAge}
          decreaseLabel="Decrease retirement age"
          increaseLabel="Increase retirement age"
          onChange={onUpdateRetirementAge}
          footerMobile={`${retirementYear} · ${yearsToRetirement === 0 ? "Now" : `in ${yearsToRetirement} yrs`}`}
          footerDesktop={`Year ${retirementYear} · ${yearsToRetirement === 0 ? "Retired now" : `in ${yearsToRetirement} ${yearsToRetirement === 1 ? "yr" : "yrs"}`}`}
        />

        <AgeStepperCard
          inputId="horizon-age-input"
          icon={Hourglass}
          iconClass="text-blue-600 dark:text-blue-400"
          shortLabel="Horizon Age"
          fullLabel="Horizon Age"
          infoAriaLabel="About Horizon Age"
          onOpenInfo={() => onOpenControlInfo("horizonAge")}
          minBadge={`Min Age ${minHorizonAge}`}
          description="Age portfolio must support through"
          value={displayedHorizonAge}
          min={minHorizonAge}
          decreaseLabel="Decrease horizon age"
          increaseLabel="Increase horizon age"
          onChange={onUpdateHorizonAge}
          footerMobile={`${horizonYear} · ${horizonSpanYears} yrs`}
          footerDesktop={`Year ${horizonYear} · ${horizonSpanYears}-yr timeline`}
        />

        <CurrencyOverrideCard
          inputId="starting-balance-override-input"
          icon={Landmark}
          iconClass="text-sky-600 dark:text-sky-400"
          shortLabel="Start Bal."
          fullLabel="Starting Balance"
          infoLabel="About Starting Balance"
          onOpenInfo={() => onOpenControlInfo("startingBalance")}
          isOverridden={startOverridden}
          onReset={onResetStartingBalance}
          secondaryAction={
            <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
              Live portfolio
            </span>
          }
          description="Optional override for all models"
          placeholder={fmt(portfolioBalance)}
          draft={startingBalanceDraft}
          focused={isStartingBalanceFocused}
          onFocusChange={onStartingBalanceFocusChange}
          onDraftChange={onStartingBalanceDraftChange}
          onCommit={onCommitStartingBalance}
          footerMobile={
            startOverridden
              ? `Live ${formatCompactAxis(portfolioBalance, currency)}`
              : "Live portfolio"
          }
          footerDesktop={
            startOverridden
              ? `Custom override · Live ${fmt(portfolioBalance)}`
              : `Synced from Portfolio (${fmt(portfolioBalance)})`
          }
        />

        <CurrencyOverrideCard
          inputId="annual-income-control-input"
          icon={Banknote}
          iconClass="text-emerald-600 dark:text-emerald-400"
          shortLabel="Income"
          fullLabel="Annual Income"
          infoLabel="About Annual Income"
          onOpenInfo={() => onOpenControlInfo("annualIncome")}
          isOverridden={sources.incomeOverridden}
          onReset={onResetAnnualIncome}
          secondaryAction={
            onGoToIncome && (
              <button
                type="button"
                onClick={() => onGoToIncome("employment")}
                className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                <span className="sm:hidden">
                  {sources.hasEmploymentWorksheet ? "Sheet" : "Add"}
                </span>
                <span className="hidden sm:inline">
                  {sources.hasEmploymentWorksheet
                    ? "Income Sheet"
                    : "Add Sheet"}
                </span>
              </button>
            )
          }
          description={
            sources.hasEmploymentWorksheet
              ? "Annual employment income (or override)"
              : "Pre-retirement gross annual income"
          }
          placeholder={fmt(
            sources.hasEmploymentWorksheet ? sources.normalAnnualIncome : 0,
          )}
          draft={annualIncomeDraft}
          focused={isAnnualIncomeFocused}
          onFocusChange={onAnnualIncomeFocusChange}
          onDraftChange={onAnnualIncomeDraftChange}
          onCommit={onCommitAnnualIncome}
          footerMobile={incomeFooter.mobile}
          footerDesktop={incomeFooter.desktop}
        />

        <CurrencyOverrideCard
          inputId="annual-expenses-control-input"
          icon={ReceiptText}
          iconClass="text-rose-600 dark:text-rose-400"
          shortLabel="Expenses"
          fullLabel="Annual Expenses"
          infoLabel="About Annual Expenses"
          onOpenInfo={() => onOpenControlInfo("annualExpenses")}
          isOverridden={sources.expensesOverridden}
          onReset={onResetAnnualExpenses}
          secondaryAction={
            onGoToExpenses && (
              <button
                type="button"
                onClick={onGoToExpenses}
                className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                <span className="sm:hidden">
                  {sources.hasExpenseWorksheet ? "Sheet" : "Add"}
                </span>
                <span className="hidden sm:inline">
                  {sources.hasExpenseWorksheet ? "Expense Sheet" : "Add Sheet"}
                </span>
              </button>
            )
          }
          description={
            sources.hasExpenseWorksheet
              ? "Annual living spend (or override)"
              : "Annual spending budget (today's $)"
          }
          placeholder={fmt(
            sources.hasExpenseWorksheet ? sources.normalAnnualExpenses : 0,
          )}
          draft={annualExpensesDraft}
          focused={isAnnualExpensesFocused}
          onFocusChange={onAnnualExpensesFocusChange}
          onDraftChange={onAnnualExpensesDraftChange}
          onCommit={onCommitAnnualExpenses}
          footerMobile={expensesFooter.mobile}
          footerDesktop={expensesFooter.desktop}
        />

        <SwrSliderCard
          draftSwr={draftSwr}
          currentMaxWithdrawal={currentMaxWithdrawal}
          currency={currency}
          fmt={fmt}
          onCommitSwr={onCommitSwr}
          onOpenInfo={() => onOpenControlInfo("swr")}
        />

        <DollarBasisCard
          isReal={isReal}
          onSelectReal={(nextIsReal) =>
            onUpdateAssumptions(
              (p) => ({ ...p, displayInRealDollars: nextIsReal }),
              nextIsReal
                ? "View in today's dollars"
                : "View in future nominal dollars",
            )
          }
          onOpenInfo={() => onOpenControlInfo("dollarBasis")}
        />
      </div>

      <AssetMixPanel
        modelingSettings={modelingSettings}
        derivedMix={derivedMix}
        effectiveWeights={effectiveWeights}
        customMixRawSum={customMixRawSum}
        onOpenInfo={() => onOpenControlInfo("assetMix")}
        onUpdateModelingSettings={onUpdateModelingSettings}
        onGoToPortfolio={onGoToPortfolio}
      />
    </div>
  );
}

interface YearOverrideModalProps {
  editingYearRow: FireProjectionRow;
  existingOverride: FireYearOverride | undefined;
  ovIncome: string;
  ovExpenses: string;
  ovNote: string;
  onChangeIncome: (val: string) => void;
  onChangeExpenses: (val: string) => void;
  onChangeNote: (val: string) => void;
  onClearOverride: () => void;
  onSave: () => void;
  onClose: () => void;
}

export function YearOverrideModal({
  editingYearRow,
  existingOverride,
  ovIncome,
  ovExpenses,
  ovNote,
  onChangeIncome,
  onChangeExpenses,
  onChangeNote,
  onClearOverride,
  onSave,
  onClose,
}: YearOverrideModalProps) {
  const ovIncomeId = useId();
  const ovExpensesId = useId();
  const ovNoteId = useId();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
              Customize Year {editingYearRow.year} (Age {editingYearRow.age})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Override income or expenses in today&apos;s dollars; leave blank
              to use baseline
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
          <div className="space-y-1">
            <label
              htmlFor={ovIncomeId}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Annual Income Override (Today&apos;s $)
            </label>
            <NumericInput
              id={ovIncomeId}
              value={ovIncome.trim() === "" ? null : Number(ovIncome)}
              min={0}
              step={1000}
              allowEmpty
              onEmpty={() => onChangeIncome("")}
              onChange={(n) => onChangeIncome(String(Math.round(n)))}
              placeholder={`Baseline: ${Math.round(editingYearRow.incomeReal)}`}
              className="w-full"
              inputClassName="min-h-[38px] rounded-xl px-3 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={ovExpensesId}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Annual Expenses Override (Today&apos;s $)
            </label>
            <NumericInput
              id={ovExpensesId}
              value={ovExpenses.trim() === "" ? null : Number(ovExpenses)}
              min={0}
              step={1000}
              allowEmpty
              onEmpty={() => onChangeExpenses("")}
              onChange={(n) => onChangeExpenses(String(Math.round(n)))}
              placeholder={`Baseline: ${Math.round(editingYearRow.expensesReal)}`}
              className="w-full"
              inputClassName="min-h-[38px] rounded-xl px-3 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={ovNoteId}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Note
            </label>
            <input
              id={ovNoteId}
              type="text"
              value={ovNote}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="e.g. Sabbatical year, home renovation"
              className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          {existingOverride ? (
            <button
              type="button"
              onClick={onClearOverride}
              className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            >
              Clear override
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
            >
              Save Year
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
