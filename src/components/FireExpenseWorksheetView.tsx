import { CalendarClock, LayoutDashboard, Percent, Receipt } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Category, Transaction } from "../types/finance";
import type {
  FireAnnualExpenseItem,
  FireAssumptions,
  FireDocument,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
} from "../types/fire";
import { formatPeriodLabel } from "../utils/dateRange";
import { formatCurrency, generateId } from "../utils/defaults";
import {
  buildAnnualExpensesFromCashflow,
  buildAnnualExpenseTimeline,
  buildUpcomingPeriodicSchedule,
  computePeriodicAnnualAmortized,
  computePeriodicLifetimeStats,
  getLatest12LedgerMonthsPeriod,
  getPrevious12FullMonthsPeriod,
  summarizeExpenseWorksheet,
} from "../utils/fireExpenseWorksheet";
import { resolveProjectionInputs } from "../utils/fireProjection";
import {
  computeAnnualTax,
  getTaxBaseModeLabel,
  normalizeTaxBrackets,
} from "../utils/fireTax";
import type { FireExpenseSubTab } from "../utils/urlRouting";
import { ExpenseCompareActualsModal } from "./ExpenseCompareActualsModal";
import {
  type ExpenseOverviewDrilldownState,
  FireExpenseDrilldownPanel,
} from "./FireExpenseDrilldownPanel";
import {
  AnnualExpenseModal,
  PeriodicExpenseModal,
  TaxSettingsModal,
} from "./FireExpenseModals";
import {
  FireExpenseInfrequentTab,
  FireExpenseOverviewTab,
  FireExpenseRegularTab,
  FireExpenseTaxTab,
} from "./FireExpenseTabs";
import { type SubpageTabItem, SubpageTabs } from "./SubpageTabs";
import type { WorksheetPieSlice } from "./WorksheetPieChart";

const EXPENSE_SUBTABS: ReadonlyArray<SubpageTabItem<FireExpenseSubTab>> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "regular", label: "Regular Annual Expenses", icon: Receipt },
  { id: "infrequent", label: "Infrequent Expenses", icon: CalendarClock },
  { id: "tax", label: "Income Tax", icon: Percent },
];

function buildExpensePieSlices(params: {
  worksheet: FireExpenseWorksheet;
  showAmortizedInfrequent: boolean;
  currentYear: number;
  fullHorizonYears: number;
  pieTaxAmount: number;
  pieTaxRatePct: number;
  pieTaxModeLabel: string;
}): WorksheetPieSlice[] {
  const {
    worksheet,
    showAmortizedInfrequent,
    currentYear,
    fullHorizonYears,
    pieTaxAmount,
    pieTaxRatePct,
    pieTaxModeLabel,
  } = params;
  const slices: WorksheetPieSlice[] = [];
  for (const item of worksheet.annualItems) {
    if (item.projectedAnnualAmount > 0) {
      slices.push({
        id: `ann:${item.id}`,
        label: item.name,
        amount: item.projectedAnnualAmount,
        subtitle: "Regular annual",
      });
    }
  }
  if (showAmortizedInfrequent) {
    const ctx = { currentYear, lifespanYears: fullHorizonYears };
    for (const item of worksheet.periodicItems) {
      const stats = computePeriodicLifetimeStats(item, ctx);
      if (stats.annualAmortized > 0) {
        slices.push({
          id: `per:${item.id}`,
          label: item.name,
          amount: stats.annualAmortized,
          subtitle: stats.isRecurring
            ? `Every ${item.frequencyYears} yr${item.frequencyYears === 1 ? "" : "s"} · amortized over ${stats.amortizedYears} yrs`
            : `One-time in ${item.startingYear} · amortized over ${stats.amortizedYears} yrs`,
          badge: "Amortized",
        });
      }
    }
  }
  if (pieTaxAmount > 0) {
    slices.push({
      id: "tax:drag",
      label: `Income Tax (${pieTaxRatePct.toFixed(1)}%)`,
      amount: pieTaxAmount,
      subtitle: pieTaxModeLabel,
    });
  }
  return slices;
}

interface FireExpenseWorksheetViewProps {
  fireDoc: FireDocument;
  subTab: FireExpenseSubTab;
  onSelectSubTab: (tab: FireExpenseSubTab) => void;
  cashflowTransactions: Transaction[];
  cashflowCategories: Category[];
  onUpdateWorksheet: (
    updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
    label?: string,
  ) => void;
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
  onOpenCashflow?: () => void;
}

