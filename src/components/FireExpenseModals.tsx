import { ArrowDownRight, Plus, Trash2, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useState } from "react";
import type {
  FireAnnualExpenseItem,
  FireAssumptions,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
  FirePerson,
  FireTaxBaseMode,
  FireTaxBracket,
} from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  computePeriodicLifetimeStats,
  resolvePeriodicIsRecurring,
} from "../utils/fireExpenseWorksheet";
import {
  build2026ProvincialAverageTaxBrackets,
  CANADIAN_PROVINCES_2026,
  type CanadianProvinceCode,
  computeAnnualTax,
  DEFAULT_TAX_SPLIT_PRIMARY_PCT,
  getTaxBaseMode,
  getTaxBaseModeShortLabel,
  getTaxSplitPrimaryPct,
  normalizeTaxBrackets,
} from "../utils/fireTax";
import { NumericInput } from "./NumericInput";
import { PersonBadge } from "./PersonBadge";
import { YearInput } from "./YearInput";

interface DraftTaxBracketRow {
  id: string;
  upToAmount: string;
  isTop: boolean;
  ratePct: string;
}

function toDraftBracketRows(brackets: FireTaxBracket[]): DraftTaxBracketRow[] {
  return brackets.map((b) => ({
    id: b.id,
    upToAmount: b.upToAmount !== null ? String(Math.round(b.upToAmount)) : "",
    isTop: b.upToAmount === null,
    ratePct: String(b.ratePct),
  }));
}

function resolvePeriodicLimitMode(
  item: FirePeriodicExpenseItem,
  isRecurring: boolean,
): "unlimited" | "occurrences" | "endYear" {
  if (!isRecurring) return "unlimited";
  if (
    item.occurrences != null &&
    Number.isFinite(item.occurrences) &&
    item.occurrences >= 1
  ) {
    return "occurrences";
  }
  if (item.endYear != null && Number.isFinite(item.endYear)) {
    return "endYear";
  }
  return "unlimited";
}

function clampOccurrences(raw: string): number {
  const parsed = Number(raw.trim());
  const base = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  return Math.min(200, Math.max(1, Math.round(base)));
}

function parsePeriodicDraft(draft: {
  name: string;
  cost: string;
  isRecurring: boolean;
  freq: string;
  startYear: number;
  limitMode: "unlimited" | "occurrences" | "endYear";
  occurrences: string;
  endYear: number | null;
  notes: string;
}) {
  const estimatedCost = Math.max(0, Number(draft.cost) || 0);
  const startingYear = Math.round(draft.startYear || new Date().getFullYear());
  const frequencyYears = draft.isRecurring
    ? Math.max(1, Math.min(100, Math.round(Number(draft.freq) || 1)))
    : 1;
  const occurrences = !draft.isRecurring
    ? 1
    : draft.limitMode === "occurrences"
      ? clampOccurrences(draft.occurrences)
      : null;
  const endYear =
    draft.isRecurring &&
    draft.limitMode === "endYear" &&
    draft.endYear != null &&
    Number.isFinite(draft.endYear)
      ? Math.max(startingYear, Math.round(draft.endYear))
      : null;
  return {
    name: draft.name.trim(),
    estimatedCost,
    isRecurring: draft.isRecurring,
    frequencyYears,
    startingYear,
    occurrences,
    endYear,
    notes: draft.notes.trim(),
  };
}

function formatPeriodicEditSubtitle(
  item: FirePeriodicExpenseItem,
  fmt: (val: number) => string,
): string {
  if (!resolvePeriodicIsRecurring(item)) {
    return `One-time ${fmt(item.estimatedCost)} in ${item.startingYear}`;
  }
  const occPart =
    item.occurrences != null ? ` · ${Math.round(item.occurrences)}×` : "";
  const endPart =
    item.endYear != null ? ` · Until ${Math.round(item.endYear)}` : "";
  return `${fmt(item.estimatedCost)} every ${item.frequencyYears} yrs · Starts ${item.startingYear}${occPart}${endPart}`;
}

