import type {
  FireAssumptions,
  FireDocument,
  FirePerson,
  FireYearOverride,
} from "../types/fire";
import { niceCeiling } from "./chartHelpers";
import { calculateAgeFromBirthYear } from "./fireIncomeWorksheet";
import type {
  IncomePersonSeries as FireIncomeByPersonSeries,
  FireProjectionSummary as FireProjectionResult,
  FireProjectionRow,
} from "./fireProjection";
import { buildProjectionYearBreakdown } from "./fireProjection";
import { evaluateBasicArithmetic } from "./mathEval";

export const INCOME_COLORS = [
  "#059669", // emerald-600
  "#10b981", // emerald-500
  "#0d9488", // teal-600
  "#0ea5e9", // sky-500
  "#65a30d", // lime-600
  "#14b8a6", // teal-500
  "#22c55e", // green-500
];

export const EXPENSE_COLORS = [
  "#e11d48", // rose-600
  "#f97316", // orange-500
  "#f43f5e", // rose-500
  "#d97706", // amber-600
  "#fb923c", // orange-400
  "#db2777", // pink-600
  "#f59e0b", // amber-500
];

export const SNAPSHOT_YEAR_GRADIENTS = [
  {
    active: "bg-blue-600 text-white shadow-xs ring-1 ring-blue-700/30",
    inactive:
      "bg-blue-500/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 dark:hover:bg-blue-500/25",
    subActive: "text-blue-100",
    subInactive: "text-blue-600/85 dark:text-blue-300/80",
  },
  {
    active: "bg-sky-700 text-white shadow-xs ring-1 ring-sky-800/30",
    inactive:
      "bg-sky-500/10 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 dark:hover:bg-sky-500/25",
    subActive: "text-sky-100",
    subInactive: "text-sky-700/80 dark:text-sky-300/80",
  },
  {
    active: "bg-teal-700 text-white shadow-xs ring-1 ring-teal-800/30",
    inactive:
      "bg-teal-500/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 dark:hover:bg-teal-500/25",
    subActive: "text-teal-100",
    subInactive: "text-teal-700/80 dark:text-teal-300/80",
  },
  {
    active: "bg-emerald-700 text-white shadow-xs ring-1 ring-emerald-800/30",
    inactive:
      "bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25",
    subActive: "text-emerald-100",
    subInactive: "text-emerald-700/80 dark:text-emerald-300/80",
  },
  {
    active: "bg-emerald-800 text-white shadow-xs ring-1 ring-emerald-900/30",
    inactive:
      "bg-emerald-600/12 dark:bg-emerald-600/18 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/22 dark:hover:bg-emerald-600/28",
    subActive: "text-emerald-100",
    subInactive: "text-emerald-800/80 dark:text-emerald-200/80",
  },
];

export interface SnapshotSegment {
  key: string;
  label: string;
  color: string;
  value: number;
}

export interface NearTermSnapshotData {
  year: number;
  totalIncomeEarned: number;
  portfolioGrowth: number;
  totalIncomeWithGrowth: number;
  totalExpenses: number;
  startBalance: number;
  endBalance: number;
  swrAmount: number;
  swrPct: number;
  isWithinSwr: boolean;
  swrDelta: number;
  swrDiffPct: number | null;
  effectiveWithdrawalRatePct: number | null;
  incomeSegments: SnapshotSegment[];
  incomeLegend: SnapshotSegment[];
  expenseSegments: SnapshotSegment[];
  expenseLegend: SnapshotSegment[];
  maxBar: number;
  netChange: number;
  netChangePct: number | null;
}

export interface PersonAgeEntry {
  id: string;
  name: string;
  age: number;
  role: FirePerson["role"];
}

export interface TrajectoryChartData {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  innerW: number;
  innerH: number;
  yMax: number;
  xAt: (idx: number) => number;
  yAt: (val: number) => number;
  mainPath: string;
  areaPath: string;
  targetPath: string;
  bandPath: string;
  fiIdx: number;
  yTicks: Array<{ val: number; y: number }>;
  xTicks: number[];
  mainValues: number[];
  targetValues: number[];
  consValues: number[];
  optValues: number[];
}

