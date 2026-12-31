import {
  Briefcase,
  Calculator,
  ExternalLink,
  Gem,
  Landmark,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  FireCustomPensionItem,
  FireIncomeWorksheet,
  FirePensionPlan,
  FirePerson,
  FireWindfallIncomeItem,
} from "../types/fire";
import {
  type buildAnnualIncomeTimeline,
  calculateAgeFromBirthYear,
  type summarizeIncomeWorksheet,
} from "../utils/fireIncomeWorksheet";
import type { FirePeopleAccountsSubTab } from "../utils/urlRouting";
import { IncomeTimelineChart } from "./IncomeTimelineChart";
import { PersonBadge, PersonIcon } from "./PersonBadge";

export type IncomeTimelinePoint = ReturnType<
  typeof buildAnnualIncomeTimeline
>[number];
export type IncomeWorksheetSummary = ReturnType<
  typeof summarizeIncomeWorksheet
>;

export type IncomeDrilldownCategory =
  | "total"
  | "employment"
  | "pensions"
  | "cpp"
  | "oas"
  | "otherPension"
  | "windfall";

function getPersonDisplayLabel(
  person: FirePerson | null | undefined,
  fallback = "Household",
): string {
  if (!person) return fallback;
  return (
    person.name || (person.role === "primary" ? "Primary Planner" : "Spouse")
  );
}

function formatYearForAge(birthYear: number, age: number): number {
  return Math.round(birthYear) + Math.round(age);
}

function formatEmploymentRangeLabel(
  item: { startYear?: number | null; endYear?: number | null },
  refBirthYear: number,
  startAgeLabel: string | null,
  endAgeLabel: string | null,
): string {
  if (item.startYear != null && item.endYear != null) {
    const startAge = calculateAgeFromBirthYear(refBirthYear, item.startYear);
    const endAge = calculateAgeFromBirthYear(refBirthYear, item.endYear);
    return `${item.startYear}–${item.endYear} (ages ${startAge}–${endAge})`;
  }
  if (item.startYear != null) {
    return `Starts ${item.startYear} (${startAgeLabel})`;
  }
  if (item.endYear != null) {
    return `Ends ${item.endYear} (${endAgeLabel})`;
  }
  return "Ongoing";
}

function getOverviewAmountClass(amount: number, emphasize = false): string {
  if (amount <= 0) {
    return "text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300";
  }
  if (emphasize) {
    return "text-blue-700 dark:text-blue-400 font-medium hover:text-blue-800 dark:hover:text-blue-300";
  }
  return "text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400";
}

