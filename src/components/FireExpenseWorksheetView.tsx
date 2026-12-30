import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  LayoutDashboard,
  Pencil,
  Percent,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { Category, Transaction } from '../types/finance';
import {
  FireAnnualExpenseItem,
  FireAssumptions,
  FireDocument,
  FireExpenseWorksheet,
  FirePeriodicExpenseItem,
  FireTaxBaseMode,
  FireTaxBracket,
} from '../types/fire';
import { formatPeriodLabel, ReportPeriod } from '../utils/dateRange';
import { formatCurrency, generateId } from '../utils/defaults';
import { resolveProjectionInputs } from '../utils/fireProjection';
import {
  build2026ProvincialAverageTaxBrackets,
  CANADIAN_PROVINCES_2026,
  CanadianProvinceCode,
  computeAnnualTax,
  DEFAULT_TAX_SPLIT_PRIMARY_PCT,
  getTaxBaseMode,
  getTaxBaseModeLabel,
  getTaxBaseModeShortLabel,
  getTaxSplitPrimaryPct,
  normalizeTaxBrackets,
} from '../utils/fireTax';
import {
  buildAnnualExpenseTimeline,
  buildAnnualExpensesFromCashflow,
  buildUpcomingPeriodicSchedule,
  computePeriodicAnnualAmortized,
  computePeriodicLifetimeStats,
  getLatest12LedgerMonthsPeriod,
  getPrevious12FullMonthsPeriod,
  resolvePeriodicIsRecurring,
  summarizeExpenseWorksheet,
} from '../utils/fireExpenseWorksheet';
import { FireExpenseSubTab, getAssetUrl } from '../utils/urlRouting';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { ExpenseCompareActualsModal } from './ExpenseCompareActualsModal';
import { ExpenseTimelineChart } from './ExpenseTimelineChart';
import { FireSidePanel } from './FireSidePanel';
import { NumericInput } from './NumericInput';
import { PersonBadge, PersonIcon } from './PersonBadge';
import { WorksheetPieChart, WorksheetPieSlice } from './WorksheetPieChart';
import { YearInput } from './YearInput';

const EXPENSE_SUBTABS: ReadonlyArray<SubpageTabItem<FireExpenseSubTab>> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'regular', label: 'Regular Annual Expenses', icon: Receipt },
  { id: 'infrequent', label: 'Infrequent Expenses', icon: CalendarClock },
  { id: 'tax', label: 'Income Tax', icon: Percent },
];

interface FireExpenseWorksheetViewProps {
  fireDoc: FireDocument;
  subTab: FireExpenseSubTab;
  onSelectSubTab: (tab: FireExpenseSubTab) => void;
  cashflowTransactions: Transaction[];
  cashflowCategories: Category[];
  onUpdateWorksheet: (
    updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
    label?: string
  ) => void;
  onUpdateAssumptions: (updater: (prev: FireAssumptions) => FireAssumptions, label?: string) => void;
  onOpenCashflow?: () => void;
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

  const prev12FullPeriod = useMemo(() => getPrevious12FullMonthsPeriod(), []);
  const prev12FullLabel = useMemo(() => formatPeriodLabel(prev12FullPeriod), [prev12FullPeriod]);

  const latest12Period = useMemo(
    () => getLatest12LedgerMonthsPeriod(cashflowTransactions),
    [cashflowTransactions]
  );
  const latest12Label = useMemo(
    () => (latest12Period ? formatPeriodLabel(latest12Period) : null),
    [latest12Period]
  );
  const hasDistinctLatestPeriod = Boolean(
    latest12Period && latest12Period.startYm !== prev12FullPeriod.startYm
  );

  const [selectedWindow, setSelectedWindow] = useState<'prev12' | 'latest12'>('prev12');
  const [expenseSortMode, setExpenseSortMode] = useState<'amount' | 'alpha'>('amount');
  const [showAmortizedInfrequent, setShowAmortizedInfrequent] = useState(true);
  const [showInfrequentInfo, setShowInfrequentInfo] = useState(false);
  const [showTaxInfo, setShowTaxInfo] = useState(false);

  // Annual Expense Modal State
  const [annualModalMode, setAnnualModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingAnnualId, setEditingAnnualId] = useState<string | null>(null);
  const [draftAnnName, setDraftAnnName] = useState('');
  const [draftAnnHistorical, setDraftAnnHistorical] = useState(0);
  const [draftAnnProjected, setDraftAnnProjected] = useState('');
  const [draftAnnNotes, setDraftAnnNotes] = useState('');

  // Periodic Expense Modal State
  const [periodicModalMode, setPeriodicModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingPeriodicId, setEditingPeriodicId] = useState<string | null>(null);
  const [draftPerName, setDraftPerName] = useState('');
  const [draftPerCost, setDraftPerCost] = useState('');
  const [draftPerIsRecurring, setDraftPerIsRecurring] = useState<boolean>(false);
  const [draftPerFreq, setDraftPerFreq] = useState('5');
  const [draftPerStartYear, setDraftPerStartYear] = useState<number>(new Date().getFullYear() + 1);
  const [draftPerLimitMode, setDraftPerLimitMode] = useState<'unlimited' | 'occurrences' | 'endYear'>('unlimited');
  const [draftPerOccurrences, setDraftPerOccurrences] = useState('5');
  const [draftPerEndYear, setDraftPerEndYear] = useState<number | null>(null);
  const [draftPerNotes, setDraftPerNotes] = useState('');

  // Tax Drag Modal State
  interface DraftTaxBracketRow {
    id: string;
    upToAmount: string;
    isTop: boolean;
    ratePct: string;
  }
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [draftTaxDragPct, setDraftTaxDragPct] = useState(String(assumptions.retirementTaxRatePct));
  const [draftTaxBaseMode, setDraftTaxBaseMode] = useState<FireTaxBaseMode>(
    getTaxBaseMode(assumptions)
  );
  const [draftUseBrackets, setDraftUseBrackets] = useState<boolean>(
    Boolean(assumptions.taxBracketsEnabled)
  );
  const [draftTaxBrackets, setDraftTaxBrackets] = useState<DraftTaxBracketRow[]>([]);
  const [draftIncomeSplitting, setDraftIncomeSplitting] = useState<boolean>(
    Boolean(assumptions.taxIncomeSplittingEnabled)
  );
  const [draftSplitPrimaryPct, setDraftSplitPrimaryPct] = useState<string>(
    String(getTaxSplitPrimaryPct(assumptions))
  );
  const [selectedProvince, setSelectedProvince] = useState<CanadianProvinceCode>('ON');

  // Overview Table / Chart Side-Panel Drilldown State
  const [overviewDrilldown, setOverviewDrilldown] = useState<{
    year: number;
    category: 'total' | 'regular' | 'infrequent' | 'tax';
    focusSliceId?: string;
  } | null>(null);

  // Compare to Actuals Modal State
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const editingAnnualItem = useMemo(
    () =>
      editingAnnualId
        ? worksheet.annualItems.find((item) => item.id === editingAnnualId) ?? null
        : null,
    [editingAnnualId, worksheet.annualItems]
  );

  const editingPeriodicItem = useMemo(
    () =>
      editingPeriodicId
        ? worksheet.periodicItems.find((item) => item.id === editingPeriodicId) ?? null
        : null,
    [editingPeriodicId, worksheet.periodicItems]
  );