export interface CashflowBarPoint {
  row: FireProjectionRow;
  income: number;
  expenses: number;
  maxWithdrawal: number;
  incomeSegments: SnapshotSegment[];
}

export interface CashflowBarChartData {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  innerW: number;
  innerH: number;
  baseY: number;
  yMax: number;
  hasClippedWithdrawal: boolean;
  groupSlotW: number;
  barW: number;
  barGap: number;
  groupLeft: (idx: number) => number;
  groupCenter: (idx: number) => number;
  barHeight: (val: number) => number;
  barY: (val: number) => number;
  fiIdx: number;
  yTicks: Array<{ val: number; y: number }>;
  points: CashflowBarPoint[];
  incomeSeries: FireIncomeByPersonSeries[];
}

export interface BasicSummaryMetrics {
  basicHorizonEnding: number;
  basicConservativeEnding: number;
  basicOptimisticEnding: number;
  basicPortfolioAtRetirement: number;
  basicFundedPct: number;
}

export type ParsedDraftAmount =
  | { status: "empty" }
  | { status: "invalid" }
  | { status: "valid"; value: number };

export function formatYearOffsetLabel(yearIndex: number): string {
  return yearIndex === 0
    ? "Now"
    : `In ${yearIndex} ${yearIndex === 1 ? "yr" : "yrs"}`;
}

export function resolveInitialAmountDraft(
  hasWorksheet: boolean,
  overrideValue: number | null | undefined,
  baselineValue: number,
): string {
  if (hasWorksheet) {
    return overrideValue !== null && overrideValue !== undefined
      ? String(Math.round(overrideValue))
      : "";
  }
  const raw =
    overrideValue !== null && overrideValue !== undefined
      ? overrideValue
      : baselineValue;
  return raw > 0 ? String(Math.round(raw)) : "";
}

export function parseDraftAmount(raw: string): ParsedDraftAmount {
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (cleaned === "") return { status: "empty" };
  const evalRes = evaluateBasicArithmetic(cleaned);
  if (
    evalRes.hasUnsupportedSyntax ||
    evalRes.value === null ||
    !Number.isFinite(evalRes.value)
  ) {
    return { status: "invalid" };
  }
  return { status: "valid", value: Math.max(0, Math.round(evalRes.value)) };
}

export function parseInlineDirectAmount(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (cleaned === "") return null;
  const res = evaluateBasicArithmetic(cleaned);
  if (
    res.isExpression ||
    res.hasUnsupportedSyntax ||
    res.value === null ||
    res.value < 0
  ) {
    return null;
  }
  return Math.round(res.value);
}

export function parseYearOverrideDraft(
  year: number,
  ovIncome: string,
  ovExpenses: string,
  ovNote: string,
): FireYearOverride | null {
  const rawInc = ovIncome.trim() === "" ? null : Math.max(0, Number(ovIncome));
  const rawExp =
    ovExpenses.trim() === "" ? null : Math.max(0, Number(ovExpenses));
  const inc = rawInc !== null && Number.isFinite(rawInc) ? rawInc : null;
  const exp = rawExp !== null && Number.isFinite(rawExp) ? rawExp : null;
  const note = ovNote.trim();
  if (inc === null && exp === null && !note) return null;
  return {
    year,
    annualIncome: inc,
    annualExpenses: exp,
    ...(note ? { note } : {}),
  };
}

