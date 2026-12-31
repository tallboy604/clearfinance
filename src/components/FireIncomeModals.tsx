import { Calculator, ExternalLink, Gem, Trash2, X } from "lucide-react";
import type React from "react";
import { useId } from "react";
import type {
  FireCustomPensionItem,
  FireEmploymentIncomeItem,
  FirePerson,
  FireWindfallIncomeItem,
} from "../types/fire";
import { calculateAgeFromBirthYear } from "../utils/fireIncomeWorksheet";
import { NumericInput } from "./NumericInput";
import { PersonBadge } from "./PersonBadge";
import { YearInput } from "./YearInput";

function formatYearForAge(birthYear: number, age: number): number {
  return Math.round(birthYear) + Math.round(age);
}

function parseOptionalNumber(raw: string): number | null {
  return raw.trim() === "" ? null : Number(raw);
}

function getEmploymentDraftSubtitle(
  mode: "add" | "edit",
  item: FireEmploymentIncomeItem | null,
  fmt: (n: number) => string,
): string | null {
  if (mode !== "edit" || !item) return null;
  const sign = item.annualGrowthPct >= 0 ? "+" : "";
  const idx = item.inflationIndexed !== false ? "Indexed" : "Nominal";
  return `${fmt(item.annualAmount)}/yr · ${sign}${item.annualGrowthPct.toFixed(1)}%/yr · ${idx}`;
}

function getContinueInRetirementCopy(
  continueInRetirement: boolean,
  effectiveRetirementAge: number,
  endYear: number | null,
): string {
  if (!continueInRetirement) {
    return `Stops automatically once you reach Age ${effectiveRetirementAge} (or earlier if an End Year is set).`;
  }
  if (endYear != null) {
    return `Continues past Age ${effectiveRetirementAge} until End Year ${endYear}.`;
  }
  return `Continues past Age ${effectiveRetirementAge} for the rest of your forecast (or until an End Year is set).`;
}

function formatAgeYearHint(rawAge: string, birthYear: number): number | null {
  if (rawAge.trim() === "") return null;
  const parsed = Number(rawAge);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return formatYearForAge(birthYear, Math.round(parsed));
}

export interface EmploymentModalProps {
  mode: "add" | "edit";
  editingEmp: FireEmploymentIncomeItem | null;
  currency: string;
  currentYear: number;
  effectiveRetirementAge: number;
  adults: FirePerson[];
  draftLabel: string;
  draftPersonId: string;
  draftAmount: string;
  draftGrowth: string;
  draftInflationIndexed: boolean;
  draftStartYear: number | null;
  draftEndYear: number | null;
  draftContinueInRetirement: boolean;
  draftNotes: string;
  onChangeLabel: (val: string) => void;
  onChangePersonId: (val: string) => void;
  onChangeAmount: (val: string) => void;
  onChangeGrowth: (val: string) => void;
  onChangeInflationIndexed: (val: boolean) => void;
  onChangeStartYear: (val: number | null) => void;
  onChangeEndYear: (val: number | null) => void;
  onChangeContinueInRetirement: (val: boolean) => void;
  onChangeNotes: (val: string) => void;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: (id: string) => void;
}

