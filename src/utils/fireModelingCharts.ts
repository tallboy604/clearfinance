import type { FireDocument, FireModelingSettings } from "../types/fire";
import { niceCeiling } from "./chartHelpers";
import { calculateAgeFromBirthYear } from "./fireIncomeWorksheet";
import type { MilestoneCurveData } from "./fireMilestoneCurve";
import {
  type HistoricalBacktestSummary,
  type HistoricalCohortResult,
  MODELING_REGIME_PRESETS,
  type MonteCarloSummary,
} from "./fireModeling";
import type { FireProjectionSummary } from "./fireProjection";

export type CohortFilterMode = "all" | "failed" | "survived";
export type CohortSortField = "startYear" | "fiYear" | "ending" | "first5";

export type HouseholdPartners = ReturnType<typeof resolveHouseholdPartners>;

export function resolveHouseholdPartners(
  people: NonNullable<FireDocument["incomeWorksheet"]>["people"] | undefined,
  currentAge: number,
  targetRetirementAge: number,
  baseYear: number,
) {
  const list = people ?? [];
  const primary = list.find((p) => p.role === "primary");
  const spouse = list.find((p) => p.role === "spouse");
  const roundedAge = Math.round(currentAge);
  const primaryFull = primary?.name.trim() || "Primary";
  const primaryShort = primaryFull.split(/\s+/)[0];
  const primaryBirthYear = primary?.birthYear ?? baseYear - roundedAge;
  const primaryAgeNow = calculateAgeFromBirthYear(primaryBirthYear, baseYear);
  const spouseFull = spouse ? spouse.name.trim() || "Spouse" : null;
  const spouseShort = spouseFull ? spouseFull.split(/\s+/)[0] : null;
  const spouseAgeNow = spouse
    ? calculateAgeFromBirthYear(spouse.birthYear, baseYear)
    : null;
  const targetYearsToRetire = Math.max(
    0,
    Math.round(targetRetirementAge - currentAge),
  );
  return {
    people: list,
    primaryPerson: primary ?? list[0] ?? null,
    spousePerson: spouse ?? null,
    primaryFull,
    primaryShort,
    primaryAgeNow,
    spouseFull,
    spouseShort,
    spouseAgeNow,
    targetYearsToRetire,
  };
}