export function resolveBasicSummaryMetrics(
  projection: FireProjectionResult,
  effectiveAssumptions: FireAssumptions,
  effectiveStartingPortfolio: number,
  isReal: boolean,
  depletionYear: number | null,
  horizonSpanYears: number,
): BasicSummaryMetrics {
  const lastRow = projection.rows[projection.rows.length - 1] ?? null;
  const basicHorizonEnding = lastRow
    ? isReal
      ? lastRow.endingPortfolioReal
      : lastRow.endingPortfolioNominal
    : effectiveStartingPortfolio;
  const consValues = isReal
    ? projection.conservativeEndingReal
    : projection.conservativeEndingNominal;
  const optValues = isReal
    ? projection.optimisticEndingReal
    : projection.optimisticEndingNominal;
  const basicConservativeEnding =
    consValues.length > 0
      ? consValues[consValues.length - 1]
      : basicHorizonEnding;
  const basicOptimisticEnding =
    optValues.length > 0 ? optValues[optValues.length - 1] : basicHorizonEnding;
  const basicPortfolioAtRetirement = isReal
    ? projection.portfolioAtRetirementReal
    : projection.portfolioAtRetirementNominal;
  const fundedYears = Math.max(
    0,
    (projection.depletionAge ?? effectiveAssumptions.currentAge) -
      effectiveAssumptions.currentAge,
  );
  const basicFundedPct =
    depletionYear === null
      ? 100
      : Math.max(
          0,
          Math.min(99, Math.round((fundedYears / horizonSpanYears) * 100)),
        );
  return {
    basicHorizonEnding,
    basicConservativeEnding,
    basicOptimisticEnding,
    basicPortfolioAtRetirement,
    basicFundedPct,
  };
}

export function computeXTicks(rowCount: number): number[] {
  if (rowCount === 0) return [];
  const step = Math.max(1, Math.ceil(rowCount / 9));
  const out: number[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const isEdge = i === 0 || i === rowCount - 1;
    const isInteriorTick =
      i % step === 0 && rowCount - 1 - i >= Math.ceil(step * 0.55);
    if (isEdge || isInteriorTick) out.push(i);
  }
  return out;
}

export function buildCompactLegend(
  segs: SnapshotSegment[],
  pinnedKey: string,
  maxMainItems = 5,
): SnapshotSegment[] {
  const pinned = segs.find((s) => s.key === pinnedKey) ?? null;
  const regular = segs.filter((s) => s.key !== pinnedKey);
  const main = regular.slice(0, maxMainItems);
  const rest = regular.slice(maxMainItems);
  const legend = [...main];
  if (rest.length > 0) {
    legend.push({
      key: "__other__",
      label: `Other (${rest.length})`,
      color: "#94a3b8",
      value: rest.reduce((sum, r) => sum + r.value, 0),
    });
  }
  if (pinned) legend.push(pinned);
  return legend;
}

function getRoleRank(role: string): number {
  if (role === "primary") return 0;
  if (role === "spouse") return 1;
  return 2;
}

function getDefaultRoleName(role: string): string {
  if (role === "primary") return "Primary";
  if (role === "spouse") return "Spouse";
  return "Member";
}

export function buildPeopleAgesForYear(
  householdPeople: FirePerson[],
  primaryName: string | undefined,
  fallbackCurrentAge: number,
  activeSnapshotYear: number,
  currentYear: number,
): PersonAgeEntry[] {
  if (householdPeople.length === 0) {
    return [
      {
        id: "primary_fallback",
        name: primaryName || "Primary",
        age: Math.max(
          0,
          fallbackCurrentAge + (activeSnapshotYear - currentYear),
        ),
        role: "primary",
      },
    ];
  }
  return [...householdPeople]
    .sort((a, b) => {
      const diff = getRoleRank(a.role) - getRoleRank(b.role);
      return diff !== 0 ? diff : a.birthYear - b.birthYear;
    })
    .map((p) => ({
      id: p.id,
      name: p.name.trim() || getDefaultRoleName(p.role),
      age: calculateAgeFromBirthYear(p.birthYear, activeSnapshotYear),
      role: p.role,
    }));
}

