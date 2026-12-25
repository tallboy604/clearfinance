import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calculator,
  Check,
  Download,
  ExternalLink,
  Landmark,
  LayoutDashboard,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import {
  FireCustomPensionItem,
  FireDocument,
  FireEmploymentIncomeItem,
  FireIncomeWorksheet,
  FirePensionPlan,
  FirePerson,
  FireWindfallIncomeItem,
} from '../types/fire';
import { formatCurrency, generateId } from '../utils/defaults';
import { createEmptyIncomeWorksheet } from '../utils/fireDefaults';
import {
  buildPensionLifeEventsFromWorksheet,
  calculateAgeFromBirthYear,
  ensureAdultPensions,
  getAdultPeople,
  summarizeIncomeWorksheet,
} from '../utils/fireIncomeWorksheet';
import { summarizePortfolio } from '../utils/firePortfolio';
import { computeFireProjection, resolveProjectionInputs } from '../utils/fireProjection';
import { downloadCsvRows } from '../utils/tabularExport';
import { FireIncomeSubTab, FirePeopleAccountsSubTab } from '../utils/urlRouting';
import { CppCalculatorModal } from './CppCalculatorModal';
import { IncomeTimelineChart } from './IncomeTimelineChart';
import { InvestmentGrowthChart } from './InvestmentGrowthChart';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { YearInput } from './YearInput';

const INCOME_SUBTABS: ReadonlyArray<SubpageTabItem<FireIncomeSubTab>> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'pensions', label: 'Pensions', icon: Landmark },
  { id: 'windfalls', label: 'Windfalls', icon: Sparkles },
  { id: 'investment', label: 'Investment', icon: TrendingUp },
];

interface FireIncomeWorksheetViewProps {
  fireDoc: FireDocument;
  subTab: FireIncomeSubTab;
  onSelectSubTab: (tab: FireIncomeSubTab) => void;
  onUpdateWorksheet: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string
  ) => void;
  onApplyToProjection: () => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
}