function OverviewScheduleRow({
  pt,
  primaryPerson,
  spousePerson,
  people,
  primaryBirthYear,
  spouseBirthYear,
  ageTooltip,
  fmt,
  onSelectDrilldown,
}: {
  pt: IncomeTimelinePoint;
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  people: FirePerson[];
  primaryBirthYear: number;
  spouseBirthYear: number | null;
  ageTooltip: string;
  fmt: (n: number) => string;
  onSelectDrilldown: (year: number, category: IncomeDrilldownCategory) => void;
}) {
  const pensionsTotal = pt.cppTotal + pt.oasTotal + pt.otherPensionTotal;
  return (
    <tr className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <td className="py-2 pl-4 pr-3 whitespace-nowrap">
        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {pt.year}
        </span>
        <span
          title={ageTooltip}
          className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500"
        >
          <span className="inline-flex items-center gap-0.5">
            <PersonIcon
              person={primaryPerson}
              people={people}
              className="w-3 h-3 shrink-0"
              showJointIcon={false}
            />
            <span>{calculateAgeFromBirthYear(primaryBirthYear, pt.year)}</span>
          </span>
          {spouseBirthYear !== null && (
            <span className="inline-flex items-center gap-0.5">
              <span
                className="text-slate-300 dark:text-slate-600"
                aria-hidden="true"
              >
                /
              </span>
              <PersonIcon
                person={spousePerson}
                people={people}
                className="w-3 h-3 shrink-0"
                showJointIcon={false}
              />
              <span>{calculateAgeFromBirthYear(spouseBirthYear, pt.year)}</span>
            </span>
          )}
        </span>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onSelectDrilldown(pt.year, "employment")}
          aria-label={`View employment income for ${pt.year}`}
          className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${getOverviewAmountClass(pt.employmentTotal)}`}
        >
          {fmt(pt.employmentTotal)}
        </button>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onSelectDrilldown(pt.year, "pensions")}
          aria-label={`View pension income for ${pt.year}`}
          className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${getOverviewAmountClass(pensionsTotal)}`}
        >
          {fmt(pensionsTotal)}
        </button>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={() => onSelectDrilldown(pt.year, "windfall")}
          aria-label={`View windfall income for ${pt.year}`}
          className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${getOverviewAmountClass(pt.windfallTotal, true)}`}
        >
          {fmt(pt.windfallTotal)}
        </button>
      </td>
      <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap bg-slate-50/80 dark:bg-slate-800/35 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-950/25 border-l border-slate-200/80 dark:border-slate-800 transition-colors">
        <button
          type="button"
          onClick={() => onSelectDrilldown(pt.year, "total")}
          aria-label={`View total annual income breakdown for ${pt.year}`}
          className="font-mono tabular-nums font-bold text-slate-950 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
        >
          {fmt(pt.totalIncome)}
        </button>
      </td>
    </tr>
  );
}

export function FireIncomeOverviewTab({
  worksheet,
  summary,
  overviewTimeline,
  effectiveCurrentAge,
  effectiveRetirementAge,
  inflationRatePct,
  fullHorizonYears,
  currency,
  primaryBirthYear,
  spouseBirthYear,
  ageTooltip,
  fmt,
  onSelectDrilldown,
}: {
  worksheet: FireIncomeWorksheet;
  summary: IncomeWorksheetSummary;
  overviewTimeline: IncomeTimelinePoint[];
  effectiveCurrentAge: number;
  effectiveRetirementAge: number;
  inflationRatePct: number;
  fullHorizonYears: number;
  currency: string;
  primaryBirthYear: number;
  spouseBirthYear: number | null;
  ageTooltip: string;
  fmt: (n: number) => string;
  onSelectDrilldown: (year: number, category: IncomeDrilldownCategory) => void;
}) {
  const yearPlural = overviewTimeline.length === 1 ? "" : "s";
  return (
    <div className="space-y-4">
      <IncomeTimelineChart
        worksheet={worksheet}
        currentAge={effectiveCurrentAge}
        retirementAge={effectiveRetirementAge}
        inflationRatePct={inflationRatePct}
        fullHorizonYears={fullHorizonYears}
        currency={currency}
        onSelectYear={(year) => onSelectDrilldown(year, "total")}
      />

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Projected Annual Income by Year
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any amount to drill down into itemized income sources for
              that year
            </p>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {overviewTimeline.length} year{yearPlural} · Today&apos;s dollars
          </span>
        </div>

        <div className="max-h-[440px] overflow-auto thin-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pl-4 pr-3 font-medium">Year / Ages</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Employment
                </th>
                <th className="py-2.5 px-3 font-medium text-right">Pensions</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Windfalls
                </th>
                <th className="py-2.5 pl-3 pr-4 font-semibold text-right bg-slate-100/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border-l border-slate-200 dark:border-slate-700/80">
                  Annual Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {overviewTimeline.map((pt) => (
                <OverviewScheduleRow
                  key={pt.year}
                  pt={pt}
                  primaryPerson={summary.primaryPerson}
                  spousePerson={summary.spousePerson}
                  people={worksheet.people}
                  primaryBirthYear={primaryBirthYear}
                  spouseBirthYear={spouseBirthYear}
                  ageTooltip={ageTooltip}
                  fmt={fmt}
                  onSelectDrilldown={onSelectDrilldown}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function EmploymentStreamRow({
  item,
  people,
  currentYear,
  effectiveRetirementAge,
  getRefBirthYear,
  formatAgeTagForYear,
  fmt,
  onEdit,
  onDelete,
}: {
  item: FireIncomeWorksheet["employmentItems"][number];
  people: FirePerson[];
  currentYear: number;
  effectiveRetirementAge: number;
  getRefBirthYear: (personId?: string | null) => number;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onEdit: (item: FireIncomeWorksheet["employmentItems"][number]) => void;
  onDelete: (id: string) => void;
}) {
  const earnerPerson = item.personId
    ? people.find((p) => p.id === item.personId)
    : null;
  const earnerName = getPersonDisplayLabel(earnerPerson);
  const upcomingNow = item.startYear != null && currentYear < item.startYear;
  const endedNow = item.endYear != null && currentYear > item.endYear;
  const fiveYrYear = currentYear + 5;
  const endsBeforeFive = item.endYear != null && fiveYrYear > item.endYear;
  const startsAfterFive = item.startYear != null && fiveYrYear < item.startYear;
  const fiveYrValue =
    endsBeforeFive || startsAfterFive
      ? 0
      : item.annualAmount * (1 + (item.annualGrowthPct || 0) / 100) ** 5;
  const refBirthYear = getRefBirthYear(item.personId);
  const startAgeLabel =
    item.startYear != null
      ? formatAgeTagForYear(item.personId, item.startYear)
      : null;
  const endAgeLabel =
    item.endYear != null
      ? formatAgeTagForYear(item.personId, item.endYear)
      : null;
  const fiveYrAgeLabel = formatAgeTagForYear(item.personId, fiveYrYear);
  const rangeLabel = formatEmploymentRangeLabel(
    item,
    refBirthYear,
    startAgeLabel,
    endAgeLabel,
  );
  const growthPrefix = item.annualGrowthPct >= 0 ? "+" : "";

  return (
    <div
      className={`relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors ${
        endedNow || upcomingNow ? "opacity-70" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit ${item.label}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              {item.label}
            </span>
            <PersonBadge
              person={earnerPerson}
              people={people}
              iconClassName="w-3 h-3 shrink-0"
              className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
            >
              {earnerName}
            </PersonBadge>
            {upcomingNow && item.startYear != null && (
              <span className="text-[11px] text-blue-600 dark:text-blue-400">
                · Starts {item.startYear} ({startAgeLabel})
              </span>
            )}
            {endedNow && item.endYear != null && (
              <span className="text-[11px] text-amber-700 dark:text-amber-400">
                · Ended {item.endYear} ({endAgeLabel})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              Growth: {growthPrefix}
              {item.annualGrowthPct.toFixed(1)}%/yr
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">
              {item.inflationIndexed !== false
                ? "Inflation-indexed"
                : "Fixed nominal"}
            </span>
            <span aria-hidden="true">·</span>
            <span>{rangeLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-sans ${
                item.continueInRetirement
                  ? "text-teal-700 dark:text-teal-400 font-medium"
                  : ""
              }`}
            >
              {item.continueInRetirement
                ? `Continues past retirement (Age ${effectiveRetirementAge})`
                : `Stops at retirement (Age ${effectiveRetirementAge})`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              In 5 yrs ({fiveYrYear}, {fiveYrAgeLabel}): {fmt(fiveYrValue)}
            </span>
            {item.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate max-w-[220px]">
                  {item.notes}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="relative pointer-events-none flex items-center gap-3 shrink-0">
        <div className="text-right">
          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            {fmt(item.annualAmount)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            / year
          </p>
        </div>

        <div className="relative z-10 pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(item);
            }}
            aria-label={`Edit ${item.label}`}
            title={`Edit ${item.label}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            aria-label={`Delete ${item.label}`}
            title={`Delete ${item.label}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function FireIncomeEmploymentTab({
  worksheet,
  summary,
  currentYear,
  effectiveRetirementAge,
  getRefBirthYear,
  formatAgeTagForYear,
  fmt,
  onAdd,
  onEdit,
  onDelete,
}: {
  worksheet: FireIncomeWorksheet;
  summary: IncomeWorksheetSummary;
  currentYear: number;
  effectiveRetirementAge: number;
  getRefBirthYear: (personId?: string | null) => number;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onAdd: () => void;
  onEdit: (item: FireIncomeWorksheet["employmentItems"][number]) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Employment &amp; Earned Income
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any income card to adjust salary, growth, end year, or
            retirement continuation
          </span>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Employment Income
        </button>
      </div>

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Income Streams
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {worksheet.employmentItems.length}
          </span>
        </div>

        {worksheet.employmentItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No employment income streams added yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your base salary, bonus, or partner income with its annual
                growth rate and optional end year.
              </p>
            </div>
            <button
              type="button"
              onClick={onAdd}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Employment Stream
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {worksheet.employmentItems.map((item) => (
                <EmploymentStreamRow
                  key={item.id}
                  item={item}
                  people={worksheet.people}
                  currentYear={currentYear}
                  effectiveRetirementAge={effectiveRetirementAge}
                  getRefBirthYear={getRefBirthYear}
                  formatAgeTagForYear={formatAgeTagForYear}
                  fmt={fmt}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>

            <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>
                Total Active Employment ({summary.activeEmploymentCount} active)
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  +{summary.weightedEmploymentGrowthPct.toFixed(2)}% avg growth
                </span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  5 yr ({currentYear + 5},{" "}
                  {formatAgeTagForYear(null, currentYear + 5)}):{" "}
                  {fmt(summary.employment5YrTotal)}
                </span>
                <span>{fmt(summary.activeEmploymentTotal)}/yr</span>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function GovPensionRow({
  kind,
  person,
  displayName,
  startAge,
  annualAmount,
  notes,
  fmt,
  onEdit,
  onOpenCppCalc,
}: {
  kind: "cpp" | "oas";
  person: FirePerson;
  displayName: string;
  startAge: number;
  annualAmount: number;
  notes?: string;
  fmt: (n: number) => string;
  onEdit: () => void;
  onOpenCppCalc?: () => void;
}) {
  const isCpp = kind === "cpp";
  const label = isCpp ? "CPP" : "OAS";
  const title = isCpp ? "Canada Pension Plan (CPP)" : "Old Age Security (OAS)";
  const iconClass = isCpp
    ? "text-blue-600 dark:text-blue-400"
    : "text-indigo-600 dark:text-indigo-400";
  const rangeNote = isCpp
    ? "Standard age 65 (60–70)"
    : "Standard age 65 (65–70)";

  return (
    <div className="relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${label} for ${displayName}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Landmark className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
              {title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              Starts age {startAge} (
              {formatYearForAge(person.birthYear, startAge)})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{rangeNote}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">Inflation-indexed</span>
            <span aria-hidden="true">·</span>
            {isCpp && onOpenCppCalc ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCppCalc();
                }}
                className="relative z-10 pointer-events-auto font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Calculator className="w-3 h-3 shrink-0" />
                <span>Early retiree calculator</span>
              </button>
            ) : (
              <a
                href="https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/benefit-amount.html"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 pointer-events-auto font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Official OAS amounts</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>
          {notes && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {notes}
            </p>
          )}
        </div>
      </div>

      <div className="relative pointer-events-none flex items-center gap-3 shrink-0">
        <div className="text-right">
          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            {fmt(annualAmount)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            / year
          </p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          aria-label={`Edit ${label} for ${displayName}`}
          title={`Edit ${label} for ${displayName}`}
          className="relative z-10 pointer-events-auto min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function CustomPensionRow({
  item,
  birthYear,
  fmt,
  onEdit,
  onDelete,
}: {
  item: FireCustomPensionItem;
  birthYear: number;
  fmt: (n: number) => string;
  onEdit: (item: FireCustomPensionItem) => void;
  onDelete: (id: string) => void;
}) {
  const startYear = formatYearForAge(birthYear, item.startAge);
  const ageRange =
    item.endAge != null
      ? `Ages ${item.startAge}–${item.endAge} (${startYear}–${formatYearForAge(birthYear, item.endAge)})`
      : `Starts age ${item.startAge} (${startYear})`;

  return (
    <div className="relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit ${item.name}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              {item.name}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>{ageRange}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">
              {item.inflationIndexed ? "Inflation-indexed" : "Fixed nominal"}
            </span>
            {item.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate max-w-[220px]">
                  {item.notes}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="relative pointer-events-none flex items-center gap-3 shrink-0">
        <div className="text-right">
          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            {fmt(item.annualAmount)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            / year
          </p>
        </div>
        <div className="relative z-10 pointer-events-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(item);
            }}
            aria-label={`Edit ${item.name}`}
            title={`Edit ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            aria-label={`Delete ${item.name}`}
            title={`Delete ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function PersonPensionCard({
  person,
  people,
  plan,
  personCustomPensions,
  currentYear,
  fmt,
  onOpenCppCalc,
  onEditGovPension,
  onAddCustomPension,
  onEditCustomPension,
  onDeleteCustomPension,
}: {
  person: FirePerson;
  people: FirePerson[];
  plan: FirePensionPlan;
  personCustomPensions: FireCustomPensionItem[];
  currentYear: number;
  fmt: (n: number) => string;
  onOpenCppCalc: (personId: string) => void;
  onEditGovPension: (
    person: FirePerson,
    plan: FirePensionPlan,
    type: "cpp" | "oas",
  ) => void;
  onAddCustomPension: (personId: string) => void;
  onEditCustomPension: (item: FireCustomPensionItem) => void;
  onDeleteCustomPension: (id: string) => void;
}) {
  const personAge = calculateAgeFromBirthYear(person.birthYear, currentYear);
  const roleLabel =
    person.role === "primary" ? "Primary Planner" : "Spouse / Partner";
  const displayName = person.name || roleLabel;
  const personActiveTotal =
    Math.max(0, plan.cppAnnualAmount) +
    Math.max(0, plan.oasAnnualAmount) +
    personCustomPensions.reduce(
      (sum, item) => sum + Math.max(0, item.annualAmount),
      0,
    );

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PersonBadge
            person={person}
            people={people}
            iconClassName="w-3.5 h-3.5 shrink-0"
            className="font-display font-semibold text-sm px-2 py-1 rounded-lg shrink-0"
          >
            {displayName}
          </PersonBadge>
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {roleLabel}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              · Age {personAge} ({currentYear})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {fmt(personActiveTotal)}/yr
          </span>
          <button
            type="button"
            onClick={() => onAddCustomPension(person.id)}
            className="min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add Other
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        <GovPensionRow
          kind="cpp"
          person={person}
          displayName={displayName}
          startAge={plan.cppStartAge}
          annualAmount={plan.cppAnnualAmount}
          notes={plan.cppNotes}
          fmt={fmt}
          onEdit={() => onEditGovPension(person, plan, "cpp")}
          onOpenCppCalc={() => onOpenCppCalc(person.id)}
        />
        <GovPensionRow
          kind="oas"
          person={person}
          displayName={displayName}
          startAge={plan.oasStartAge}
          annualAmount={plan.oasAnnualAmount}
          notes={plan.oasNotes}
          fmt={fmt}
          onEdit={() => onEditGovPension(person, plan, "oas")}
        />
        {personCustomPensions.map((item) => (
          <CustomPensionRow
            key={item.id}
            item={item}
            birthYear={person.birthYear}
            fmt={fmt}
            onEdit={onEditCustomPension}
            onDelete={onDeleteCustomPension}
          />
        ))}
      </div>
    </section>
  );
}

export function FireIncomePensionsTab({
  worksheet,
  summary,
  adults,
  alignedPensions,
  customPensions,
  currentYear,
  fmt,
  onGoToPeopleAccounts,
  onOpenCppCalc,
  onEditGovPension,
  onAddCustomPension,
  onEditCustomPension,
  onDeleteCustomPension,
}: {
  worksheet: FireIncomeWorksheet;
  summary: IncomeWorksheetSummary;
  adults: FirePerson[];
  alignedPensions: FirePensionPlan[];
  customPensions: FireCustomPensionItem[];
  currentYear: number;
  fmt: (n: number) => string;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
  onOpenCppCalc: (personId: string | null) => void;
  onEditGovPension: (
    person: FirePerson,
    plan: FirePensionPlan,
    type: "cpp" | "oas",
  ) => void;
  onAddCustomPension: (personId?: string) => void;
  onEditCustomPension: (item: FireCustomPensionItem) => void;
  onDeleteCustomPension: (id: string) => void;
}) {
  const showOtherTotal =
    summary.activeOtherPensionTotal > 0 || customPensions.length > 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Retirement Pensions
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            CPP, OAS, and other pension plans grouped by person
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!summary.spousePerson && onGoToPeopleAccounts && (
            <button
              type="button"
              onClick={() => onGoToPeopleAccounts("people")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              + Add Spouse in People
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenCppCalc(adults[0]?.id ?? null)}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Calculator className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            CPP Calculator
          </button>
          <button
            type="button"
            onClick={() => onAddCustomPension()}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Pension Plan
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {adults.map((person) => {
          const plan =
            alignedPensions.find((p) => p.personId === person.id) ??
            ({
              id: `pension_${person.id}`,
              personId: person.id,
              cppAnnualAmount: 0,
              cppStartAge: 65,
              oasAnnualAmount: 0,
              oasStartAge: 65,
            } satisfies FirePensionPlan);
          const personCustomPensions = customPensions.filter(
            (item) => item.personId === person.id,
          );
          return (
            <PersonPensionCard
              key={person.id}
              person={person}
              people={worksheet.people}
              plan={plan}
              personCustomPensions={personCustomPensions}
              currentYear={currentYear}
              fmt={fmt}
              onOpenCppCalc={(personId) => onOpenCppCalc(personId)}
              onEditGovPension={onEditGovPension}
              onAddCustomPension={(personId) => onAddCustomPension(personId)}
              onEditCustomPension={onEditCustomPension}
              onDeleteCustomPension={onDeleteCustomPension}
            />
          );
        })}
      </div>

      <div className="bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          Combined Annual Pensions (Today&apos;s $)
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          <span className="text-slate-600 dark:text-slate-400">
            CPP: {fmt(summary.activeCppTotal)}/yr
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            OAS: {fmt(summary.activeOasTotal)}/yr
          </span>
          {showOtherTotal && (
            <span className="text-slate-600 dark:text-slate-400">
              Other: {fmt(summary.activeOtherPensionTotal)}/yr
            </span>
          )}
          <span className="font-bold text-blue-600 dark:text-blue-400">
            Total: {fmt(summary.combinedPensionTotal)}/yr
          </span>
        </div>
      </div>
    </div>
  );
}

function WindfallRow({
  item,
  people,
  currentYear,
  formatAgeTagForYear,
  fmt,
  onEdit,
  onDelete,
}: {
  item: FireWindfallIncomeItem;
  people: FirePerson[];
  currentYear: number;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onEdit: (item: FireWindfallIncomeItem) => void;
  onDelete: (id: string) => void;
}) {
  const person = item.personId
    ? people.find((p) => p.id === item.personId)
    : null;
  const ownerName = getPersonDisplayLabel(person);
  const isPast = item.year < currentYear;
  const isCurrent = item.year === currentYear;

  return (
    <div
      className={`relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors ${
        isPast ? "opacity-65" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit ${item.name}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Gem className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              {item.name}
            </span>
            <PersonBadge
              person={person}
              people={people}
              iconClassName="w-3 h-3 shrink-0"
              className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
            >
              {ownerName}
            </PersonBadge>
            {isCurrent && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                · This year
              </span>
            )}
            {isPast && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                · Past year
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              Year {item.year} ({formatAgeTagForYear(item.personId, item.year)})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">
              {item.inflationIndexed
                ? "Today’s dollars (indexed)"
                : "Fixed nominal"}
            </span>
            {item.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate max-w-[220px]">
                  {item.notes}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="relative pointer-events-none flex items-center gap-3 shrink-0">
        <div className="text-right">
          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            {fmt(item.amount)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            one-time
          </p>
        </div>

        <div className="relative z-10 pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(item);
            }}
            aria-label={`Edit ${item.name}`}
            title={`Edit ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            aria-label={`Delete ${item.name}`}
            title={`Delete ${item.name}`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function FireIncomeWindfallsTab({
  people,
  sortedWindfallItems,
  summary,
  currentYear,
  formatAgeTagForYear,
  fmt,
  onAdd,
  onEdit,
  onDelete,
}: {
  people: FirePerson[];
  sortedWindfallItems: FireWindfallIncomeItem[];
  summary: IncomeWorksheetSummary;
  currentYear: number;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onAdd: () => void;
  onEdit: (item: FireWindfallIncomeItem) => void;
  onDelete: (id: string) => void;
}) {
  const itemPlural = summary.windfallCount === 1 ? "" : "s";
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Windfalls Income
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            One-time income for a specific calendar year (inheritance, home
            sale, vesting, or bonus)
          </span>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Windfall
        </button>
      </div>

      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            One-Time Windfalls
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {sortedWindfallItems.length}
          </span>
        </div>

        {sortedWindfallItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <Gem className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No windfalls added yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track expected one-time cash inflows like an inheritance,
                property sale, buyout, or lump-sum bonus in a specific year.
              </p>
            </div>
            <button
              type="button"
              onClick={onAdd}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Windfall
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedWindfallItems.map((item) => (
                <WindfallRow
                  key={item.id}
                  item={item}
                  people={people}
                  currentYear={currentYear}
                  formatAgeTagForYear={formatAgeTagForYear}
                  fmt={fmt}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>

            <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>
                Total Windfalls ({summary.windfallCount} item{itemPlural})
              </span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {fmt(summary.windfallTotal)}
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