function buildColoredSegments(
  lines: Array<{
    id: string;
    label: string;
    realAmount: number;
    nominalAmount: number;
  }>,
  isReal: boolean,
  colors: string[],
): SnapshotSegment[] {
  return lines
    .map((line) => ({
      key: line.id,
      label: line.label,
      value: Math.max(0, isReal ? line.realAmount : line.nominalAmount),
    }))
    .filter((seg) => seg.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((seg, idx) => ({
      ...seg,
      color: colors[idx % colors.length],
    }));
}

export function buildNearTermSnapshotData(
  fireDoc: FireDocument,
  targetRow: FireProjectionRow | null,
  currentYear: number,
  isReal: boolean,
  swrRateDecimal: number,
  swrPct: number,
): NearTermSnapshotData | null {
  if (!targetRow) return null;
  const breakdown = buildProjectionYearBreakdown(
    fireDoc,
    targetRow,
    currentYear,
  );

  const incomeSegments = buildColoredSegments(
    [...breakdown.income.baseLines, ...breakdown.income.eventLines],
    isReal,
    INCOME_COLORS,
  );
  const totalIncomeEarned = incomeSegments.reduce((sum, s) => sum + s.value, 0);
  const portfolioGrowth = Math.max(
    0,
    isReal ? targetRow.investmentGrowthReal : targetRow.investmentGrowthNominal,
  );
  if (portfolioGrowth > 0) {
    incomeSegments.push({
      key: "__portfolio_growth__",
      label: "Portfolio Growth",
      color: "#2563eb",
      value: portfolioGrowth,
    });
  }
  const totalIncomeWithGrowth = totalIncomeEarned + portfolioGrowth;

  const expenseSegments = buildColoredSegments(
    [...breakdown.expenses.baseLines, ...breakdown.expenses.eventLines],
    isReal,
    EXPENSE_COLORS,
  );
  const tax = Math.max(
    0,
    isReal ? breakdown.expenses.taxReal : breakdown.expenses.taxNominal,
  );
  if (tax > 0) {
    expenseSegments.push({
      key: "__tax__",
      label: "Tax",
      color: "#64748b",
      value: tax,
    });
  }
  const totalExpenses = expenseSegments.reduce((sum, s) => sum + s.value, 0);

  const startBalance = Math.max(
    0,
    isReal
      ? targetRow.startingPortfolioReal
      : targetRow.startingPortfolioNominal,
  );
  const endBalance = Math.max(
    0,
    isReal ? targetRow.endingPortfolioReal : targetRow.endingPortfolioNominal,
  );
  const swrAmount = startBalance * swrRateDecimal;
  const netChange = endBalance - startBalance;
  const swrDelta = totalExpenses - swrAmount;

  return {
    year: targetRow.year,
    totalIncomeEarned,
    portfolioGrowth,
    totalIncomeWithGrowth,
    totalExpenses,
    startBalance,
    endBalance,
    swrAmount,
    swrPct,
    isWithinSwr: totalExpenses <= swrAmount,
    swrDelta,
    swrDiffPct: swrAmount > 0 ? (swrDelta / swrAmount) * 100 : null,
    effectiveWithdrawalRatePct:
      startBalance > 0 ? (totalExpenses / startBalance) * 100 : null,
    incomeSegments,
    incomeLegend: buildCompactLegend(incomeSegments, "__portfolio_growth__", 5),
    expenseSegments,
    expenseLegend: buildCompactLegend(expenseSegments, "__tax__", 5),
    maxBar: Math.max(
      1,
      totalIncomeWithGrowth,
      totalExpenses,
      swrAmount,
      Math.abs(netChange),
    ),
    netChange,
    netChangePct: startBalance > 0 ? (netChange / startBalance) * 100 : null,
  };
}

function buildLinePath(
  values: number[],
  xAt: (idx: number) => number,
  yAt: (val: number) => number,
): string {
  return values
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`,
    )
    .join(" ");
}

export function resolveFiIndex(projection: FireProjectionResult): number {
  if (projection.projectedFiYear !== null) {
    return projection.rows.findIndex(
      (r) => r.year === projection.projectedFiYear,
    );
  }
  return projection.rows.findIndex((r) => r.reachedFi);
}

export function buildTrajectoryChartData(
  projection: FireProjectionResult,
  isReal: boolean,
  showScenarioBand: boolean,
): TrajectoryChartData | null {
  const rows = projection.rows;
  if (rows.length === 0) return null;
  const width = 920;
  const height = 280;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 38;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const mainValues = rows.map((r) =>
    isReal ? r.endingPortfolioReal : r.endingPortfolioNominal,
  );
  const targetValues = rows.map((r) =>
    isReal ? r.fiTargetReal : r.fiTargetNominal,
  );
  const optValues = isReal
    ? projection.optimisticEndingReal
    : projection.optimisticEndingNominal;
  const consValues = isReal
    ? projection.conservativeEndingReal
    : projection.conservativeEndingNominal;

  const rawMax = Math.max(
    10000,
    ...mainValues,
    ...targetValues,
    ...(showScenarioBand ? optValues : []),
  );
  const yMax = niceCeiling(rawMax * 1.05);

  const xAt = (idx: number) =>
    rows.length === 1
      ? padL + innerW / 2
      : padL + (idx / (rows.length - 1)) * innerW;
  const yAt = (val: number) =>
    padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

  const mainPath = buildLinePath(mainValues, xAt, yAt);
  const areaPath = `${mainPath} L ${xAt(rows.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  const targetPath = buildLinePath(targetValues, xAt, yAt);

  let bandPath = "";
  if (
    showScenarioBand &&
    optValues.length === rows.length &&
    consValues.length === rows.length
  ) {
    const top = buildLinePath(optValues, xAt, yAt);
    const bottom = [...consValues]
      .reverse()
      .map(
        (v, revI) =>
          `L ${xAt(rows.length - 1 - revI).toFixed(1)} ${yAt(v).toFixed(1)}`,
      )
      .join(" ");
    bandPath = `${top} ${bottom} Z`;
  }

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    innerW,
    innerH,
    yMax,
    xAt,
    yAt,
    mainPath,
    areaPath,
    targetPath,
    bandPath,
    fiIdx: resolveFiIndex(projection),
    yTicks: [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: yAt(yMax * t),
    })),
    xTicks: computeXTicks(rows.length),
    mainValues,
    targetValues,
    consValues,
    optValues,
  };
}