export function FireIncomeWorksheetView({
  fireDoc,
  subTab,
  onSelectSubTab,
  onUpdateWorksheet,
  onApplyToProjection,
  onGoToPeopleAccounts,
}: FireIncomeWorksheetViewProps) {
  const { currency, assumptions, lifeEvents } = fireDoc;
  const currentYear = new Date().getFullYear();

  const worksheet: FireIncomeWorksheet = useMemo(
    () =>
      fireDoc.incomeWorksheet ??
      createEmptyIncomeWorksheet(assumptions.currentAge, assumptions.preRetirementReturnPct),
    [assumptions.currentAge, assumptions.preRetirementReturnPct, fireDoc.incomeWorksheet]
  );

  const summary = useMemo(
    () => summarizeIncomeWorksheet(worksheet, currentYear),
    [currentYear, worksheet]
  );

  const adults = useMemo(() => getAdultPeople(worksheet.people), [worksheet.people]);
  const alignedPensions = useMemo(() => ensureAdultPensions(worksheet), [worksheet]);

  const currentPortfolioBalance = useMemo(() => {
    if (assumptions.startingPortfolioOverride !== null) {
      return Math.max(0, assumptions.startingPortfolioOverride);
    }
    return Math.max(0, summarizePortfolio(fireDoc.portfolio, worksheet.people).totalBalance);
  }, [assumptions.startingPortfolioOverride, fireDoc.portfolio, worksheet.people]);

  const investmentGrowthByYear = useMemo(() => {
    const resolved = resolveProjectionInputs(fireDoc, currentYear);
    const effectiveStart =
      resolved.effectiveAssumptions.startingPortfolioOverride !== null
        ? resolved.effectiveAssumptions.startingPortfolioOverride
        : currentPortfolioBalance;
    const projection = computeFireProjection(
      resolved.effectiveAssumptions,
      effectiveStart,
      resolved.effectiveLifeEvents,
      fireDoc.yearOverrides ?? {},
      currentYear,
      resolved.employmentStreams,
      resolved.sources.spouseBirthYear,
      resolved.expenseConfig
    );
    const map: Record<number, number> = {};
    for (const row of projection.rows) {
      map[row.year] = Math.max(0, row.investmentGrowthReal);
    }
    return map;
  }, [currentPortfolioBalance, currentYear, fireDoc]);

  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });

  const primaryBirthYear = summary.primaryPerson
    ? Math.round(summary.primaryPerson.birthYear)
    : currentYear - Math.max(1, Math.round(assumptions.currentAge));
  const spouseBirthYear = summary.spousePerson
    ? Math.round(summary.spousePerson.birthYear)
    : null;

  const getRefBirthYear = (personId?: string | null): number => {
    if (personId) {
      const matched = worksheet.people.find((p) => p.id === personId);
      if (matched) return Math.round(matched.birthYear);
    }
    return primaryBirthYear;
  };

  const formatAgeTagForYear = (personId: string | null | undefined, year: number): string => {
    if (personId) {
      const age = calculateAgeFromBirthYear(getRefBirthYear(personId), year);
      return `age ${age}`;
    }
    const pAge = calculateAgeFromBirthYear(primaryBirthYear, year);
    if (spouseBirthYear !== null) {
      const sAge = calculateAgeFromBirthYear(spouseBirthYear, year);
      return `ages ${pAge}/${sAge}`;
    }
    return `age ${pAge}`;
  };

  const formatYearForAge = (birthYear: number, age: number): number =>
    Math.round(birthYear) + Math.round(age);

  // Employment Modal State
  const [empModalMode, setEmpModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [draftEmpLabel, setDraftEmpLabel] = useState('');
  const [draftEmpPersonId, setDraftEmpPersonId] = useState<string>('');
  const [draftEmpAmount, setDraftEmpAmount] = useState('');
  const [draftEmpGrowth, setDraftEmpGrowth] = useState('');
  const [draftEmpStartYear, setDraftEmpStartYear] = useState<number | null>(null);
  const [draftEmpEndYear, setDraftEmpEndYear] = useState<number | null>(null);
  const [draftEmpNotes, setDraftEmpNotes] = useState('');

  // Government Pension Modal State (CPP or OAS individually)
  const [editingGovPension, setEditingGovPension] = useState<{
    person: FirePerson;
    type: 'cpp' | 'oas';
  } | null>(null);
  const [draftGovAmount, setDraftGovAmount] = useState('');
  const [draftGovStartAge, setDraftGovStartAge] = useState('65');

  // Other / Custom Pension Modal State
  const [customPensionModalMode, setCustomPensionModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingCustomPensionId, setEditingCustomPensionId] = useState<string | null>(null);
  const [draftCustomPersonId, setDraftCustomPersonId] = useState('');
  const [draftCustomName, setDraftCustomName] = useState('');
  const [draftCustomAmount, setDraftCustomAmount] = useState('');
  const [draftCustomStartAge, setDraftCustomStartAge] = useState('65');
  const [draftCustomEndAge, setDraftCustomEndAge] = useState('');
  const [draftCustomInflationIndexed, setDraftCustomInflationIndexed] = useState(true);
  const [draftCustomNotes, setDraftCustomNotes] = useState('');

  // Windfall Income Modal State
  const [windfallModalMode, setWindfallModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingWindfallId, setEditingWindfallId] = useState<string | null>(null);
  const [draftWfName, setDraftWfName] = useState('');
  const [draftWfPersonId, setDraftWfPersonId] = useState('');
  const [draftWfYear, setDraftWfYear] = useState<number>(currentYear + 1);
  const [draftWfAmount, setDraftWfAmount] = useState('');
  const [draftWfInflationIndexed, setDraftWfInflationIndexed] = useState(true);
  const [draftWfNotes, setDraftWfNotes] = useState('');
  const [cppCalcPersonId, setCppCalcPersonId] = useState<string | null>(null);

  const customPensions = useMemo(
    () => worksheet.customPensions ?? [],
    [worksheet.customPensions]
  );

  const windfallItems = useMemo(
    () => worksheet.windfallItems ?? [],
    [worksheet.windfallItems]
  );

  const sortedWindfallItems = useMemo(
    () =>
      [...windfallItems].sort(
        (a, b) => a.year - b.year || b.amount - a.amount || a.name.localeCompare(b.name)
      ),
    [windfallItems]
  );

  const editingEmp = useMemo(
    () =>
      editingEmpId
        ? worksheet.employmentItems.find((item) => item.id === editingEmpId) ?? null
        : null,
    [editingEmpId, worksheet.employmentItems]
  );

  const editingCustomPension = useMemo(
    () =>
      editingCustomPensionId
        ? customPensions.find((item) => item.id === editingCustomPensionId) ?? null
        : null,
    [customPensions, editingCustomPensionId]
  );

  const editingWindfall = useMemo(
    () =>
      editingWindfallId
        ? windfallItems.find((item) => item.id === editingWindfallId) ?? null
        : null,
    [editingWindfallId, windfallItems]
  );

  // Escape dismissal for modals
  useEffect(() => {
    if (!empModalMode && !editingGovPension && !customPensionModalMode && !windfallModalMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmpModalMode(null);
        setEditingEmpId(null);
        setEditingGovPension(null);
        setCustomPensionModalMode(null);
        setEditingCustomPensionId(null);
        setWindfallModalMode(null);
        setEditingWindfallId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [customPensionModalMode, editingGovPension, empModalMode, windfallModalMode]);

  const isSyncedWithProjection = useMemo(() => {
    const ageMatch =
      summary.primaryAge < 18 || Math.round(assumptions.currentAge) === summary.primaryAge;
    const incomeMatch =
      Math.round(assumptions.annualIncome) === Math.round(summary.activeEmploymentTotal);
    const incomeGrowthMatch =
      Math.abs(assumptions.incomeGrowthRatePct - summary.weightedEmploymentGrowthPct) < 0.05;
    const growthMatch =
      Math.abs(assumptions.preRetirementReturnPct - worksheet.portfolioGrowthPct) < 0.05;
    const postGrowthMatch =
      !worksheet.applyGrowthToPostRetirement ||
      Math.abs(assumptions.postRetirementReturnPct - worksheet.portfolioGrowthPct) < 0.05;

    const expectedPensionEvents = buildPensionLifeEventsFromWorksheet(
      worksheet,
      assumptions.currentAge,
      currentYear
    );
    const currentPensionEvents = lifeEvents.filter(
      (ev) => ev.id.startsWith('evt_pension_') || ev.name === 'CPP & OAS Pension'
    );
    const pensionSumExpected = expectedPensionEvents.reduce((s, e) => s + e.amount, 0);
    const pensionSumCurrent = currentPensionEvents.reduce((s, e) => s + e.amount, 0);
    const pensionMatch =
      Math.abs(pensionSumExpected - pensionSumCurrent) < 1 &&
      (expectedPensionEvents.length === 0 ||
        currentPensionEvents.every((ev) => ev.id.startsWith('evt_pension_')));

    return (
      ageMatch &&
      incomeMatch &&
      incomeGrowthMatch &&
      growthMatch &&
      postGrowthMatch &&
      pensionMatch
    );
  }, [assumptions, currentYear, lifeEvents, summary, worksheet]);

  // Employment Modal Handlers
  const openAddEmploymentModal = () => {
    setEditingEmpId(null);
    setDraftEmpLabel(
      worksheet.employmentItems.length === 0
        ? 'Primary Salary'
        : `Income Stream ${worksheet.employmentItems.length + 1}`
    );
    setDraftEmpPersonId(summary.primaryPerson?.id ?? '');
    setDraftEmpAmount(
      String(worksheet.employmentItems.length === 0 ? Math.max(0, assumptions.annualIncome) : 0)
    );
    setDraftEmpGrowth(String(assumptions.incomeGrowthRatePct));
    setDraftEmpStartYear(null);
    setDraftEmpEndYear(null);
    setDraftEmpNotes('');
    setEmpModalMode('add');
  };

  const openEditEmploymentModal = (item: FireEmploymentIncomeItem) => {
    setEditingEmpId(item.id);
    setDraftEmpLabel(item.label);
    setDraftEmpPersonId(item.personId ?? '');
    setDraftEmpAmount(String(item.annualAmount));
    setDraftEmpGrowth(String(item.annualGrowthPct));
    setDraftEmpStartYear(item.startYear ?? null);
    setDraftEmpEndYear(item.endYear ?? null);
    setDraftEmpNotes(item.notes ?? '');
    setEmpModalMode('edit');
  };

  const closeEmpModal = () => {
    setEmpModalMode(null);
    setEditingEmpId(null);
  };

  const handleSaveEmploymentModal = (e: React.FormEvent) => {
    e.preventDefault();
    const label = draftEmpLabel.trim();
    if (!label) return;
    const parsedAmount = Number(draftEmpAmount);
    const annualAmount = Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0;
    const parsedGrowth = Number(draftEmpGrowth);
    const annualGrowthPct = Number.isFinite(parsedGrowth)
      ? Math.min(50, Math.max(-20, parsedGrowth))
      : 0;
    const notes = draftEmpNotes.trim();
    const normalizedStart = draftEmpStartYear;
    const normalizedEnd =
      draftEmpEndYear != null && normalizedStart != null && draftEmpEndYear < normalizedStart
        ? normalizedStart
        : draftEmpEndYear;

    if (empModalMode === 'add') {
      const created: FireEmploymentIncomeItem = {
        id: generateId('emp'),
        label,
        personId: draftEmpPersonId || null,
        annualAmount,
        annualGrowthPct,
        startYear: normalizedStart,
        endYear: normalizedEnd,
        notes,
      };
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          employmentItems: [...prev.employmentItems, created],
        }),
        `Add employment stream "${label}"`
      );
    } else if (empModalMode === 'edit' && editingEmpId) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          employmentItems: prev.employmentItems.map((item) =>
            item.id === editingEmpId
              ? {
                  ...item,
                  label,
                  personId: draftEmpPersonId || null,
                  annualAmount,
                  annualGrowthPct,
                  startYear: normalizedStart,
                  endYear: normalizedEnd,
                  notes,
                }
              : item
          ),
        }),
        `Update employment stream "${label}"`
      );
    }
    closeEmpModal();
  };

  const handleDeleteEmployment = (id: string) => {
    const target = worksheet.employmentItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        employmentItems: prev.employmentItems.filter((item) => item.id !== id),
      }),
      `Remove employment income "${target?.label ?? ''}"`
    );
  };

  // Pensions Handlers
  const handleUpdatePension = (personId: string, patch: Partial<FirePensionPlan>) => {
    onUpdateWorksheet((prev) => {
      const currentPensions = ensureAdultPensions(prev);
      return {
        ...prev,
        pensions: currentPensions.map((plan) =>
          plan.personId === personId ? { ...plan, ...patch } : plan
        ),
      };
    }, 'Update pension plan');
  };

  const openEditGovPensionModal = (
    person: FirePerson,
    plan: FirePensionPlan,
    type: 'cpp' | 'oas'
  ) => {
    setEditingGovPension({ person, type });
    if (type === 'cpp') {
      setDraftGovAmount(String(plan.cppAnnualAmount));
      setDraftGovStartAge(String(plan.cppStartAge));
    } else {
      setDraftGovAmount(String(plan.oasAnnualAmount));
      setDraftGovStartAge(String(plan.oasStartAge));
    }
  };

  const handleSaveGovPensionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGovPension) return;
    const amount = Math.max(0, Number(draftGovAmount) || 0);
    if (editingGovPension.type === 'cpp') {
      const startAge = Math.min(85, Math.max(50, Math.round(Number(draftGovStartAge) || 65)));
      handleUpdatePension(editingGovPension.person.id, {
        cppAnnualAmount: amount,
        cppStartAge: startAge,
      });
    } else {
      const startAge = Math.min(85, Math.max(55, Math.round(Number(draftGovStartAge) || 65)));
      handleUpdatePension(editingGovPension.person.id, {
        oasAnnualAmount: amount,
        oasStartAge: startAge,
      });
    }
    setEditingGovPension(null);
  };

  const openAddCustomPensionModal = (personId?: string) => {
    setEditingCustomPensionId(null);
    setDraftCustomPersonId(personId || adults[0]?.id || summary.primaryPerson?.id || '');
    setDraftCustomName('');
    setDraftCustomAmount('');
    setDraftCustomStartAge('65');
    setDraftCustomEndAge('');
    setDraftCustomInflationIndexed(true);
    setDraftCustomNotes('');
    setCustomPensionModalMode('add');
  };

  const openEditCustomPensionModal = (item: FireCustomPensionItem) => {
    setEditingCustomPensionId(item.id);
    setDraftCustomPersonId(item.personId);
    setDraftCustomName(item.name);
    setDraftCustomAmount(String(item.annualAmount));
    setDraftCustomStartAge(String(item.startAge));
    setDraftCustomEndAge(item.endAge != null ? String(item.endAge) : '');
    setDraftCustomInflationIndexed(item.inflationIndexed);
    setDraftCustomNotes(item.notes ?? '');
    setCustomPensionModalMode('edit');
  };

  const closeCustomPensionModal = () => {
    setCustomPensionModalMode(null);
    setEditingCustomPensionId(null);
  };

  const handleSaveCustomPensionModal = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftCustomName.trim();
    const personId = draftCustomPersonId || adults[0]?.id || summary.primaryPerson?.id || '';
    if (!name || !personId) return;
    const annualAmount = Math.max(0, Number(draftCustomAmount) || 0);
    const startAge = Math.min(100, Math.max(18, Math.round(Number(draftCustomStartAge) || 65)));
    const trimmedEnd = draftCustomEndAge.trim();
    const parsedEnd = trimmedEnd === '' ? null : Number(trimmedEnd);
    const endAge =
      parsedEnd !== null && Number.isFinite(parsedEnd)
        ? Math.min(120, Math.max(startAge, Math.round(parsedEnd)))
        : null;
    const notes = draftCustomNotes.trim();

    if (customPensionModalMode === 'add') {
      const created: FireCustomPensionItem = {
        id: generateId('cpension'),
        personId,
        name,
        annualAmount,
        startAge,
        endAge,
        inflationIndexed: draftCustomInflationIndexed,
        ...(notes ? { notes } : {}),
      };
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          customPensions: [...(prev.customPensions ?? []), created],
        }),
        `Add pension "${name}"`
      );
    } else if (customPensionModalMode === 'edit' && editingCustomPensionId) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          customPensions: (prev.customPensions ?? []).map((item) =>
            item.id === editingCustomPensionId
              ? {
                  ...item,
                  personId,
                  name,
                  annualAmount,
                  startAge,
                  endAge,
                  inflationIndexed: draftCustomInflationIndexed,
                  notes: notes || undefined,
                }
              : item
          ),
        }),
        `Update pension "${name}"`
      );
    }
    closeCustomPensionModal();
  };

  const handleDeleteCustomPension = (id: string) => {
    const target = customPensions.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        customPensions: (prev.customPensions ?? []).filter((item) => item.id !== id),
      }),
      `Remove pension "${target?.name ?? ''}"`
    );
  };

  // Windfall Income Handlers
  const openAddWindfallModal = () => {
    setEditingWindfallId(null);
    setDraftWfName('');
    setDraftWfPersonId('');
    setDraftWfYear(currentYear + 1);
    setDraftWfAmount('');
    setDraftWfInflationIndexed(true);
    setDraftWfNotes('');
    setWindfallModalMode('add');
  };

  const openEditWindfallModal = (item: FireWindfallIncomeItem) => {
    setEditingWindfallId(item.id);
    setDraftWfName(item.name);
    setDraftWfPersonId(item.personId ?? '');
    setDraftWfYear(Math.round(item.year));
    setDraftWfAmount(String(item.amount));
    setDraftWfInflationIndexed(item.inflationIndexed);
    setDraftWfNotes(item.notes ?? '');
    setWindfallModalMode('edit');
  };

  const closeWindfallModal = () => {
    setWindfallModalMode(null);
    setEditingWindfallId(null);
  };

  const handleSaveWindfallModal = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftWfName.trim();
    if (!name) return;
    const parsedAmount = Number(draftWfAmount);
    const amount = Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0;
    const year = Math.min(2200, Math.max(1950, Math.round(draftWfYear || currentYear)));
    const notes = draftWfNotes.trim();

    if (windfallModalMode === 'add') {
      const created: FireWindfallIncomeItem = {
        id: generateId('windfall'),
        name,
        personId: draftWfPersonId || null,
        year,
        amount,
        inflationIndexed: draftWfInflationIndexed,
        ...(notes ? { notes } : {}),
      };
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          windfallItems: [...(prev.windfallItems ?? []), created],
        }),
        `Add windfall "${name}"`
      );
    } else if (windfallModalMode === 'edit' && editingWindfallId) {
      onUpdateWorksheet(
        (prev) => ({
          ...prev,
          windfallItems: (prev.windfallItems ?? []).map((item) =>
            item.id === editingWindfallId
              ? {
                  ...item,
                  name,
                  personId: draftWfPersonId || null,
                  year,
                  amount,
                  inflationIndexed: draftWfInflationIndexed,
                  notes: notes || undefined,
                }
              : item
          ),
        }),
        `Update windfall "${name}"`
      );
    }
    closeWindfallModal();
  };

  const handleDeleteWindfall = (id: string) => {
    const target = windfallItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        windfallItems: (prev.windfallItems ?? []).filter((item) => item.id !== id),
      }),
      `Remove windfall "${target?.name ?? ''}"`
    );
  };

  // Investment growth handler
  const handleUpdateGrowthPct = (val: number) => {
    if (!Number.isFinite(val)) return;
    const clamped = Math.min(50, Math.max(-20, Number(val)));
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        portfolioGrowthPct: clamped,
      }),
      'Update portfolio growth rate'
    );
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ['Section', 'Name / Label', 'Role / Earner', 'Detail 1', 'Detail 2', 'Annual / Rate'],
    ];

    for (const person of worksheet.people) {
      rows.push([
        'People',
        person.name,
        person.role,
        `Birth Year: ${person.birthYear}`,
        `Age: ${calculateAgeFromBirthYear(person.birthYear, currentYear)}`,
        '',
      ]);
    }

    for (const item of worksheet.employmentItems) {
      const earner = worksheet.people.find((p) => p.id === item.personId)?.name ?? 'Household';
      const rangeLabel =
        item.startYear != null && item.endYear != null
          ? `${item.startYear}–${item.endYear}`
          : item.startYear != null
          ? `Start: ${item.startYear}`
          : item.endYear != null
          ? `End: ${item.endYear}`
          : 'Ongoing';
      rows.push([
        'Employment',
        item.label,
        earner,
        rangeLabel,
        `Growth: ${item.annualGrowthPct.toFixed(2)}%`,
        Math.round(item.annualAmount),
      ]);
    }

    for (const plan of alignedPensions) {
      const personName =
        worksheet.people.find((p) => p.id === plan.personId)?.name ?? 'Planner';
      rows.push([
        'Pensions (CPP)',
        `${personName} CPP`,
        personName,
        `Start Age: ${plan.cppStartAge}`,
        'Inflation-indexed',
        Math.round(plan.cppAnnualAmount),
      ]);
      rows.push([
        'Pensions (OAS)',
        `${personName} OAS`,
        personName,
        `Start Age: ${plan.oasStartAge}`,
        'Inflation-indexed',
        Math.round(plan.oasAnnualAmount),
      ]);
    }

    for (const item of customPensions) {
      const personName =
        worksheet.people.find((p) => p.id === item.personId)?.name ?? 'Planner';
      rows.push([
        'Pensions (Other)',
        `${personName} ${item.name}`,
        personName,
        item.endAge != null
          ? `Ages ${item.startAge}–${item.endAge}`
          : `Start Age: ${item.startAge}`,
        item.inflationIndexed ? 'Inflation-indexed' : 'Fixed nominal',
        Math.round(item.annualAmount),
      ]);
    }

    for (const wf of sortedWindfallItems) {
      const personName = wf.personId
        ? worksheet.people.find((p) => p.id === wf.personId)?.name ?? 'Household'
        : 'Household';
      rows.push([
        'Windfall (One-time)',
        wf.name,
        personName,
        `Year: ${wf.year}`,
        wf.inflationIndexed ? 'Today’s dollars' : 'Fixed nominal',
        Math.round(wf.amount),
      ]);
    }

    rows.push([
      'Investment',
      'Average Annual Portfolio Growth',
      '',
      worksheet.applyGrowthToPostRetirement ? 'Pre & Post Retirement' : 'Pre-Retirement',
      '',
      `${worksheet.portfolioGrowthPct.toFixed(2)}%`,
    ]);

    downloadCsvRows(rows, 'clear-fire-income-worksheet.csv');
  };

  const realReturnPct =
    ((1 + worksheet.portfolioGrowthPct / 100) / (1 + assumptions.inflationRatePct / 100) - 1) *
    100;

  const incomeTabs = useMemo<ReadonlyArray<SubpageTabItem<FireIncomeSubTab>>>(() => {
    const needsEmployment = worksheet.employmentItems.length === 0;
    const hasGovPensions = worksheet.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0
    );
    const needsPensions = !hasGovPensions && (worksheet.customPensions?.length ?? 0) === 0;
    return INCOME_SUBTABS.map((tab) => {
      if (tab.id === 'employment' && needsEmployment) {
        return { ...tab, todo: true, todoLabel: 'Add employment income streams' };
      }
      if (tab.id === 'pensions' && needsPensions) {
        return { ...tab, todo: true, todoLabel: 'Add CPP, OAS, or employer pension estimates' };
      }
      return tab;
    });
  }, [worksheet.customPensions?.length, worksheet.employmentItems.length, worksheet.pensions]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
            Income Worksheet
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Define employment growth, retirement pensions, and average annual portfolio growth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={onApplyToProjection}
            className={`min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              isSyncedWithProjection
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isSyncedWithProjection ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5" />
            )}
            <span>{isSyncedWithProjection ? 'Synced to Projection' : 'Apply to Projection'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <SubpageTabs
        ariaLabel="Income Worksheet sections"
        tabs={incomeTabs}
        activeId={subTab}
        onSelect={onSelectSubTab}
      />

      {/* TAB 0: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <IncomeTimelineChart
            worksheet={worksheet}
            currentAge={Math.max(1, Math.round(assumptions.currentAge))}
            inflationRatePct={assumptions.inflationRatePct}
            fullHorizonYears={Math.max(
              1,
              Math.round(assumptions.lifeExpectancyAge) - Math.max(1, Math.round(assumptions.currentAge)) + 1
            )}
            currency={currency}
          />
          <InvestmentGrowthChart
            investmentGrowthByYear={investmentGrowthByYear}
            currentAge={Math.max(1, Math.round(assumptions.currentAge))}
            fullHorizonYears={Math.max(
              1,
              Math.round(assumptions.lifeExpectancyAge) - Math.max(1, Math.round(assumptions.currentAge)) + 1
            )}
            currency={currency}
          />
        </div>
      )}

      {/* TAB 1: EMPLOYMENT (Cards & Modal) */}
      {subTab === 'employment' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
                Employment &amp; Earned Income
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click any income card to adjust salary, growth rate, or end year
              </span>
            </div>

            <button
              type="button"
              onClick={openAddEmploymentModal}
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
                    Add your base salary, bonus, or partner income with its annual growth rate and optional end year.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddEmploymentModal}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Employment Stream
                </button>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {worksheet.employmentItems.map((item) => {
                    const earnerPerson = item.personId
                      ? worksheet.people.find((p) => p.id === item.personId)
                      : null;
                    const earnerName = earnerPerson
                      ? earnerPerson.name ||
                        (earnerPerson.role === 'primary' ? 'Primary Planner' : 'Spouse')
                      : 'Household';
                    const upcomingNow = item.startYear != null && currentYear < item.startYear;
                    const endedNow = item.endYear != null && currentYear > item.endYear;
                    const endsBeforeFiveYears =
                      item.endYear != null && currentYear + 5 > item.endYear;
                    const startsAfterFiveYears =
                      item.startYear != null && currentYear + 5 < item.startYear;
                    const fiveYrValue =
                      endsBeforeFiveYears || startsAfterFiveYears
                        ? 0
                        : item.annualAmount * Math.pow(1 + (item.annualGrowthPct || 0) / 100, 5);
                    const refBirthYear = getRefBirthYear(item.personId);
                    const startAgeLabel =
                      item.startYear != null
                        ? formatAgeTagForYear(item.personId, item.startYear)
                        : null;
                    const endAgeLabel =
                      item.endYear != null
                        ? formatAgeTagForYear(item.personId, item.endYear)
                        : null;
                    const fiveYrYear = currentYear + 5;
                    const fiveYrAgeLabel = formatAgeTagForYear(item.personId, fiveYrYear);
                    const rangeLabel =
                      item.startYear != null && item.endYear != null
                        ? `${item.startYear}–${item.endYear} (ages ${calculateAgeFromBirthYear(
                            refBirthYear,
                            item.startYear
                          )}–${calculateAgeFromBirthYear(refBirthYear, item.endYear)})`
                        : item.startYear != null
                        ? `Starts ${item.startYear} (${startAgeLabel})`
                        : item.endYear != null
                        ? `Ends ${item.endYear} (${endAgeLabel})`
                        : 'Ongoing';

                    return (
                      <div
                        key={item.id}
                        onClick={() => openEditEmploymentModal(item)}
                        className={`px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer ${
                          endedNow || upcomingNow ? 'opacity-70' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                {item.label}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {earnerName}
                              </span>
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
                                Growth: {item.annualGrowthPct >= 0 ? '+' : ''}
                                {item.annualGrowthPct.toFixed(1)}%/yr
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{rangeLabel}</span>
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

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {fmt(item.annualAmount)}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditEmploymentModal(item);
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
                                handleDeleteEmployment(item.id);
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
                  })}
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
                      5 yr ({currentYear + 5}, {formatAgeTagForYear(null, currentYear + 5)}):{' '}
                      {fmt(summary.employment5YrTotal)}
                    </span>
                    <span>{fmt(summary.activeEmploymentTotal)}/yr</span>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: PENSIONS (Grouped by Person with Separate CPP, OAS & Other Plans) */}
      {subTab === 'pensions' && (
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
                  onClick={() => onGoToPeopleAccounts('people')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  + Add Spouse in People
                </button>
              )}
              <button
                type="button"
                onClick={() => setCppCalcPersonId(adults[0]?.id ?? null)}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Calculator className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                CPP Calculator
              </button>
              <button
                type="button"
                onClick={() => openAddCustomPensionModal()}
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
                (item) => item.personId === person.id
              );

              const personAge = calculateAgeFromBirthYear(person.birthYear, currentYear);
              const displayName =
                person.name ||
                (person.role === 'primary' ? 'Primary Planner' : 'Spouse / Partner');
              const roleLabel =
                person.role === 'primary' ? 'Primary Planner' : 'Spouse / Partner';

              const personActiveTotal =
                Math.max(0, plan.cppAnnualAmount) +
                Math.max(0, plan.oasAnnualAmount) +
                personCustomPensions.reduce(
                  (sum, item) => sum + Math.max(0, item.annualAmount),
                  0
                );

              return (
                <section
                  key={person.id}
                  className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs"
                >
                  {/* Person Group Header */}
                  <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                      </span>
                      <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {displayName}
                        </h3>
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
                        onClick={() => openAddCustomPensionModal(person.id)}
                        className="min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add Other
                      </button>
                    </div>
                  </div>

                  {/* Separate Pension Items: CPP, OAS, Other */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {/* CPP Row */}
                    <div
                      onClick={() => openEditGovPensionModal(person, plan, 'cpp')}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              Canada Pension Plan (CPP)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Starts age {plan.cppStartAge} (
                              {formatYearForAge(person.birthYear, plan.cppStartAge)})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">Standard age 65 (60–70)</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">Inflation-indexed</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCppCalcPersonId(person.id);
                              }}
                              className="font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Calculator className="w-3 h-3 shrink-0" />
                              <span>Early retiree calculator</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                            {fmt(plan.cppAnnualAmount)}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditGovPensionModal(person, plan, 'cpp');
                          }}
                          aria-label={`Edit CPP for ${displayName}`}
                          title={`Edit CPP for ${displayName}`}
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* OAS Row */}
                    <div
                      onClick={() => openEditGovPensionModal(person, plan, 'oas')}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <Landmark className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              Old Age Security (OAS)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Starts age {plan.oasStartAge} (
                              {formatYearForAge(person.birthYear, plan.oasStartAge)})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">Standard age 65 (65–70)</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">Inflation-indexed</span>
                            <span aria-hidden="true">·</span>
                            <a
                              href="https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/benefit-amount.html"
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                            >
                              <span>Official OAS amounts</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                            {fmt(plan.oasAnnualAmount)}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditGovPensionModal(person, plan, 'oas');
                          }}
                          aria-label={`Edit OAS for ${displayName}`}
                          title={`Edit OAS for ${displayName}`}
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Custom / Other Pension Rows */}
                    {personCustomPensions.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => openEditCustomPensionModal(item)}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              <span>
                                {item.endAge != null
                                  ? `Ages ${item.startAge}–${item.endAge} (${formatYearForAge(
                                      person.birthYear,
                                      item.startAge
                                    )}–${formatYearForAge(person.birthYear, item.endAge)})`
                                  : `Starts age ${item.startAge} (${formatYearForAge(
                                      person.birthYear,
                                      item.startAge
                                    )})`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">
                                {item.inflationIndexed ? 'Inflation-indexed' : 'Fixed nominal'}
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

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {fmt(item.annualAmount)}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">/ year</p>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditCustomPensionModal(item);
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
                                handleDeleteCustomPension(item.id);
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
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Combined Household Pensions Summary */}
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
              {(summary.activeOtherPensionTotal > 0 || customPensions.length > 0) && (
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
      )}

      {/* TAB 3: WINDFALLS INCOME */}
      {subTab === 'windfalls' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
                Windfalls Income
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                One-time income for a specific calendar year (inheritance, home sale, vesting, or bonus)
              </span>
            </div>

            <button
              type="button"
              onClick={openAddWindfallModal}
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
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    No windfalls added yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Track expected one-time cash inflows like an inheritance, property sale, buyout, or lump-sum bonus in a specific year.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddWindfallModal}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Windfall
                </button>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {sortedWindfallItems.map((item) => {
                    const person = item.personId
                      ? worksheet.people.find((p) => p.id === item.personId)
                      : null;
                    const ownerName = person
                      ? person.name ||
                        (person.role === 'primary' ? 'Primary Planner' : 'Spouse')
                      : 'Household';
                    const isPast = item.year < currentYear;
                    const isCurrent = item.year === currentYear;

                    return (
                      <div
                        key={item.id}
                        onClick={() => openEditWindfallModal(item)}
                        className={`px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer ${
                          isPast ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                              <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                {item.name}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {ownerName}
                              </span>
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
                                {item.inflationIndexed ? 'Today’s dollars (indexed)' : 'Fixed nominal'}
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

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {fmt(item.amount)}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">one-time</p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditWindfallModal(item);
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
                                handleDeleteWindfall(item.id);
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
                    Total Windfalls ({summary.windfallCount} item{summary.windfallCount === 1 ? '' : 's'})
                  </span>
                  <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {fmt(summary.windfallTotal)}
                  </span>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: INVESTMENT */}
      {subTab === 'investment' && (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Average Annual Portfolio Growth
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Set your expected nominal compound annual return before inflation.
              </p>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-baseline gap-x-3 gap-y-0.5 sm:text-right">
              <span className="font-mono tabular-nums text-2xl font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                {worksheet.portfolioGrowthPct.toFixed(1)}% / yr
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Real {realReturnPct >= 0 ? '+' : ''}
                {realReturnPct.toFixed(2)}% / yr
                <span className="font-sans text-[11px] ml-1">
                  (after {assumptions.inflationRatePct}% infl.)
                </span>
              </span>
            </div>
          </div>

          <div className="max-w-xs space-y-1.5">
            <label
              htmlFor="fire-income-growth-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Annual Growth Rate (%)
            </label>
            <div className="relative">
              <input
                id="fire-income-growth-input"
                type="number"
                min={-20}
                max={50}
                step={0.1}
                value={worksheet.portfolioGrowthPct}
                onChange={(e) => handleUpdateGrowthPct(Number(e.target.value))}
                className="w-full min-h-[40px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                %
              </span>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(worksheet.applyGrowthToPostRetirement)}
              onChange={(e) =>
                onUpdateWorksheet(
                  (prev) => ({
                    ...prev,
                    applyGrowthToPostRetirement: e.target.checked,
                  }),
                  'Toggle post-retirement growth sync'
                )
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
            />
            <span>
              Also use {worksheet.portfolioGrowthPct.toFixed(1)}% for Post-Retirement Return when applying to Horizon Projection (currently {assumptions.postRetirementReturnPct.toFixed(1)}%)
            </span>
          </label>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Projected Growth from Current Portfolio
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
                Base: {fmt(currentPortfolioBalance)}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[1, 5, 10, 25].map((years) => {
                const compounded =
                  currentPortfolioBalance * Math.pow(1 + worksheet.portfolioGrowthPct / 100, years);
                const gain = compounded - currentPortfolioBalance;
                return (
                  <div
                    key={years}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#11161A]/60 px-3 py-2.5 space-y-0.5"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {years} {years === 1 ? 'Year' : 'Years'}
                    </p>
                    <p
                      className={`font-mono tabular-nums font-bold text-base sm:text-lg leading-tight privacy-blur ${
                        years === 25
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {fmt(compounded)}
                    </p>
                    <p
                      className={`text-[11px] font-mono tabular-nums leading-tight privacy-blur ${
                        gain >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {gain >= 0 ? `+${fmt(gain)}` : fmt(gain)}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Nominal compound projection assuming no contributions or withdrawals.
            </p>
          </div>
        </section>
      )}

      {/* ADD / EDIT EMPLOYMENT STREAM MODAL */}
      {empModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-emp-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEmpModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-emp-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {empModalMode === 'add'
                    ? 'Add Employment Income Stream'
                    : 'Edit Employment Income Stream'}
                </h2>
                {empModalMode === 'edit' && editingEmp && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {fmt(editingEmp.annualAmount)}/yr · +{editingEmp.annualGrowthPct.toFixed(1)}%/yr
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeEmpModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEmploymentModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Income Source Label
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftEmpLabel}
                  onChange={(e) => setDraftEmpLabel(e.target.value)}
                  placeholder="e.g., Primary Salary, Consulting"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Earner
                  </label>
                  <select
                    aria-label="Employment income earner"
                    value={draftEmpPersonId}
                    onChange={(e) => setDraftEmpPersonId(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="">Household</option>
                    {adults.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || (p.role === 'primary' ? 'Primary Planner' : 'Spouse')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Annual Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={draftEmpAmount}
                    onChange={(e) => setDraftEmpAmount(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Annual Growth (%)
                </label>
                <input
                  type="number"
                  min={-20}
                  max={50}
                  step={0.1}
                  value={draftEmpGrowth}
                  onChange={(e) => setDraftEmpGrowth(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Optional Start Year
                  </label>
                  <YearInput
                    value={draftEmpStartYear}
                    min={1950}
                    max={2150}
                    allowEmpty
                    defaultStepYear={currentYear}
                    placeholder="Immediately"
                    ariaLabel="Optional start year"
                    onChange={(next) => setDraftEmpStartYear(next)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {draftEmpStartYear != null && (
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                      {formatAgeTagForYear(draftEmpPersonId || null, draftEmpStartYear)} in{' '}
                      {draftEmpStartYear}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Optional End Year
                  </label>
                  <YearInput
                    value={draftEmpEndYear}
                    min={1950}
                    max={2150}
                    allowEmpty
                    defaultStepYear={currentYear + 10}
                    placeholder="No end year"
                    ariaLabel="Optional end year"
                    onChange={(next) => setDraftEmpEndYear(next)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {draftEmpEndYear != null && (
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                      {formatAgeTagForYear(draftEmpPersonId || null, draftEmpEndYear)} in{' '}
                      {draftEmpEndYear}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftEmpNotes}
                  onChange={(e) => setDraftEmpNotes(e.target.value)}
                  placeholder="Optional note or bonus schedule"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {empModalMode === 'edit' && editingEmp && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingEmp.id;
                        closeEmpModal();
                        handleDeleteEmployment(targetId);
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
                    onClick={closeEmpModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftEmpLabel.trim()}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {empModalMode === 'add' ? 'Add Stream' : 'Save Stream'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT GOVERNMENT PENSION MODAL (CPP OR OAS) */}
      {editingGovPension && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-gov-pension-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingGovPension(null);
          }}
        >
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-gov-pension-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {editingGovPension.type === 'cpp'
                    ? 'Edit CPP Pension'
                    : 'Edit OAS Pension'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {editingGovPension.person.name ||
                    (editingGovPension.person.role === 'primary'
                      ? 'Primary Planner'
                      : 'Spouse / Partner')}{' '}
                  · Current age{' '}
                  {calculateAgeFromBirthYear(editingGovPension.person.birthYear, currentYear)} (
                  {currentYear}) ·{' '}
                  <span className="font-sans">
                    {editingGovPension.type === 'cpp'
                      ? 'Standard age 65 (60–70)'
                      : 'Standard age 65 (65–70)'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGovPension(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveGovPensionModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Annual Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    autoFocus
                    value={draftGovAmount}
                    onChange={(e) => setDraftGovAmount(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Starting Age
                  </label>
                  <input
                    type="number"
                    min={editingGovPension.type === 'cpp' ? 50 : 55}
                    max={85}
                    step={1}
                    value={draftGovStartAge}
                    onChange={(e) => setDraftGovStartAge(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {Number.isFinite(Number(draftGovStartAge)) && Number(draftGovStartAge) > 0 && (
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                      Year{' '}
                      {formatYearForAge(
                        editingGovPension.person.birthYear,
                        Math.round(Number(draftGovStartAge))
                      )}
                    </p>
                  )}
                </div>
              </div>

              {editingGovPension.type === 'cpp' ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    Retiring early? Estimate CPP under CPP Act rules.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = editingGovPension.person.id;
                      setEditingGovPension(null);
                      setCppCalcPersonId(targetId);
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

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingGovPension(null)}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  {editingGovPension.type === 'cpp' ? 'Save CPP' : 'Save OAS'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT OTHER PENSION PLAN MODAL */}
      {customPensionModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-custom-pension-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCustomPensionModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-custom-pension-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {customPensionModalMode === 'add'
                    ? 'Add Pension Plan'
                    : 'Edit Pension Plan'}
                </h2>
                {customPensionModalMode === 'edit' && editingCustomPension && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {fmt(editingCustomPension.annualAmount)}/yr · Starts age{' '}
                    {editingCustomPension.startAge} (
                    {formatYearForAge(
                      getRefBirthYear(editingCustomPension.personId),
                      editingCustomPension.startAge
                    )}
                    )
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeCustomPensionModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCustomPensionModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Person
                </label>
                <select
                  aria-label="Select person for pension plan"
                  value={draftCustomPersonId}
                  onChange={(e) => setDraftCustomPersonId(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {adults.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name ||
                        (person.role === 'primary' ? 'Primary Planner' : 'Spouse / Partner')}{' '}
                      (Age {calculateAgeFromBirthYear(person.birthYear, currentYear)}, {currentYear})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pension Plan Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftCustomName}
                  onChange={(e) => setDraftCustomName(e.target.value)}
                  placeholder="e.g. Defined Benefit Pension, OMERS, Annuity"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Annual Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={draftCustomAmount}
                    onChange={(e) => setDraftCustomAmount(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Starting Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={100}
                    step={1}
                    required
                    value={draftCustomStartAge}
                    onChange={(e) => setDraftCustomStartAge(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {Number.isFinite(Number(draftCustomStartAge)) && Number(draftCustomStartAge) > 0 && (
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                      Year{' '}
                      {formatYearForAge(
                        getRefBirthYear(draftCustomPersonId || adults[0]?.id),
                        Math.round(Number(draftCustomStartAge))
                      )}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    End Age (Optional)
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    step={1}
                    value={draftCustomEndAge}
                    onChange={(e) => setDraftCustomEndAge(e.target.value)}
                    placeholder="Lifetime"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {draftCustomEndAge.trim() !== '' &&
                    Number.isFinite(Number(draftCustomEndAge)) &&
                    Number(draftCustomEndAge) > 0 && (
                      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                        Year{' '}
                        {formatYearForAge(
                          getRefBirthYear(draftCustomPersonId || adults[0]?.id),
                          Math.round(Number(draftCustomEndAge))
                        )}
                      </p>
                    )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftCustomNotes}
                  onChange={(e) => setDraftCustomNotes(e.target.value)}
                  placeholder="Optional bridge benefit or survivor note"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCustomInflationIndexed}
                    onChange={(e) => setDraftCustomInflationIndexed(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                  />
                  <span>Inflation-indexed</span>
                </label>
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {customPensionModalMode === 'edit' && editingCustomPension && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingCustomPension.id;
                        closeCustomPensionModal();
                        handleDeleteCustomPension(targetId);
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
                    onClick={closeCustomPensionModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftCustomName.trim()}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {customPensionModalMode === 'add' ? 'Add Pension' : 'Save Pension'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT WINDFALL INCOME MODAL */}
      {windfallModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fire-windfall-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeWindfallModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-windfall-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {windfallModalMode === 'add' ? 'Add Windfall Income' : 'Edit Windfall Income'}
                </h2>
                {windfallModalMode === 'edit' && editingWindfall && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {fmt(editingWindfall.amount)} in {editingWindfall.year} (
                    {formatAgeTagForYear(editingWindfall.personId, editingWindfall.year)})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeWindfallModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveWindfallModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Name / Description
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftWfName}
                  onChange={(e) => setDraftWfName(e.target.value)}
                  placeholder="e.g. Inheritance, Home Sale, Stock Vesting"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Recipient
                  </label>
                  <select
                    aria-label="Windfall recipient"
                    value={draftWfPersonId}
                    onChange={(e) => setDraftWfPersonId(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="">Household</option>
                    {adults.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || (p.role === 'primary' ? 'Primary Planner' : 'Spouse')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Year
                  </label>
                  <YearInput
                    value={draftWfYear}
                    min={1950}
                    max={2200}
                    defaultStepYear={currentYear + 1}
                    ariaLabel="Windfall year"
                    onChange={(next) => setDraftWfYear(next ?? currentYear)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 text-right">
                    {formatAgeTagForYear(draftWfPersonId || null, draftWfYear)} in {draftWfYear}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  One-Time Amount ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={draftWfAmount}
                  onChange={(e) => setDraftWfAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftWfNotes}
                  onChange={(e) => setDraftWfNotes(e.target.value)}
                  placeholder="Optional details or tax assumption"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={draftWfInflationIndexed}
                  onChange={(e) => setDraftWfInflationIndexed(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                />
                <span>Entered in today&apos;s dollars (inflation-indexed)</span>
              </label>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {windfallModalMode === 'edit' && editingWindfall && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingWindfall.id;
                        closeWindfallModal();
                        handleDeleteWindfall(targetId);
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
                    onClick={closeWindfallModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftWfName.trim()}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {windfallModalMode === 'add' ? 'Add Windfall' : 'Save Windfall'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <CppCalculatorModal
        open={cppCalcPersonId !== null}
        currency={currency}
        adults={adults}
        pensions={alignedPensions}
        employmentItems={worksheet.employmentItems}
        targetRetirementAge={assumptions.targetRetirementAge}
        initialPersonId={cppCalcPersonId}
        onClose={() => setCppCalcPersonId(null)}
        onApplyToPension={(personId, cppAnnualAmount, cppStartAge) => {
          handleUpdatePension(personId, {
            cppAnnualAmount,
            cppStartAge,
          });
        }}
      />
    </div>
  );
}