export function AnnualExpenseModal({
  mode,
  item,
  currency,
  fmt,
  onClose,
  onUpdateWorksheet,
  onDelete,
  onMoveToPeriodic,
}: {
  mode: "add" | "edit" | null;
  item: FireAnnualExpenseItem | null;
  currency: string;
  fmt: (val: number) => string;
  onClose: () => void;
  onUpdateWorksheet: (
    updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
    label?: string,
  ) => void;
  onDelete: (id: string) => void;
  onMoveToPeriodic: (item: FireAnnualExpenseItem) => void;
}) {
  const annNameId = useId();
  const annProjId = useId();
  const annNotesId = useId();
  const [draftName, setDraftName] = useState("");
  const [draftHistorical, setDraftHistorical] = useState(0);
  const [draftProjected, setDraftProjected] = useState("0");
  const [draftNotes, setDraftNotes] = useState("");

  useEffect(() => {
    if (!mode) return;
    if (mode === "edit" && item) {
      setDraftName(item.name);
      setDraftHistorical(item.historical12mAmount);
      setDraftProjected(String(item.projectedAnnualAmount));
      setDraftNotes(item.notes ?? "");
    } else {
      setDraftName("");
      setDraftHistorical(0);
      setDraftProjected("0");
      setDraftNotes("");
    }
  }, [mode, item]);

  if (!mode) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    const projectedAnnualAmount = Math.max(0, Number(draftProjected) || 0);
    const notes = draftNotes.trim();
    if (mode === "add") {
      const created: FireAnnualExpenseItem = {
        id: generateId("exp_ann"),
        name,
        historical12mAmount: 0,
        projectedAnnualAmount,
        notes,
      };
      onUpdateWorksheet(
        (prev) => ({ ...prev, annualItems: [...prev.annualItems, created] }),
        `Add annual expense "${name}"`,
      );
    } else if (item) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          annualItems: prev.annualItems.map((entry) =>
            entry.id === item.id
              ? { ...entry, name, projectedAnnualAmount, notes }
              : entry,
          ),
        }),
        `Update annual expense "${name}"`,
      );
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-annual-expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="fire-annual-expense-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {mode === "add" ? "Add Annual Expense" : "Edit Annual Expense"}
            </h2>
            {mode === "edit" && item && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Prev 12 mo actual: {fmt(item.historical12mAmount)}
              </p>
            )}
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
          onSubmit={handleSave}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div>
              <label
                htmlFor={annNameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Category / Expense Name
              </label>
              <input
                id={annNameId}
                type="text"
                required
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g., Housing, Groceries, Travel"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor={annProjId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Projected Annual Amount ({currency})
                </label>
                {mode === "edit" && draftHistorical > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftProjected(String(draftHistorical))}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Match 12m ({fmt(draftHistorical)})
                  </button>
                )}
              </div>
              <NumericInput
                id={annProjId}
                min={0}
                step={1}
                required
                value={
                  draftProjected.trim() === "" ? 0 : Number(draftProjected)
                }
                onChange={(val) => setDraftProjected(String(val))}
                className="w-full"
                inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
              />
            </div>

            <div>
              <label
                htmlFor={annNotesId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id={annNotesId}
                type="text"
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Optional note or adjustment reason"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div className="flex items-center gap-1">
              {mode === "edit" && item && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = item.id;
                      onClose();
                      onDelete(targetId);
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMoveToPeriodic(item);
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Move to Infrequent</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!draftName.trim()}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {mode === "add" ? "Add Expense" : "Save Expense"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function getInitialPeriodicDraft(
  mode: "add" | "edit",
  item: FirePeriodicExpenseItem | null,
  currentYear: number,
) {
  if (mode === "edit" && item) {
    const isRecurring = resolvePeriodicIsRecurring(item);
    return {
      name: item.name,
      cost: String(item.estimatedCost),
      isRecurring,
      freq: String(Math.max(1, item.frequencyYears || 5)),
      startYear: item.startingYear,
      limitMode: resolvePeriodicLimitMode(item, isRecurring),
      occurrences:
        item.occurrences != null &&
        Number.isFinite(item.occurrences) &&
        item.occurrences >= 1
          ? String(Math.round(item.occurrences))
          : "5",
      endYear:
        item.endYear != null && Number.isFinite(item.endYear)
          ? Math.round(item.endYear)
          : null,
      notes: item.notes ?? "",
    };
  }
  return {
    name: "",
    cost: "5000",
    isRecurring: false,
    freq: "5",
    startYear: currentYear + 1,
    limitMode: "unlimited" as const,
    occurrences: "5",
    endYear: null,
    notes: "",
  };
}

function buildNextPeriodicItems(
  prev: FirePeriodicExpenseItem[],
  mode: "add" | "edit",
  item: FirePeriodicExpenseItem | null,
  parsed: ReturnType<typeof parsePeriodicDraft>,
): FirePeriodicExpenseItem[] {
  if (mode === "add") {
    const created: FirePeriodicExpenseItem = {
      id: generateId("exp_per"),
      name: parsed.name,
      estimatedCost: parsed.estimatedCost,
      isRecurring: parsed.isRecurring,
      frequencyYears: parsed.frequencyYears,
      startingYear: parsed.startingYear,
      ...(parsed.occurrences !== null
        ? { occurrences: parsed.occurrences }
        : {}),
      ...(parsed.endYear !== null ? { endYear: parsed.endYear } : {}),
      notes: parsed.notes,
    };
    return [...prev, created];
  }
  if (!item) return prev;
  return prev.map((entry) =>
    entry.id === item.id ? { ...entry, ...parsed } : entry,
  );
}

function PeriodicRecurrenceSection({
  perFreqId,
  perOccId,
  perEndId,
  currentYear,
  draftIsRecurring,
  draftFreq,
  draftStartYear,
  draftLimitMode,
  draftOccurrences,
  draftEndYear,
  onToggleRecurring,
  onChangeFreq,
  onChangeLimitMode,
  onChangeOccurrences,
  onChangeEndYear,
}: {
  perFreqId: string;
  perOccId: string;
  perEndId: string;
  currentYear: number;
  draftIsRecurring: boolean;
  draftFreq: string;
  draftStartYear: number;
  draftLimitMode: "unlimited" | "occurrences" | "endYear";
  draftOccurrences: string;
  draftEndYear: number | null;
  onToggleRecurring: (next: boolean) => void;
  onChangeFreq: (next: string) => void;
  onChangeLimitMode: (next: "unlimited" | "occurrences" | "endYear") => void;
  onChangeOccurrences: (next: string) => void;
  onChangeEndYear: (next: number | null) => void;
}) {
  return (
    <div className="rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
      <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
        <div>
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
            Recurring expense
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            Enable if this outlay repeats every X years
          </span>
        </div>
        <input
          type="checkbox"
          checked={draftIsRecurring}
          onChange={(e) => onToggleRecurring(e.target.checked)}
          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/30 cursor-pointer shrink-0"
        />
      </label>

      {draftIsRecurring && (
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor={perFreqId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Repeat Every (Years)
              </label>
              <NumericInput
                id={perFreqId}
                min={1}
                max={100}
                step={1}
                noPrivacy
                required
                ariaLabel="Years between recurrence"
                value={
                  draftFreq.trim() === ""
                    ? 5
                    : Math.round(Number(draftFreq) || 1)
                }
                onChange={(val) =>
                  onChangeFreq(String(Math.max(1, Math.round(val))))
                }
                className="w-full"
                inputClassName="min-h-[36px] rounded-lg px-2.5 py-1.5 text-sm text-right"
              />
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Recurrence Ends
              </legend>
              <div className="grid grid-cols-3 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 min-h-[36px]">
                {(
                  [
                    { id: "unlimited" as const, label: "None" },
                    { id: "occurrences" as const, label: "Count" },
                    { id: "endYear" as const, label: "End Yr" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeLimitMode(opt.id);
                      if (opt.id === "endYear" && draftEndYear == null) {
                        onChangeEndYear(
                          (draftStartYear || currentYear) +
                            Math.max(1, Math.round(Number(draftFreq) || 5)) * 2,
                        );
                      }
                    }}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      draftLimitMode === opt.id
                        ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          {draftLimitMode === "occurrences" && (
            <div>
              <label
                htmlFor={perOccId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Number of Occurrences
              </label>
              <NumericInput
                id={perOccId}
                min={1}
                max={200}
                step={1}
                noPrivacy
                required
                ariaLabel="Number of occurrences"
                value={
                  draftOccurrences.trim() === ""
                    ? 1
                    : clampOccurrences(draftOccurrences)
                }
                onChange={(val) =>
                  onChangeOccurrences(String(Math.max(1, Math.round(val))))
                }
                className="w-full"
                inputClassName="min-h-[36px] rounded-lg px-2.5 py-1.5 text-sm text-right"
              />
            </div>
          )}

          {draftLimitMode === "endYear" && (
            <div>
              <label
                htmlFor={perEndId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                End Year
              </label>
              <YearInput
                id={perEndId}
                value={draftEndYear}
                min={draftStartYear || 1970}
                max={2150}
                defaultStepYear={
                  (draftStartYear || currentYear) +
                  Math.max(1, Math.round(Number(draftFreq) || 5))
                }
                ariaLabel="Recurrence end year"
                onChange={onChangeEndYear}
                className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PeriodicExpenseModal({
  mode,
  item,
  currency,
  currentYear,
  fullHorizonYears,
  fmt,
  onClose,
  onUpdateWorksheet,
  onDelete,
}: {
  mode: "add" | "edit" | null;
  item: FirePeriodicExpenseItem | null;
  currency: string;
  currentYear: number;
  fullHorizonYears: number;
  fmt: (val: number) => string;
  onClose: () => void;
  onUpdateWorksheet: (
    updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
    label?: string,
  ) => void;
  onDelete: (id: string) => void;
}) {
  const perNameId = useId();
  const perCostId = useId();
  const perStartId = useId();
  const perFreqId = useId();
  const perOccId = useId();
  const perEndId = useId();
  const perNotesId = useId();
  const [draftName, setDraftName] = useState("");
  const [draftCost, setDraftCost] = useState("5000");
  const [draftIsRecurring, setDraftIsRecurring] = useState(false);
  const [draftFreq, setDraftFreq] = useState("5");
  const [draftStartYear, setDraftStartYear] = useState(currentYear + 1);
  const [draftLimitMode, setDraftLimitMode] = useState<
    "unlimited" | "occurrences" | "endYear"
  >("unlimited");
  const [draftOccurrences, setDraftOccurrences] = useState("5");
  const [draftEndYear, setDraftEndYear] = useState<number | null>(null);
  const [draftNotes, setDraftNotes] = useState("");

  useEffect(() => {
    if (!mode) return;
    const init = getInitialPeriodicDraft(mode, item, currentYear);
    setDraftName(init.name);
    setDraftCost(init.cost);
    setDraftIsRecurring(init.isRecurring);
    setDraftFreq(init.freq);
    setDraftStartYear(init.startYear);
    setDraftLimitMode(init.limitMode);
    setDraftOccurrences(init.occurrences);
    setDraftEndYear(init.endYear);
    setDraftNotes(init.notes);
  }, [mode, item, currentYear]);

  const previewStats = useMemo(() => {
    const parsed = parsePeriodicDraft({
      name: draftName || "Preview",
      cost: draftCost,
      isRecurring: draftIsRecurring,
      freq: draftFreq,
      startYear: draftStartYear || currentYear,
      limitMode: draftLimitMode,
      occurrences: draftOccurrences,
      endYear: draftEndYear,
      notes: draftNotes,
    });
    return computePeriodicLifetimeStats(
      { id: "preview", ...parsed },
      { currentYear, lifespanYears: fullHorizonYears },
    );
  }, [
    currentYear,
    draftCost,
    draftEndYear,
    draftFreq,
    draftIsRecurring,
    draftLimitMode,
    draftName,
    draftNotes,
    draftOccurrences,
    draftStartYear,
    fullHorizonYears,
  ]);

  if (!mode) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePeriodicDraft({
      name: draftName,
      cost: draftCost,
      isRecurring: draftIsRecurring,
      freq: draftFreq,
      startYear: draftStartYear,
      limitMode: draftLimitMode,
      occurrences: draftOccurrences,
      endYear: draftEndYear,
      notes: draftNotes,
    });
    if (!parsed.name) return;

    const actionLabel =
      mode === "add"
        ? `Add infrequent expense "${parsed.name}"`
        : `Update infrequent expense "${parsed.name}"`;
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        periodicItems: buildNextPeriodicItems(
          prev.periodicItems,
          mode,
          item,
          parsed,
        ),
      }),
      actionLabel,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-periodic-expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="fire-periodic-expense-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {mode === "add"
                ? "Add Infrequent Expense"
                : "Edit Infrequent Expense"}
            </h2>
            {mode === "edit" && item && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {formatPeriodicEditSubtitle(item, fmt)}
              </p>
            )}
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
          onSubmit={handleSave}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div>
              <label
                htmlFor={perNameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Expense Name
              </label>
              <input
                id={perNameId}
                type="text"
                required
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g., Vehicle Replacement, Roof Repairs"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={perCostId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Estimated Amount ({currency})
                </label>
                <NumericInput
                  id={perCostId}
                  min={0}
                  step={1}
                  required
                  value={draftCost.trim() === "" ? 0 : Number(draftCost)}
                  onChange={(val) => setDraftCost(String(val))}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
              </div>

              <div>
                <label
                  htmlFor={perStartId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  {draftIsRecurring ? "Starting Year" : "Year"}
                </label>
                <YearInput
                  id={perStartId}
                  value={draftStartYear}
                  min={1970}
                  max={2150}
                  ariaLabel={
                    draftIsRecurring ? "Starting year" : "Expense year"
                  }
                  onChange={(next) => {
                    if (next !== null) setDraftStartYear(next);
                  }}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>
            </div>

            <PeriodicRecurrenceSection
              perFreqId={perFreqId}
              perOccId={perOccId}
              perEndId={perEndId}
              currentYear={currentYear}
              draftIsRecurring={draftIsRecurring}
              draftFreq={draftFreq}
              draftStartYear={draftStartYear}
              draftLimitMode={draftLimitMode}
              draftOccurrences={draftOccurrences}
              draftEndYear={draftEndYear}
              onToggleRecurring={(next) => {
                setDraftIsRecurring(next);
                if (next && (!draftFreq || Number(draftFreq) < 1)) {
                  setDraftFreq("5");
                }
              }}
              onChangeFreq={setDraftFreq}
              onChangeLimitMode={setDraftLimitMode}
              onChangeOccurrences={setDraftOccurrences}
              onChangeEndYear={setDraftEndYear}
            />

            <div>
              <label
                htmlFor={perNotesId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id={perNotesId}
                type="text"
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Optional note or timing details"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="rounded-xl bg-white dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 text-xs">
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {previewStats.isRecurring
                  ? `${previewStats.occurrencesInLifespan}× in lifespan${previewStats.lastYear !== null ? ` (last: ${previewStats.lastYear})` : ""}`
                  : `One-time in ${Math.round(draftStartYear || currentYear)}`}
              </span>
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-3 gap-y-0.5 font-mono tabular-nums">
                <span className="text-[11px] text-slate-600 dark:text-slate-300">
                  Lifetime: {fmt(previewStats.lifetimeCost)}
                </span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  {fmt(previewStats.annualAmortized)}/yr (over{" "}
                  {previewStats.amortizedYears} yrs)
                </span>
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {mode === "edit" && item && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = item.id;
                    onClose();
                    onDelete(targetId);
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
                onClick={onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!draftName.trim()}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {mode === "add" ? "Add Item" : "Save Item"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function TaxBracketsEditor({
  currency,
  draftTaxBrackets,
  selectedProvince,
  onSelectProvince,
  onPopulateProvince,
  onUpdateRow,
  onAddBracket,
  onRemoveBracket,
  onClearBrackets,
}: {
  currency: string;
  draftTaxBrackets: DraftTaxBracketRow[];
  selectedProvince: CanadianProvinceCode;
  onSelectProvince: (code: CanadianProvinceCode) => void;
  onPopulateProvince: () => void;
  onUpdateRow: (id: string, patch: Partial<DraftTaxBracketRow>) => void;
  onAddBracket: () => void;
  onRemoveBracket: (id: string) => void;
  onClearBrackets: () => void;
}) {
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Set the average tax rate (%) applied when the annual taxable amount (in
        today&apos;s dollars) falls within each bracket.
      </p>

      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 p-2.5">
        <label
          htmlFor="fire-tax-province-select"
          className="text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0"
        >
          2026 Canadian Rates:
        </label>
        <select
          id="fire-tax-province-select"
          value={selectedProvince}
          onChange={(e) =>
            onSelectProvince(e.target.value as CanadianProvinceCode)
          }
          className="flex-1 min-w-[150px] min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
        >
          {CANADIAN_PROVINCES_2026.map((prov) => (
            <option key={prov.code} value={prov.code}>
              {prov.name} ({prov.code})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onPopulateProvince}
          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap transition-colors cursor-pointer"
        >
          Populate 2026 Rates
        </button>
      </div>

      {draftTaxBrackets.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#161D22] border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center space-y-1">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
            No tax brackets configured
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Populate from a 2026 Canadian province above or click Add Bracket
            below.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
          <div className="px-3 py-1.5 bg-slate-50/80 dark:bg-slate-900/50 grid grid-cols-12 gap-2 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
            <span className="col-span-6">Annual Base Up To ({currency})</span>
            <span className="col-span-5 text-right">Avg Tax Rate (%)</span>
            <span className="col-span-1" />
          </div>

          {draftTaxBrackets.map((row) => (
            <div
              key={row.id}
              className="px-3 py-2 grid grid-cols-12 gap-2 items-center"
            >
              <div className="col-span-6">
                {row.isTop ? (
                  <div className="min-h-[34px] px-2.5 flex items-center rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Above highest bracket
                  </div>
                ) : (
                  <NumericInput
                    min={0}
                    step={1000}
                    required
                    ariaLabel="Bracket upper threshold"
                    value={
                      row.upToAmount.trim() === "" ? 0 : Number(row.upToAmount)
                    }
                    onChange={(val) =>
                      onUpdateRow(row.id, { upToAmount: String(val) })
                    }
                    className="w-full"
                    inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
                  />
                )}
              </div>

              <div className="col-span-5">
                <NumericInput
                  min={0}
                  max={75}
                  step={0.1}
                  noPrivacy
                  required
                  ariaLabel="Average tax rate percentage"
                  value={row.ratePct.trim() === "" ? 0 : Number(row.ratePct)}
                  onChange={(val) =>
                    onUpdateRow(row.id, { ratePct: String(val) })
                  }
                  className="w-full"
                  inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
                />
              </div>

              <div className="col-span-1 flex justify-end">
                {!row.isTop && (
                  <button
                    type="button"
                    onClick={() => onRemoveBracket(row.id)}
                    aria-label="Remove tax bracket"
                    title="Remove bracket"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onAddBracket}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Bracket
        </button>
        {draftTaxBrackets.length > 0 && (
          <button
            type="button"
            onClick={onClearBrackets}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
          >
            Clear brackets
          </button>
        )}
      </div>
    </div>
  );
}

function TaxSplittingSection({
  draftIncomeSplitting,
  draftUseBrackets,
  parsedSplitPrimaryPct,
  householdPeople,
  primaryPerson,
  spousePerson,
  primaryPersonName,
  spousePersonName,
  onToggleSplitting,
  onChangeSplitPct,
}: {
  draftIncomeSplitting: boolean;
  draftUseBrackets: boolean;
  parsedSplitPrimaryPct: number;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  primaryPersonName: string;
  spousePersonName: string | null;
  onToggleSplitting: (enabled: boolean) => void;
  onChangeSplitPct: (val: string) => void;
}) {
  const splitPrimaryId = useId();
  const splitSpouseId = useId();

  return (
    <div className="space-y-2.5 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            Income Splitting Across Spouses
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            Splits the taxable base between two spouses before applying tax
            brackets
          </span>
        </div>
        <fieldset
          aria-label="Income splitting mode"
          className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 shrink-0 m-0"
        >
          <button
            type="button"
            onClick={() => onToggleSplitting(false)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              !draftIncomeSplitting
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Off
          </button>
          <button
            type="button"
            onClick={() => onToggleSplitting(true)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              draftIncomeSplitting
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Split
          </button>
        </fieldset>
      </div>

      {draftIncomeSplitting && (
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Split Ratio ({primaryPersonName} / {spousePersonName ?? "Spouse"})
            </span>
            <div className="flex items-center gap-1">
              {[50, 60, 70, 80].map((pct) => {
                const active = Math.abs(parsedSplitPrimaryPct - pct) < 0.01;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onChangeSplitPct(String(pct))}
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums font-medium border transition-colors cursor-pointer ${
                      active
                        ? "bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-700 dark:text-blue-300"
                        : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {pct}/{100 - pct}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label="Income split slider for primary spouse"
            value={parsedSplitPrimaryPct}
            onChange={(e) => onChangeSplitPct(e.target.value)}
            className="w-full accent-blue-600 cursor-pointer"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor={splitPrimaryId}
                className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 truncate"
              >
                <PersonBadge
                  person={primaryPerson}
                  people={householdPeople}
                  iconClassName="w-3 h-3 shrink-0"
                  className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                >
                  {primaryPersonName} (%)
                </PersonBadge>
              </label>
              <NumericInput
                id={splitPrimaryId}
                min={0}
                max={100}
                step={1}
                noPrivacy
                ariaLabel={`${primaryPersonName} income split percentage`}
                value={parsedSplitPrimaryPct}
                onChange={(val) => onChangeSplitPct(String(val))}
                className="w-full"
                inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
              />
            </div>
            <div>
              <label
                htmlFor={splitSpouseId}
                className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 truncate"
              >
                <PersonBadge
                  person={spousePerson}
                  people={householdPeople}
                  iconClassName="w-3 h-3 shrink-0"
                  className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                >
                  {spousePersonName ?? "Spouse"} (%)
                </PersonBadge>
              </label>
              <NumericInput
                id={splitSpouseId}
                min={0}
                max={100}
                step={1}
                noPrivacy
                ariaLabel={`${spousePersonName ?? "Spouse"} income split percentage`}
                value={Math.round((100 - parsedSplitPrimaryPct) * 10) / 10}
                onChange={(val) => {
                  const clamped = Math.min(
                    100,
                    Math.max(0, Math.round(val * 10) / 10),
                  );
                  onChangeSplitPct(
                    String(Math.round((100 - clamped) * 10) / 10),
                  );
                }}
                className="w-full"
                inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
              />
            </div>
          </div>

          {!draftUseBrackets && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
              Note: With a single flat rate, splitting leaves the total tax
              unchanged. Switch to Tax Brackets above to see progressive bracket
              savings.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function TaxSettingsModal({
  open,
  currency,
  assumptions,
  currentAnnualIncome,
  combinedAnnualExpenses,
  householdPeople,
  primaryPerson,
  spousePerson,
  primaryPersonName,
  spousePersonName,
  fmt,
  onClose,
  onUpdateAssumptions,
}: {
  open: boolean;
  currency: string;
  assumptions: FireAssumptions;
  currentAnnualIncome: number;
  combinedAnnualExpenses: number;
  householdPeople: FirePerson[];
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  primaryPersonName: string;
  spousePersonName: string | null;
  fmt: (val: number) => string;
  onClose: () => void;
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
}) {
  const taxRateId = useId();
  const [draftTaxDragPct, setDraftTaxDragPct] = useState(
    String(assumptions.retirementTaxRatePct),
  );
  const [draftTaxBaseMode, setDraftTaxBaseMode] = useState<FireTaxBaseMode>(
    getTaxBaseMode(assumptions),
  );
  const [draftUseBrackets, setDraftUseBrackets] = useState(
    Boolean(assumptions.taxBracketsEnabled),
  );
  const [draftTaxBrackets, setDraftTaxBrackets] = useState<
    DraftTaxBracketRow[]
  >([]);
  const [draftIncomeSplitting, setDraftIncomeSplitting] = useState(
    Boolean(assumptions.taxIncomeSplittingEnabled),
  );
  const [draftSplitPrimaryPct, setDraftSplitPrimaryPct] = useState(
    String(getTaxSplitPrimaryPct(assumptions)),
  );
  const [selectedProvince, setSelectedProvince] =
    useState<CanadianProvinceCode>("ON");

  useEffect(() => {
    if (!open) return;
    setDraftTaxDragPct(String(assumptions.retirementTaxRatePct));
    setDraftTaxBaseMode(getTaxBaseMode(assumptions));
    setDraftUseBrackets(Boolean(assumptions.taxBracketsEnabled));
    setDraftTaxBrackets(
      toDraftBracketRows(normalizeTaxBrackets(assumptions.taxBrackets)),
    );
    setDraftIncomeSplitting(Boolean(assumptions.taxIncomeSplittingEnabled));
    setDraftSplitPrimaryPct(String(getTaxSplitPrimaryPct(assumptions)));
  }, [open, assumptions]);

  const parsedDraftBrackets = useMemo<FireTaxBracket[]>(() => {
    const raw: FireTaxBracket[] = draftTaxBrackets.map((r) => ({
      id: r.id,
      upToAmount: r.isTop ? null : Math.max(0, Number(r.upToAmount) || 0),
      ratePct: Math.min(75, Math.max(0, Number(r.ratePct) || 0)),
    }));
    return normalizeTaxBrackets(raw);
  }, [draftTaxBrackets]);

  const parsedSplitPrimaryPct = useMemo(() => {
    const parsed = Number(draftSplitPrimaryPct);
    if (!Number.isFinite(parsed)) return DEFAULT_TAX_SPLIT_PRIMARY_PCT;
    return Math.min(100, Math.max(0, Math.round(parsed * 10) / 10));
  }, [draftSplitPrimaryPct]);

  const previewTaxCalc = useMemo(() => {
    const safeFlat = Math.min(75, Math.max(0, Number(draftTaxDragPct) || 0));
    return computeAnnualTax(
      {
        retirementTaxRatePct: safeFlat,
        taxBaseMode: draftTaxBaseMode,
        taxBracketsEnabled: draftUseBrackets,
        taxBrackets: parsedDraftBrackets,
        taxIncomeSplittingEnabled: draftIncomeSplitting,
        taxSplitPrimaryPct: parsedSplitPrimaryPct,
      },
      currentAnnualIncome,
      combinedAnnualExpenses,
      1,
    );
  }, [
    combinedAnnualExpenses,
    currentAnnualIncome,
    draftIncomeSplitting,
    draftTaxBaseMode,
    draftTaxDragPct,
    draftUseBrackets,
    parsedDraftBrackets,
    parsedSplitPrimaryPct,
  ]);

  if (!open) return null;

  const handleAddDraftBracket = () => {
    const finite = draftTaxBrackets.filter((r) => !r.isTop);
    const maxCap = finite.reduce(
      (mx, r) => Math.max(mx, Number(r.upToAmount) || 0),
      0,
    );
    const nextCap = maxCap > 0 ? maxCap + 50000 : 50000;
    const topRow = draftTaxBrackets.find((r) => r.isTop);
    const lastFiniteRate =
      finite.length > 0
        ? Number(finite[finite.length - 1].ratePct) || 15
        : Number(draftTaxDragPct) || 12;
    const topRate = topRow
      ? Number(topRow.ratePct) || 30
      : Math.min(75, lastFiniteRate + 10);
    const suggestedRate = Math.min(
      75,
      Math.round(((lastFiniteRate + topRate) / 2) * 10) / 10,
    );
    const newRow: DraftTaxBracketRow = {
      id: generateId("tb"),
      upToAmount: String(nextCap),
      isTop: false,
      ratePct: String(suggestedRate),
    };
    if (topRow) {
      const topIdx = draftTaxBrackets.findIndex((r) => r.id === topRow.id);
      const next = [...draftTaxBrackets];
      next.splice(topIdx, 0, newRow);
      setDraftTaxBrackets(next);
    } else {
      setDraftTaxBrackets([
        ...draftTaxBrackets,
        newRow,
        {
          id: generateId("tb_top"),
          upToAmount: "",
          isTop: true,
          ratePct: String(topRate),
        },
      ]);
    }
  };

  const handleRemoveDraftBracket = (id: string) => {
    setDraftTaxBrackets((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length === 1 && remaining[0].isTop ? [] : remaining;
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(draftTaxDragPct);
    const safePct = Number.isFinite(parsed)
      ? Math.min(75, Math.max(0, parsed))
      : 0;
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        retirementTaxRatePct: safePct,
        taxBaseMode: draftTaxBaseMode,
        taxBracketsEnabled: draftUseBrackets,
        taxBrackets: parsedDraftBrackets,
        taxIncomeSplittingEnabled: draftIncomeSplitting,
        taxSplitPrimaryPct: parsedSplitPrimaryPct,
      }),
      "Update income tax settings",
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-tax-drag-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="fire-tax-drag-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              Edit Income Tax Drag
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Configure average tax rate(s) and what annual base tax applies to
              across projections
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
          onSubmit={handleSave}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
            <fieldset className="border-0 p-0 m-0">
              <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Apply Tax To
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "income" as const, title: "Total Annual Income" },
                    { id: "expenses" as const, title: "Total Annual Expenses" },
                    {
                      id: "higher_of_income_or_expenses" as const,
                      title: "Higher of Annual Total Income or Expenses",
                    },
                  ] as const
                ).map((opt) => {
                  const active = draftTaxBaseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftTaxBaseMode(opt.id)}
                      aria-pressed={active}
                      className={`text-left rounded-xl border px-2.5 py-2 transition-colors cursor-pointer ${
                        active
                          ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 dark:border-blue-500"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <div
                        className={`text-xs font-semibold leading-snug ${
                          active
                            ? "text-blue-700 dark:text-blue-300"
                            : "text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {opt.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Average Tax Rate Method
                </span>
                <fieldset
                  aria-label="Tax rate method"
                  className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 m-0"
                >
                  <button
                    type="button"
                    onClick={() => setDraftUseBrackets(false)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      !draftUseBrackets
                        ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    Single Rate
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftUseBrackets(true)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      draftUseBrackets
                        ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    Tax Brackets
                  </button>
                </fieldset>
              </div>

              {!draftUseBrackets ? (
                <div>
                  <label
                    htmlFor={taxRateId}
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Single Average Tax Rate (%)
                  </label>
                  <NumericInput
                    id={taxRateId}
                    min={0}
                    max={75}
                    step={0.5}
                    noPrivacy
                    required
                    autoFocus
                    value={
                      draftTaxDragPct.trim() === ""
                        ? 0
                        : Number(draftTaxDragPct)
                    }
                    onChange={(val) => setDraftTaxDragPct(String(val))}
                    className="w-full"
                    inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                  />
                </div>
              ) : (
                <TaxBracketsEditor
                  currency={currency}
                  draftTaxBrackets={draftTaxBrackets}
                  selectedProvince={selectedProvince}
                  onSelectProvince={setSelectedProvince}
                  onPopulateProvince={() =>
                    setDraftTaxBrackets(
                      toDraftBracketRows(
                        build2026ProvincialAverageTaxBrackets(selectedProvince),
                      ),
                    )
                  }
                  onUpdateRow={(id, patch) =>
                    setDraftTaxBrackets((prev) =>
                      prev.map((r) => (r.id === id ? { ...r, ...patch } : r)),
                    )
                  }
                  onAddBracket={handleAddDraftBracket}
                  onRemoveBracket={handleRemoveDraftBracket}
                  onClearBrackets={() => setDraftTaxBrackets([])}
                />
              )}
            </div>

            <TaxSplittingSection
              draftIncomeSplitting={draftIncomeSplitting}
              draftUseBrackets={draftUseBrackets}
              parsedSplitPrimaryPct={parsedSplitPrimaryPct}
              householdPeople={householdPeople}
              primaryPerson={primaryPerson}
              spousePerson={spousePerson}
              primaryPersonName={primaryPersonName}
              spousePersonName={spousePersonName}
              onToggleSplitting={setDraftIncomeSplitting}
              onChangeSplitPct={setDraftSplitPrimaryPct}
            />

            <div className="rounded-xl bg-white dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>Annual Income (Current)</span>
                <span className="font-mono tabular-nums">
                  {fmt(currentAnnualIncome)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>Pre-tax Annual Expenses</span>
                <span className="font-mono tabular-nums">
                  {fmt(combinedAnnualExpenses)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>
                  Taxable Base ({getTaxBaseModeShortLabel(previewTaxCalc.mode)})
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {fmt(previewTaxCalc.taxableBaseReal)}
                </span>
              </div>
              {previewTaxCalc.incomeSplittingEnabled && (
                <div className="pt-1 pb-0.5 space-y-1 border-t border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <PersonBadge
                        person={primaryPerson}
                        people={householdPeople}
                        iconClassName="w-3 h-3 shrink-0"
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                      >
                        {primaryPersonName}
                      </PersonBadge>
                      <span className="truncate">
                        ({previewTaxCalc.primarySplitPct}% ·{" "}
                        {previewTaxCalc.primaryRatePct.toFixed(1)}%)
                      </span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {fmt(previewTaxCalc.primaryBaseReal)} →{" "}
                      {fmt(previewTaxCalc.primaryTaxReal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <PersonBadge
                        person={spousePerson}
                        people={householdPeople}
                        iconClassName="w-3 h-3 shrink-0"
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                      >
                        {spousePersonName ?? "Spouse"}
                      </PersonBadge>
                      <span className="truncate">
                        ({previewTaxCalc.spouseSplitPct}% ·{" "}
                        {previewTaxCalc.spouseRatePct.toFixed(1)}%)
                      </span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {fmt(previewTaxCalc.spouseBaseReal)} →{" "}
                      {fmt(previewTaxCalc.spouseTaxReal)}
                    </span>
                  </div>
                </div>
              )}
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between font-bold text-slate-900 dark:text-slate-50">
                <span>
                  Calculated Annual Income Tax (
                  {previewTaxCalc.effectiveRatePct.toFixed(1)}%
                  {previewTaxCalc.incomeSplittingEnabled ? " blended" : ""})
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                  {fmt(previewTaxCalc.taxReal)}/yr
                </span>
              </div>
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
              Save Tax Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