function buildReconciledIncomeSegments(
  income: number,
  rawBucket: Record<string, number>,
  series: FireIncomeByPersonSeries[],
): SnapshotSegment[] {
  let sumSegs = 0;
  const incomeSegments = series
    .map((s) => {
      const val = Math.max(0, rawBucket[s.key] ?? 0);
      sumSegs += val;
      return { key: s.key, label: s.label, color: s.color, value: val };
    })
    .filter((seg) => seg.value > 0);
  const delta = income - sumSegs;
  if (Math.abs(delta) > 0.5 && incomeSegments.length > 0) {
    const last = incomeSegments[incomeSegments.length - 1];
    last.value = Math.max(0, last.value + delta);
  }
  return incomeSegments;
}

export function buildCashflowBarChartData(
  projection: FireProjectionResult,
  incomeByPerson: {
    series: FireIncomeByPersonSeries[];
    rows: Array<Record<string, number>>;
  },
  isReal: boolean,
  swrRateDecimal: number,
  capBarChartYAxis: boolean,
): CashflowBarChartData | null {
  const rows = projection.rows;
  if (rows.length === 0) return null;
  const width = 920;
  const height = 292;
  const padL = 62;
  const padR = 20;
  const padT = 20;
  const padB = 46;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const baseY = padT + innerH;

  const points: CashflowBarPoint[] = rows.map((r, idx) => {
    const income = Math.max(0, isReal ? r.incomeReal : r.incomeNominal);
    const expenses = Math.max(0, isReal ? r.expensesReal : r.expensesNominal);
    const startBalance = Math.max(
      0,
      isReal ? r.startingPortfolioReal : r.startingPortfolioNominal,
    );
    const incomeSegments = buildReconciledIncomeSegments(
      income,
      incomeByPerson.rows[idx] ?? {},
      incomeByPerson.series,
    );
    return {
      row: r,
      income,
      expenses,
      maxWithdrawal: startBalance * swrRateDecimal,
      incomeSegments,
    };
  });

  const maxIncomeOrExpense = Math.max(
    10000,
    ...points.map((p) => Math.max(p.income, p.expenses)),
  );
  const fullRawMax = Math.max(
    maxIncomeOrExpense,
    ...points.map((p) => p.maxWithdrawal),
  );
  const yMax = capBarChartYAxis
    ? niceCeiling(maxIncomeOrExpense * 1.25)
    : niceCeiling(fullRawMax * 1.08);
  const groupSlotW = innerW / rows.length;
  const groupPad = Math.min(10, Math.max(2, groupSlotW * 0.28));
  const usableGroupW = Math.min(34, Math.max(4, groupSlotW - groupPad));
  const barGap = usableGroupW >= 12 ? 1.2 : usableGroupW >= 7 ? 0.6 : 0.25;
  const barW = Math.min(9.5, Math.max(1.2, (usableGroupW - barGap * 2) / 3));
  const barHeight = (val: number) =>
    val <= 0 ? 0 : Math.min(innerH, Math.max(1.5, (val / yMax) * innerH));

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    innerW,
    innerH,
    baseY,
    yMax,
    hasClippedWithdrawal: points.some((p) => p.maxWithdrawal > yMax),
    groupSlotW,
    barW,
    barGap,
    groupLeft: (idx) =>
      padL + idx * groupSlotW + (groupSlotW - usableGroupW) / 2,
    groupCenter: (idx) => padL + (idx + 0.5) * groupSlotW,
    barHeight,
    barY: (val) => baseY - barHeight(val),
    fiIdx: resolveFiIndex(projection),
    yTicks: [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: padT + innerH - t * innerH,
    })),
    points,
    incomeSeries: incomeByPerson.series,
  };
}

