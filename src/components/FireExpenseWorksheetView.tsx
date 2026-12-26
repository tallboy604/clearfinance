import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  CalendarClock,
  Download,
  LayoutDashboard,
  Pencil,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Sparkles,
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
} from '../types/fire';
import { formatPeriodLabel, ReportPeriod } from '../utils/dateRange';
import { formatCurrency, generateId } from '../utils/defaults';
import {
  buildAnnualExpensesFromCashflow,
  buildUpcomingPeriodicSchedule,
  computePeriodicAnnualAmortized,
  getLatest12LedgerMonthsPeriod,
  getPeriodicItemLastYear,
  getPrevious12FullMonthsPeriod,
  summarizeExpenseWorksheet,
} from '../utils/fireExpenseWorksheet';
import { downloadCsvRows } from '../utils/tabularExport';
import { FireExpenseSubTab, getAssetUrl } from '../utils/urlRouting';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { ExpenseCompareActualsModal } from './ExpenseCompareActualsModal';
import { ExpenseTimelineChart } from './ExpenseTimelineChart';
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
  onLoadSamplePortfolio: () => void;
}

export function FireExpenseWorksheetView({
  fireDoc,
  subTab,
  onSelectSubTab,
  cashflowTransactions,
  cashflowCategories,
  onUpdateWorksheet,
  onUpdateAssumptions,
  onLoadSamplePortfolio,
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
  const [draftPerFreq, setDraftPerFreq] = useState('5');
  const [draftPerStartYear, setDraftPerStartYear] = useState<number>(new Date().getFullYear() + 1);
  const [draftPerOccurrences, setDraftPerOccurrences] = useState('');
  const [draftPerEndYear, setDraftPerEndYear] = useState<number | null>(null);
  const [draftPerNotes, setDraftPerNotes] = useState('');

  // Tax Drag Modal State
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [draftTaxDragPct, setDraftTaxDragPct] = useState(String(assumptions.retirementTaxRatePct));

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
    if (!annualModalMode && !periodicModalMode && !taxModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAnnualModalMode(null);
        setEditingAnnualId(null);
        setPeriodicModalMode(null);
        setEditingPeriodicId(null);
        setTaxModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [annualModalMode, periodicModalMode, taxModalOpen]);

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

  // Auto-populate starting point once when worksheet is completely empty and Cashflow has categories
  useEffect(() => {
    if (
      worksheet.annualItems.length === 0 &&
      worksheet.periodicItems.length === 0 &&
      !worksheet.populatedAt &&
      hasExpenseCategories
    ) {
      const populated = prev12Preview;
      if (populated.items.length > 0) {
        onUpdateWorksheet(
          (prev) => ({
            ...prev,
            annualItems: populated.items,
            populatedFromPeriodLabel: populated.periodLabel,
            populatedAt: new Date().toISOString(),
          }),
          `Populate expense worksheet (${populated.periodLabel})`
        );
      }
    }
  }, [
    hasExpenseCategories,
    onUpdateWorksheet,
    prev12Preview,
    worksheet.annualItems.length,
    worksheet.periodicItems.length,
    worksheet.populatedAt,
  ]);

  const summary = useMemo(() => summarizeExpenseWorksheet(worksheet), [worksheet]);

  const upcomingSchedule = useMemo(
    () => buildUpcomingPeriodicSchedule(worksheet.periodicItems, new Date().getFullYear(), 15),
    [worksheet.periodicItems]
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
    return copy.sort(
      (a, b) =>
        computePeriodicAnnualAmortized(b) - computePeriodicAnnualAmortized(a) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }, [expenseSortMode, worksheet.periodicItems]);

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const handleResetProjectedToHistorical = () => {
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: prev.annualItems.map((item) => ({
          ...item,
          projectedAnnualAmount: item.historical12mAmount,
        })),
      }),
      'Reset projected annual expenses to 12-month actuals'
    );
  };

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
      frequencyYears: 3,
      startingYear: new Date().getFullYear() + 1,
      notes: item.notes,
    };
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        annualItems: prev.annualItems.filter((a) => a.id !== item.id),
        periodicItems: [...prev.periodicItems, periodic],
      }),
      `Move "${item.name}" to less frequent expenses`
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
    setDraftPerFreq('5');
    setDraftPerStartYear(new Date().getFullYear() + 1);
    setDraftPerOccurrences('');
    setDraftPerEndYear(null);
    setDraftPerNotes('');
    setPeriodicModalMode('add');
  };

  const openEditPeriodicModal = (item: FirePeriodicExpenseItem) => {
    setEditingPeriodicId(item.id);
    setDraftPerName(item.name);
    setDraftPerCost(String(item.estimatedCost));
    setDraftPerFreq(String(item.frequencyYears));
    setDraftPerStartYear(item.startingYear);
    setDraftPerOccurrences(
      item.occurrences != null && Number.isFinite(item.occurrences) && item.occurrences >= 1
        ? String(Math.round(item.occurrences))
        : ''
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
    const frequencyYears = Math.max(1, Math.min(100, Math.round(Number(draftPerFreq) || 1)));
    const startingYear = Math.round(draftPerStartYear || new Date().getFullYear());
    const parsedOcc = Number(draftPerOccurrences.trim());
    const occurrences =
      draftPerOccurrences.trim() !== '' && Number.isFinite(parsedOcc) && parsedOcc >= 1
        ? Math.min(200, Math.round(parsedOcc))
        : null;
    const endYear =
      draftPerEndYear != null && Number.isFinite(draftPerEndYear)
        ? Math.max(startingYear, Math.round(draftPerEndYear))
        : null;
    const notes = draftPerNotes.trim();

    if (periodicModalMode === 'add') {
      const created: FirePeriodicExpenseItem = {
        id: generateId('exp_per'),
        name,
        estimatedCost,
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
        `Add less frequent expense "${name}"`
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
                  frequencyYears,
                  startingYear,
                  occurrences,
                  endYear,
                  notes,
                }
              : item
          ),
        }),
        `Update less frequent expense "${name}"`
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

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [
      [
        'Section',
        'Item',
        'Prev 12 Mo Actual',
        'Projected / Estimated Cost',
        'Frequency (Years)',
        'Starting Year',
        'Annual Amount',
        'Notes',
      ],
    ];

    for (const item of sortedAnnualItems) {
      rows.push([
        'Annual Recurring',
        item.name,
        Math.round(item.historical12mAmount),
        Math.round(item.projectedAnnualAmount),
        1,
        new Date().getFullYear(),
        Math.round(item.projectedAnnualAmount),
        item.notes ?? '',
      ]);
    }

    for (const item of sortedPeriodicItems) {
      rows.push([
        'Infrequent',
        item.name,
        '',
        Math.round(item.estimatedCost),
        item.frequencyYears,
        item.startingYear,
        Math.round(computePeriodicAnnualAmortized(item)),
        item.notes ?? '',
      ]);
    }

    rows.push([
      'Summary',
      'Total Pre-Tax Annual Expenses',
      Math.round(summary.historical12mTotal),
      '',
      '',
      '',
      Math.round(summary.combinedAnnualExpenses),
      '',
    ]);

    const csvTaxRatePct = Math.min(75, Math.max(0, assumptions.retirementTaxRatePct));
    const csvTaxAmt = summary.combinedAnnualExpenses * (csvTaxRatePct / 100);
    rows.push([
      'Income Tax',
      `Withdrawal Tax Drag (${csvTaxRatePct.toFixed(1)}%)`,
      '',
      Math.round(summary.combinedAnnualExpenses),
      '',
      '',
      Math.round(csvTaxAmt),
      '',
    ]);
    rows.push([
      'Summary',
      'Total Estimated Annual Expenses (Including Income Tax)',
      '',
      '',
      '',
      '',
      Math.round(summary.combinedAnnualExpenses + csvTaxAmt),
      '',
    ]);

    downloadCsvRows(rows, 'clear-fire-expense-worksheet.csv');
  };

  const withdrawalTaxRatePct = Math.min(75, Math.max(0, assumptions.retirementTaxRatePct));
  const calculatedAnnualTax = summary.combinedAnnualExpenses * (withdrawalTaxRatePct / 100);

  const piePreTaxTotal = showAmortizedInfrequent
    ? summary.combinedAnnualExpenses
    : summary.annualRecurringProjectedTotal;
  const pieTaxAmount = piePreTaxTotal * (withdrawalTaxRatePct / 100);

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
      for (const item of worksheet.periodicItems) {
        const amortized = computePeriodicAnnualAmortized(item);
        if (amortized > 0) {
          slices.push({
            id: `per:${item.id}`,
            label: item.name,
            amount: amortized,
            subtitle: `Every ${item.frequencyYears} yr${item.frequencyYears === 1 ? '' : 's'} (amortized)`,
          });
        }
      }
    }
    if (pieTaxAmount > 0) {
      slices.push({
        id: 'tax:drag',
        label: `Income Tax (${withdrawalTaxRatePct.toFixed(1)}%)`,
        amount: pieTaxAmount,
        subtitle: 'Withdrawal Tax Drag',
      });
    }
    return slices;
  }, [
    pieTaxAmount,
    showAmortizedInfrequent,
    withdrawalTaxRatePct,
    worksheet.annualItems,
    worksheet.periodicItems,
  ]);

  const openTaxModal = () => {
    setDraftTaxDragPct(String(assumptions.retirementTaxRatePct));
    setTaxModalOpen(true);
  };

  const handleSaveTaxModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(draftTaxDragPct);
    const safePct = Number.isFinite(parsed) ? Math.min(75, Math.max(0, parsed)) : 0;
    onUpdateAssumptions(
      (prev) => ({ ...prev, retirementTaxRatePct: safePct }),
      'Update withdrawal tax drag'
    );
    setTaxModalOpen(false);
  };

  const handleSelectExpensePieSlice = (slice: WorksheetPieSlice) => {
    if (slice.id.startsWith('ann:')) {
      const targetId = slice.id.slice(4);
      onSelectSubTab('regular');
      const found = worksheet.annualItems.find((item) => item.id === targetId);
      if (found) openEditAnnualModal(found);
      return;
    }
    if (slice.id.startsWith('per:')) {
      const targetId = slice.id.slice(4);
      onSelectSubTab('infrequent');
      const found = worksheet.periodicItems.find((item) => item.id === targetId);
      if (found) openEditPeriodicModal(found);
      return;
    }
    if (slice.id === 'tax:drag') {
      onSelectSubTab('tax');
      openTaxModal();
    }
  };

  const previewModalAmortized = useMemo(() => {
    const cost = Math.max(0, Number(draftPerCost) || 0);
    const freq = Math.max(1, Number(draftPerFreq) || 1);
    return cost / freq;
  }, [draftPerCost, draftPerFreq]);

  const previewModalTaxRate = Math.min(75, Math.max(0, Number(draftTaxDragPct) || 0));
  const previewModalTaxAmount = summary.combinedAnnualExpenses * (previewModalTaxRate / 100);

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
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
            Expense Worksheet
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Start from ClearCashflow&apos;s previous 12 full months ({prev12FullLabel}) and layer in amortized multi-year expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDistinctLatestPeriod && latest12Label && (
            <select
              aria-label="Select 12-month ClearCashflow source period"
              value={selectedWindow}
              onChange={(e) => setSelectedWindow(e.target.value as 'prev12' | 'latest12')}
              className="min-h-[34px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="prev12">Prev 12 full mo ({prev12FullLabel})</option>
              <option value="latest12">Latest ledger 12 mo ({latest12Label})</option>
            </select>
          )}

          {hasExpenseCategories && (
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <img
                src={getAssetUrl('assets/clear-cashflow-logo.png')}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span>Compare to Actuals</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Helpful banner when previous 12 full months has $0 but latest 12 ledger months has expenses */}
      {prev12Preview.totalHistorical === 0 &&
        hasDistinctLatestPeriod &&
        selectedWindow === 'prev12' &&
        latest12Period && (
          <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900 dark:text-blue-200">
            <span>
              ClearCashflow has no expense transactions in {prev12FullLabel}, but has historical transactions ending in {latest12Label}.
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
                ? 'Each slice represents one active regular expense, amortized infrequent item, or estimated income tax — click a slice to edit'
                : 'Each slice represents one active regular expense or estimated income tax — click a slice to edit'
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
            currency={currency}
            fullHorizonYears={Math.max(
              1,
              Math.round(assumptions.lifeExpectancyAge) - Math.max(1, Math.round(assumptions.currentAge)) + 1
            )}
          />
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
              Click any expense card to adjust projected annual spend or move to infrequent expenses
            </span>
          </div>

          <div
            role="group"
            aria-label="Annual expense actions"
            className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0"
          >
            {worksheet.annualItems.length === 0 && (
              <button
                type="button"
                onClick={onLoadSamplePortfolio}
                className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Load Sample
              </button>
            )}
            {worksheet.annualItems.length > 0 && (
              <button
                type="button"
                onClick={handleResetProjectedToHistorical}
                className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                Match 12m Actuals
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
                  Import transactions in ClearCashflow to auto-populate top-level categories from the previous 12 full months, add items manually, or explore with the sample portfolio.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddAnnualModal}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Annual Expense
              </button>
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
              Infrequent Expenses
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Irregular multi-year outlays (vehicles, home maintenance, trips) amortized into an annual reserve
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
                  const amortized = computePeriodicAnnualAmortized(item);

                  return (
                    <div
                      key={item.id}
                      onClick={() => openEditPeriodicModal(item)}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Every {item.frequencyYears} yr{item.frequencyYears === 1 ? '' : 's'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Starts {item.startingYear}</span>
                            {item.occurrences != null && item.occurrences >= 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{Math.round(item.occurrences)}×</span>
                              </>
                            )}
                            {item.endYear != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Until {Math.round(item.endYear)}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Est. cost: {fmt(item.estimatedCost)}</span>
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

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-blue-600 dark:text-blue-400">
                            {fmt(amortized)}/yr
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                            Amortized
                          </p>
                        </div>

                        <div className="flex items-center gap-1">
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
                  );
                })}
              </div>

              <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <span>
                  Calculated Annual Amortized Amount ({summary.activePeriodicCount} active)
                </span>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    Cycle Total: {fmt(summary.periodicCycleTotal)}
                  </span>
                  <span className="text-blue-700 dark:text-blue-400">
                    {fmt(summary.periodicAnnualAmortizedTotal)}/yr
                  </span>
                </div>
              </div>
            </>
          )}

          {upcomingSchedule.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13191D]/60 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                Upcoming Scheduled Years:
              </span>
              {upcomingSchedule.slice(0, 6).map((slot) => (
                <span key={slot.year} className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  {slot.year}: <span className="font-semibold text-slate-900 dark:text-slate-100">{fmt(slot.total)}</span>{' '}
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                    ({slot.labels.join(', ')})
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
      )}

      {/* Section 3: Tax (Withdrawal Tax Drag) */}
      {subTab === 'tax' && (
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
              Income Tax
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Calculated annual income tax based on total expenses and your Withdrawal Tax Drag setting
            </span>
          </div>

          <button
            type="button"
            onClick={openTaxModal}
            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500" />
            Edit Income Tax Drag
          </button>
        </div>

        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Income Tax Estimate
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {withdrawalTaxRatePct.toFixed(1)}% rate
            </span>
          </div>

          <div
            onClick={openTaxModal}
            className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                  Income Tax Drag
                </span>
                <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 font-medium">
                  {withdrawalTaxRatePct.toFixed(1)}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  {withdrawalTaxRatePct.toFixed(1)}% × {fmt(summary.combinedAnnualExpenses)} total pre-tax expenses
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                  {fmt(calculatedAnnualTax)}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openTaxModal();
                }}
                aria-label="Edit Income Tax Drag"
                title="Edit Income Tax Drag"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <span>Total Estimated Annual Expenses (Including Income Tax)</span>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                Pre-tax: {fmt(summary.combinedAnnualExpenses)}
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                Income Tax: {fmt(calculatedAnnualTax)}
              </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                {fmt(summary.combinedAnnualExpenses + calculatedAnnualTax)}/yr
              </span>
            </div>
          </div>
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
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={draftAnnProjected}
                  onChange={(e) => setDraftAnnProjected(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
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
                    {fmt(editingPeriodicItem.estimatedCost)} every{' '}
                    {editingPeriodicItem.frequencyYears} yrs · Starts{' '}
                    {editingPeriodicItem.startingYear}
                    {editingPeriodicItem.occurrences != null
                      ? ` · ${Math.round(editingPeriodicItem.occurrences)}×`
                      : ''}
                    {editingPeriodicItem.endYear != null
                      ? ` · Until ${Math.round(editingPeriodicItem.endYear)}`
                      : ''}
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

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Estimated Cost ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={draftPerCost}
                  onChange={(e) => setDraftPerCost(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Frequency (Years)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    required
                    value={draftPerFreq}
                    onChange={(e) => setDraftPerFreq(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Starting Year
                  </label>
                  <YearInput
                    value={draftPerStartYear}
                    min={1970}
                    max={2150}
                    ariaLabel="Starting year"
                    onChange={(next) => {
                      if (next !== null) setDraftPerStartYear(next);
                    }}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Occurrences (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    step={1}
                    value={draftPerOccurrences}
                    onChange={(e) => setDraftPerOccurrences(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    End Year (Optional)
                  </label>
                  <YearInput
                    value={draftPerEndYear}
                    min={draftPerStartYear || 1970}
                    max={2150}
                    allowEmpty
                    defaultStepYear={(draftPerStartYear || new Date().getFullYear()) + Math.max(1, Math.round(Number(draftPerFreq) || 5))}
                    placeholder="No end year"
                    ariaLabel="Optional end year"
                    onChange={(next) => setDraftPerEndYear(next)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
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

              {(() => {
                const parsedOcc = Number(draftPerOccurrences.trim());
                const previewLastYear = getPeriodicItemLastYear({
                  startingYear: Math.round(draftPerStartYear || new Date().getFullYear()),
                  frequencyYears: Math.max(1, Math.round(Number(draftPerFreq) || 1)),
                  occurrences:
                    draftPerOccurrences.trim() !== '' && Number.isFinite(parsedOcc) && parsedOcc >= 1
                      ? Math.round(parsedOcc)
                      : null,
                  endYear: draftPerEndYear,
                });
                return (
                  <div className="flex items-center justify-between gap-2 text-xs pt-1">
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {previewLastYear !== null
                        ? `Last occurrence: ${previewLastYear}`
                        : 'Repeats indefinitely'}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                      Amortized: {fmt(previewModalAmortized)}/yr
                    </span>
                  </div>
                );
              })()}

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
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-tax-drag-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  Edit Income Tax Drag
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Applied to total expenses across your Horizon Projection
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
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Income Tax Drag (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={75}
                  step={0.5}
                  required
                  autoFocus
                  value={draftTaxDragPct}
                  onChange={(e) => setDraftTaxDragPct(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Pre-tax Annual Expenses</span>
                  <span className="font-mono tabular-nums">{fmt(summary.combinedAnnualExpenses)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Calculated Annual Income Tax ({previewModalTaxRate.toFixed(1)}%)</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {fmt(previewModalTaxAmount)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                  <span>Total After-Tax Target</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {fmt(summary.combinedAnnualExpenses + previewModalTaxAmount)}/yr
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
                  Save Tax Rate
                </button>
              </div>
            </form>
          </div>
        </div>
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
            `Compare & update expenses from ClearCashflow (${periodLabel})`
          );
        }}
      />
    </div>
  );
}
