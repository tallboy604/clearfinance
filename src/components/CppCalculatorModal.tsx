import {
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Info,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type {
  FireEmploymentIncomeItem,
  FirePensionPlan,
  FirePerson,
} from "../types/fire";
import {
  CPP_2026_AYMPE,
  CPP_2026_YAMPE,
  CPP_2026_YMPE,
  type CppCalculationResult,
  type CppEarningsBasis,
  calculateStatutoryCpp,
  compareCppStartAges,
  generateDefaultCareerEarnings,
} from "../utils/cppCalculator";
import { formatCurrency } from "../utils/defaults";
import { calculateAgeFromBirthYear } from "../utils/fireIncomeWorksheet";
import {
  MODAL_BACKDROP,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";
import { NumericInput } from "./NumericInput";
import { PersonBadge, PersonIcon } from "./PersonBadge";

interface CppCalculatorModalProps {
  open: boolean;
  currency: string;
  adults: FirePerson[];
  pensions: FirePensionPlan[];
  employmentItems: FireEmploymentIncomeItem[];
  targetRetirementAge: number;
  initialPersonId?: string | null;
  onClose: () => void;
  onApplyToPension: (
    personId: string,
    cppAnnualAmount: number,
    cppStartAge: number,
  ) => void;
}

function computePersonSeedState(params: {
  person: FirePerson;
  currentYear: number;
  pensions: FirePensionPlan[];
  employmentItems: FireEmploymentIncomeItem[];
  targetRetirementAge: number;
}) {
  const {
    person,
    currentYear,
    pensions,
    employmentItems,
    targetRetirementAge,
  } = params;
  const plan = pensions.find((p) => p.personId === person.id);
  const personEmployment = employmentItems.filter(
    (e) => e.personId === person.id,
  );
  const activeStreams = personEmployment.filter(
    (e) =>
      (e.startYear == null || currentYear >= e.startYear) &&
      (e.endYear == null || currentYear <= e.endYear),
  );
  const totalEmpIncome = activeStreams.reduce(
    (sum, e) => sum + Math.max(0, e.annualAmount),
    0,
  );
  const maxEndYear = personEmployment.reduce<number | null>((maxY, e) => {
    if (e.endYear == null) return maxY;
    return maxY === null ? e.endYear : Math.max(maxY, e.endYear);
  }, null);

  const stopWorkingAge =
    maxEndYear != null
      ? Math.min(70, Math.max(20, Math.round(maxEndYear - person.birthYear)))
      : Math.min(70, Math.max(25, Math.round(targetRetirementAge)));
  const workStartAge = 22;
  const typicalAnnualEarnings =
    totalEmpIncome > 0 ? Math.round(totalEmpIncome) : CPP_2026_YMPE;
  const cppStartAge =
    plan && plan.cppStartAge >= 60 && plan.cppStartAge <= 70
      ? Math.round(plan.cppStartAge)
      : 60;

  return {
    workStartAge,
    stopWorkingAge,
    typicalAnnualEarnings,
    cppStartAge,
    earningsByYear: generateDefaultCareerEarnings({
      birthYear: person.birthYear,
      workStartAge,
      stopWorkingAge,
      annualEarnings: typicalAnnualEarnings,
    }),
  };
}

function parseClampedIntegerInput(
  raw: string,
  min: number,
  max: number,
): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function CppMethodologyPopout({
  fmtWhole,
  fmtMonthly,
  onClose,
}: {
  fmtWhole: (n: number) => string;
  fmtMonthly: (n: number) => string;
  onClose: () => void;
}) {
  return (
    <>
      <div
        className="fixed inset-0 z-20"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        id="cpp-methodology-popout"
        aria-label="CPP calculation methodology, definitions, sources, and caveats"
        className="absolute right-3 left-3 sm:left-auto sm:w-[36rem] top-[3.75rem] z-30 max-h-[calc(100%-4.5rem)] flex flex-col bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <span className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            CPP Methodology, Terms &amp; Caveats
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology popout"
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300 thin-scrollbar">
          <section className="space-y-1.5">
            <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
              How the Statutory Calculation Works
            </h3>
            <ol className="list-decimal pl-4 space-y-1.5">
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  Base CPP (25% replacement, up to ~
                  {fmtMonthly((0.25 * CPP_2026_AYMPE) / 12)}/mo at 65):
                </strong>{" "}
                Your contributory period runs from age{" "}
                <span className="font-mono tabular-nums">18</span> (or 1966)
                until the month you start CPP, capped at age{" "}
                <span className="font-mono tabular-nums">65</span> (max{" "}
                <span className="font-mono tabular-nums">564</span> months,
                minimum floor{" "}
                <span className="font-mono tabular-nums">120</span> months).
                Child-rearing years (
                <span className="font-mono tabular-nums">CRDO</span>) are
                dropped first, followed by a general{" "}
                <span className="font-mono tabular-nums">17%</span> dropout of
                the lowest remaining pre-65 months. Any working years from ages{" "}
                <span className="font-mono tabular-nums">65–69</span> substitute
                out lower kept pre-65 months if they raise your average.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  Why early retirement reduces Base CPP:
                </strong>{" "}
                Zero-earning years between stopping work and starting CPP (up to
                age <span className="font-mono tabular-nums">65</span>) remain
                in your contributory period. Once the{" "}
                <span className="font-mono tabular-nums">17%</span> dropout (~
                <span className="font-mono tabular-nums">7–8</span> years) is
                exhausted, additional zero years dilute your lifetime Tier 1
                average. Waiting from{" "}
                <span className="font-mono tabular-nums">65</span> to{" "}
                <span className="font-mono tabular-nums">70</span> does not add
                zero-year penalties.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  First Additional CPP (+8.333%, 2019+):
                </strong>{" "}
                Phased in from{" "}
                <span className="font-mono tabular-nums">15%</span> (2019) to{" "}
                <span className="font-mono tabular-nums">100%</span> (2023+).
                Unlike Base CPP, there is no{" "}
                <span className="font-mono tabular-nums">17%</span> dropout:
                your best <span className="font-mono tabular-nums">480</span>{" "}
                weighted months (
                <span className="font-mono tabular-nums">40</span> years) are
                divided by a fixed{" "}
                <span className="font-mono tabular-nums">480</span>-month
                denominator, so retiring before{" "}
                <span className="font-mono tabular-nums">40</span> post-2019
                years yields a proportional credit.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  Second Additional CPP / CPP2 (33.333% on YMPE–YAMPE, 2024+):
                </strong>{" "}
                Applies only to earnings above YMPE up to YAMPE from 2024
                onward, also divided by a fixed{" "}
                <span className="font-mono tabular-nums">480</span>-month
                denominator.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  Start-age actuarial adjustment:
                </strong>{" "}
                The combined unreduced pension is permanently adjusted by{" "}
                <span className="font-mono tabular-nums">-0.6%</span> per month
                before age <span className="font-mono tabular-nums">65</span>{" "}
                (down to <span className="font-mono tabular-nums">-36.0%</span>{" "}
                at <span className="font-mono tabular-nums">60</span>) or{" "}
                <span className="font-mono tabular-nums">+0.7%</span> per month
                after age <span className="font-mono tabular-nums">65</span> (up
                to <span className="font-mono tabular-nums">+42.0%</span> at{" "}
                <span className="font-mono tabular-nums">70</span>).
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  Today&apos;s $ vs. Historical $:
                </strong>{" "}
                Today&apos;s Dollars divides all years by 2026 ceilings (
                <span className="font-mono tabular-nums">
                  {fmtWhole(CPP_2026_YMPE)} / {fmtWhole(CPP_2026_YAMPE)}
                </span>
                ) to keep constant-dollar ratios accurate. Historical $ compares
                1966–2026 entries against each year&apos;s statutory YMPE/YAMPE
                for exact T4 or Service Canada figures.
              </li>
            </ol>
          </section>

          <section className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
              Caveats &amp; Simplifications
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                <strong className="text-slate-800 dark:text-slate-200">
                  Constant 2026 purchasing power:
                </strong>{" "}
                Future YMPE/YAMPE ceilings are held constant in 2026 dollars;
                actual statutory payouts adjust with average wage growth before
                claiming and CPI inflation afterward.
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-200">
                  Whole-year modeling:
                </strong>{" "}
                Calculations run in full calendar years (
                <span className="font-mono tabular-nums">12</span>-month blocks)
                rather than exact birth month and retirement month, which can
                shift real dropout counts by{" "}
                <span className="font-mono tabular-nums">1–11</span> months.
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-200">
                  Child-rearing dropout approximation:
                </strong>{" "}
                Child-Rearing Yrs removes your lowest pre-65 Base years; Service
                Canada applies CRDO strictly to months caring for a child under
                age <span className="font-mono tabular-nums">7</span> (and
                drop-in credits on enhanced tiers).
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-200">
                  Excluded provisions:
                </strong>{" "}
                Does not model Post-Retirement Benefits (
                <span className="font-mono tabular-nums">PRB</span>) from
                working while receiving CPP, CPP Disability exclusions, Quebec
                Pension Plan (
                <span className="font-mono tabular-nums">QPP</span>) splits,
                credit splitting, or survivor/death benefits.
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-200">
                  Nominal breakeven ages:
                </strong>{" "}
                Breakeven ages compare cumulative pre-tax payouts at a{" "}
                <span className="font-mono tabular-nums">0%</span> discount
                rate, without investment opportunity cost or GIS/OAS clawback
                effects.
              </li>
            </ul>
          </section>

          <section className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-display font-semibold text-slate-900 dark:text-slate-100">
              Official Sources &amp; Legislation
            </h3>
            <ul className="space-y-1">
              <li>
                <a
                  href="https://laws-lois.justice.gc.ca/eng/acts/c-8/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>
                    Canada Pension Plan Act (R.S.C., 1985, c. C-8) — ss. 46, 48,
                    49, 56
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.canada.ca/en/services/benefits/publicpensions/cpp/cpp-enhancement.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>
                    Service Canada — CPP Enhancement (First Additional &amp;
                    CPP2)
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums-exemptions.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>CRA — Historical YMPE, YAMPE &amp; YBE Tables</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.canada.ca/en/services/benefits/publicpensions/cpp.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Service Canada — CPP Retirement Pension Overview</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </li>
            </ul>
          </section>
        </div>
      </section>
    </>
  );
}

function CppAcronymsPopout({
  fmtWhole,
  onClose,
}: {
  fmtWhole: (n: number) => string;
  onClose: () => void;
}) {
  return (
    <>
      <div
        className="fixed inset-0 z-20"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        id="cpp-acronyms-popout"
        aria-label="CPP acronym definitions"
        className="absolute right-3 left-3 sm:left-auto sm:w-[32rem] top-[7.75rem] z-30 max-h-[calc(100%-8.5rem)] flex flex-col bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <span className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
            CPP Key Terms &amp; Acronyms
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close acronyms popout"
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300 thin-scrollbar">
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              YMPE — Year&apos;s Maximum Pensionable Earnings
            </p>
            <p className="mt-0.5">
              The primary annual earnings ceiling (
              <span className="font-mono tabular-nums">
                {fmtWhole(CPP_2026_YMPE)}
              </span>{" "}
              in 2026) used to calculate Base CPP and First Additional CPP.
              Earnings between the basic exemption and YMPE determine your{" "}
              <span className="font-mono tabular-nums">0%–100%</span> Tier 1
              earnings ratio each year.
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              YAMPE — Year&apos;s Additional Maximum Pensionable Earnings
            </p>
            <p className="mt-0.5">
              The second earnings ceiling introduced in 2024 for CPP Enhancement
              Phase 2 (
              <span className="font-mono tabular-nums">
                {fmtWhole(CPP_2026_YAMPE)}
              </span>{" "}
              in 2026, ~<span className="font-mono tabular-nums">14%</span>{" "}
              above YMPE; previously{" "}
              <span className="font-mono tabular-nums">$73,200</span> in 2024
              and <span className="font-mono tabular-nums">$81,200</span> in
              2025). Earnings between YMPE and YAMPE fund extra{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                CPP2
              </span>{" "}
              benefits.
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              AYMPE — Average YMPE
            </p>
            <p className="mt-0.5">
              The 5-year average of YMPE ending in your CPP start year (
              <span className="font-mono tabular-nums">
                {fmtWhole(CPP_2026_AYMPE)}
              </span>{" "}
              in 2026, averaging 2022–2026). Statutory benefit formulas multiply
              your career earnings ratio by AYMPE rather than a single
              year&apos;s cap.
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              YBE — Year&apos;s Basic Exemption
            </p>
            <p className="mt-0.5">
              The minimum earnings threshold (
              <span className="font-mono tabular-nums">$3,500</span> per year)
              below which no CPP contributions are deducted and no pensionable
              credit accrues.
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              CRDO — Child-Rearing Dropout
            </p>
            <p className="mt-0.5">
              A Base CPP provision (
              <span className="font-mono tabular-nums">s. 49(d)</span>) that
              removes low- or zero-earning years spent caring for a child under
              age <span className="font-mono tabular-nums">7</span> so they do
              not lower your Base average.
            </p>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              CPP2 — Second Additional CPP
            </p>
            <p className="mt-0.5">
              The enhanced CPP tier launched in 2024 that replaces{" "}
              <span className="font-mono tabular-nums">33.33%</span> of eligible
              earnings between YMPE and YAMPE over a 480-month career horizon.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function CppClaimAgeTable({
  ageComparison,
  cppStartAge,
  activePerson,
  adults,
  displayName,
  fmtMonthly,
  fmtWhole,
  onSelectStartAge,
}: {
  ageComparison: ReturnType<typeof compareCppStartAges>;
  cppStartAge: number;
  activePerson: FirePerson;
  adults: FirePerson[];
  displayName: string;
  fmtMonthly: (n: number) => string;
  fmtWhole: (n: number) => string;
  onSelectStartAge: (age: number) => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
          Claim Age Comparison (60–70)
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Click any age to select · Zero years after stopping work affect ages
          60–65 Base ratio
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] font-mono tabular-nums">
          <thead className="bg-slate-50/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="text-left font-medium px-3 py-1.5">Age (Year)</th>
              <th className="text-right font-medium px-3 py-1.5">Adj %</th>
              <th className="text-right font-medium px-3 py-1.5">Monthly</th>
              <th className="text-right font-medium px-3 py-1.5">Annual</th>
              <th className="text-right font-medium px-3 py-1.5">
                Breakeven vs 60
              </th>
              <th className="text-right font-medium px-3 py-1.5">
                Breakeven vs 65
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {ageComparison.map((row) => {
              const isSelected = row.age === cppStartAge;
              const isKeyAge =
                row.age === 60 || row.age === 65 || row.age === 70;
              return (
                <tr
                  key={row.age}
                  onClick={() => onSelectStartAge(row.age)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-blue-50/80 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold"
                      : isKeyAge
                        ? "hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-900 dark:text-slate-100"
                        : "hover:bg-slate-50/70 dark:hover:bg-slate-800/30 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <td
                    className="px-3 py-1.5 text-left"
                    title={`${displayName} · Age ${row.age}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <PersonIcon
                        person={activePerson}
                        people={adults}
                        className="w-3 h-3 shrink-0"
                        showJointIcon={false}
                      />
                      <span>{row.age}</span>
                      <span className="text-slate-400 dark:text-slate-500">
                        ({row.year})
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {row.actuarialAdjustmentPct > 0 ? "+" : ""}
                    {row.actuarialAdjustmentPct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {fmtMonthly(row.monthly)}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {fmtWhole(row.annual)}
                  </td>
                  <td className="px-3 py-1.5 text-right text-slate-500 dark:text-slate-400">
                    {row.breakevenVs60Age !== null ? (
                      <span
                        className="inline-flex items-center justify-end gap-0.5"
                        title={`${displayName} · Age ${row.breakevenVs60Age}`}
                      >
                        <PersonIcon
                          person={activePerson}
                          people={adults}
                          className="w-2.5 h-2.5 shrink-0"
                          showJointIcon={false}
                        />
                        <span>{row.breakevenVs60Age}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right text-slate-500 dark:text-slate-400">
                    {row.breakevenVs65Age !== null ? (
                      <span
                        className="inline-flex items-center justify-end gap-0.5"
                        title={`${displayName} · Age ${row.breakevenVs65Age}`}
                      >
                        <PersonIcon
                          person={activePerson}
                          people={adults}
                          className="w-2.5 h-2.5 shrink-0"
                          showJointIcon={false}
                        />
                        <span>{row.breakevenVs65Age}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function getBaseCppStatusBadge(isPost65: boolean, isDroppedBase: boolean) {
  if (isPost65) {
    return {
      className: "text-slate-400 dark:text-slate-500",
      label: isDroppedBase ? "Post-65 excl." : "Substituted",
    };
  }
  if (isDroppedBase) {
    return {
      className: "text-amber-600 dark:text-amber-400",
      label: "Dropped (17%/CRDO)",
    };
  }
  return {
    className: "text-emerald-700 dark:text-emerald-400",
    label: "Counted",
  };
}

function CppScheduleSection({
  result,
  showSchedule,
  activePerson,
  adults,
  displayName,
  fmtWhole,
  onToggleSchedule,
  onUpdateYearEarnings,
}: {
  result: ReturnType<typeof calculateStatutoryCpp>;
  showSchedule: boolean;
  activePerson: FirePerson;
  adults: FirePerson[];
  displayName: string;
  fmtWhole: (n: number) => string;
  onToggleSchedule: () => void;
  onUpdateYearEarnings: (year: number, earnings: number) => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={onToggleSchedule}
        aria-expanded={showSchedule}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
          {showSchedule ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
          <span>
            Year-by-Year Contributory Schedule ({result.yearEvaluations.length}{" "}
            yrs)
          </span>
        </span>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {result.workingYearsCount} working · {result.zeroYearsBeforeStart}{" "}
          zero yrs
        </span>
      </button>

      {showSchedule && (
        <div className="border-t border-slate-200 dark:border-slate-800 max-h-64 overflow-y-auto thin-scrollbar">
          <table className="w-full text-[11px] font-mono tabular-nums">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-3 py-1.5">
                  Year · Age
                </th>
                <th className="text-right font-medium px-3 py-1.5">Earnings</th>
                <th className="text-right font-medium px-3 py-1.5">YMPE</th>
                <th className="text-right font-medium px-3 py-1.5">Tier 1 %</th>
                <th className="text-right font-medium px-3 py-1.5">CPP2</th>
                <th className="text-right font-medium px-3 py-1.5">Base CPP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {result.yearEvaluations.map((ev) => {
                const status = getBaseCppStatusBadge(
                  ev.isPost65,
                  ev.isDroppedBase,
                );
                return (
                  <tr
                    key={ev.year}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/25"
                  >
                    <td
                      className="px-3 py-1 text-slate-700 dark:text-slate-200"
                      title={`${displayName} · Age ${ev.age}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <span>{ev.year}</span>
                        <span
                          className="text-slate-400 dark:text-slate-500"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <PersonIcon
                            person={activePerson}
                            people={adults}
                            className="w-3 h-3 shrink-0"
                            showJointIcon={false}
                          />
                          <span>{ev.age}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-1 text-right">
                      <NumericInput
                        min={0}
                        step={500}
                        ariaLabel={`Earnings for ${ev.year}`}
                        value={ev.earnings}
                        onChange={(val) =>
                          onUpdateYearEarnings(
                            ev.year,
                            Math.max(0, Math.round(val)),
                          )
                        }
                        className="w-24 ml-auto"
                        inputClassName="min-h-[26px] rounded-md px-1.5 py-0.5 text-right text-[11px]"
                      />
                    </td>
                    <td className="px-3 py-1 text-right text-slate-500 dark:text-slate-400">
                      {fmtWhole(ev.ympe)}
                    </td>
                    <td className="px-3 py-1 text-right text-slate-700 dark:text-slate-200">
                      {(ev.tier1Ratio * 100).toFixed(0)}%
                    </td>
                    <td className="px-3 py-1 text-right text-slate-500 dark:text-slate-400">
                      {ev.tier2Ratio > 0
                        ? `+${(ev.tier2Ratio * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                    <td
                      className={`px-3 py-1 text-right font-sans ${status.className}`}
                    >
                      {status.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function getActuarialBadgeMeta(actuarialAdjustmentPct: number) {
  if (actuarialAdjustmentPct < 0) {
    return {
      adjLabel: "Early penalty (-0.6%/mo)",
      adjColor: "text-amber-700 dark:text-amber-400 font-semibold",
    };
  }
  if (actuarialAdjustmentPct > 0) {
    return {
      adjLabel: "Delay bonus (+0.7%/mo)",
      adjColor: "text-emerald-700 dark:text-emerald-400 font-semibold",
    };
  }
  return {
    adjLabel: "Standard age 65",
    adjColor: "",
  };
}

function CppSummaryOutputsCard({
  result,
  fmtWhole,
  fmtMonthly,
}: {
  result: CppCalculationResult;
  fmtWhole: (n: number) => string;
  fmtMonthly: (n: number) => string;
}) {
  const { adjLabel, adjColor } = getActuarialBadgeMeta(
    result.actuarialAdjustmentPct,
  );
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="px-4 py-3 space-y-0.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Estimated CPP · Age {result.cppStartAge} ({result.startYear})
          </p>
          <p className="font-mono tabular-nums font-bold text-xl text-blue-600 dark:text-blue-400">
            {fmtWhole(result.adjustedAnnual)}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              /yr
            </span>
          </p>
          <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {fmtMonthly(result.adjustedMonthly)}/mo ·{" "}
            {result.pctOfMaxForAge.toFixed(1)}% of max
          </p>
        </div>

        <div className="px-4 py-3 space-y-1 text-[11px] font-mono tabular-nums">
          <p className="font-sans text-slate-500 dark:text-slate-400">
            Statutory Components (pre-adjustment)
          </p>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">Base CPP (25%)</span>
            <span>{fmtMonthly(result.baseMonthlyBeforeAdj)}</span>
          </div>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">1st Add. (+8.33%)</span>
            <span>{fmtMonthly(result.firstAdditionalMonthlyBeforeAdj)}</span>
          </div>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">CPP2 (2024+ YAMPE)</span>
            <span>{fmtMonthly(result.secondAdditionalMonthlyBeforeAdj)}</span>
          </div>
        </div>

        <div className="px-4 py-3 space-y-1 text-[11px] font-mono tabular-nums">
          <p className="font-sans text-slate-500 dark:text-slate-400">
            Early-Retiree Rules Applied
          </p>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">
              Base period (18–{Math.min(65, result.cppStartAge)})
            </span>
            <span>{result.totalContributoryMonthsBase} mos</span>
          </div>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">17% + CRDO dropped</span>
            <span>
              {result.generalDropoutMonths + result.childRearingMonthsDropped}{" "}
              mos
            </span>
          </div>
          <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans">{adjLabel}</span>
            <span className={adjColor}>
              {result.actuarialAdjustmentPct > 0 ? "+" : ""}
              {result.actuarialAdjustmentPct.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CppCalculatorModal({
  open,
  currency,
  adults,
  pensions,
  employmentItems,
  targetRetirementAge,
  initialPersonId,
  onClose,
  onApplyToPension,
}: CppCalculatorModalProps) {
  const currentYear = new Date().getFullYear();

  const [selectedPersonId, setSelectedPersonId] = useState<string>("");
  const [workStartAge, setWorkStartAge] = useState<number>(22);
  const [stopWorkingAge, setStopWorkingAge] = useState<number>(45);
  const [typicalAnnualEarnings, setTypicalAnnualEarnings] =
    useState<number>(CPP_2026_YMPE);
  const [childRearingYears, setChildRearingYears] = useState<number>(0);
  const [cppStartAge, setCppStartAge] = useState<number>(60);
  const [earningsBasis, setEarningsBasis] =
    useState<CppEarningsBasis>("todays_dollars");
  const [earningsByYear, setEarningsByYear] = useState<Record<number, number>>(
    {},
  );
  const [showSchedule, setShowSchedule] = useState<boolean>(false);
  const [showInfo, setShowInfo] = useState<boolean>(false);
  const [showAcronyms, setShowAcronyms] = useState<boolean>(false);

  const [workStartInput, setWorkStartInput] = useState<string>("22");
  const [stopWorkingInput, setStopWorkingInput] = useState<string>("45");
  const [earningsInput, setEarningsInput] = useState<string>(
    String(CPP_2026_YMPE),
  );
  const [childRearingInput, setChildRearingInput] = useState<string>("0");

  const activePerson = useMemo(
    () => adults.find((a) => a.id === selectedPersonId) ?? adults[0] ?? null,
    [adults, selectedPersonId],
  );

  const seedForPerson = (person: FirePerson) => {
    const seed = computePersonSeedState({
      person,
      currentYear,
      pensions,
      employmentItems,
      targetRetirementAge,
    });
    setWorkStartAge(seed.workStartAge);
    setStopWorkingAge(seed.stopWorkingAge);
    setTypicalAnnualEarnings(seed.typicalAnnualEarnings);
    setChildRearingYears(0);
    setWorkStartInput(String(seed.workStartAge));
    setStopWorkingInput(String(seed.stopWorkingAge));
    setEarningsInput(String(seed.typicalAnnualEarnings));
    setChildRearingInput("0");
    setCppStartAge(seed.cppStartAge);
    setEarningsBasis("todays_dollars");
    setEarningsByYear(seed.earningsByYear);
  };

  const adultsRef = useRef(adults);
  adultsRef.current = adults;
  const seedForPersonRef = useRef(seedForPerson);
  seedForPersonRef.current = seedForPerson;

  useEffect(() => {
    if (!open) return;
    setShowInfo(false);
    setShowAcronyms(false);
    const currentAdults = adultsRef.current;
    const target =
      (initialPersonId &&
        currentAdults.find((a) => a.id === initialPersonId)) ??
      currentAdults[0];
    if (!target) return;
    setSelectedPersonId(target.id);
    seedForPersonRef.current(target);
  }, [open, initialPersonId]);

  useEscapeKey(open, () => {
    if (showAcronyms) setShowAcronyms(false);
    else if (showInfo) setShowInfo(false);
    else onClose();
  });

  const handlePersonChange = (personId: string) => {
    setSelectedPersonId(personId);
    const found = adults.find((a) => a.id === personId);
    if (found) seedForPerson(found);
  };

  const applyCareerPattern = (
    nextParams: {
      startAge?: number;
      stopAge?: number;
      earnings?: number;
    },
    syncDraftInputs = false,
  ) => {
    if (!activePerson) return;
    const nextStart = nextParams.startAge ?? workStartAge;
    const nextStop = nextParams.stopAge ?? stopWorkingAge;
    const nextEarn = nextParams.earnings ?? typicalAnnualEarnings;
    setWorkStartAge(nextStart);
    setStopWorkingAge(nextStop);
    setTypicalAnnualEarnings(nextEarn);
    if (syncDraftInputs) {
      if (nextParams.startAge !== undefined)
        setWorkStartInput(String(nextStart));
      if (nextParams.stopAge !== undefined)
        setStopWorkingInput(String(nextStop));
      if (nextParams.earnings !== undefined) setEarningsInput(String(nextEarn));
    }
    setEarningsByYear(
      generateDefaultCareerEarnings({
        birthYear: activePerson.birthYear,
        workStartAge: nextStart,
        stopWorkingAge: nextStop,
        annualEarnings: nextEarn,
      }),
    );
  };

  const commitWorkStartInput = () => {
    const clampedStart = parseClampedIntegerInput(workStartInput, 18, 65);
    if (clampedStart === null) {
      setWorkStartInput(String(workStartAge));
      return;
    }
    const adjustedStop = Math.max(clampedStart, stopWorkingAge);
    setWorkStartInput(String(clampedStart));
    if (adjustedStop !== stopWorkingAge) {
      setStopWorkingInput(String(adjustedStop));
    }
    applyCareerPattern({ startAge: clampedStart, stopAge: adjustedStop });
  };

  const commitStopWorkingInput = () => {
    const clampedStop = parseClampedIntegerInput(
      stopWorkingInput,
      workStartAge,
      70,
    );
    if (clampedStop === null) {
      setStopWorkingInput(String(stopWorkingAge));
      return;
    }
    setStopWorkingInput(String(clampedStop));
    applyCareerPattern({ stopAge: clampedStop });
  };

  const commitEarningsInput = () => {
    const clean = parseClampedIntegerInput(
      earningsInput,
      0,
      Number.MAX_SAFE_INTEGER,
    );
    if (clean === null) {
      setEarningsInput(String(typicalAnnualEarnings));
      return;
    }
    setEarningsInput(String(clean));
    applyCareerPattern({ earnings: clean });
  };

  const commitChildRearingInput = () => {
    if (childRearingInput.trim() === "") {
      setChildRearingYears(0);
      setChildRearingInput("0");
      return;
    }
    const clean = parseClampedIntegerInput(childRearingInput, 0, 25);
    if (clean === null) {
      setChildRearingInput(String(childRearingYears));
      return;
    }
    setChildRearingYears(clean);
    setChildRearingInput(String(clean));
  };

  const result = useMemo(() => {
    if (!activePerson) return null;
    return calculateStatutoryCpp({
      birthYear: activePerson.birthYear,
      cppStartAge,
      childRearingYears,
      earningsBasis,
      earningsByYear,
    });
  }, [
    activePerson,
    childRearingYears,
    cppStartAge,
    earningsBasis,
    earningsByYear,
  ]);

  const ageComparison = useMemo(() => {
    if (!activePerson) return [];
    return compareCppStartAges({
      birthYear: activePerson.birthYear,
      childRearingYears,
      earningsBasis,
      earningsByYear,
    });
  }, [activePerson, childRearingYears, earningsBasis, earningsByYear]);

  if (!open || !activePerson || !result) return null;

  const fmtWhole = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const fmtMonthly = (n: number) =>
    new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: currency || "CAD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);

  const currentAge = calculateAgeFromBirthYear(
    activePerson.birthYear,
    currentYear,
  );
  const displayName =
    activePerson.name ||
    (activePerson.role === "primary" ? "Primary Planner" : "Spouse / Partner");

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cpp-calculator-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={`relative max-w-3xl ${MODAL_PANEL_BASE}`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_BLUE}>
              <Calculator className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="cpp-calculator-modal-title" className={MODAL_TITLE}>
                Early Retiree CPP Calculator
              </h2>
              <p
                className={`${MODAL_SUBTITLE} font-mono tabular-nums truncate`}
              >
                Canada Pension Plan Act · 2026 Dollars (YMPE{" "}
                {fmtWhole(CPP_2026_YMPE)} · YAMPE {fmtWhole(CPP_2026_YAMPE)} ·
                AYMPE {fmtWhole(CPP_2026_AYMPE)})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowAcronyms(false);
                setShowInfo((prev) => !prev);
              }}
              aria-expanded={showInfo}
              aria-controls="cpp-methodology-popout"
              aria-label="How the CPP calculation works"
              className={`min-h-[32px] px-2.5 py-1 inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showInfo
                  ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                  : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">How it works</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close CPP calculator"
              className={MODAL_CLOSE_BTN}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showInfo && (
          <CppMethodologyPopout
            fmtWhole={fmtWhole}
            fmtMonthly={fmtMonthly}
            onClose={() => setShowInfo(false)}
          />
        )}

        {showAcronyms && (
          <CppAcronymsPopout
            fmtWhole={fmtWhole}
            onClose={() => setShowAcronyms(false)}
          />
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
          {/* Person + Input Basis Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {adults.length > 1 ? (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="cpp-calc-person"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5"
                >
                  <PersonIcon
                    person={activePerson}
                    people={adults}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span>Person:</span>
                </label>
                <select
                  id="cpp-calc-person"
                  value={activePerson.id}
                  onChange={(e) => handlePersonChange(e.target.value)}
                  className="min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {adults.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name ||
                        (p.role === "primary"
                          ? "Primary Planner"
                          : "Spouse / Partner")}{" "}
                      (Age {calculateAgeFromBirthYear(p.birthYear, currentYear)}
                      )
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums inline-flex flex-wrap items-center gap-1.5">
                <PersonBadge
                  person={activePerson}
                  people={adults}
                  iconClassName="w-3.5 h-3.5 shrink-0"
                  className="font-sans text-xs font-medium px-1.5 py-0.5 rounded-md"
                >
                  {displayName}
                </PersonBadge>
                <span>
                  · Born {activePerson.birthYear} (Age {currentAge} in{" "}
                  {currentYear})
                </span>
              </p>
            )}

            <fieldset
              aria-label="Earnings input basis"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg m-0"
            >
              <button
                type="button"
                onClick={() => setEarningsBasis("todays_dollars")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  earningsBasis === "todays_dollars"
                    ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                Today&apos;s Dollars
              </button>
              <button
                type="button"
                onClick={() => setEarningsBasis("historical_dollars")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  earningsBasis === "historical_dollars"
                    ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                Historical $ (T4 / Service Canada)
              </button>
            </fieldset>
          </div>

          {/* Career & Retirement Inputs */}
          <div className="bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Career &amp; Retirement Inputs
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfo(false);
                    setShowAcronyms((prev) => !prev);
                  }}
                  aria-expanded={showAcronyms}
                  aria-controls="cpp-acronyms-popout"
                  aria-label="Explain CPP acronyms (YMPE, YAMPE, AYMPE, YBE, CRDO)"
                  title="What YMPE, YAMPE, AYMPE, YBE, and CRDO mean"
                  className={`min-w-[26px] min-h-[26px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 ${
                    showAcronyms
                      ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                      : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => seedForPerson(activePerson)}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset from profile</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label
                  htmlFor="cpp-work-start-age"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Start Working Age
                </label>
                <NumericInput
                  id="cpp-work-start-age"
                  min={18}
                  max={65}
                  step={1}
                  noPrivacy
                  ariaLabel="Start working age"
                  value={
                    workStartInput.trim() === ""
                      ? workStartAge
                      : Number(workStartInput)
                  }
                  onChange={(val) => {
                    const nextStart = Math.min(
                      65,
                      Math.max(18, Math.round(val)),
                    );
                    const nextStop = Math.max(nextStart, stopWorkingAge);
                    setWorkStartInput(String(nextStart));
                    if (nextStop !== stopWorkingAge) {
                      setStopWorkingInput(String(nextStop));
                    }
                    applyCareerPattern({
                      startAge: nextStart,
                      stopAge: nextStop,
                    });
                  }}
                  onBlurCallback={commitWorkStartInput}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-right"
                />
              </div>

              <div>
                <label
                  htmlFor="cpp-stop-working-age"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Stop Working Age
                </label>
                <NumericInput
                  id="cpp-stop-working-age"
                  min={workStartAge}
                  max={70}
                  step={1}
                  noPrivacy
                  ariaLabel="Stop working age"
                  value={
                    stopWorkingInput.trim() === ""
                      ? stopWorkingAge
                      : Number(stopWorkingInput)
                  }
                  onChange={(val) => {
                    const nextStop = Math.min(
                      70,
                      Math.max(workStartAge, Math.round(val)),
                    );
                    setStopWorkingInput(String(nextStop));
                    applyCareerPattern({ stopAge: nextStop });
                  }}
                  onBlurCallback={commitStopWorkingInput}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-right"
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="cpp-avg-salary"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Avg Career Salary
                </label>
                <NumericInput
                  id="cpp-avg-salary"
                  min={0}
                  step={500}
                  ariaLabel="Average career salary"
                  value={
                    earningsInput.trim() === ""
                      ? typicalAnnualEarnings
                      : Number(earningsInput)
                  }
                  onChange={(val) => {
                    const nextEarn = Math.max(0, Math.round(val));
                    setEarningsInput(String(nextEarn));
                    applyCareerPattern({ earnings: nextEarn });
                  }}
                  onBlurCallback={commitEarningsInput}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-right"
                />
              </div>

              <div>
                <label
                  htmlFor="cpp-crdo-years"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Child-Rearing Yrs
                </label>
                <NumericInput
                  id="cpp-crdo-years"
                  min={0}
                  max={25}
                  step={1}
                  noPrivacy
                  ariaLabel="Child-rearing dropout years"
                  value={
                    childRearingInput.trim() === ""
                      ? childRearingYears
                      : Number(childRearingInput)
                  }
                  onChange={(val) => {
                    const nextCrdo = Math.min(25, Math.max(0, Math.round(val)));
                    setChildRearingInput(String(nextCrdo));
                    setChildRearingYears(nextCrdo);
                  }}
                  onBlurCallback={commitChildRearingInput}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-right"
                />
              </div>

              <div>
                <label
                  htmlFor="cpp-claim-age"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  CPP Start Age
                </label>
                <select
                  id="cpp-claim-age"
                  aria-label="CPP Start Age"
                  value={cppStartAge}
                  onChange={(e) => setCppStartAge(Number(e.target.value))}
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {Array.from({ length: 11 }, (_, idx) => 60 + idx).map(
                    (age) => (
                      <option key={age} value={age}>
                        Age {age} ({activePerson.birthYear + age})
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                Quick salary fill:
              </span>
              {[
                { label: "50% YMPE", val: Math.round(CPP_2026_YMPE * 0.5) },
                {
                  label: `YMPE (${fmtWhole(CPP_2026_YMPE)})`,
                  val: CPP_2026_YMPE,
                },
                {
                  label: `YAMPE (${fmtWhole(CPP_2026_YAMPE)})`,
                  val: CPP_2026_YAMPE,
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    applyCareerPattern({ earnings: preset.val }, true)
                  }
                  className={`px-2 py-0.5 rounded-md border transition-colors cursor-pointer font-mono tabular-nums ${
                    typicalAnnualEarnings === preset.val
                      ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                      : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Statutory Output Summary */}
          <CppSummaryOutputsCard
            result={result}
            fmtWhole={fmtWhole}
            fmtMonthly={fmtMonthly}
          />

          <CppClaimAgeTable
            ageComparison={ageComparison}
            cppStartAge={cppStartAge}
            activePerson={activePerson}
            adults={adults}
            displayName={displayName}
            fmtMonthly={fmtMonthly}
            fmtWhole={fmtWhole}
            onSelectStartAge={setCppStartAge}
          />

          <CppScheduleSection
            result={result}
            showSchedule={showSchedule}
            activePerson={activePerson}
            adults={adults}
            displayName={displayName}
            fmtWhole={fmtWhole}
            onToggleSchedule={() => setShowSchedule((v) => !v)}
            onUpdateYearEarnings={(yr, val) =>
              setEarningsByYear((prev) => ({ ...prev, [yr]: val }))
            }
          />
        </div>

        {/* Footer */}
        <div className={MODAL_FOOTER}>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Estimates exclude post-retirement benefits (PRB) &amp; disability
            credits. Verify exact contributions via Service Canada.
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className={MODAL_SECONDARY_BTN}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyToPension(
                  activePerson.id,
                  Math.round(result.adjustedAnnual),
                  result.cppStartAge,
                );
                onClose();
              }}
              className={`${MODAL_PRIMARY_BTN} inline-flex items-center gap-1.5 whitespace-nowrap`}
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>
                Apply {fmtWhole(result.adjustedAnnual)}/yr at Age{" "}
                {result.cppStartAge}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
