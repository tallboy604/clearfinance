import { FULL_MONTH_NAMES, MONTH_NAMES } from "./defaults";

export type YearMonth = string; // 'YYYY-MM'

export interface ReportPeriod {
  startYm: YearMonth; // 'YYYY-MM'
  monthCount: number; // 1..12
}

export type ReportPeriodPreset = "last-12" | "ytd" | "last-calendar-year";

export interface MonthSlot {
  ym: YearMonth; // '2025-12'
  year: number; // 2025
  monthIdx: number; // 0..11
  shortLabel: string; // 'Dec' or "Dec '25"
  compactLabel: string; // 'Dec' or 'D25'
  fullLabel: string; // 'December 2025'
}

const YM_REGEX = /^(\d{4})-(\d{2})$/;

export function isValidYearMonth(
  value: string | undefined | null,
): value is YearMonth {
  if (!value) return false;
  const m = YM_REGEX.exec(value.trim());
  if (!m) return false;
  const month = Number(m[2]);
  return month >= 1 && month <= 12;
}

export function toYearMonth(year: number, monthIdx: number): YearMonth {
  const safeYear = Math.max(1970, Math.min(2200, Math.floor(year)));
  const safeMonth = Math.max(0, Math.min(11, Math.floor(monthIdx)));
  return `${safeYear}-${String(safeMonth + 1).padStart(2, "0")}`;
}

export function parseYearMonth(
  ym: string,
): { year: number; monthIdx: number } | null {
  const m = YM_REGEX.exec(ym.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(year) || month < 1 || month > 12) return null;
  return { year, monthIdx: month - 1 };
}

export function getCurrentYearMonth(now: Date = new Date()): YearMonth {
  return toYearMonth(now.getFullYear(), now.getMonth());
}

export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const parsed = parseYearMonth(ym);
  if (!parsed) return getCurrentYearMonth();
  const total = parsed.year * 12 + parsed.monthIdx + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonthIdx = ((total % 12) + 12) % 12;
  return toYearMonth(nextYear, nextMonthIdx);
}

export function clampMonthCount(count: number): number {
  if (!Number.isFinite(count)) return 12;
  return Math.max(1, Math.min(12, Math.round(count)));
}

export function getPeriodEndYm(period: ReportPeriod): YearMonth {
  return addMonths(period.startYm, clampMonthCount(period.monthCount) - 1);
}

export function getPresetPeriod(
  preset: ReportPeriodPreset,
  now: Date = new Date(),
): ReportPeriod {
  const curYear = now.getFullYear();
  const curMonthIdx = now.getMonth(); // 0..11
  const curYm = toYearMonth(curYear, curMonthIdx);

  switch (preset) {
    case "last-12":
      return {
        startYm: addMonths(curYm, -11),
        monthCount: 12,
      };
    case "ytd":
      return {
        startYm: toYearMonth(curYear, 0),
        monthCount: curMonthIdx + 1,
      };
    case "last-calendar-year":
      return {
        startYm: toYearMonth(curYear - 1, 0),
        monthCount: 12,
      };
  }
}

export function getDefaultReportPeriod(now: Date = new Date()): ReportPeriod {
  return getPresetPeriod("last-12", now);
}

export function getDefaultTxDateRange(now: Date = new Date()): {
  startYm: YearMonth;
  endYm: YearMonth;
} {
  const p = getPresetPeriod("last-12", now);
  return {
    startYm: p.startYm,
    endYm: getPeriodEndYm(p),
  };
}

export function matchReportPreset(
  period: ReportPeriod,
  now: Date = new Date(),
): ReportPeriodPreset | null {
  const normalizedCount = clampMonthCount(period.monthCount);
  const presets: ReportPeriodPreset[] = [
    "last-12",
    "ytd",
    "last-calendar-year",
  ];
  for (const preset of presets) {
    const p = getPresetPeriod(preset, now);
    if (p.startYm === period.startYm && p.monthCount === normalizedCount) {
      return preset;
    }
  }
  return null;
}