export function EmploymentStreamModal(props: EmploymentModalProps) {
  const empLabelId = useId();
  const empEarnerId = useId();
  const empAmountId = useId();
  const empGrowthId = useId();
  const empStartId = useId();
  const empEndId = useId();
  const empNotesId = useId();

  const subtitle = getEmploymentDraftSubtitle(
    props.mode,
    props.editingEmp,
    props.fmt,
  );
  const titleText =
    props.mode === "add"
      ? "Add Employment Income Stream"
      : "Edit Employment Income Stream";
  const submitLabel = props.mode === "add" ? "Add Stream" : "Save Stream";
  const indexedCopy = props.draftInflationIndexed
    ? "(growth is above inflation)"
    : "(fixed nominal growth)";
  const continueCopy = getContinueInRetirementCopy(
    props.draftContinueInRetirement,
    props.effectiveRetirementAge,
    props.draftEndYear,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-emp-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="fire-emp-modal-title"
              className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {titleText}
            </h2>
            {subtitle && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={props.onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-3 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-7 sm:col-span-8 min-w-0">
                <label
                  htmlFor={empLabelId}
                  className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Income Source Label
                </label>
                <input
                  id={empLabelId}
                  type="text"
                  required
                  autoFocus
                  value={props.draftLabel}
                  onChange={(e) => props.onChangeLabel(e.target.value)}
                  placeholder="e.g., Primary Salary"
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
              <div className="col-span-5 sm:col-span-4 min-w-0">
                <label
                  htmlFor={empEarnerId}
                  className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Earner
                </label>
                <select
                  id={empEarnerId}
                  aria-label="Employment income earner"
                  value={props.draftPersonId}
                  onChange={(e) => props.onChangePersonId(e.target.value)}
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="">Household</option>
                  {props.adults.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || (p.role === "primary" ? "Primary" : "Spouse")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={empAmountId}
                  className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Annual Amount ({props.currency})
                </label>
                <NumericInput
                  id={empAmountId}
                  min={0}
                  step="any"
                  required
                  allowEmpty
                  ariaLabel="Annual employment amount"
                  value={parseOptionalNumber(props.draftAmount)}
                  onChange={(val) => props.onChangeAmount(String(val))}
                  onEmpty={() => props.onChangeAmount("")}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-xs sm:text-sm text-right"
                />
              </div>
              <div>
                <label
                  htmlFor={empGrowthId}
                  className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Annual Growth (%)
                </label>
                <NumericInput
                  id={empGrowthId}
                  min={-20}
                  max={50}
                  step={0.1}
                  allowEmpty
                  noPrivacy
                  ariaLabel="Annual employment growth percent"
                  value={parseOptionalNumber(props.draftGrowth)}
                  onChange={(val) => props.onChangeGrowth(String(val))}
                  onEmpty={() => props.onChangeGrowth("")}
                  className="w-full"
                  inputClassName="min-h-[34px] px-2.5 py-1 text-xs sm:text-sm text-right"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex items-baseline justify-between gap-1 mb-0.5">
                  <label
                    htmlFor={empStartId}
                    className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400"
                  >
                    Start Year
                  </label>
                  {props.draftStartYear != null && (
                    <span className="text-[9.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {props.formatAgeTagForYear(
                        props.draftPersonId || null,
                        props.draftStartYear,
                      )}
                    </span>
                  )}
                </div>
                <YearInput
                  id={empStartId}
                  value={props.draftStartYear}
                  min={1950}
                  max={2150}
                  allowEmpty
                  defaultStepYear={props.currentYear}
                  placeholder="Immediately"
                  ariaLabel="Optional start year"
                  onChange={props.onChangeStartYear}
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-1 mb-0.5">
                  <label
                    htmlFor={empEndId}
                    className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400"
                  >
                    End Year
                  </label>
                  {props.draftEndYear != null && (
                    <span className="text-[9.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {props.formatAgeTagForYear(
                        props.draftPersonId || null,
                        props.draftEndYear,
                      )}
                    </span>
                  )}
                </div>
                <YearInput
                  id={empEndId}
                  value={props.draftEndYear}
                  min={1950}
                  max={2150}
                  allowEmpty
                  defaultStepYear={props.currentYear + 10}
                  placeholder="No end year"
                  ariaLabel="Optional end year"
                  onChange={props.onChangeEndYear}
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={empNotesId}
                className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
              >
                Notes (Optional)
              </label>
              <input
                id={empNotesId}
                type="text"
                value={props.draftNotes}
                onChange={(e) => props.onChangeNotes(e.target.value)}
                placeholder="Optional note or bonus schedule"
                className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="space-y-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={props.draftInflationIndexed}
                  onChange={(e) =>
                    props.onChangeInflationIndexed(e.target.checked)
                  }
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                />
                <span>Inflation-indexed</span>
                <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                  {indexedCopy}
                </span>
              </label>

              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={props.draftContinueInRetirement}
                  onChange={(e) =>
                    props.onChangeContinueInRetirement(e.target.checked)
                  }
                  className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-teal-600 cursor-pointer shrink-0"
                />
                <span className="min-w-0">
                  <span className="font-medium">
                    Continue after retirement (Age{" "}
                    {props.effectiveRetirementAge})
                  </span>
                  <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                    {continueCopy}
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {props.mode === "edit" && props.editingEmp && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = props.editingEmp?.id;
                    if (!targetId) return;
                    props.onClose();
                    props.onDelete(targetId);
                  }}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={props.onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!props.draftLabel.trim()}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {submitLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function GovPensionModal({
  editing,
  people,
  currency,
  currentYear,
  draftAmount,
  draftStartAge,
  draftNotes,
  onChangeAmount,
  onChangeStartAge,
  onChangeNotes,
  onClose,
  onOpenCppCalc,
  onSubmit,
}: {
  editing: { person: FirePerson; type: "cpp" | "oas" };
  people: FirePerson[];
  currency: string;
  currentYear: number;
  draftAmount: string;
  draftStartAge: string;
  draftNotes: string;
  onChangeAmount: (val: string) => void;
  onChangeStartAge: (val: string) => void;
  onChangeNotes: (val: string) => void;
  onClose: () => void;
  onOpenCppCalc: (personId: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const govAmountId = useId();
  const govStartAgeId = useId();
  const govNotesId = useId();
  const isCpp = editing.type === "cpp";
  const roleLabel =
    editing.person.role === "primary" ? "Primary Planner" : "Spouse / Partner";
  const displayName = editing.person.name || roleLabel;
  const startYearHint = formatAgeYearHint(
    draftStartAge,
    editing.person.birthYear,
  );
  const currentAge = calculateAgeFromBirthYear(
    editing.person.birthYear,
    currentYear,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-gov-pension-modal-title"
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
            <h2
              id="fire-gov-pension-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {isCpp ? "Edit CPP Pension" : "Edit OAS Pension"}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-1">
              <PersonBadge
                person={editing.person}
                people={people}
                iconClassName="w-3 h-3 shrink-0"
                className="font-sans text-[11px] font-medium px-1.5 py-0.5 rounded-md"
              >
                {displayName}
              </PersonBadge>
              <span>
                · Current age {currentAge} ({currentYear}) ·{" "}
                <span className="font-sans">
                  {isCpp
                    ? "Standard age 65 (60–70)"
                    : "Standard age 65 (65–70)"}
                </span>
              </span>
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

        <form
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={govAmountId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Annual Amount ({currency})
                </label>
                <NumericInput
                  id={govAmountId}
                  min={0}
                  step="any"
                  autoFocus
                  allowEmpty
                  ariaLabel="Annual pension amount"
                  value={parseOptionalNumber(draftAmount)}
                  onChange={(val) => onChangeAmount(String(val))}
                  onEmpty={() => onChangeAmount("")}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
              </div>
              <div>
                <label
                  htmlFor={govStartAgeId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Starting Age
                </label>
                <NumericInput
                  id={govStartAgeId}
                  min={isCpp ? 50 : 55}
                  max={85}
                  step={1}
                  allowEmpty
                  noPrivacy
                  ariaLabel="Starting age"
                  value={parseOptionalNumber(draftStartAge)}
                  onChange={(val) => onChangeStartAge(String(Math.round(val)))}
                  onEmpty={() => onChangeStartAge("")}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
                {startYearHint !== null && (
                  <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                    Year {startYearHint}
                  </p>
                )}
              </div>
            </div>

            {isCpp ? (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Retiring early? Estimate CPP under CPP Act rules.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCppCalc(editing.person.id);
                  }}
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Open CPP Calculator</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Check current maximum OAS payouts on Canada.ca.
                </span>
                <a
                  href="https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/benefit-amount.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>OAS benefit amounts</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            <div>
              <label
                htmlFor={govNotesId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id={govNotesId}
                type="text"
                value={draftNotes}
                onChange={(e) => onChangeNotes(e.target.value)}
                placeholder="Optional estimate source or adjustment note"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              {isCpp ? "Save CPP" : "Save OAS"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CustomPensionModal(props: {
  mode: "add" | "edit";
  editingItem: FireCustomPensionItem | null;
  adults: FirePerson[];
  currency: string;
  currentYear: number;
  draftPersonId: string;
  draftName: string;
  draftAmount: string;
  draftStartAge: string;
  draftEndAge: string;
  draftInflationIndexed: boolean;
  draftNotes: string;
  onChangePersonId: (val: string) => void;
  onChangeName: (val: string) => void;
  onChangeAmount: (val: string) => void;
  onChangeStartAge: (val: string) => void;
  onChangeEndAge: (val: string) => void;
  onChangeInflationIndexed: (val: boolean) => void;
  onChangeNotes: (val: string) => void;
  getRefBirthYear: (personId?: string | null) => number;
  fmt: (n: number) => string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: (id: string) => void;
}) {
  const customPersonId = useId();
  const customNameId = useId();
  const customAmountId = useId();
  const customStartAgeId = useId();
  const customEndAgeId = useId();
  const customNotesId = useId();

  const refBirthYear = props.getRefBirthYear(
    props.draftPersonId || props.adults[0]?.id,
  );
  const startYearHint = formatAgeYearHint(props.draftStartAge, refBirthYear);
  const endYearHint = formatAgeYearHint(props.draftEndAge, refBirthYear);
  const isEdit = props.mode === "edit" && props.editingItem;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-custom-pension-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="fire-custom-pension-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {props.mode === "add" ? "Add Pension Plan" : "Edit Pension Plan"}
            </h2>
            {isEdit && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {props.fmt(isEdit.annualAmount)}/yr · Starts age{" "}
                {isEdit.startAge} (
                {formatYearForAge(
                  props.getRefBirthYear(isEdit.personId),
                  isEdit.startAge,
                )}
                )
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={props.onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div>
              <label
                htmlFor={customPersonId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Person
              </label>
              <select
                id={customPersonId}
                aria-label="Select person for pension plan"
                value={props.draftPersonId}
                onChange={(e) => props.onChangePersonId(e.target.value)}
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {props.adults.map((person) => {
                  const fallback =
                    person.role === "primary"
                      ? "Primary Planner"
                      : "Spouse / Partner";
                  return (
                    <option key={person.id} value={person.id}>
                      {person.name || fallback} (Age{" "}
                      {calculateAgeFromBirthYear(
                        person.birthYear,
                        props.currentYear,
                      )}
                      , {props.currentYear})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label
                htmlFor={customNameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Pension Plan Name
              </label>
              <input
                id={customNameId}
                type="text"
                required
                autoFocus
                value={props.draftName}
                onChange={(e) => props.onChangeName(e.target.value)}
                placeholder="e.g. Defined Benefit Pension, OMERS, Annuity"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor={customAmountId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Annual Amount ({props.currency})
                </label>
                <NumericInput
                  id={customAmountId}
                  min={0}
                  step="any"
                  required
                  allowEmpty
                  placeholder="0"
                  ariaLabel="Annual custom pension amount"
                  value={parseOptionalNumber(props.draftAmount)}
                  onChange={(val) => props.onChangeAmount(String(val))}
                  onEmpty={() => props.onChangeAmount("")}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
              </div>
              <div>
                <label
                  htmlFor={customStartAgeId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Starting Age
                </label>
                <NumericInput
                  id={customStartAgeId}
                  min={18}
                  max={100}
                  step={1}
                  required
                  allowEmpty
                  noPrivacy
                  ariaLabel="Starting age"
                  value={parseOptionalNumber(props.draftStartAge)}
                  onChange={(val) =>
                    props.onChangeStartAge(String(Math.round(val)))
                  }
                  onEmpty={() => props.onChangeStartAge("")}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
                {startYearHint !== null && (
                  <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                    Year {startYearHint}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor={customEndAgeId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  End Age (Optional)
                </label>
                <NumericInput
                  id={customEndAgeId}
                  min={18}
                  max={120}
                  step={1}
                  allowEmpty
                  noPrivacy
                  placeholder="Lifetime"
                  ariaLabel="Optional end age"
                  value={parseOptionalNumber(props.draftEndAge)}
                  onChange={(val) =>
                    props.onChangeEndAge(String(Math.round(val)))
                  }
                  onEmpty={() => props.onChangeEndAge("")}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                {endYearHint !== null && (
                  <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                    Year {endYearHint}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor={customNotesId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id={customNotesId}
                type="text"
                value={props.draftNotes}
                onChange={(e) => props.onChangeNotes(e.target.value)}
                placeholder="Optional bridge benefit or survivor note"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={props.draftInflationIndexed}
                  onChange={(e) =>
                    props.onChangeInflationIndexed(e.target.checked)
                  }
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                />
                <span>Inflation-indexed</span>
              </label>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {isEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = isEdit.id;
                    props.onClose();
                    props.onDelete(targetId);
                  }}
                  className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={props.onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!props.draftName.trim()}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {props.mode === "add" ? "Add Pension" : "Save Pension"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function WindfallModal(props: {
  mode: "add" | "edit";
  editingItem: FireWindfallIncomeItem | null;
  adults: FirePerson[];
  currency: string;
  currentYear: number;
  draftName: string;
  draftPersonId: string;
  draftYear: number;
  draftAmount: string;
  draftInflationIndexed: boolean;
  draftNotes: string;
  onChangeName: (val: string) => void;
  onChangePersonId: (val: string) => void;
  onChangeYear: (val: number) => void;
  onChangeAmount: (val: string) => void;
  onChangeInflationIndexed: (val: boolean) => void;
  onChangeNotes: (val: string) => void;
  formatAgeTagForYear: (
    personId: string | null | undefined,
    year: number,
  ) => string;
  fmt: (n: number) => string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: (id: string) => void;
}) {
  const wfNameId = useId();
  const wfPersonId = useId();
  const wfYearId = useId();
  const wfAmountId = useId();
  const wfNotesId = useId();
  const isEdit = props.mode === "edit" && props.editingItem;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-windfall-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Gem className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h2
                id="fire-windfall-modal-title"
                className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
              >
                {props.mode === "add" ? "Add Windfall" : "Edit Windfall"}
              </h2>
              {isEdit && (
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                  {props.fmt(isEdit.amount)} in {isEdit.year} (
                  {props.formatAgeTagForYear(isEdit.personId, isEdit.year)})
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={props.onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-3.5 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <div>
              <label
                htmlFor={wfNameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
              >
                Name / Description
              </label>
              <input
                id={wfNameId}
                type="text"
                required
                autoFocus
                value={props.draftName}
                onChange={(e) => props.onChangeName(e.target.value)}
                placeholder="e.g. Inheritance, Home Sale, Stock Vesting"
                className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor={wfPersonId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Recipient
                </label>
                <select
                  id={wfPersonId}
                  aria-label="Windfall recipient"
                  value={props.draftPersonId}
                  onChange={(e) => props.onChangePersonId(e.target.value)}
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="">Household</option>
                  {props.adults.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name ||
                        (p.role === "primary" ? "Primary Planner" : "Spouse")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={wfYearId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Year
                </label>
                <YearInput
                  id={wfYearId}
                  value={props.draftYear}
                  min={1950}
                  max={2200}
                  defaultStepYear={props.currentYear + 1}
                  ariaLabel="Windfall year"
                  onChange={(next) =>
                    props.onChangeYear(next ?? props.currentYear)
                  }
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <label
                  htmlFor={wfAmountId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
                >
                  Amount ({props.currency})
                </label>
                <NumericInput
                  id={wfAmountId}
                  min={0}
                  step="any"
                  required
                  allowEmpty
                  placeholder="0"
                  ariaLabel="Windfall amount"
                  value={parseOptionalNumber(props.draftAmount)}
                  onChange={(val) => props.onChangeAmount(String(val))}
                  onEmpty={() => props.onChangeAmount("")}
                  className="w-full"
                  inputClassName="min-h-[34px] rounded-xl px-2 py-1 text-xs sm:text-sm text-right"
                />
              </div>
            </div>

            <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right -mt-1">
              {props.formatAgeTagForYear(
                props.draftPersonId || null,
                props.draftYear,
              )}{" "}
              in {props.draftYear}
            </p>

            <div>
              <label
                htmlFor={wfNotesId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5"
              >
                Notes (Optional)
              </label>
              <input
                id={wfNotesId}
                type="text"
                value={props.draftNotes}
                onChange={(e) => props.onChangeNotes(e.target.value)}
                placeholder="Optional details or tax assumption"
                className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={props.draftInflationIndexed}
                onChange={(e) =>
                  props.onChangeInflationIndexed(e.target.checked)
                }
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
              />
              <span>Today&apos;s dollars (inflation-indexed)</span>
            </label>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {isEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = isEdit.id;
                    props.onClose();
                    props.onDelete(targetId);
                  }}
                  className="min-h-[32px] px-2 py-1 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-1.5 ml-auto">
              <button
                type="button"
                onClick={props.onClose}
                className="min-h-[32px] px-3 py-1 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!props.draftName.trim()}
                className="min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {props.mode === "add" ? "Add Windfall" : "Save Windfall"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