function resolveSliceCategory(
  sliceId: string,
): "regular" | "infrequent" | "tax" | null {
  if (sliceId.startsWith("ann:")) return "regular";
  if (sliceId.startsWith("per:")) return "infrequent";
  if (sliceId === "tax:drag") return "tax";
  return null;
}

function LatestPeriodBanner({
  prev12FullLabel,
  latest12Label,
  onOpenCashflow,
  onLoadLatest,
}: {
  prev12FullLabel: string;
  latest12Label: string | null;
  onOpenCashflow?: () => void;
  onLoadLatest: () => void;
}) {
  return (
    <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900 dark:text-blue-200">
      <span>
        {onOpenCashflow ? (
          <button
            type="button"
            onClick={onOpenCashflow}
            className="font-semibold underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-100 cursor-pointer"
          >
            ClearCashflow
          </button>
        ) : (
          "ClearCashflow"
        )}{" "}
        has no expense transactions in {prev12FullLabel}, but has historical
        transactions ending in {latest12Label}.
      </span>
      <button
        type="button"
        onClick={onLoadLatest}
        className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium cursor-pointer"
      >
        Load {latest12Label}
      </button>
    </div>
  );
}

function resolveHouseholdContext(
  fireDoc: FireDocument,
  sources: ReturnType<typeof resolveProjectionInputs>["sources"],
  effectiveCurrentAge: number,
  currentYear: number,
) {
  const householdPeople = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson =
    householdPeople.find((p) => p.role === "primary") ??
    householdPeople[0] ??
    null;
  const spousePerson = householdPeople.find((p) => p.role === "spouse") ?? null;
  const primaryPersonName = sources.primaryName;
  const spousePersonName = sources.spouseName;
  const spouseBirthYear = sources.spouseBirthYear;
  const ageTooltip =
    spouseBirthYear !== null
      ? `${primaryPersonName} / ${spousePersonName ?? "Spouse / Partner"}`
      : primaryPersonName;
  const formatAgeLabelForYear = (year: number): string => {
    const primaryAge = Math.max(0, effectiveCurrentAge + (year - currentYear));
    return spouseBirthYear !== null
      ? `Ages ${primaryAge} / ${Math.max(0, year - spouseBirthYear)}`
      : `Age ${primaryAge}`;
  };
  return {
    householdPeople,
    primaryPerson,
    spousePerson,
    primaryPersonName,
    spousePersonName,
    spouseBirthYear,
    ageTooltip,
    formatAgeLabelForYear,
  };
}