export function getMonthSlots(period: ReportPeriod): MonthSlot[] {
  const count = clampMonthCount(period.monthCount);
  const startParsed = parseYearMonth(period.startYm);
  if (!startParsed) {
    return getMonthSlots(getDefaultReportPeriod());
  }

  const slots: Array<{ ym: YearMonth; year: number; monthIdx: number }> = [];
  let minYear = Infinity;
  let maxYear = -Infinity;

  for (let i = 0; i < count; i += 1) {
    const ym = addMonths(period.startYm, i);
    const parsed = parseYearMonth(ym);
    if (!parsed) continue;
    if (parsed.year < minYear) minYear = parsed.year;
    if (parsed.year > maxYear) maxYear = parsed.year;
    slots.push({ ym, year: parsed.year, monthIdx: parsed.monthIdx });
  }

  const spansMultipleYears = minYear !== maxYear;

  return slots.map((s) => {
    const shortYear = String(s.year).slice(-2);
    return {
      ym: s.ym,
      year: s.year,
      monthIdx: s.monthIdx,
      shortLabel: spansMultipleYears
        ? `${MONTH_NAMES[s.monthIdx]} '${shortYear}`
        : MONTH_NAMES[s.monthIdx],
      compactLabel: spansMultipleYears
        ? `${MONTH_NAMES[s.monthIdx][0]}'${shortYear}`
        : MONTH_NAMES[s.monthIdx][0],
      fullLabel: `${FULL_MONTH_NAMES[s.monthIdx]} ${s.year}`,
    };
  });
}

export function formatYearMonthShort(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  return `${MONTH_NAMES[parsed.monthIdx]} ${parsed.year}`;
}

export function formatYearMonthFull(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  return `${FULL_MONTH_NAMES[parsed.monthIdx]} ${parsed.year}`;
}

export function formatPeriodLabel(period: ReportPeriod): string {
  const slots = getMonthSlots(period);
  if (slots.length === 0) return "";
  if (slots.length === 1) return slots[0].fullLabel;
  const first = slots[0];
  const last = slots[slots.length - 1];
  // Full single calendar year shortcut (e.g. Jan 2025 – Dec 2025 -> "2025")
  if (
    slots.length === 12 &&
    first.monthIdx === 0 &&
    last.monthIdx === 11 &&
    first.year === last.year
  ) {
    return `${first.year}`;
  }
  if (first.year === last.year) {
    return `${MONTH_NAMES[first.monthIdx]}–${MONTH_NAMES[last.monthIdx]} ${first.year}`;
  }
  return `${MONTH_NAMES[first.monthIdx]} ${first.year} – ${MONTH_NAMES[last.monthIdx]} ${last.year}`;
}

export function formatPeriodFileSlug(period: ReportPeriod): string {
  const slots = getMonthSlots(period);
  if (slots.length === 0) return "period";
  if (slots.length === 1) return slots[0].ym;
  const first = slots[0];
  const last = slots[slots.length - 1];
  if (
    slots.length === 12 &&
    first.monthIdx === 0 &&
    last.monthIdx === 11 &&
    first.year === last.year
  ) {
    return `${first.year}`;
  }
  return `${first.ym}_to_${last.ym}`;
}

export function formatTxDateRangeLabel(startYm: string, endYm: string): string {
  const hasStart = isValidYearMonth(startYm);
  const hasEnd = isValidYearMonth(endYm);
  if (!hasStart && !hasEnd) return "All dates";
  if (hasStart && hasEnd) {
    if (startYm === endYm) return formatYearMonthFull(startYm);
    const s = parseYearMonth(startYm);
    const e = parseYearMonth(endYm);
    if (!s || !e) return "All dates";
    if (s.year === e.year && s.monthIdx === 0 && e.monthIdx === 11) {
      return `${s.year}`;
    }
    if (s.year === e.year) {
      return `${MONTH_NAMES[s.monthIdx]}–${MONTH_NAMES[e.monthIdx]} ${s.year}`;
    }
    return `${MONTH_NAMES[s.monthIdx]} ${s.year} – ${MONTH_NAMES[e.monthIdx]} ${e.year}`;
  }
  if (hasStart) return `From ${formatYearMonthShort(startYm)}`;
  return `Up to ${formatYearMonthShort(endYm)}`;
}

export function isDateInPeriod(dateStr: string, period: ReportPeriod): boolean {
  const ym = dateStr.slice(0, 7);
  const endYm = getPeriodEndYm(period);
  return ym >= period.startYm && ym <= endYm;
}

export function getSelectableYears(
  availableYears: number[],
  extraYears: number[] = [],
): number[] {
  const curYear = new Date().getFullYear();
  const set = new Set<number>([curYear, curYear - 1]);
  for (const y of availableYears) {
    if (Number.isFinite(y) && y > 1900 && y < 2200) set.add(y);
  }
  for (const y of extraYears) {
    if (Number.isFinite(y) && y > 1900 && y < 2200) set.add(y);
  }
  return Array.from(set).sort((a, b) => b - a);
}