  // Escape dismissal for modals
  useEffect(() => {
    if (!annualModalMode && !periodicModalMode && !taxModalOpen && !overviewDrilldown) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAnnualModalMode(null);
        setEditingAnnualId(null);
        setPeriodicModalMode(null);
        setEditingPeriodicId(null);
        setTaxModalOpen(false);
        setOverviewDrilldown(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [annualModalMode, overviewDrilldown, periodicModalMode, taxModalOpen]);

  const prev12Preview = useMemo(
    () =>
      buildAnnualExpensesFromCashflow(
        cashflowTransactions,
        cashflowCategories,
        prev12FullPeriod
      ),
    [cashflowTransactions, cashflowCategories, prev12FullPeriod]
  );

  const hasExpenseCategories = useMemo(
    () => cashflowCategories.some((c) => c.type === 'expense' && !c.parentId),
    [cashflowCategories]
  );

  const activeSyncPeriod = useMemo(
    () => (selectedWindow === 'latest12' && latest12Period ? latest12Period : prev12FullPeriod),
    [latest12Period, prev12FullPeriod, selectedWindow]
  );

  const handleSyncFromCashflow = () => {
    const populated = buildAnnualExpensesFromCashflow(
      cashflowTransactions,
      cashflowCategories,
      activeSyncPeriod
    );
    if (populated.items.length === 0) return;
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: populated.items,
        populatedFromPeriodLabel: populated.periodLabel,
        populatedAt: new Date().toISOString(),
      }),
      `Sync expenses from ClearCashflow (${populated.periodLabel})`
    );
  };

  const currentYear = new Date().getFullYear();
  const resolvedProjectionInputs = useMemo(
    () => resolveProjectionInputs(fireDoc),
    [fireDoc]
  );
  const currentAnnualIncome = resolvedProjectionInputs.effectiveAssumptions.annualIncome;
  const effectiveCurrentAge = Math.max(
    1,
    Math.round(resolvedProjectionInputs.effectiveAssumptions.currentAge)
  );
  const effectiveLifeExpectancyAge = Math.round(
    resolvedProjectionInputs.effectiveAssumptions.lifeExpectancyAge
  );
  const fullHorizonYears = useMemo(
    () => Math.max(1, effectiveLifeExpectancyAge - effectiveCurrentAge + 1),
    [effectiveCurrentAge, effectiveLifeExpectancyAge]
  );

  const summary = useMemo(
    () =>
      summarizeExpenseWorksheet(worksheet, {
        currentYear,
        lifespanYears: fullHorizonYears,
      }),
    [currentYear, fullHorizonYears, worksheet]
  );

  const householdPeople = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = householdPeople.find((p) => p.role === 'primary') ?? householdPeople[0] ?? null;
  const spousePerson = householdPeople.find((p) => p.role === 'spouse') ?? null;
  const primaryPersonName = resolvedProjectionInputs.sources.primaryName;
  const spousePersonName = resolvedProjectionInputs.sources.spouseName;
  const spouseBirthYear = resolvedProjectionInputs.sources.spouseBirthYear;

  const formatAgeLabelForYear = (year: number): string => {
    const primaryAgeAtYear = Math.max(0, effectiveCurrentAge + (year - currentYear));
    if (spouseBirthYear !== null) {
      const spouseAgeAtYear = Math.max(0, year - spouseBirthYear);
      return `Ages ${primaryAgeAtYear} / ${spouseAgeAtYear}`;
    }
    return `Age ${primaryAgeAtYear}`;
  };
  const ageTooltip =
    spouseBirthYear !== null
      ? `${primaryPersonName} / ${spousePersonName ?? 'Spouse / Partner'}`
      : primaryPersonName;

  const upcomingSchedule = useMemo(
    () => buildUpcomingPeriodicSchedule(worksheet.periodicItems, currentYear, 15),
    [currentYear, worksheet.periodicItems]
  );

  const sortedAnnualItems = useMemo(() => {
    const copy = [...worksheet.annualItems];
    if (expenseSortMode === 'alpha') {
      return copy.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return copy.sort(
      (a, b) =>
        b.projectedAnnualAmount - a.projectedAnnualAmount ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }, [expenseSortMode, worksheet.annualItems]);

  const sortedPeriodicItems = useMemo(() => {
    const copy = [...worksheet.periodicItems];
    if (expenseSortMode === 'alpha') {
      return copy.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    const ctx = { currentYear, lifespanYears: fullHorizonYears };
    return copy.sort(
      (a, b) =>
        computePeriodicAnnualAmortized(b, ctx) - computePeriodicAnnualAmortized(a, ctx) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }, [currentYear, expenseSortMode, fullHorizonYears, worksheet.periodicItems]);

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const openAddAnnualModal = () => {
    setEditingAnnualId(null);
    setDraftAnnName('');
    setDraftAnnHistorical(0);
    setDraftAnnProjected('0');
    setDraftAnnNotes('');
    setAnnualModalMode('add');
  };

  const openEditAnnualModal = (item: FireAnnualExpenseItem) => {
    setEditingAnnualId(item.id);
    setDraftAnnName(item.name);
    setDraftAnnHistorical(item.historical12mAmount);
    setDraftAnnProjected(String(item.projectedAnnualAmount));
    setDraftAnnNotes(item.notes ?? '');
    setAnnualModalMode('edit');
  };

  const closeAnnualModal = () => {
    setAnnualModalMode(null);
    setEditingAnnualId(null);
  };

  const handleSaveAnnualModal = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftAnnName.trim();
    if (!name) return;
    const projectedAnnualAmount = Math.max(0, Number(draftAnnProjected) || 0);
    const notes = draftAnnNotes.trim();

    if (annualModalMode === 'add') {
      const created: FireAnnualExpenseItem = {
        id: generateId('exp_ann'),
        name,
        historical12mAmount: 0,
        projectedAnnualAmount,
        notes,
      };
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          annualItems: [...prev.annualItems, created],
        }),
        `Add annual expense "${name}"`
      );
    } else if (annualModalMode === 'edit' && editingAnnualId) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          annualItems: prev.annualItems.map((item) =>
            item.id === editingAnnualId
              ? {
                  ...item,
                  name,
                  projectedAnnualAmount,
                  notes,
                }
              : item
          ),
        }),
        `Update annual expense "${name}"`
      );
    }
    closeAnnualModal();
  };

  const handleMoveToPeriodic = (item: FireAnnualExpenseItem) => {
    const periodic: FirePeriodicExpenseItem = {
      id: generateId('exp_per'),
      name: item.name,
      estimatedCost: Math.max(0, Math.round(item.projectedAnnualAmount || item.historical12mAmount)),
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
      `Move "${item.name}" to infrequent expenses`
    );
  };

  const handleDeleteAnnualItem = (id: string) => {
    const target = worksheet.annualItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: prev.annualItems.filter((item) => item.id !== id),
      }),
      `Remove annual expense "${target?.name ?? ''}"`
    );
  };

  const openAddPeriodicModal = () => {
    setEditingPeriodicId(null);
    setDraftPerName('');
    setDraftPerCost('5000');
    setDraftPerIsRecurring(false);
    setDraftPerFreq('5');
    setDraftPerStartYear(new Date().getFullYear() + 1);
    setDraftPerLimitMode('unlimited');
    setDraftPerOccurrences('5');
    setDraftPerEndYear(null);
    setDraftPerNotes('');
    setPeriodicModalMode('add');
  };

  const openEditPeriodicModal = (item: FirePeriodicExpenseItem) => {
    const isRecurring = resolvePeriodicIsRecurring(item);
    const limitMode: 'unlimited' | 'occurrences' | 'endYear' = !isRecurring
      ? 'unlimited'
      : item.occurrences != null && Number.isFinite(item.occurrences) && item.occurrences >= 1
      ? 'occurrences'
      : item.endYear != null && Number.isFinite(item.endYear)
      ? 'endYear'
      : 'unlimited';
    setEditingPeriodicId(item.id);
    setDraftPerName(item.name);
    setDraftPerCost(String(item.estimatedCost));
    setDraftPerIsRecurring(isRecurring);
    setDraftPerFreq(String(Math.max(1, item.frequencyYears || 5)));
    setDraftPerStartYear(item.startingYear);
    setDraftPerLimitMode(limitMode);
    setDraftPerOccurrences(
      item.occurrences != null && Number.isFinite(item.occurrences) && item.occurrences >= 1
        ? String(Math.round(item.occurrences))
        : '5'
    );
    setDraftPerEndYear(
      item.endYear != null && Number.isFinite(item.endYear) ? Math.round(item.endYear) : null
    );
    setDraftPerNotes(item.notes ?? '');
    setPeriodicModalMode('edit');
  };

  const closePeriodicModal = () => {
    setPeriodicModalMode(null);
    setEditingPeriodicId(null);
  };

  const handleSavePeriodicModal = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftPerName.trim();
    if (!name) return;
    const estimatedCost = Math.max(0, Number(draftPerCost) || 0);
    const startingYear = Math.round(draftPerStartYear || new Date().getFullYear());
    const frequencyYears = draftPerIsRecurring
      ? Math.max(1, Math.min(100, Math.round(Number(draftPerFreq) || 1)))
      : 1;
    const parsedOcc = Number(draftPerOccurrences.trim());
    const occurrences = !draftPerIsRecurring
      ? 1
      : draftPerLimitMode === 'occurrences'
      ? Math.min(
          200,
          Math.max(1, Math.round(Number.isFinite(parsedOcc) && parsedOcc >= 1 ? parsedOcc : 1))
        )
      : null;
    const endYear =
      draftPerIsRecurring &&
      draftPerLimitMode === 'endYear' &&
      draftPerEndYear != null &&
      Number.isFinite(draftPerEndYear)
        ? Math.max(startingYear, Math.round(draftPerEndYear))
        : null;
    const notes = draftPerNotes.trim();

    if (periodicModalMode === 'add') {
      const created: FirePeriodicExpenseItem = {
        id: generateId('exp_per'),
        name,
        estimatedCost,
        isRecurring: draftPerIsRecurring,
        frequencyYears,
        startingYear,
        ...(occurrences !== null ? { occurrences } : {}),
        ...(endYear !== null ? { endYear } : {}),
        notes,
      };
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          periodicItems: [...prev.periodicItems, created],
        }),
        `Add infrequent expense "${name}"`
      );
    } else if (periodicModalMode === 'edit' && editingPeriodicId) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          periodicItems: prev.periodicItems.map((item) =>
            item.id === editingPeriodicId
              ? {
                  ...item,
                  name,
                  estimatedCost,
                  isRecurring: draftPerIsRecurring,
                  frequencyYears,
                  startingYear,
                  occurrences,
                  endYear,
                  notes,
                }
              : item
          ),
        }),
        `Update infrequent expense "${name}"`
      );
    }
    closePeriodicModal();
  };

  const handleDeletePeriodicItem = (id: string) => {
    const target = worksheet.periodicItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        periodicItems: prev.periodicItems.filter((item) => item.id !== id),
      }),
      `Remove less frequent expense "${target?.name ?? ''}"`
    );
  };

  const activeTaxCalc = useMemo(
    () =>
      computeAnnualTax(assumptions, currentAnnualIncome, summary.combinedAnnualExpenses, 1),
    [assumptions, currentAnnualIncome, summary.combinedAnnualExpenses]
  );
  const withdrawalTaxRatePct = activeTaxCalc.effectiveRatePct;
  const calculatedAnnualTax = activeTaxCalc.taxReal;
  const normalizedSavedBrackets = useMemo(
    () => normalizeTaxBrackets(assumptions.taxBrackets),
    [assumptions.taxBrackets]
  );

  const piePreTaxTotal = showAmortizedInfrequent
    ? summary.combinedAnnualExpenses
    : summary.annualRecurringProjectedTotal;
  const pieTaxCalc = useMemo(
    () => computeAnnualTax(assumptions, currentAnnualIncome, piePreTaxTotal, 1),
    [assumptions, currentAnnualIncome, piePreTaxTotal]
  );
  const pieTaxAmount = pieTaxCalc.taxReal;

  const expensePieSlices = useMemo<WorksheetPieSlice[]>(() => {
    const slices: WorksheetPieSlice[] = [];
    for (const item of worksheet.annualItems) {
      if (item.projectedAnnualAmount > 0) {
        slices.push({
          id: `ann:${item.id}`,
          label: item.name,
          amount: item.projectedAnnualAmount,
          subtitle: 'Regular annual',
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
              ? `Every ${item.frequencyYears} yr${item.frequencyYears === 1 ? '' : 's'} · amortized over ${stats.amortizedYears} yrs`
              : `One-time in ${item.startingYear} · amortized over ${stats.amortizedYears} yrs`,
            badge: 'Amortized',
          });
        }
      }
    }
    if (pieTaxAmount > 0) {
      slices.push({
        id: 'tax:drag',
        label: `Income Tax (${pieTaxCalc.effectiveRatePct.toFixed(1)}%)`,
        amount: pieTaxAmount,
        subtitle: getTaxBaseModeLabel(pieTaxCalc.mode),
      });
    }
    return slices;
  }, [
    currentYear,
    fullHorizonYears,
    pieTaxAmount,
    pieTaxCalc.effectiveRatePct,
    pieTaxCalc.mode,
    showAmortizedInfrequent,
    worksheet.annualItems,
    worksheet.periodicItems,
  ]);

  const overviewTimeline = useMemo(
    () =>
      buildAnnualExpenseTimeline(
        worksheet,
        currentYear,
        fullHorizonYears,
        withdrawalTaxRatePct,
        {
          assumptions,
          annualIncome: currentAnnualIncome,
        }
      ),
    [assumptions, currentAnnualIncome, currentYear, fullHorizonYears, withdrawalTaxRatePct, worksheet]
  );

  const activeDrilldownPoint = useMemo(() => {
    if (!overviewDrilldown) return null;
    return overviewTimeline.find((pt) => pt.year === overviewDrilldown.year) ?? null;
  }, [overviewDrilldown, overviewTimeline]);

  const activeDrilldownTaxCalc = useMemo(() => {
    if (!activeDrilldownPoint) return null;
    return computeAnnualTax(
      assumptions,
      currentAnnualIncome,
      activeDrilldownPoint.preTaxTotal,
      1
    );
  }, [activeDrilldownPoint, assumptions, currentAnnualIncome]);

  const toDraftBracketRows = (brackets: FireTaxBracket[]) =>
    brackets.map((b) => ({
      id: b.id,
      upToAmount: b.upToAmount !== null ? String(Math.round(b.upToAmount)) : '',
      isTop: b.upToAmount === null,
      ratePct: String(b.ratePct),
    }));

  const openTaxModal = () => {
    setDraftTaxDragPct(String(assumptions.retirementTaxRatePct));
    setDraftTaxBaseMode(getTaxBaseMode(assumptions));
    setDraftUseBrackets(Boolean(assumptions.taxBracketsEnabled));
    setDraftTaxBrackets(toDraftBracketRows(normalizeTaxBrackets(assumptions.taxBrackets)));
    setDraftIncomeSplitting(Boolean(assumptions.taxIncomeSplittingEnabled));
    setDraftSplitPrimaryPct(String(getTaxSplitPrimaryPct(assumptions)));
    setTaxModalOpen(true);
  };

  const handleToggleDraftBrackets = (useBrackets: boolean) => {
    setDraftUseBrackets(useBrackets);
  };

  const handlePopulateProvinceBrackets = () => {
    setDraftTaxBrackets(
      toDraftBracketRows(build2026ProvincialAverageTaxBrackets(selectedProvince))
    );
  };

  const handleAddDraftBracket = () => {
    const finite = draftTaxBrackets.filter((r) => !r.isTop);
    const maxCap = finite.reduce((mx, r) => Math.max(mx, Number(r.upToAmount) || 0), 0);
    const nextCap = maxCap > 0 ? maxCap + 50000 : 50000;
    const topRow = draftTaxBrackets.find((r) => r.isTop);
    const lastFiniteRate =
      finite.length > 0
        ? Number(finite[finite.length - 1].ratePct) || 15
        : Number(draftTaxDragPct) || 12;
    const topRate = topRow ? Number(topRow.ratePct) || 30 : Math.min(75, lastFiniteRate + 10);
    const suggestedRate = Math.min(
      75,
      Math.round(((lastFiniteRate + topRate) / 2) * 10) / 10
    );
    const newRow = {
      id: generateId('tb'),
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
        { id: generateId('tb_top'), upToAmount: '', isTop: true, ratePct: String(topRate) },
      ]);
    }
  };

  const handleRemoveDraftBracket = (id: string) => {
    setDraftTaxBrackets((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      if (remaining.length === 1 && remaining[0].isTop) {
        return [];
      }
      return remaining;
    });
  };

  const parsedDraftBrackets = useMemo<FireTaxBracket[]>(() => {
    const raw: FireTaxBracket[] = draftTaxBrackets.map((r) => ({
      id: r.id,
      upToAmount: r.isTop ? null : Math.max(0, Number(r.upToAmount) || 0),
      ratePct: Math.min(75, Math.max(0, Number(r.ratePct) || 0)),
    }));
    return normalizeTaxBrackets(raw);
  }, [draftTaxBrackets]);

  const handleSaveTaxModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(draftTaxDragPct);
    const safePct = Number.isFinite(parsed) ? Math.min(75, Math.max(0, parsed)) : 0;
    const parsedSplit = Number(draftSplitPrimaryPct);
    const safeSplitPrimaryPct = Number.isFinite(parsedSplit)
      ? Math.min(100, Math.max(0, Math.round(parsedSplit * 10) / 10))
      : DEFAULT_TAX_SPLIT_PRIMARY_PCT;
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        retirementTaxRatePct: safePct,
        taxBaseMode: draftTaxBaseMode,
        taxBracketsEnabled: draftUseBrackets,
        taxBrackets: parsedDraftBrackets,
        taxIncomeSplittingEnabled: draftIncomeSplitting,
        taxSplitPrimaryPct: safeSplitPrimaryPct,
      }),
      'Update income tax settings'
    );
    setTaxModalOpen(false);
  };

  const handleSelectExpensePieSlice = (slice: WorksheetPieSlice) => {
    if (slice.id.startsWith('ann:')) {
      setOverviewDrilldown({
        year: currentYear,
        category: 'regular',
        focusSliceId: slice.id,
      });
      return;
    }
    if (slice.id.startsWith('per:')) {
      setOverviewDrilldown({
        year: currentYear,
        category: 'infrequent',
        focusSliceId: slice.id,
      });
      return;
    }
    if (slice.id === 'tax:drag') {
      setOverviewDrilldown({
        year: currentYear,
        category: 'tax',
        focusSliceId: slice.id,
      });
    }
  };

  const previewModalPeriodicStats = useMemo(() => {
    const cost = Math.max(0, Number(draftPerCost) || 0);
    const startingYear = Math.round(draftPerStartYear || currentYear);
    const frequencyYears = draftPerIsRecurring
      ? Math.max(1, Math.round(Number(draftPerFreq) || 1))
      : 1;
    const parsedOcc = Number(draftPerOccurrences.trim());
    const occurrences = !draftPerIsRecurring
      ? 1
      : draftPerLimitMode === 'occurrences' && Number.isFinite(parsedOcc) && parsedOcc >= 1
      ? Math.round(parsedOcc)
      : null;
    const endYear =
      draftPerIsRecurring && draftPerLimitMode === 'endYear' ? draftPerEndYear : null;
    return computePeriodicLifetimeStats(
      {
        id: 'preview',
        name: draftPerName || 'Preview',
        estimatedCost: cost,
        isRecurring: draftPerIsRecurring,
        frequencyYears,
        startingYear,
        occurrences,
        endYear,
      },
      { currentYear, lifespanYears: fullHorizonYears }
    );
  }, [
    currentYear,
    draftPerCost,
    draftPerEndYear,
    draftPerFreq,
    draftPerIsRecurring,
    draftPerLimitMode,
    draftPerName,
    draftPerOccurrences,
    draftPerStartYear,
    fullHorizonYears,
  ]);

  const parsedDraftSplitPrimaryPct = useMemo(() => {
    const parsed = Number(draftSplitPrimaryPct);
    if (!Number.isFinite(parsed)) return DEFAULT_TAX_SPLIT_PRIMARY_PCT;
    return Math.min(100, Math.max(0, Math.round(parsed * 10) / 10));
  }, [draftSplitPrimaryPct]);

  const previewModalTaxCalc = useMemo(() => {
    const safeFlat = Math.min(75, Math.max(0, Number(draftTaxDragPct) || 0));
    return computeAnnualTax(
      {
        retirementTaxRatePct: safeFlat,
        taxBaseMode: draftTaxBaseMode,
        taxBracketsEnabled: draftUseBrackets,
        taxBrackets: parsedDraftBrackets,
        taxIncomeSplittingEnabled: draftIncomeSplitting,
        taxSplitPrimaryPct: parsedDraftSplitPrimaryPct,
      },
      currentAnnualIncome,
      summary.combinedAnnualExpenses,
      1
    );
  }, [
    currentAnnualIncome,
    draftIncomeSplitting,
    draftTaxBaseMode,
    draftTaxDragPct,
    draftUseBrackets,
    parsedDraftBrackets,
    parsedDraftSplitPrimaryPct,
    summary.combinedAnnualExpenses,
  ]);
  const previewModalTaxRate = previewModalTaxCalc.effectiveRatePct;
  const previewModalTaxAmount = previewModalTaxCalc.taxReal;

  const expenseTabs = useMemo(
    () =>
      EXPENSE_SUBTABS.map((tab) =>
        tab.id === 'regular' && worksheet.annualItems.length === 0
          ? { ...tab, todo: true, todoLabel: 'Add regular annual living expenses' }
          : tab
      ),
    [worksheet.annualItems.length]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Expense Worksheet
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Estimate total annual spending from{' '}
          <button
            type="button"
            onClick={() => onSelectSubTab('regular')}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            regular costs
          </button>
          ,{' '}
          <button
            type="button"
            onClick={() => onSelectSubTab('infrequent')}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            infrequent outlays
          </button>
          , and{' '}
          <button
            type="button"
            onClick={() => onSelectSubTab('tax')}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            income tax
          </button>
          .
        </p>
      </div>

      {/* Helpful banner when previous 12 full months has $0 but latest 12 ledger months has expenses */}
      {prev12Preview.totalHistorical === 0 &&
        hasDistinctLatestPeriod &&
        selectedWindow === 'prev12' &&
        latest12Period && (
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
                'ClearCashflow'
              )}{' '}
              has no expense transactions in {prev12FullLabel}, but has historical transactions ending in {latest12Label}.
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedWindow('latest12');
                const fresh = buildAnnualExpensesFromCashflow(
                  cashflowTransactions,
                  cashflowCategories,
                  latest12Period
                );
                onUpdateWorksheet(
                  (prev) => ({
                    ...prev,
                    annualItems: fresh.items,
                    populatedFromPeriodLabel: fresh.periodLabel,
                    populatedAt: new Date().toISOString(),
                  }),
                  `Populate expense worksheet (${fresh.periodLabel})`
                );
              }}
              className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium cursor-pointer"
            >
              Load {latest12Label}
            </button>
          </div>
        )}

      {/* Section Tabs */}
      <SubpageTabs
        ariaLabel="Expense Worksheet sections"
        tabs={expenseTabs}
        activeId={subTab}
        onSelect={onSelectSubTab}
      />

      {/* Section 0: Overview */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <WorksheetPieChart
            title="Annual Expense Breakdown"
            subtitle={
              showAmortizedInfrequent
                ? 'Each slice represents one active regular expense, amortized infrequent item, or estimated income tax — click a slice to inspect'
                : 'Each slice represents one active regular expense or estimated income tax — click a slice to inspect'
            }
            slices={expensePieSlices}
            currency={currency}
            emptyText={
              showAmortizedInfrequent
                ? 'No active annual expenses, infrequent items, or income tax configured yet.'
                : 'No active regular annual expenses or income tax configured yet.'
            }
            palette="expense"
            headerRight={
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAmortizedInfrequent}
                    onChange={(e) => setShowAmortizedInfrequent(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
                  />
                  <span>Show amortized infrequent</span>
                </label>
                <span className="font-mono tabular-nums">
                  Pre-tax {fmt(piePreTaxTotal)} + Income Tax {fmt(pieTaxAmount)}
                </span>
              </div>
            }
            onSelectSlice={handleSelectExpensePieSlice}
          />
          <ExpenseTimelineChart
            worksheet={worksheet}
            taxRatePct={withdrawalTaxRatePct}
            assumptions={assumptions}
            annualIncome={currentAnnualIncome}
            currency={currency}
            fullHorizonYears={fullHorizonYears}
            onSelectYear={(year) => setOverviewDrilldown({ year, category: 'total' })}
          />

          {/* Annual Expenses Schedule Table */}
          <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Projected Annual Expenses by Year
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click any amount to drill down into itemized expenses or tax details for that year
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {overviewTimeline.length} year{overviewTimeline.length === 1 ? '' : 's'} · Today&apos;s dollars
              </span>
            </div>

            <div className="max-h-[440px] overflow-auto thin-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pl-4 pr-3 font-medium">Year</th>
                    <th className="py-2.5 px-3 font-medium text-right">Regular</th>
                    <th className="py-2.5 px-3 font-medium text-right">Infrequent</th>
                    <th className="py-2.5 px-3 font-medium text-right">Income Tax</th>
                    <th className="py-2.5 px-3 font-semibold text-right bg-slate-100/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border-l border-slate-200 dark:border-slate-700/80">
                      Annual Total
                    </th>
                    <th className="py-2.5 pl-3 pr-4 font-medium text-right">vs Prev Yr</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overviewTimeline.map((pt, idx) => {
                    const prevTotal = idx > 0 ? overviewTimeline[idx - 1].totalWithTax : null;
                    const delta = prevTotal !== null ? pt.totalWithTax - prevTotal : null;
                    const pctChange =
                      delta !== null && prevTotal !== null && prevTotal > 0
                        ? (delta / prevTotal) * 100
                        : null;
                    return (
                      <tr
                        key={pt.year}
                        className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                      >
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
                                people={householdPeople}
                                className="w-3 h-3 shrink-0"
                                showJointIcon={false}
                              />
                              <span>{Math.max(0, effectiveCurrentAge + (pt.year - currentYear))}</span>
                            </span>
                            {spouseBirthYear !== null && (
                              <span className="inline-flex items-center gap-0.5">
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  /
                                </span>
                                <PersonIcon
                                  person={spousePerson}
                                  people={householdPeople}
                                  className="w-3 h-3 shrink-0"
                                  showJointIcon={false}
                                />
                                <span>{Math.max(0, pt.year - spouseBirthYear)}</span>
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setOverviewDrilldown({ year: pt.year, category: 'regular' })
                            }
                            aria-label={`View regular expenses for ${pt.year}`}
                            className="font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
                          >
                            {fmt(pt.regularTotal)}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setOverviewDrilldown({ year: pt.year, category: 'infrequent' })
                            }
                            aria-label={`View infrequent expenses for ${pt.year}`}
                            className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${
                              pt.infrequentTotal > 0
                                ? 'text-blue-700 dark:text-blue-400 font-medium hover:text-blue-800 dark:hover:text-blue-300'
                                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                            }`}
                          >
                            {fmt(pt.infrequentTotal)}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setOverviewDrilldown({ year: pt.year, category: 'tax' })
                            }
                            aria-label={`View income tax details for ${pt.year}`}
                            className="font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
                          >
                            {fmt(pt.taxTotal)}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap bg-slate-50/80 dark:bg-slate-800/35 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-950/25 border-l border-slate-200/80 dark:border-slate-800 transition-colors">
                          <button
                            type="button"
                            onClick={() =>
                              setOverviewDrilldown({ year: pt.year, category: 'total' })
                            }
                            aria-label={`View total annual expense breakdown for ${pt.year}`}
                            className="font-mono tabular-nums font-bold text-slate-950 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
                          >
                            {fmt(pt.totalWithTax)}
                          </button>
                        </td>
                        <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap font-mono tabular-nums text-[11px]">
                          {delta === null || Math.abs(delta) < 0.5 ? (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          ) : (
                            <span
                              className={
                                delta > 0
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {delta > 0 ? `+${fmt(delta)}` : `-${fmt(Math.abs(delta))}`}
                              {pctChange !== null && (
                                <span className="text-[10px] opacity-80 ml-1">
                                  ({pctChange > 0 ? `+${pctChange.toFixed(0)}` : pctChange.toFixed(0)}%)
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Section 1: Regular Annual Expenses (Cards & Modal) */}
      {subTab === 'regular' && (
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
              Regular Annual Expenses
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click an item to edit or move to{' '}
              <button
                type="button"
                onClick={() => onSelectSubTab('infrequent')}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Infrequent
              </button>
              .
            </span>
          </div>

          <div
            role="group"
            aria-label="Annual expense actions"
            className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0"
          >
            {hasExpenseCategories && (
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <img
                  src={getAssetUrl('assets/clear-cashflow-logo.png')}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-3.5 h-3.5 object-contain shrink-0"
                />
                <span>Compare to Actuals</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddAnnualModal}
              className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Annual Expense
            </button>
          </div>
        </div>

        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Annual Categories
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {worksheet.annualItems.length}
              </span>
            </div>
            {worksheet.annualItems.length > 1 && (
              <div
                role="group"
                aria-label="Sort regular annual expenses"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setExpenseSortMode('amount')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    expenseSortMode === 'amount'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Largest
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseSortMode('alpha')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    expenseSortMode === 'alpha'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  A–Z
                </button>
              </div>
            )}
          </div>

          {worksheet.annualItems.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                <Receipt className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No annual expense items yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hasExpenseCategories
                    ? 'Add regular annual expense items manually, or sync top-level categories and 12-month spending from ClearCashflow.'
                    : 'Add regular annual expense items manually to model your baseline household spending.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openAddAnnualModal}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Annual Expense
                </button>
                {hasExpenseCategories && (
                  <button
                    type="button"
                    onClick={handleSyncFromCashflow}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <img
                      src={getAssetUrl('assets/clear-cashflow-logo.png')}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 object-contain shrink-0"
                    />
                    <span>Sync from ClearCashflow</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sortedAnnualItems.map((item) => {
                  const diff = item.projectedAnnualAmount - item.historical12mAmount;
                  const diffClass =
                    Math.abs(diff) < 1
                      ? 'text-slate-400 dark:text-slate-500'
                      : diff > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400';

                  return (
                    <div
                      key={item.id}
                      onClick={() => openEditAnnualModal(item)}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums">
                              Prev 12 mo: {fmt(item.historical12mAmount)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={`font-mono tabular-nums ${diffClass}`}>
                              {Math.abs(diff) < 1
                                ? 'Matches 12m'
                                : `${diff > 0 ? '+' : ''}${fmt(diff)} vs 12m`}
                            </span>
                            {item.notes && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[240px]">{item.notes}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                            {fmt(item.projectedAnnualAmount)}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveToPeriodic(item);
                            }}
                            title="Move to Infrequent Expenses"
                            aria-label={`Move ${item.name} to infrequent expenses`}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
                          >
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditAnnualModal(item);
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
                              handleDeleteAnnualItem(item.id);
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
                })}
              </div>

              <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <span>
                  Total Regular Annual Expenses ({summary.activeAnnualCount} active)
                </span>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    12m Actuals: {fmt(summary.historical12mTotal)}
                  </span>
                  <span>Projected: {fmt(summary.annualRecurringProjectedTotal)}/yr</span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
      )}

      {/* Section 2: Infrequent Expenses (Cards & Modal) */}
      {subTab === 'infrequent' && (
      <div className="space-y-3">
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
                Infrequent Expenses
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Multi-year costs amortized into an annual reserve.{' '}
                <button
                  type="button"
                  onClick={() => setShowInfrequentInfo((prev) => !prev)}
                  aria-expanded={showInfrequentInfo}
                  className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
                >
                  <span>How this works</span>
                  {showInfrequentInfo ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </span>
            </div>

            <button
              type="button"
              onClick={openAddPeriodicModal}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Infrequent Expense
            </button>
          </div>
          {showInfrequentInfo && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
              Track one-time or recurring multi-year outlays (such as vehicles, home maintenance, or major trips). Recurring items are divided by their cycle length to estimate the annual reserve needed alongside your regular spending.
            </p>
          )}
        </div>

        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Infrequent Items
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {worksheet.periodicItems.length}
              </span>
            </div>
            {worksheet.periodicItems.length > 1 && (
              <div
                role="group"
                aria-label="Sort infrequent expenses"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setExpenseSortMode('amount')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    expenseSortMode === 'amount'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Largest
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseSortMode('alpha')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    expenseSortMode === 'alpha'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  A–Z
                </button>
              </div>
            )}
          </div>

          {worksheet.periodicItems.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No infrequent expenses added yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add lumpy multi-year purchases like car replacements, roof repairs, or major vacations to calculate their annualized cost.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddPeriodicModal}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Infrequent Expense
              </button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sortedPeriodicItems.map((item) => {
                  const stats = computePeriodicLifetimeStats(item, {
                    currentYear,
                    lifespanYears: fullHorizonYears,
                  });

                  return (
                    <div
                      key={item.id}
                      onClick={() => openEditPeriodicModal(item)}
                      className="px-3.5 sm:px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                        {/* Left / Top: Title + Mobile Actions + Metadata */}
                        <div className="min-w-0 flex-1 space-y-1 sm:space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                {item.name}
                              </span>
                            </div>

                            {/* Mobile action buttons pinned to title row */}
                            <div className="flex sm:hidden items-center gap-0.5 shrink-0 -mr-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditPeriodicModal(item);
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
                                  handleDeletePeriodicItem(item.id);
                                }}
                                aria-label={`Delete ${item.name}`}
                                title={`Delete ${item.name}`}
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="pl-[22px] sm:pl-0 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {stats.isRecurring ? (
                              <>
                                <span>
                                  Every {item.frequencyYears} yr{item.frequencyYears === 1 ? '' : 's'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>Starts {item.startingYear}</span>
                                <span aria-hidden="true">·</span>
                                <span>{stats.occurrencesInLifespan}×</span>
                                {item.endYear != null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Until {Math.round(item.endYear)}</span>
                                  </>
                                )}
                              </>
                            ) : (
                              <span>One-time · {item.startingYear}</span>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Cost: {fmt(item.estimatedCost)}</span>
                            {item.notes && (
                              <span className="hidden sm:inline-flex items-center gap-2 min-w-0">
                                <span aria-hidden="true">·</span>
                                <span className="font-sans truncate max-w-[220px]">
                                  {item.notes}
                                </span>
                              </span>
                            )}
                          </div>

                          {item.notes && (
                            <p className="sm:hidden pl-[22px] text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {item.notes}
                            </p>
                          )}
                        </div>

                        {/* Right / Bottom: Amortized & Lifetime + Desktop Actions */}
                        <div className="pl-[22px] sm:pl-0 pt-1.5 sm:pt-0 mt-0.5 sm:mt-0 border-t border-slate-100 dark:border-slate-800/70 sm:border-t-0 flex items-baseline justify-between sm:justify-end sm:items-center gap-3 shrink-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 w-full sm:w-auto sm:block sm:text-right">
                            <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-blue-600 dark:text-blue-400">
                              {fmt(stats.annualAmortized)}/yr
                            </p>
                            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              Lifetime: {fmt(stats.lifetimeCost)} · {stats.amortizedYears} yrs
                            </p>
                          </div>

                          <div className="hidden sm:flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditPeriodicModal(item);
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
                                handleDeletePeriodicItem(item.id);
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
                    </div>
                  );
                })}
              </div>

              <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <span>
                  Calculated Annual Amortized Amount ({summary.activePeriodicCount} active · over {summary.lifespanYears} yrs)
                </span>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-4 gap-y-0.5 font-mono tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    Lifetime Total: {fmt(summary.periodicLifetimeTotal)}
                  </span>
                  <span className="text-blue-700 dark:text-blue-400">
                    {fmt(summary.periodicAnnualAmortizedTotal)}/yr
                  </span>
                </div>
              </div>
            </>
          )}

          {upcomingSchedule.length > 0 && (
            <div className="px-3.5 sm:px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13191D]/60 space-y-2 text-xs">
              <span className="block font-semibold text-slate-700 dark:text-slate-200">
                Upcoming Scheduled Years
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
                {upcomingSchedule.slice(0, 6).map((slot) => (
                  <div
                    key={slot.year}
                    className="flex items-baseline justify-between gap-2 min-w-0 text-slate-600 dark:text-slate-300"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                        {slot.year}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({slot.labels.join(', ')})
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {fmt(slot.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {/* Section 3: Tax (Withdrawal Tax Drag) */}
      {subTab === 'tax' && (
      <div className="space-y-3">
        <div className="space-y-2 min-w-0">
          <div className="space-y-0.5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
              Income Tax
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set a fixed annual tax or an average tax rate applied to{' '}
              <button
                type="button"
                onClick={() => onSelectSubTab('regular')}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                expenses
              </button>
              .{' '}
              <button
                type="button"
                onClick={() => setShowTaxInfo((prev) => !prev)}
                aria-expanded={showTaxInfo}
                className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
              >
                <span>Tax estimate help</span>
                {showTaxInfo ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </p>
          </div>
          {showTaxInfo && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
              Your annual income tax can be entered as a fixed dollar amount or as an average tax drag percentage applied to your total annual expenses (regular plus infrequent). For a quick estimate in Canada, try the{' '}
              <a
                href="https://www.wealthsimple.com/en-ca/tool/tax-calculator"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>WealthSimple Income Tax Calculator</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              .
            </p>
          )}
        </div>

        <section
          onClick={openTaxModal}
          className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          {/* Primary Calculated Tax Hero Row */}
          <div className="px-4 sm:px-5 py-4 flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Calculated Annual Income Tax</span>
              </div>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="font-mono tabular-nums font-bold text-2xl sm:text-[28px] leading-tight tracking-tight text-slate-950 dark:text-white">
                  {fmt(calculatedAnnualTax)}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  / year
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {activeTaxCalc.incomeSplittingEnabled ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      <PersonBadge
                        person={primaryPerson}
                        people={householdPeople}
                        iconClassName="w-3 h-3 shrink-0"
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                      >
                        {primaryPersonName}
                      </PersonBadge>
                      <span>
                        ({activeTaxCalc.primarySplitPct}%):{' '}
                        {fmt(activeTaxCalc.primaryBaseReal)} × {activeTaxCalc.primaryRatePct.toFixed(1)}% ={' '}
                        {fmt(activeTaxCalc.primaryTaxReal)}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <PersonBadge
                        person={spousePerson}
                        people={householdPeople}
                        iconClassName="w-3 h-3 shrink-0"
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                      >
                        {spousePersonName ?? 'Spouse'}
                      </PersonBadge>
                      <span>
                        ({activeTaxCalc.spouseSplitPct}%):{' '}
                        {fmt(activeTaxCalc.spouseBaseReal)} × {activeTaxCalc.spouseRatePct.toFixed(1)}% ={' '}
                        {fmt(activeTaxCalc.spouseTaxReal)}
                      </span>
                    </span>
                  </div>
                ) : (
                  <>
                    {fmt(activeTaxCalc.taxableBaseReal)} × {withdrawalTaxRatePct.toFixed(1)}% ={' '}
                    {fmt(calculatedAnnualTax)} / yr
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openTaxModal();
              }}
              aria-label="Edit Income Tax Settings"
              title="Edit Income Tax Settings"
              className="min-h-[32px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Edit</span>
            </button>
          </div>

          {/* Selected Configuration & Taxable Base Details */}
          <div className="border-t border-slate-100 dark:border-slate-800/90 px-4 sm:px-5 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 bg-slate-50/50 dark:bg-[#13191D]/60">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tax Rate Method
              </p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeTaxCalc.isBracketed ? 'Tax Brackets' : 'Single Rate'}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {withdrawalTaxRatePct.toFixed(1)}%
                {activeTaxCalc.incomeSplittingEnabled ? ' blended' : ' average rate'}
                {activeTaxCalc.incomeSplittingEnabled
                  ? ` · Split ${activeTaxCalc.primarySplitPct}/${activeTaxCalc.spouseSplitPct}`
                  : ''}
              </p>
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Applied To
              </p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                {getTaxBaseModeLabel(activeTaxCalc.mode)}
              </p>
              {activeTaxCalc.mode === 'higher_of_income_or_expenses' && (
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Income {fmt(currentAnnualIncome)} vs. Expenses {fmt(summary.combinedAnnualExpenses)}
                </p>
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Taxable Base Used
              </p>
              <p className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {fmt(activeTaxCalc.taxableBaseReal)}
                <span className="font-sans font-normal text-[11px] text-slate-500 dark:text-slate-400">
                  {' '}
                  / yr
                </span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                From {getTaxBaseModeShortLabel(activeTaxCalc.mode)}
              </p>
            </div>
          </div>

          {/* Configured Rate / Brackets Breakdown */}
          {activeTaxCalc.isBracketed && normalizedSavedBrackets.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800/90 px-4 sm:px-5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  Configured Tax Brackets
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Active bracket highlighted
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums">
                {normalizedSavedBrackets.map((b, idx) => {
                  const isActive = activeTaxCalc.incomeSplittingEnabled
                    ? activeTaxCalc.primaryMatchedBracket?.id === b.id ||
                      activeTaxCalc.spouseMatchedBracket?.id === b.id
                    : activeTaxCalc.matchedBracket?.id === b.id;
                  const prevCap = idx > 0 ? normalizedSavedBrackets[idx - 1].upToAmount : null;
                  const rangeLabel =
                    b.upToAmount !== null
                      ? `≤ ${fmt(b.upToAmount)}`
                      : prevCap !== null
                      ? `> ${fmt(prevCap)}`
                      : 'All amounts';
                  return (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70 ${
                        isActive
                          ? 'text-blue-700 dark:text-blue-400 font-semibold'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="truncate">{rangeLabel}</span>
                      <span className="shrink-0">
                        {b.ratePct.toFixed(1)}%{isActive ? ' · Active' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
      )}

      {/* ADD / EDIT ANNUAL EXPENSE MODAL */}
      {annualModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-annual-expense-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAnnualModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-annual-expense-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {annualModalMode === 'add' ? 'Add Annual Expense' : 'Edit Annual Expense'}
                </h2>
                {annualModalMode === 'edit' && editingAnnualItem && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Prev 12 mo actual: {fmt(editingAnnualItem.historical12mAmount)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeAnnualModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAnnualModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Category / Expense Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftAnnName}
                  onChange={(e) => setDraftAnnName(e.target.value)}
                  placeholder="e.g., Housing, Groceries, Travel"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Projected Annual Amount ({currency})
                  </label>
                  {annualModalMode === 'edit' && draftAnnHistorical > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraftAnnProjected(String(draftAnnHistorical))}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Match 12m ({fmt(draftAnnHistorical)})
                    </button>
                  )}
                </div>
                <NumericInput
                  min={0}
                  step={1}
                  required
                  value={draftAnnProjected.trim() === '' ? 0 : Number(draftAnnProjected)}
                  onChange={(val) => setDraftAnnProjected(String(val))}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftAnnNotes}
                  onChange={(e) => setDraftAnnNotes(e.target.value)}
                  placeholder="Optional note or adjustment reason"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div className="flex items-center gap-1">
                  {annualModalMode === 'edit' && editingAnnualItem && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = editingAnnualItem.id;
                          closeAnnualModal();
                          handleDeleteAnnualItem(targetId);
                        }}
                        className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = editingAnnualItem;
                          closeAnnualModal();
                          handleMoveToPeriodic(target);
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
                    onClick={closeAnnualModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftAnnName.trim()}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {annualModalMode === 'add' ? 'Add Expense' : 'Save Expense'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT INFREQUENT EXPENSE MODAL */}
      {periodicModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-periodic-expense-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePeriodicModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-periodic-expense-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {periodicModalMode === 'add'
                    ? 'Add Infrequent Expense'
                    : 'Edit Infrequent Expense'}
                </h2>
                {periodicModalMode === 'edit' && editingPeriodicItem && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {resolvePeriodicIsRecurring(editingPeriodicItem)
                      ? `${fmt(editingPeriodicItem.estimatedCost)} every ${editingPeriodicItem.frequencyYears} yrs · Starts ${editingPeriodicItem.startingYear}${
                          editingPeriodicItem.occurrences != null
                            ? ` · ${Math.round(editingPeriodicItem.occurrences)}×`
                            : ''
                        }${
                          editingPeriodicItem.endYear != null
                            ? ` · Until ${Math.round(editingPeriodicItem.endYear)}`
                            : ''
                        }`
                      : `One-time ${fmt(editingPeriodicItem.estimatedCost)} in ${editingPeriodicItem.startingYear}`}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closePeriodicModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePeriodicModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Expense Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftPerName}
                  onChange={(e) => setDraftPerName(e.target.value)}
                  placeholder="e.g., Vehicle Replacement, Roof Repairs"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Estimated Amount ({currency})
                  </label>
                  <NumericInput
                    min={0}
                    step={1}
                    required
                    value={draftPerCost.trim() === '' ? 0 : Number(draftPerCost)}
                    onChange={(val) => setDraftPerCost(String(val))}
                    className="w-full"
                    inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {draftPerIsRecurring ? 'Starting Year' : 'Year'}
                  </label>
                  <YearInput
                    value={draftPerStartYear}
                    min={1970}
                    max={2150}
                    ariaLabel={draftPerIsRecurring ? 'Starting year' : 'Expense year'}
                    onChange={(next) => {
                      if (next !== null) setDraftPerStartYear(next);
                    }}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              </div>

              {/* Recurrence toggle & settings */}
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
                    checked={draftPerIsRecurring}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setDraftPerIsRecurring(next);
                      if (next && (!draftPerFreq || Number(draftPerFreq) < 1)) {
                        setDraftPerFreq('5');
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/30 cursor-pointer shrink-0"
                  />
                </label>

                {draftPerIsRecurring && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Repeat Every (Years)
                        </label>
                        <NumericInput
                          min={1}
                          max={100}
                          step={1}
                          noPrivacy
                          required
                          ariaLabel="Years between recurrence"
                          value={draftPerFreq.trim() === '' ? 5 : Math.round(Number(draftPerFreq) || 1)}
                          onChange={(val) => setDraftPerFreq(String(Math.max(1, Math.round(val))))}
                          className="w-full"
                          inputClassName="min-h-[36px] rounded-lg px-2.5 py-1.5 text-sm text-right"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Recurrence Ends
                        </label>
                        <div
                          role="group"
                          aria-label="Recurrence limit mode"
                          className="grid grid-cols-3 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 min-h-[36px]"
                        >
                          {(
                            [
                              { id: 'unlimited' as const, label: 'None' },
                              { id: 'occurrences' as const, label: 'Count' },
                              { id: 'endYear' as const, label: 'End Yr' },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => {
                                setDraftPerLimitMode(mode.id);
                                if (mode.id === 'endYear' && draftPerEndYear == null) {
                                  setDraftPerEndYear(
                                    (draftPerStartYear || currentYear) +
                                      Math.max(1, Math.round(Number(draftPerFreq) || 5)) * 2
                                  );
                                }
                              }}
                              className={`px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                draftPerLimitMode === mode.id
                                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {draftPerLimitMode === 'occurrences' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Number of Occurrences
                        </label>
                        <NumericInput
                          min={1}
                          max={200}
                          step={1}
                          noPrivacy
                          required
                          ariaLabel="Number of occurrences"
                          value={
                            draftPerOccurrences.trim() === ''
                              ? 1
                              : Math.max(1, Math.round(Number(draftPerOccurrences) || 1))
                          }
                          onChange={(val) =>
                            setDraftPerOccurrences(String(Math.max(1, Math.round(val))))
                          }
                          className="w-full"
                          inputClassName="min-h-[36px] rounded-lg px-2.5 py-1.5 text-sm text-right"
                        />
                      </div>
                    )}

                    {draftPerLimitMode === 'endYear' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          End Year
                        </label>
                        <YearInput
                          value={draftPerEndYear}
                          min={draftPerStartYear || 1970}
                          max={2150}
                          defaultStepYear={
                            (draftPerStartYear || currentYear) +
                            Math.max(1, Math.round(Number(draftPerFreq) || 5))
                          }
                          ariaLabel="Recurrence end year"
                          onChange={(next) => setDraftPerEndYear(next)}
                          className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftPerNotes}
                  onChange={(e) => setDraftPerNotes(e.target.value)}
                  placeholder="Optional note or timing details"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="rounded-xl bg-white dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 text-xs">
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {previewModalPeriodicStats.isRecurring
                    ? `${previewModalPeriodicStats.occurrencesInLifespan}× in lifespan${
                        previewModalPeriodicStats.lastYear !== null
                          ? ` (last: ${previewModalPeriodicStats.lastYear})`
                          : ''
                      }`
                    : `One-time in ${Math.round(draftPerStartYear || currentYear)}`}
                </span>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-3 gap-y-0.5 font-mono tabular-nums">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">
                    Lifetime: {fmt(previewModalPeriodicStats.lifetimeCost)}
                  </span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {fmt(previewModalPeriodicStats.annualAmortized)}/yr (over{' '}
                    {previewModalPeriodicStats.amortizedYears} yrs)
                  </span>
                </div>
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {periodicModalMode === 'edit' && editingPeriodicItem && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingPeriodicItem.id;
                        closePeriodicModal();
                        handleDeletePeriodicItem(targetId);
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
                    onClick={closePeriodicModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftPerName.trim()}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {periodicModalMode === 'add' ? 'Add Item' : 'Save Item'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT WITHDRAWAL TAX DRAG MODAL */}
      {taxModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-tax-drag-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTaxModalOpen(false);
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
                  Configure average tax rate(s) and what annual base tax applies to across projections
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTaxModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveTaxModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
                {/* 1. Apply Tax To */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Apply Tax To
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {(
                      [
                        {
                          id: 'income' as const,
                          title: 'Total Annual Income',
                        },
                        {
                          id: 'expenses' as const,
                          title: 'Total Annual Expenses',
                        },
                        {
                          id: 'higher_of_income_or_expenses' as const,
                          title: 'Higher of Annual Total Income or Expenses',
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
                              ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 dark:border-blue-500'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div
                            className={`text-xs font-semibold leading-snug ${
                              active
                                ? 'text-blue-700 dark:text-blue-300'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {opt.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Rate Mode Toggle: Single Rate vs Tax Brackets */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Average Tax Rate Method
                    </span>
                    <div
                      role="group"
                      aria-label="Tax rate method"
                      className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleDraftBrackets(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          !draftUseBrackets
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Single Rate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDraftBrackets(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          draftUseBrackets
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Tax Brackets
                      </button>
                    </div>
                  </div>

                  {!draftUseBrackets ? (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Single Average Tax Rate (%)
                      </label>
                      <NumericInput
                        min={0}
                        max={75}
                        step={0.5}
                        noPrivacy
                        required
                        autoFocus
                        value={draftTaxDragPct.trim() === '' ? 0 : Number(draftTaxDragPct)}
                        onChange={(val) => setDraftTaxDragPct(String(val))}
                        className="w-full"
                        inputClassName="min-h-[38px] rounded-xl px-2.5 py-1.5 text-sm text-right"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Set the average tax rate (%) applied when the annual taxable amount (in today&apos;s dollars) falls within each bracket.
                      </p>

                      {/* 2026 Canadian Province / Territory Populator */}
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
                            setSelectedProvince(e.target.value as CanadianProvinceCode)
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
                          onClick={handlePopulateProvinceBrackets}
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
                            Populate from a 2026 Canadian province above or click Add Bracket below.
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
                                    value={row.upToAmount.trim() === '' ? 0 : Number(row.upToAmount)}
                                    onChange={(val) => {
                                      setDraftTaxBrackets((prev) =>
                                        prev.map((r) =>
                                          r.id === row.id ? { ...r, upToAmount: String(val) } : r
                                        )
                                      );
                                    }}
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
                                  value={row.ratePct.trim() === '' ? 0 : Number(row.ratePct)}
                                  onChange={(val) => {
                                    setDraftTaxBrackets((prev) =>
                                      prev.map((r) =>
                                        r.id === row.id ? { ...r, ratePct: String(val) } : r
                                      )
                                    );
                                  }}
                                  className="w-full"
                                  inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
                                />
                              </div>

                              <div className="col-span-1 flex justify-end">
                                {!row.isTop && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDraftBracket(row.id)}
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
                          onClick={handleAddDraftBracket}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Bracket
                        </button>
                        {draftTaxBrackets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDraftTaxBrackets([])}
                            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            Clear brackets
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Spousal Income Splitting */}
                <div className="space-y-2.5 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Income Splitting Across Spouses
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Splits the taxable base between two spouses before applying tax brackets
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Income splitting mode"
                      className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setDraftIncomeSplitting(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          !draftIncomeSplitting
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Off
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftIncomeSplitting(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          draftIncomeSplitting
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Split
                      </button>
                    </div>
                  </div>

                  {draftIncomeSplitting && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Split Ratio ({primaryPersonName} / {spousePersonName ?? 'Spouse'})
                        </span>
                        <div className="flex items-center gap-1">
                          {[50, 60, 70, 80].map((pct) => {
                            const active = Math.abs(parsedDraftSplitPrimaryPct - pct) < 0.01;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setDraftSplitPrimaryPct(String(pct))}
                                className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums font-medium border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-700 dark:text-blue-300'
                                    : 'bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                        value={parsedDraftSplitPrimaryPct}
                        onChange={(e) => setDraftSplitPrimaryPct(e.target.value)}
                        className="w-full accent-blue-600 cursor-pointer"
                      />

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 truncate">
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
                            min={0}
                            max={100}
                            step={1}
                            noPrivacy
                            ariaLabel={`${primaryPersonName} income split percentage`}
                            value={parsedDraftSplitPrimaryPct}
                            onChange={(val) => setDraftSplitPrimaryPct(String(val))}
                            className="w-full"
                            inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
                          />
                        </div>
                        <div>
                          <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 truncate">
                            <PersonBadge
                              person={spousePerson}
                              people={householdPeople}
                              iconClassName="w-3 h-3 shrink-0"
                              className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                            >
                              {spousePersonName ?? 'Spouse'} (%)
                            </PersonBadge>
                          </label>
                          <NumericInput
                            min={0}
                            max={100}
                            step={1}
                            noPrivacy
                            ariaLabel={`${spousePersonName ?? 'Spouse'} income split percentage`}
                            value={Math.round((100 - parsedDraftSplitPrimaryPct) * 10) / 10}
                            onChange={(val) => {
                              const clamped = Math.min(100, Math.max(0, Math.round(val * 10) / 10));
                              setDraftSplitPrimaryPct(String(Math.round((100 - clamped) * 10) / 10));
                            }}
                            className="w-full"
                            inputClassName="min-h-[34px] rounded-lg px-2.5 py-1 text-xs text-right"
                          />
                        </div>
                      </div>

                      {!draftUseBrackets && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                          Note: With a single flat rate, splitting leaves the total tax unchanged. Switch to Tax Brackets above to see progressive bracket savings.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Preview */}
                <div className="rounded-xl bg-white dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span>Annual Income (Current)</span>
                    <span className="font-mono tabular-nums">{fmt(currentAnnualIncome)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span>Pre-tax Annual Expenses</span>
                    <span className="font-mono tabular-nums">{fmt(summary.combinedAnnualExpenses)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>Taxable Base ({getTaxBaseModeShortLabel(previewModalTaxCalc.mode)})</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {fmt(previewModalTaxCalc.taxableBaseReal)}
                    </span>
                  </div>
                  {previewModalTaxCalc.incomeSplittingEnabled && (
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
                            ({previewModalTaxCalc.primarySplitPct}% · {previewModalTaxCalc.primaryRatePct.toFixed(1)}%)
                          </span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {fmt(previewModalTaxCalc.primaryBaseReal)} → {fmt(previewModalTaxCalc.primaryTaxReal)}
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
                            {spousePersonName ?? 'Spouse'}
                          </PersonBadge>
                          <span className="truncate">
                            ({previewModalTaxCalc.spouseSplitPct}% · {previewModalTaxCalc.spouseRatePct.toFixed(1)}%)
                          </span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {fmt(previewModalTaxCalc.spouseBaseReal)} → {fmt(previewModalTaxCalc.spouseTaxReal)}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between font-bold text-slate-900 dark:text-slate-50">
                    <span>
                      Calculated Annual Income Tax ({previewModalTaxRate.toFixed(1)}%
                      {previewModalTaxCalc.incomeSplittingEnabled ? ' blended' : ''})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                      {fmt(previewModalTaxAmount)}/yr
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={() => setTaxModalOpen(false)}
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
      )}

      {/* EXPENSE OVERVIEW DRILLDOWN SIDE PANEL (ClearCashflow style, read-only with edit icons) */}
      {overviewDrilldown && activeDrilldownPoint && activeDrilldownTaxCalc && (() => {
        const yearIdx = overviewTimeline.findIndex((pt) => pt.year === activeDrilldownPoint.year);
        const prevYear = yearIdx > 0 ? overviewTimeline[yearIdx - 1].year : null;
        const nextYear =
          yearIdx >= 0 && yearIdx < overviewTimeline.length - 1
            ? overviewTimeline[yearIdx + 1].year
            : null;
        const focusSliceId = overviewDrilldown.focusSliceId;
        const focusedAnnualItem =
          focusSliceId?.startsWith('ann:')
            ? worksheet.annualItems.find((item) => item.id === focusSliceId.slice(4)) ?? null
            : null;
        const focusedPeriodicItem =
          focusSliceId?.startsWith('per:')
            ? worksheet.periodicItems.find((item) => item.id === focusSliceId.slice(4)) ?? null
            : null;
        const focusedPeriodicStats = focusedPeriodicItem
          ? computePeriodicLifetimeStats(focusedPeriodicItem, {
              currentYear,
              lifespanYears: fullHorizonYears,
            })
          : null;
        const regularItemsSorted = [...worksheet.annualItems]
          .filter((item) => item.projectedAnnualAmount > 0)
          .sort(
            (a, b) =>
              b.projectedAnnualAmount - a.projectedAnnualAmount ||
              a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
          );
        const showRegular =
          overviewDrilldown.category === 'total' || overviewDrilldown.category === 'regular';
        const showInfrequent =
          overviewDrilldown.category === 'total' || overviewDrilldown.category === 'infrequent';
        const showTax =
          overviewDrilldown.category === 'total' || overviewDrilldown.category === 'tax';

        return (
          <FireSidePanel
            open={true}
            titleId="fire-expense-drilldown-title"
            title={
              <>
                {focusedAnnualItem
                  ? focusedAnnualItem.name
                  : focusedPeriodicItem
                  ? focusedPeriodicItem.name
                  : focusSliceId === 'tax:drag'
                  ? 'Estimated Income Tax'
                  : `${activeDrilldownPoint.year} Expense Details`}
                {!focusedAnnualItem && !focusedPeriodicItem && focusSliceId !== 'tax:drag' && (
                  <span
                    title={ageTooltip}
                    className="ml-1.5 font-mono text-xs font-medium text-slate-500 dark:text-slate-400"
                  >
                    ({formatAgeLabelForYear(activeDrilldownPoint.year)})
                  </span>
                )}
              </>
            }
            subtitle={
              focusedAnnualItem
                ? 'Regular annual expense · Read-only breakdown'
                : focusedPeriodicItem
                ? 'Infrequent amortized expense · Read-only breakdown'
                : focusSliceId === 'tax:drag'
                ? 'Annual income tax estimate · Read-only breakdown'
                : "Itemized expenses and income tax breakdown in today's dollars"
            }
            onClose={() => setOverviewDrilldown(null)}
            closeLabel="Close expense details"
            stepControls={
              focusSliceId
                ? undefined
                : {
                    canPrev: prevYear !== null,
                    canNext: nextYear !== null,
                    onPrev: () =>
                      prevYear !== null &&
                      setOverviewDrilldown((prev) =>
                        prev ? { ...prev, year: prevYear } : null
                      ),
                    onNext: () =>
                      nextYear !== null &&
                      setOverviewDrilldown((prev) =>
                        prev ? { ...prev, year: nextYear } : null
                      ),
                    prevLabel: 'Previous year',
                    nextLabel: 'Next year',
                  }
            }
            summaryStrip={
              <div className="flex flex-wrap items-center gap-1.5">
                {focusSliceId && (
                  <button
                    type="button"
                    onClick={() =>
                      setOverviewDrilldown((prev) =>
                        prev ? { year: prev.year, category: 'total' } : null
                      )
                    }
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                  >
                    ← View full {activeDrilldownPoint.year}
                  </button>
                )}
                {!focusSliceId &&
                  (
                    [
                      { id: 'total' as const, label: `Annual Total (${fmt(activeDrilldownPoint.totalWithTax)})` },
                      { id: 'regular' as const, label: `Regular (${fmt(activeDrilldownPoint.regularTotal)})` },
                      { id: 'infrequent' as const, label: `Infrequent (${fmt(activeDrilldownPoint.infrequentTotal)})` },
                      { id: 'tax' as const, label: `Income Tax (${fmt(activeDrilldownPoint.taxTotal)})` },
                    ] as const
                  ).map((tab) => {
                    const active = overviewDrilldown.category === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() =>
                          setOverviewDrilldown((prev) =>
                            prev ? { ...prev, category: tab.id, focusSliceId: undefined } : null
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer font-mono tabular-nums ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
              </div>
            }
            bodyClassName="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4"
            footer={
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span>Pre-tax: {fmt(activeDrilldownPoint.preTaxTotal)}</span>
                  <span aria-hidden="true">+</span>
                  <span>Tax: {fmt(activeDrilldownPoint.taxTotal)}</span>
                  <span aria-hidden="true">=</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {fmt(activeDrilldownPoint.totalWithTax)}/yr
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOverviewDrilldown(null)}
                  className="min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ml-auto"
                >
                  Close
                </button>
              </div>
            }
          >
            {/* Focused single regular expense card */}
            {focusedAnnualItem && (
              <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Regular Annual Expense
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewDrilldown(null);
                      openEditAnnualModal(focusedAnnualItem);
                    }}
                    aria-label={`Edit ${focusedAnnualItem.name}`}
                    title={`Edit ${focusedAnnualItem.name}`}
                    className="min-w-[28px] min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-700 inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
                <div className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Projected Annual Amount</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                      {fmt(focusedAnnualItem.projectedAnnualAmount)}/yr
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Previous 12 Months</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {fmt(focusedAnnualItem.historical12mAmount)}
                    </span>
                  </div>
                  {piePreTaxTotal + pieTaxAmount > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Share of Annual Total</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {((focusedAnnualItem.projectedAnnualAmount / (piePreTaxTotal + pieTaxAmount)) * 100).toFixed(1)}%
                      </span>
                    </div>
                  )}
                  {focusedAnnualItem.notes && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                        Notes
                      </p>
                      <p>{focusedAnnualItem.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Focused single infrequent expense card */}
            {focusedPeriodicItem && focusedPeriodicStats && (
              <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Infrequent Expense
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewDrilldown(null);
                      openEditPeriodicModal(focusedPeriodicItem);
                    }}
                    aria-label={`Edit ${focusedPeriodicItem.name}`}
                    title={`Edit ${focusedPeriodicItem.name}`}
                    className="min-w-[28px] min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-700 inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
                <div className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Amortized Annual Reserve</span>
                    <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                      {fmt(focusedPeriodicStats.annualAmortized)}/yr
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Lifetime Cost</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {fmt(focusedPeriodicStats.lifetimeCost)} (over {focusedPeriodicStats.amortizedYears} yrs)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Single Occurrence Cost</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {fmt(focusedPeriodicItem.estimatedCost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Schedule</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 text-right">
                      {focusedPeriodicStats.isRecurring
                        ? `Every ${focusedPeriodicItem.frequencyYears} yr${focusedPeriodicItem.frequencyYears === 1 ? '' : 's'} · Starts ${focusedPeriodicItem.startingYear} (${focusedPeriodicStats.occurrencesInLifespan}×)`
                        : `One-time · ${focusedPeriodicItem.startingYear}`}
                    </span>
                  </div>
                  {focusedPeriodicItem.notes && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                        Notes
                      </p>
                      <p>{focusedPeriodicItem.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!focusedAnnualItem && !focusedPeriodicItem && showRegular && focusSliceId !== 'tax:drag' && (
              <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Regular Annual Expenses ({regularItemsSorted.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {fmt(activeDrilldownPoint.regularTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOverviewDrilldown(null);
                        onSelectSubTab('regular');
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                </div>
                {regularItemsSorted.length === 0 ? (
                  <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No regular annual expenses with a projected amount greater than $0.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {regularItemsSorted.map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </div>
                          {item.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.notes}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {fmt(item.projectedAnnualAmount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setOverviewDrilldown(null);
                              openEditAnnualModal(item);
                            }}
                            aria-label={`Edit ${item.name}`}
                            title={`Edit ${item.name}`}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!focusedAnnualItem && !focusedPeriodicItem && showInfrequent && focusSliceId !== 'tax:drag' && (
              <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Infrequent Expenses Occurring in {activeDrilldownPoint.year} ({activeDrilldownPoint.infrequentItems.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {fmt(activeDrilldownPoint.infrequentTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOverviewDrilldown(null);
                        onSelectSubTab('infrequent');
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                </div>
                {activeDrilldownPoint.infrequentItems.length === 0 ? (
                  <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No infrequent expenses scheduled to occur in {activeDrilldownPoint.year}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeDrilldownPoint.infrequentItems.map((inf) => {
                      const fullItem = worksheet.periodicItems.find((p) => p.id === inf.id);
                      return (
                        <div
                          key={inf.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {inf.name}
                            </div>
                            {fullItem && (
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {resolvePeriodicIsRecurring(fullItem)
                                  ? `Every ${fullItem.frequencyYears} yr${fullItem.frequencyYears === 1 ? '' : 's'} · Starts ${fullItem.startingYear}`
                                  : `One-time · ${fullItem.startingYear}`}
                                {fullItem.notes ? ` · ${fullItem.notes}` : ''}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                              {fmt(inf.amount)}
                            </span>
                            {fullItem && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOverviewDrilldown(null);
                                  openEditPeriodicModal(fullItem);
                                }}
                                aria-label={`Edit ${fullItem.name}`}
                                title={`Edit ${fullItem.name}`}
                                className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {!focusedAnnualItem && !focusedPeriodicItem && showTax && (
              <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Income Tax Calculation ({activeDrilldownTaxCalc.effectiveRatePct.toFixed(1)}%)
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {fmt(activeDrilldownPoint.taxTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOverviewDrilldown(null);
                        openTaxModal();
                      }}
                      aria-label="Edit income tax settings"
                      title="Edit tax settings"
                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>Apply Tax To</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                      {getTaxBaseModeLabel(activeDrilldownTaxCalc.mode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>Annual Income</span>
                    <span className="font-mono tabular-nums">{fmt(currentAnnualIncome)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>Pre-tax Expenses ({activeDrilldownPoint.year})</span>
                    <span className="font-mono tabular-nums">{fmt(activeDrilldownPoint.preTaxTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                    <span>Taxable Base ({getTaxBaseModeShortLabel(activeDrilldownTaxCalc.mode)})</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {fmt(activeDrilldownTaxCalc.taxableBaseReal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                    <span>
                      {activeDrilldownTaxCalc.incomeSplittingEnabled
                        ? 'Blended Effective Tax Rate'
                        : activeDrilldownTaxCalc.isBracketed
                        ? 'Matched Bracket Avg Rate'
                        : 'Single Average Tax Rate'}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                      {activeDrilldownTaxCalc.effectiveRatePct.toFixed(1)}%
                      {!activeDrilldownTaxCalc.incomeSplittingEnabled &&
                        activeDrilldownTaxCalc.matchedBracket && (
                          <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                            (
                            {activeDrilldownTaxCalc.matchedBracket.upToAmount !== null
                              ? `≤ ${fmt(activeDrilldownTaxCalc.matchedBracket.upToAmount)}`
                              : 'Top bracket'}
                            )
                          </span>
                        )}
                    </span>
                  </div>
                  {activeDrilldownTaxCalc.incomeSplittingEnabled && (
                    <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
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
                            ({activeDrilldownTaxCalc.primarySplitPct}%):{' '}
                            {fmt(activeDrilldownTaxCalc.primaryBaseReal)} ×{' '}
                            {activeDrilldownTaxCalc.primaryRatePct.toFixed(1)}%
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                          {fmt(activeDrilldownTaxCalc.primaryTaxReal)}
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
                            {spousePersonName ?? 'Spouse'}
                          </PersonBadge>
                          <span className="truncate">
                            ({activeDrilldownTaxCalc.spouseSplitPct}%):{' '}
                            {fmt(activeDrilldownTaxCalc.spouseBaseReal)} ×{' '}
                            {activeDrilldownTaxCalc.spouseRatePct.toFixed(1)}%
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                          {fmt(activeDrilldownTaxCalc.spouseTaxReal)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </FireSidePanel>
        );
      })()}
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
            `Compare & update expenses from ClearCashflow (${periodLabel})`
          );
        }}
      />
    </div>
  );
}