export function FireExpenseWorksheetView({
  fireDoc,
  subTab,
  onSelectSubTab,
  cashflowTransactions,
  cashflowCategories,
  onUpdateWorksheet,
  onUpdateAssumptions,
  onOpenCashflow,
}: FireExpenseWorksheetViewProps) {
  const { currency, assumptions } = fireDoc;
  const worksheet: FireExpenseWorksheet = fireDoc.expenseWorksheet ?? {
    annualItems: [],
    periodicItems: [],
  };

  const [prev12FullPeriod] = useState(() => getPrevious12FullMonthsPeriod());
  const prev12FullLabel = useMemo(
    () => formatPeriodLabel(prev12FullPeriod),
    [prev12FullPeriod],
  );
  const latest12Period = useMemo(
    () => getLatest12LedgerMonthsPeriod(cashflowTransactions),
    [cashflowTransactions],
  );
  const latest12Label = useMemo(
    () => (latest12Period ? formatPeriodLabel(latest12Period) : null),
    [latest12Period],
  );
  const hasDistinctLatestPeriod = Boolean(
    latest12Period && latest12Period.startYm !== prev12FullPeriod.startYm,
  );

  const [selectedWindow, setSelectedWindow] = useState<"prev12" | "latest12">(
    "prev12",
  );
  const [expenseSortMode, setExpenseSortMode] = useState<"amount" | "alpha">(
    "amount",
  );
  const [showAmortizedInfrequent, setShowAmortizedInfrequent] = useState(true);
  const [showInfrequentInfo, setShowInfrequentInfo] = useState(false);
  const [showTaxInfo, setShowTaxInfo] = useState(false);

  const [annualModal, setAnnualModal] = useState<{
    mode: "add" | "edit";
    item: FireAnnualExpenseItem | null;
  } | null>(null);
  const [periodicModal, setPeriodicModal] = useState<{
    mode: "add" | "edit";
    item: FirePeriodicExpenseItem | null;
  } | null>(null);
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [overviewDrilldown, setOverviewDrilldown] =
    useState<ExpenseOverviewDrilldownState | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const hasOpenOverlay = Boolean(
    annualModal || periodicModal || taxModalOpen || overviewDrilldown,
  );
  useEffect(() => {
    if (!hasOpenOverlay) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAnnualModal(null);
        setPeriodicModal(null);
        setTaxModalOpen(false);
        setOverviewDrilldown(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasOpenOverlay]);

  const prev12Preview = useMemo(
    () =>
      buildAnnualExpensesFromCashflow(
        cashflowTransactions,
        cashflowCategories,
        prev12FullPeriod,
      ),
    [cashflowTransactions, cashflowCategories, prev12FullPeriod],
  );
  const hasExpenseCategories = useMemo(
    () => cashflowCategories.some((c) => c.type === "expense" && !c.parentId),
    [cashflowCategories],
  );
  const activeSyncPeriod =
    selectedWindow === "latest12" && latest12Period
      ? latest12Period
      : prev12FullPeriod;

  const currentYear = new Date().getFullYear();
  const resolvedProjectionInputs = useMemo(
    () => resolveProjectionInputs(fireDoc),
    [fireDoc],
  );
  const currentAnnualIncome =
    resolvedProjectionInputs.effectiveAssumptions.annualIncome;
  const effectiveCurrentAge = Math.max(
    1,
    Math.round(resolvedProjectionInputs.effectiveAssumptions.currentAge),
  );
  const effectiveLifeExpectancyAge = Math.round(
    resolvedProjectionInputs.effectiveAssumptions.lifeExpectancyAge,
  );
  const fullHorizonYears = Math.max(
    1,
    effectiveLifeExpectancyAge - effectiveCurrentAge + 1,
  );

  const summary = useMemo(
    () =>
      summarizeExpenseWorksheet(worksheet, {
        currentYear,
        lifespanYears: fullHorizonYears,
      }),
    [currentYear, fullHorizonYears, worksheet],
  );

  const {
    householdPeople,
    primaryPerson,
    spousePerson,
    primaryPersonName,
    spousePersonName,
    spouseBirthYear,
    ageTooltip,
    formatAgeLabelForYear,
  } = resolveHouseholdContext(
    fireDoc,
    resolvedProjectionInputs.sources,
    effectiveCurrentAge,
    currentYear,
  );

  const upcomingSchedule = useMemo(
    () =>
      buildUpcomingPeriodicSchedule(worksheet.periodicItems, currentYear, 15),
    [currentYear, worksheet.periodicItems],
  );

  const sortedAnnualItems = useMemo(() => {
    const copy = [...worksheet.annualItems];
    if (expenseSortMode === "alpha") {
      return copy.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    }
    return copy.sort(
      (a, b) =>
        b.projectedAnnualAmount - a.projectedAnnualAmount ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }, [expenseSortMode, worksheet.annualItems]);

  const sortedPeriodicItems = useMemo(() => {
    const copy = [...worksheet.periodicItems];
    if (expenseSortMode === "alpha") {
      return copy.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    }
    const ctx = { currentYear, lifespanYears: fullHorizonYears };
    return copy.sort(
      (a, b) =>
        computePeriodicAnnualAmortized(b, ctx) -
          computePeriodicAnnualAmortized(a, ctx) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }, [currentYear, expenseSortMode, fullHorizonYears, worksheet.periodicItems]);

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  const activeTaxCalc = useMemo(
    () =>
      computeAnnualTax(
        assumptions,
        currentAnnualIncome,
        summary.combinedAnnualExpenses,
        1,
      ),
    [assumptions, currentAnnualIncome, summary.combinedAnnualExpenses],
  );
  const withdrawalTaxRatePct = activeTaxCalc.effectiveRatePct;
  const normalizedSavedBrackets = useMemo(
    () => normalizeTaxBrackets(assumptions.taxBrackets),
    [assumptions.taxBrackets],
  );

  const piePreTaxTotal = showAmortizedInfrequent
    ? summary.combinedAnnualExpenses
    : summary.annualRecurringProjectedTotal;
  const pieTaxCalc = useMemo(
    () => computeAnnualTax(assumptions, currentAnnualIncome, piePreTaxTotal, 1),
    [assumptions, currentAnnualIncome, piePreTaxTotal],
  );
  const pieTaxAmount = pieTaxCalc.taxReal;
  const expensePieSlices = useMemo(
    () =>
      buildExpensePieSlices({
        worksheet,
        showAmortizedInfrequent,
        currentYear,
        fullHorizonYears,
        pieTaxAmount,
        pieTaxRatePct: pieTaxCalc.effectiveRatePct,
        pieTaxModeLabel: getTaxBaseModeLabel(pieTaxCalc.mode),
      }),
    [
      currentYear,
      fullHorizonYears,
      pieTaxAmount,
      pieTaxCalc.effectiveRatePct,
      pieTaxCalc.mode,
      showAmortizedInfrequent,
      worksheet,
    ],
  );

  const overviewTimeline = useMemo(
    () =>
      buildAnnualExpenseTimeline(
        worksheet,
        currentYear,
        fullHorizonYears,
        withdrawalTaxRatePct,
        { assumptions, annualIncome: currentAnnualIncome },
      ),
    [
      assumptions,
      currentAnnualIncome,
      currentYear,
      fullHorizonYears,
      withdrawalTaxRatePct,
      worksheet,
    ],
  );

  const activeDrilldownPoint = useMemo(
    () =>
      overviewDrilldown
        ? (overviewTimeline.find((pt) => pt.year === overviewDrilldown.year) ??
          null)
        : null,
    [overviewDrilldown, overviewTimeline],
  );
  const activeDrilldownTaxCalc = useMemo(
    () =>
      activeDrilldownPoint
        ? computeAnnualTax(
            assumptions,
            currentAnnualIncome,
            activeDrilldownPoint.preTaxTotal,
            1,
          )
        : null,
    [activeDrilldownPoint, assumptions, currentAnnualIncome],
  );

  const expenseTabs = useMemo(
    () =>
      EXPENSE_SUBTABS.map((tab) =>
        tab.id === "regular" && worksheet.annualItems.length === 0
          ? {
              ...tab,
              todo: true,
              todoLabel: "Add regular annual living expenses",
            }
          : tab,
      ),
    [worksheet.annualItems.length],
  );

  const handleSyncFromCashflow = () => {
    const populated = buildAnnualExpensesFromCashflow(
      cashflowTransactions,
      cashflowCategories,
      activeSyncPeriod,
    );
    if (populated.items.length === 0) return;
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: populated.items,
        populatedFromPeriodLabel: populated.periodLabel,
        populatedAt: new Date().toISOString(),
      }),
      `Sync expenses from ClearCashflow (${populated.periodLabel})`,
    );
  };

  const handleMoveToPeriodic = (item: FireAnnualExpenseItem) => {
    const periodic: FirePeriodicExpenseItem = {
      id: generateId("exp_per"),
      name: item.name,
      estimatedCost: Math.max(
        0,
        Math.round(item.projectedAnnualAmount || item.historical12mAmount),
      ),
      isRecurring: false,
      frequencyYears: 1,
      startingYear: new Date().getFullYear() + 1,
      occurrences: 1,
      notes: item.notes,
    };
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: prev.annualItems.filter((a) => a.id !== item.id),
        periodicItems: [...prev.periodicItems, periodic],
      }),
      `Move "${item.name}" to infrequent expenses`,
    );
  };

  const handleDeleteAnnualItem = (id: string) => {
    const target = worksheet.annualItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: prev.annualItems.filter((item) => item.id !== id),
      }),
      `Remove annual expense "${target?.name ?? ""}"`,
    );
  };

  const handleDeletePeriodicItem = (id: string) => {
    const target = worksheet.periodicItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        periodicItems: prev.periodicItems.filter((item) => item.id !== id),
      }),
      `Remove less frequent expense "${target?.name ?? ""}"`,
    );
  };

  const handleSelectExpensePieSlice = (slice: WorksheetPieSlice) => {
    const category = resolveSliceCategory(slice.id);
    if (category) {
      setOverviewDrilldown({
        year: currentYear,
        category,
        focusSliceId: slice.id,
      });
    }
  };

  const showLatestBanner =
    prev12Preview.totalHistorical === 0 &&
    hasDistinctLatestPeriod &&
    selectedWindow === "prev12" &&
    latest12Period !== null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Expense Worksheet
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Estimate total annual spending from{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("regular")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            regular costs
          </button>
          ,{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("infrequent")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            infrequent outlays
          </button>
          , and{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("tax")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            income tax
          </button>
          .
        </p>
      </div>

      {showLatestBanner && latest12Period && (
        <LatestPeriodBanner
          prev12FullLabel={prev12FullLabel}
          latest12Label={latest12Label}
          onOpenCashflow={onOpenCashflow}
          onLoadLatest={() => {
            setSelectedWindow("latest12");
            const fresh = buildAnnualExpensesFromCashflow(
              cashflowTransactions,
              cashflowCategories,
              latest12Period,
            );
            onUpdateWorksheet(
              (prev) => ({
                ...prev,
                annualItems: fresh.items,
                populatedFromPeriodLabel: fresh.periodLabel,
                populatedAt: new Date().toISOString(),
              }),
              `Populate expense worksheet (${fresh.periodLabel})`,
            );
          }}
        />
      )}

      <SubpageTabs
        ariaLabel="Expense Worksheet sections"
        tabs={expenseTabs}
        activeId={subTab}
        onSelect={onSelectSubTab}
      />

      {subTab === "overview" && (
        <FireExpenseOverviewTab
          worksheet={worksheet}
          currency={currency}
          assumptions={assumptions}
          currentAnnualIncome={currentAnnualIncome}
          withdrawalTaxRatePct={withdrawalTaxRatePct}
          fullHorizonYears={fullHorizonYears}
          currentYear={currentYear}
          effectiveCurrentAge={effectiveCurrentAge}
          spouseBirthYear={spouseBirthYear}
          ageTooltip={ageTooltip}
          householdPeople={householdPeople}
          primaryPerson={primaryPerson}
          spousePerson={spousePerson}
          expensePieSlices={expensePieSlices}
          piePreTaxTotal={piePreTaxTotal}
          pieTaxAmount={pieTaxAmount}
          showAmortizedInfrequent={showAmortizedInfrequent}
          overviewTimeline={overviewTimeline}
          fmt={fmt}
          onToggleShowAmortized={setShowAmortizedInfrequent}
          onSelectPieSlice={handleSelectExpensePieSlice}
          onDrilldown={(year, category) =>
            setOverviewDrilldown({ year, category })
          }
        />
      )}

      {subTab === "regular" && (
        <FireExpenseRegularTab
          annualItems={worksheet.annualItems}
          sortedAnnualItems={sortedAnnualItems}
          summary={summary}
          hasExpenseCategories={hasExpenseCategories}
          expenseSortMode={expenseSortMode}
          fmt={fmt}
          onSelectSubTab={onSelectSubTab}
          onChangeSortMode={setExpenseSortMode}
          onOpenCompareModal={() => setCompareModalOpen(true)}
          onAddAnnual={() => setAnnualModal({ mode: "add", item: null })}
          onSyncFromCashflow={handleSyncFromCashflow}
          onEditAnnual={(item) => setAnnualModal({ mode: "edit", item })}
          onMoveToPeriodic={handleMoveToPeriodic}
          onDeleteAnnual={handleDeleteAnnualItem}
        />
      )}

      {subTab === "infrequent" && (
        <FireExpenseInfrequentTab
          periodicItems={worksheet.periodicItems}
          sortedPeriodicItems={sortedPeriodicItems}
          summary={summary}
          upcomingSchedule={upcomingSchedule}
          currentYear={currentYear}
          fullHorizonYears={fullHorizonYears}
          showInfrequentInfo={showInfrequentInfo}
          expenseSortMode={expenseSortMode}
          fmt={fmt}
          onToggleInfo={() => setShowInfrequentInfo((prev) => !prev)}
          onChangeSortMode={setExpenseSortMode}
          onAddPeriodic={() => setPeriodicModal({ mode: "add", item: null })}
          onEditPeriodic={(item) => setPeriodicModal({ mode: "edit", item })}
          onDeletePeriodic={handleDeletePeriodicItem}
        />
      )}

      {subTab === "tax" && (
        <FireExpenseTaxTab
          activeTaxCalc={activeTaxCalc}
          calculatedAnnualTax={activeTaxCalc.taxReal}
          withdrawalTaxRatePct={withdrawalTaxRatePct}
          currentAnnualIncome={currentAnnualIncome}
          combinedAnnualExpenses={summary.combinedAnnualExpenses}
          normalizedSavedBrackets={normalizedSavedBrackets}
          showTaxInfo={showTaxInfo}
          householdPeople={householdPeople}
          primaryPerson={primaryPerson}
          spousePerson={spousePerson}
          primaryPersonName={primaryPersonName}
          spousePersonName={spousePersonName}
          fmt={fmt}
          onSelectSubTab={onSelectSubTab}
          onToggleTaxInfo={() => setShowTaxInfo((prev) => !prev)}
          onOpenTaxModal={() => setTaxModalOpen(true)}
        />
      )}

      <AnnualExpenseModal
        mode={annualModal?.mode ?? null}
        item={annualModal?.item ?? null}
        currency={currency}
        fmt={fmt}
        onClose={() => setAnnualModal(null)}
        onUpdateWorksheet={onUpdateWorksheet}
        onDelete={handleDeleteAnnualItem}
        onMoveToPeriodic={handleMoveToPeriodic}
      />

      <PeriodicExpenseModal
        mode={periodicModal?.mode ?? null}
        item={periodicModal?.item ?? null}
        currency={currency}
        currentYear={currentYear}
        fullHorizonYears={fullHorizonYears}
        fmt={fmt}
        onClose={() => setPeriodicModal(null)}
        onUpdateWorksheet={onUpdateWorksheet}
        onDelete={handleDeletePeriodicItem}
      />

      <TaxSettingsModal
        open={taxModalOpen}
        currency={currency}
        assumptions={assumptions}
        currentAnnualIncome={currentAnnualIncome}
        combinedAnnualExpenses={summary.combinedAnnualExpenses}
        householdPeople={householdPeople}
        primaryPerson={primaryPerson}
        spousePerson={spousePerson}
        primaryPersonName={primaryPersonName}
        spousePersonName={spousePersonName}
        fmt={fmt}
        onClose={() => setTaxModalOpen(false)}
        onUpdateAssumptions={onUpdateAssumptions}
      />

      {overviewDrilldown && activeDrilldownPoint && activeDrilldownTaxCalc && (
        <FireExpenseDrilldownPanel
          drilldown={overviewDrilldown}
          point={activeDrilldownPoint}
          taxCalc={activeDrilldownTaxCalc}
          overviewTimeline={overviewTimeline}
          worksheet={worksheet}
          currentYear={currentYear}
          fullHorizonYears={fullHorizonYears}
          currentAnnualIncome={currentAnnualIncome}
          piePreTaxTotal={piePreTaxTotal}
          pieTaxAmount={pieTaxAmount}
          householdPeople={householdPeople}
          primaryPerson={primaryPerson}
          spousePerson={spousePerson}
          primaryPersonName={primaryPersonName}
          spousePersonName={spousePersonName}
          ageTooltip={ageTooltip}
          formatAgeLabelForYear={formatAgeLabelForYear}
          fmt={fmt}
          onChangeDrilldown={setOverviewDrilldown}
          onClose={() => setOverviewDrilldown(null)}
          onSelectSubTab={onSelectSubTab}
          onEditAnnual={(item) => setAnnualModal({ mode: "edit", item })}
          onEditPeriodic={(item) => setPeriodicModal({ mode: "edit", item })}
          onEditTax={() => setTaxModalOpen(true)}
        />
      )}

      <ExpenseCompareActualsModal
        open={compareModalOpen}
        currency={currency}
        worksheet={worksheet}
        cashflowTransactions={cashflowTransactions}
        cashflowCategories={cashflowCategories}
        prev12Period={prev12FullPeriod}
        latest12Period={latest12Period}
        hasDistinctLatestPeriod={hasDistinctLatestPeriod}
        initialWindow={selectedWindow}
        onClose={() => setCompareModalOpen(false)}
        onSave={(nextAnnualItems, periodLabel) => {
          onUpdateWorksheet(
            (prev) => ({
              ...prev,
              annualItems: nextAnnualItems,
              populatedFromPeriodLabel: periodLabel,
              populatedAt: new Date().toISOString(),
            }),
            `Compare & update expenses from ClearCashflow (${periodLabel})`,
          );
        }}
      />
    </div>
  );
}