export function successToneClass(rate: number): string {
  if (rate >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (rate >= 70) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

export function formatFiRangeLabel(params: {
  isEmptyPlan: boolean;
  reachedNow: boolean;
  p10Year: number | null;
  medianYear: number | null;
  p90Year: number | null;
  fiPct: number;
  horizonYear: number;
  fiTargetTodayFormatted: string;
}): { headline: string; detail: string } {
  if (params.isEmptyPlan) {
    return { headline: "-", detail: "Add portfolio & expenses" };
  }
  if (params.reachedNow) {
    return {
      headline: "FI Reached",
      detail: `Target met today (${params.fiTargetTodayFormatted})`,
    };
  }
  if (params.medianYear === null) {
    if (params.p10Year !== null) {
      return {
        headline: `${params.p10Year}+ (Partial)`,
        detail: `${params.fiPct.toFixed(0)}% of paths reach FI before Horizon Age`,
      };
    }
    return {
      headline: "Not Reached",
      detail: "0% of simulated paths reach FI target before Horizon Age",
    };
  }
  const low = params.p10Year ?? params.medianYear;
  const high = params.p90Year ?? params.medianYear;
  return {
    headline: low === high ? `${params.medianYear}` : `${low} – ${high}`,
    detail: `Median ${params.medianYear} · ${params.fiPct.toFixed(0)}% reach FI before ${params.horizonYear}`,
  };
}

export function isRegimePresetActive(
  settings: FireModelingSettings,
  preset: (typeof MODELING_REGIME_PRESETS)[number],
): boolean {
  const { patch } = preset;
  return (
    Math.abs(settings.equityMeanPct - patch.equityMeanPct) < 0.05 &&
    Math.abs(settings.equityStdDevPct - patch.equityStdDevPct) < 0.1 &&
    Math.abs(settings.bondMeanPct - patch.bondMeanPct) < 0.05 &&
    Math.abs(settings.bondStdDevPct - patch.bondStdDevPct) < 0.1 &&
    Math.abs(settings.cashMeanPct - patch.cashMeanPct) < 0.05 &&
    Math.abs(settings.inflationStdDevPct - patch.inflationStdDevPct) < 0.05 &&
    Math.abs(settings.equityBondCorr - patch.equityBondCorr) < 0.03
  );
}

export function findActiveRegimePreset(settings: FireModelingSettings) {
  return MODELING_REGIME_PRESETS.find((preset) =>
    isRegimePresetActive(settings, preset),
  );
}

function buildSvgLinePath(
  vals: number[],
  xAt: (idx: number) => number,
  yAt: (val: number) => number,
): string {
  return vals
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`,
    )
    .join(" ");
}

function buildSvgBandPath(
  upper: number[],
  lower: number[],
  xAt: (idx: number) => number,
  yAt: (val: number) => number,
): string {
  const top = buildSvgLinePath(upper, xAt, yAt);
  const bottom = [...lower]
    .reverse()
    .map(
      (v, revI) =>
        `L ${xAt(lower.length - 1 - revI).toFixed(1)} ${yAt(v).toFixed(1)}`,
    )
    .join(" ");
  return `${top} ${bottom} Z`;
}

function buildXTicks(length: number, gapRatio: number): number[] {
  const xStep = Math.max(1, Math.ceil(length / 9));
  const ticks: number[] = [];
  for (let i = 0; i < length; i += 1) {
    const nearEnd = length - 1 - i < Math.ceil(xStep * gapRatio);
    if (i === 0 || i === length - 1 || (i % xStep === 0 && !nearEnd)) {
      ticks.push(i);
    }
  }
  return ticks;
}

export function buildMcFanChartGeometry(
  monteCarlo: MonteCarloSummary,
  deterministicProjection: FireProjectionSummary,
  isReal: boolean,
) {
  const pts = monteCarlo.yearlyPercentiles;
  if (pts.length === 0) return null;
  const width = 920;
  const height = 292;
  const padL = 58;
  const padR = 18;
  const padT = 20;
  const padB = 40;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const pick = (real: number, nom: number) => (isReal ? real : nom);
  const p10 = pts.map((p) => pick(p.p10Real, p.p10Nominal));
  const p25 = pts.map((p) => pick(p.p25Real, p.p25Nominal));
  const p50 = pts.map((p) => pick(p.p50Real, p.p50Nominal));
  const p75 = pts.map((p) => pick(p.p75Real, p.p75Nominal));
  const p90 = pts.map((p) => pick(p.p90Real, p.p90Nominal));
  const target = pts.map((p) => pick(p.fiTargetReal, p.fiTargetNominal));
  const baseline = deterministicProjection.rows.map((r) =>
    isReal ? r.endingPortfolioReal : r.endingPortfolioNominal,
  );

  const yMax = niceCeiling(
    Math.max(10000, ...p90, ...target, ...baseline) * 1.06,
  );
  const xAt = (idx: number) =>
    pts.length === 1
      ? padL + innerW / 2
      : padL + (idx / (pts.length - 1)) * innerW;
  const yAt = (val: number) =>
    padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: yMax * t,
    y: yAt(yMax * t),
  }));
  const xTicks = buildXTicks(pts.length, 0.55);
  const samplePaths = (
    isReal ? monteCarlo.samplePathsReal : monteCarlo.samplePathsNominal
  ).map((path) => buildSvgLinePath(path, xAt, yAt));
  const fiMedianIdx =
    monteCarlo.fiYearMedian !== null
      ? pts.findIndex((p) => p.year === monteCarlo.fiYearMedian)
      : -1;

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    innerW,
    innerH,
    xAt,
    yAt,
    yTicks,
    xTicks,
    p10,
    p25,
    p50,
    p75,
    p90,
    target,
    baseline,
    bandOuter: buildSvgBandPath(p90, p10, xAt, yAt),
    bandInner: buildSvgBandPath(p75, p25, xAt, yAt),
    medianPath: buildSvgLinePath(p50, xAt, yAt),
    targetPath: buildSvgLinePath(target, xAt, yAt),
    baselinePath:
      baseline.length === pts.length
        ? buildSvgLinePath(baseline, xAt, yAt)
        : "",
    samplePaths,
    fiMedianIdx,
  };
}

export type McFanChartGeometry = NonNullable<
  ReturnType<typeof buildMcFanChartGeometry>
>;

export function buildHistChartGeometry(
  historical: HistoricalBacktestSummary,
  activeSelectedCohort: HistoricalCohortResult | null,
  isReal: boolean,
) {
  const pts = historical.yearlyPercentiles;
  if (pts.length === 0 || historical.cohorts.length === 0) return null;
  const width = 920;
  const height = 292;
  const padL = 56;
  const padR = 18;
  const padT = 20;
  const padB = 40;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const p10 = pts.map((p) => (isReal ? p.p10Real : p.p10Nominal));
  const p50 = pts.map((p) => (isReal ? p.p50Real : p.p50Nominal));
  const p90 = pts.map((p) => (isReal ? p.p90Real : p.p90Nominal));
  const target = pts.map((p) => (isReal ? p.fiTargetReal : p.fiTargetNominal));
  const selectedVals = activeSelectedCohort
    ? isReal
      ? activeSelectedCohort.realPath
      : activeSelectedCohort.nominalPath
    : [];

  const yMax = niceCeiling(
    Math.max(10000, ...p90, ...target, ...selectedVals) * 1.06,
  );
  const xAt = (idx: number) =>
    pts.length === 1
      ? padL + innerW / 2
      : padL + (idx / (pts.length - 1)) * innerW;
  const yAt = (val: number) =>
    padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: yMax * t,
    y: yAt(yMax * t),
  }));
  const xTicks = buildXTicks(pts.length, 0.6);
  const cohortLines = historical.cohorts.map((c) => ({
    startYear: c.startYear,
    survived: c.survived,
    path: buildSvgLinePath(isReal ? c.realPath : c.nominalPath, xAt, yAt),
  }));

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    innerW,
    innerH,
    xAt,
    yAt,
    yTicks,
    xTicks,
    p10,
    p50,
    p90,
    target,
    cohortLines,
    p10Path: buildSvgLinePath(p10, xAt, yAt),
    medianPath: buildSvgLinePath(p50, xAt, yAt),
    targetPath: buildSvgLinePath(target, xAt, yAt),
    selectedVals,
    selectedPath:
      selectedVals.length > 0 ? buildSvgLinePath(selectedVals, xAt, yAt) : "",
  };
}

export type HistChartGeometry = NonNullable<
  ReturnType<typeof buildHistChartGeometry>
>;

export function compareHistoricalCohorts(
  a: HistoricalCohortResult,
  b: HistoricalCohortResult,
  field: CohortSortField,
  asc: boolean,
  isReal: boolean,
): number {
  const mult = asc ? 1 : -1;
  if (field === "startYear") return (a.startYear - b.startYear) * mult;
  if (field === "fiYear")
    return ((a.fiYear ?? 9999) - (b.fiYear ?? 9999)) * mult;
  if (field === "first5") {
    return (a.first5YrRealCagrPct - b.first5YrRealCagrPct) * mult;
  }
  const aEnd = isReal ? a.endingReal : a.endingNominal;
  const bEnd = isReal ? b.endingReal : b.endingNominal;
  if (aEnd !== bEnd) return (aEnd - bEnd) * mult;
  return ((a.depletionAge ?? 999) - (b.depletionAge ?? 999)) * mult;
}

export function getHoveredPercentileZone(
  curve: MilestoneCurveData,
  val: number,
): string {
  if (val < curve.v10) return "Bottom 10%";
  if (val < curve.v25) return "P10–P25";
  if (val <= curve.v75) return "Middle 50%";
  if (val <= curve.v90) return "P75–P90";
  return "Top 10%";
}

export function resolveFiTargetForMilestone(
  fiTargetToday: number,
  isReal: boolean,
  inflationRatePct: number,
  yearIndex: number,
): number | null {
  if (fiTargetToday <= 0) return null;
  if (isReal) return fiTargetToday;
  const factor =
    (1 + Math.max(0, inflationRatePct) / 100) ** Math.max(0, yearIndex);
  return fiTargetToday * factor;
}

function resolveFiToneClass(
  yearsToFi: number | null,
  targetYearsToRetire: number,
): string {
  if (yearsToFi === null) return "text-slate-400 dark:text-slate-500";
  if (yearsToFi <= targetYearsToRetire) {
    return "text-emerald-600 dark:text-emerald-400";
  }
  if (yearsToFi <= targetYearsToRetire + 5) {
    return "text-amber-600 dark:text-amber-400";
  }
  return "text-rose-600 dark:text-rose-400";
}

function formatPartnerAgeTitle(
  fiYear: number | null,
  fiPrimaryAge: number | null,
  fiSpouseAge: number | null,
  partners: HouseholdPartners,
): string {
  if (fiYear === null || fiPrimaryAge === null) {
    return "FI target not reached before Horizon Age";
  }
  if (fiSpouseAge !== null && partners.spouseFull) {
    return `FI reached in ${fiYear}: ${partners.primaryFull} age ${fiPrimaryAge}, ${partners.spouseFull} age ${fiSpouseAge}`;
  }
  return `FI reached in ${fiYear}: ${partners.primaryFull} age ${fiPrimaryAge}`;
}

export function resolveCohortFiMeta(
  cohort: HistoricalCohortResult,
  baseYear: number,
  partners: HouseholdPartners,
) {
  const yearsToFi =
    cohort.fiYear !== null ? Math.max(0, cohort.fiYear - baseYear) : null;
  const fiPrimaryAge =
    yearsToFi !== null
      ? (cohort.fiAge ?? partners.primaryAgeNow + yearsToFi)
      : null;
  const fiSpouseAge =
    yearsToFi !== null && partners.spouseAgeNow !== null
      ? partners.spouseAgeNow + yearsToFi
      : null;
  const fiToneClass = resolveFiToneClass(
    yearsToFi,
    partners.targetYearsToRetire,
  );
  const partnerAgeTitle = formatPartnerAgeTitle(
    cohort.fiYear,
    fiPrimaryAge,
    fiSpouseAge,
    partners,
  );

  return { yearsToFi, fiPrimaryAge, fiSpouseAge, fiToneClass, partnerAgeTitle };
}