export function getWithdrawalRateMeta(
  withdrawalPct: number | null,
  swrPct: number,
): { colorClass: string; title: string | undefined } {
  if (withdrawalPct === null) {
    return {
      colorClass: "text-slate-400 dark:text-slate-500",
      title: undefined,
    };
  }
  const buffer = Math.max(0.25, swrPct * 0.1);
  if (withdrawalPct <= swrPct - buffer) {
    return {
      colorClass: "text-emerald-600 dark:text-emerald-400 font-medium",
      title: `Within ${swrPct}% SWR`,
    };
  }
  if (withdrawalPct <= swrPct + buffer) {
    return {
      colorClass: "text-amber-600 dark:text-amber-400 font-medium",
      title: `Borderline (${swrPct}% SWR target)`,
    };
  }
  return {
    colorClass: "text-rose-600 dark:text-rose-400 font-medium",
    title: `Above ${swrPct}% SWR`,
  };
}

export function getSuccessRateTextClass(
  isEmptyPlan: boolean,
  ratePct: number,
): string {
  if (isEmptyPlan) return "text-slate-400 dark:text-slate-500";
  if (ratePct >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (ratePct >= 70) return "text-blue-600 dark:text-blue-400";
  if (ratePct >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

export function getSuccessRateBadgeClass(
  isEmptyPlan: boolean,
  ratePct: number,
): string {
  if (isEmptyPlan) return "text-slate-500 dark:text-slate-400";
  if (ratePct >= 85) return "text-emerald-700 dark:text-emerald-400";
  if (ratePct >= 70) return "text-blue-700 dark:text-blue-400";
  if (ratePct >= 50) return "text-amber-700 dark:text-amber-400";
  return "text-rose-700 dark:text-rose-400";
}

export function getMonteCarloLabel(
  isEmptyPlan: boolean,
  successRatePct: number,
): string {
  if (isEmptyPlan) return "Add portfolio & expenses";
  if (successRatePct >= 85) return "High probability";
  if (successRatePct >= 70) return "Solid odds";
  if (successRatePct >= 50) return "Moderate risk";
  return "High depletion risk";
}

export function formatFiRangeLabel(
  isEmptyPlan: boolean,
  fiReachedNow: boolean,
  fiYearP10: number | null,
  fiYearP90: number | null,
): string {
  if (isEmptyPlan) return "-";
  if (fiReachedNow) return "Reached now";
  if (fiYearP10 === null || fiYearP90 === null) return "Uncertain";
  return fiYearP10 === fiYearP90 ? `${fiYearP10}` : `${fiYearP10}–${fiYearP90}`;
}

export function formatFiMilestoneLegend(
  fiIdx: number,
  isFiReachedNow: boolean,
  rows: FireProjectionRow[],
  projectedFiYear: number | null,
): string {
  if (isFiReachedNow || fiIdx === 0) {
    return `FI · Now (${rows[fiIdx].year})`;
  }
  return `FI · +${fiIdx} yrs (${projectedFiYear ?? rows[fiIdx].year})`;
}
