import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Gem,
  Landmark,
  LayoutDashboard,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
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
  buildAnnualIncomeTimeline,
  calculateAgeFromBirthYear,
  ensureAdultPensions,
  getAdultPeople,
  summarizeIncomeWorksheet,
} from '../utils/fireIncomeWorksheet';
import { downloadCsvRows } from '../utils/tabularExport';
import { FireIncomeSubTab, FirePeopleAccountsSubTab } from '../utils/urlRouting';
import { CppCalculatorModal } from './CppCalculatorModal';
import { IncomeTimelineChart } from './IncomeTimelineChart';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { YearInput } from './YearInput';

const INCOME_SUBTABS: ReadonlyArray<SubpageTabItem<FireIncomeSubTab>> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'pensions', label: 'Pensions', icon: Landmark },
  { id: 'windfalls', label: 'Windfalls', icon: Gem },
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
  const { currency, assumptions } = fireDoc;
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
  const [draftEmpInflationIndexed, setDraftEmpInflationIndexed] = useState(true);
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
  const [draftGovNotes, setDraftGovNotes] = useState('');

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

  // Overview Table Year Drilldown State
  const [overviewDrilldown, setOverviewDrilldown] = useState<{
    year: number;
    category: 'total' | 'employment' | 'cpp' | 'oas' | 'otherPension' | 'windfall';
  } | null>(null);

  const effectiveCurrentAge = Math.max(
    1,
    summary.primaryPerson && summary.primaryAge >= 1
      ? summary.primaryAge
      : Math.round(assumptions.currentAge)
  );
  const fullHorizonYears = Math.max(
    1,
    Math.round(assumptions.lifeExpectancyAge) - effectiveCurrentAge + 1
  );
  const primaryDisplayName = summary.primaryPerson?.name.trim() || 'Primary Planner';
  const spouseDisplayName = summary.spousePerson?.name.trim() || 'Spouse / Partner';
  const ageTooltip =
    spouseBirthYear !== null
      ? `${primaryDisplayName} / ${spouseDisplayName}`
      : primaryDisplayName;

  const formatAgeLabelForYear = (year: number): string => {
    const pAge = calculateAgeFromBirthYear(primaryBirthYear, year);
    if (spouseBirthYear !== null) {
      const sAge = calculateAgeFromBirthYear(spouseBirthYear, year);
      return `Ages ${pAge} / ${sAge}`;
    }
    return `Age ${pAge}`;
  };

  const overviewTimeline = useMemo(
    () =>
      buildAnnualIncomeTimeline(worksheet, currentYear, fullHorizonYears, {
        currentAge: effectiveCurrentAge,
        inflationRatePct: assumptions.inflationRatePct,
      }),
    [assumptions.inflationRatePct, currentYear, effectiveCurrentAge, fullHorizonYears, worksheet]
  );

  const activeDrilldownPoint = useMemo(() => {
    if (!overviewDrilldown) return null;
    return overviewTimeline.find((pt) => pt.year === overviewDrilldown.year) ?? null;
  }, [overviewDrilldown, overviewTimeline]);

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

    return ageMatch && incomeMatch && incomeGrowthMatch && growthMatch && postGrowthMatch;
  }, [assumptions, summary, worksheet]);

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
    setDraftEmpInflationIndexed(true);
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
    setDraftEmpInflationIndexed(item.inflationIndexed !== false);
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
        inflationIndexed: draftEmpInflationIndexed,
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
                  inflationIndexed: draftEmpInflationIndexed,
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
      setDraftGovNotes(plan.cppNotes ?? '');
    } else {
      setDraftGovAmount(String(plan.oasAnnualAmount));
      setDraftGovStartAge(String(plan.oasStartAge));
      setDraftGovNotes(plan.oasNotes ?? '');
    }
  };

  const handleSaveGovPensionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGovPension) return;
    const amount = Math.max(0, Number(draftGovAmount) || 0);
    const trimmedNotes = draftGovNotes.trim();
    if (editingGovPension.type === 'cpp') {
      const startAge = Math.min(85, Math.max(50, Math.round(Number(draftGovStartAge) || 65)));
      handleUpdatePension(editingGovPension.person.id, {
        cppAnnualAmount: amount,
        cppStartAge: startAge,
        cppNotes: trimmedNotes || undefined,
      });
    } else {
      const startAge = Math.min(85, Math.max(55, Math.round(Number(draftGovStartAge) || 65)));
      handleUpdatePension(editingGovPension.person.id, {
        oasAnnualAmount: amount,
        oasStartAge: startAge,
        oasNotes: trimmedNotes || undefined,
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
            Model employment income, government and workplace pensions, and one-time windfalls.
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
            currentAge={effectiveCurrentAge}
            inflationRatePct={assumptions.inflationRatePct}
            fullHorizonYears={fullHorizonYears}
            currency={currency}
          />

          {/* Annual Income Schedule Table */}
          <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Projected Annual Income by Year
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click any amount to drill down into itemized income sources for that year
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
                    <th className="py-2.5 px-3 font-medium text-right">Employment</th>
                    <th className="py-2.5 px-3 font-medium text-right">CPP</th>
                    <th className="py-2.5 px-3 font-medium text-right">OAS</th>
                    <th className="py-2.5 px-3 font-medium text-right">Other Pensions</th>
                    <th className="py-2.5 px-3 font-medium text-right">Windfalls</th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right bg-slate-100/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border-l border-slate-200 dark:border-slate-700/80">
                      Annual Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overviewTimeline.map((pt) => (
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
                          className="ml-1.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500"
                        >
                          {formatAgeLabelForYear(pt.year)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'employment' })
                          }
                          aria-label={`View employment income for ${pt.year}`}
                          className={`font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer ${
                            pt.employmentTotal > 0
                              ? 'text-slate-700 dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {fmt(pt.employmentTotal)}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'cpp' })
                          }
                          aria-label={`View CPP income for ${pt.year}`}
                          className={`font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer ${
                            pt.cppTotal > 0
                              ? 'text-slate-700 dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {fmt(pt.cppTotal)}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'oas' })
                          }
                          aria-label={`View OAS income for ${pt.year}`}
                          className={`font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer ${
                            pt.oasTotal > 0
                              ? 'text-slate-700 dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {fmt(pt.oasTotal)}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'otherPension' })
                          }
                          aria-label={`View other pension income for ${pt.year}`}
                          className={`font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer ${
                            pt.otherPensionTotal > 0
                              ? 'text-slate-700 dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {fmt(pt.otherPensionTotal)}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'windfall' })
                          }
                          aria-label={`View windfall income for ${pt.year}`}
                          className={`font-mono tabular-nums hover:underline underline-offset-2 cursor-pointer ${
                            pt.windfallTotal > 0
                              ? 'text-blue-700 dark:text-blue-400 font-medium hover:text-blue-800 dark:hover:text-blue-300'
                              : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                          }`}
                        >
                          {fmt(pt.windfallTotal)}
                        </button>
                      </td>
                      <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap bg-slate-50/80 dark:bg-slate-800/35 group-hover:bg-blue-50/50 dark:group-hover:bg-blue-950/25 border-l border-slate-200/80 dark:border-slate-800 transition-colors">
                        <button
                          type="button"
                          onClick={() =>
                            setOverviewDrilldown({ year: pt.year, category: 'total' })
                          }
                          aria-label={`View total annual income breakdown for ${pt.year}`}
                          className="font-mono tabular-nums font-bold text-slate-950 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
                        >
                          {fmt(pt.totalIncome)}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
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
                              <span className="font-sans">
                                {item.inflationIndexed !== false
                                  ? 'Inflation-indexed'
                                  : 'Fixed nominal'}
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
                          {plan.cppNotes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {plan.cppNotes}
                            </p>
                          )}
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
                          {plan.oasNotes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {plan.oasNotes}
                            </p>
                          )}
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
                  <Gem className="w-5 h-5" />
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
                              <Gem className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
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
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fire-emp-modal-title"
                  className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {empModalMode === 'add'
                    ? 'Add Employment Income Stream'
                    : 'Edit Employment Income Stream'}
                </h2>
                {empModalMode === 'edit' && editingEmp && (
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                    {fmt(editingEmp.annualAmount)}/yr · {editingEmp.annualGrowthPct >= 0 ? '+' : ''}
                    {editingEmp.annualGrowthPct.toFixed(1)}%/yr ·{' '}
                    {editingEmp.inflationIndexed !== false ? 'Indexed' : 'Nominal'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeEmpModal}
                aria-label="Close modal"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEmploymentModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-3 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-7 sm:col-span-8 min-w-0">
                    <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Income Source Label
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={draftEmpLabel}
                      onChange={(e) => setDraftEmpLabel(e.target.value)}
                      placeholder="e.g., Primary Salary"
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-4 min-w-0">
                    <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Earner
                    </label>
                    <select
                      aria-label="Employment income earner"
                      value={draftEmpPersonId}
                      onChange={(e) => setDraftEmpPersonId(e.target.value)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    >
                      <option value="">Household</option>
                      {adults.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name || (p.role === 'primary' ? 'Primary' : 'Spouse')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Annual Amount ({currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      value={draftEmpAmount}
                      onChange={(e) => setDraftEmpAmount(e.target.value)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Annual Growth (%)
                    </label>
                    <input
                      type="number"
                      min={-20}
                      max={50}
                      step={0.1}
                      value={draftEmpGrowth}
                      onChange={(e) => setDraftEmpGrowth(e.target.value)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-baseline justify-between gap-1 mb-0.5">
                      <label className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                        Start Year
                      </label>
                      {draftEmpStartYear != null && (
                        <span className="text-[9.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          {formatAgeTagForYear(draftEmpPersonId || null, draftEmpStartYear)}
                        </span>
                      )}
                    </div>
                    <YearInput
                      value={draftEmpStartYear}
                      min={1950}
                      max={2150}
                      allowEmpty
                      defaultStepYear={currentYear}
                      placeholder="Immediately"
                      ariaLabel="Optional start year"
                      onChange={(next) => setDraftEmpStartYear(next)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-1 mb-0.5">
                      <label className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                        End Year
                      </label>
                      {draftEmpEndYear != null && (
                        <span className="text-[9.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          {formatAgeTagForYear(draftEmpPersonId || null, draftEmpEndYear)}
                        </span>
                      )}
                    </div>
                    <YearInput
                      value={draftEmpEndYear}
                      min={1950}
                      max={2150}
                      allowEmpty
                      defaultStepYear={currentYear + 10}
                      placeholder="No end year"
                      ariaLabel="Optional end year"
                      onChange={(next) => setDraftEmpEndYear(next)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={draftEmpNotes}
                    onChange={(e) => setDraftEmpNotes(e.target.value)}
                    placeholder="Optional note or bonus schedule"
                    className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <label className="inline-flex items-center gap-2 pt-0.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draftEmpInflationIndexed}
                    onChange={(e) => setDraftEmpInflationIndexed(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                  />
                  <span>Inflation-indexed</span>
                  <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                    {draftEmpInflationIndexed
                      ? '(growth is above inflation)'
                      : '(fixed nominal growth)'}
                  </span>
                </label>
              </div>

              <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {empModalMode === 'edit' && editingEmp && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingEmp.id;
                        closeEmpModal();
                        handleDeleteEmployment(targetId);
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

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftGovNotes}
                  onChange={(e) => setDraftGovNotes(e.target.value)}
                  placeholder="Optional estimate source or adjustment note"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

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
                    {windfallModalMode === 'add' ? 'Add Windfall' : 'Edit Windfall'}
                  </h2>
                  {windfallModalMode === 'edit' && editingWindfall && (
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {fmt(editingWindfall.amount)} in {editingWindfall.year} (
                      {formatAgeTagForYear(editingWindfall.personId, editingWindfall.year)})
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeWindfallModal}
                aria-label="Close modal"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveWindfallModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-3.5 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    Name / Description
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={draftWfName}
                    onChange={(e) => setDraftWfName(e.target.value)}
                    placeholder="e.g. Inheritance, Home Sale, Stock Vesting"
                    className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Recipient
                    </label>
                    <select
                      aria-label="Windfall recipient"
                      value={draftWfPersonId}
                      onChange={(e) => setDraftWfPersonId(e.target.value)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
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
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Year
                    </label>
                    <YearInput
                      value={draftWfYear}
                      min={1950}
                      max={2200}
                      defaultStepYear={currentYear + 1}
                      ariaLabel="Windfall year"
                      onChange={(next) => setDraftWfYear(next ?? currentYear)}
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      Amount ({currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      value={draftWfAmount}
                      onChange={(e) => setDraftWfAmount(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>

                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right -mt-1">
                  {formatAgeTagForYear(draftWfPersonId || null, draftWfYear)} in {draftWfYear}
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={draftWfNotes}
                    onChange={(e) => setDraftWfNotes(e.target.value)}
                    placeholder="Optional details or tax assumption"
                    className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={draftWfInflationIndexed}
                    onChange={(e) => setDraftWfInflationIndexed(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                  />
                  <span>Today&apos;s dollars (inflation-indexed)</span>
                </label>
              </div>

              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {windfallModalMode === 'edit' && editingWindfall && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingWindfall.id;
                        closeWindfallModal();
                        handleDeleteWindfall(targetId);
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
                    onClick={closeWindfallModal}
                    className="min-h-[32px] px-3 py-1 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!draftWfName.trim()}
                    className="min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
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

      {/* INCOME YEAR DRILLDOWN MODAL */}
      {overviewDrilldown && activeDrilldownPoint && (() => {
        const yearIdx = overviewTimeline.findIndex((pt) => pt.year === activeDrilldownPoint.year);
        const prevYear = yearIdx > 0 ? overviewTimeline[yearIdx - 1].year : null;
        const nextYear =
          yearIdx >= 0 && yearIdx < overviewTimeline.length - 1
            ? overviewTimeline[yearIdx + 1].year
            : null;
        const filterCat = overviewDrilldown.category;
        const sections: Array<{
          id: 'employment' | 'cpp' | 'oas' | 'otherPension' | 'windfall';
          title: string;
          total: number;
          manageTab: FireIncomeSubTab;
          icon: typeof Briefcase;
          emptyText: string;
        }> = [
          {
            id: 'employment',
            title: 'Employment',
            total: activeDrilldownPoint.employmentTotal,
            manageTab: 'employment',
            icon: Briefcase,
            emptyText: 'No employment income active in this year.',
          },
          {
            id: 'cpp',
            title: 'CPP',
            total: activeDrilldownPoint.cppTotal,
            manageTab: 'pensions',
            icon: Landmark,
            emptyText: 'No CPP income active in this year.',
          },
          {
            id: 'oas',
            title: 'OAS',
            total: activeDrilldownPoint.oasTotal,
            manageTab: 'pensions',
            icon: ShieldCheck,
            emptyText: 'No OAS income active in this year.',
          },
          {
            id: 'otherPension',
            title: 'Other Pensions',
            total: activeDrilldownPoint.otherPensionTotal,
            manageTab: 'pensions',
            icon: Landmark,
            emptyText: 'No other pension income active in this year.',
          },
          {
            id: 'windfall',
            title: 'Windfalls',
            total: activeDrilldownPoint.windfallTotal,
            manageTab: 'windfalls',
            icon: Gem,
            emptyText: 'No windfall income scheduled in this year.',
          },
        ];
        const visibleSections =
          filterCat === 'total'
            ? sections.filter(
                (s) =>
                  s.total > 0 ||
                  activeDrilldownPoint.items.some((i) => i.category === s.id)
              )
            : sections.filter((s) => s.id === filterCat);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fire-income-drilldown-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOverviewDrilldown(null);
            }}
          >
            <div className="w-full max-w-xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={prevYear === null}
                      onClick={() =>
                        prevYear !== null &&
                        setOverviewDrilldown((prev) =>
                          prev ? { ...prev, year: prevYear } : null
                        )
                      }
                      aria-label="Previous year"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={nextYear === null}
                      onClick={() =>
                        nextYear !== null &&
                        setOverviewDrilldown((prev) =>
                          prev ? { ...prev, year: nextYear } : null
                        )
                      }
                      aria-label="Next year"
                      className="w-6 h-6 rounded flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="fire-income-drilldown-title"
                      className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                    >
                      {activeDrilldownPoint.year} Income Details{' '}
                      <span
                        title={ageTooltip}
                        className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400"
                      >
                        ({formatAgeLabelForYear(activeDrilldownPoint.year)})
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Itemized income sources breakdown in today&apos;s dollars
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOverviewDrilldown(null)}
                  aria-label="Close income details"
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Category focus selector */}
              <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#13191D] flex flex-wrap items-center gap-1.5 shrink-0">
                {(
                  [
                    { id: 'total' as const, label: `Annual Total (${fmt(activeDrilldownPoint.totalIncome)})` },
                    { id: 'employment' as const, label: `Employment (${fmt(activeDrilldownPoint.employmentTotal)})` },
                    { id: 'cpp' as const, label: `CPP (${fmt(activeDrilldownPoint.cppTotal)})` },
                    { id: 'oas' as const, label: `OAS (${fmt(activeDrilldownPoint.oasTotal)})` },
                    { id: 'otherPension' as const, label: `Other (${fmt(activeDrilldownPoint.otherPensionTotal)})` },
                    { id: 'windfall' as const, label: `Windfalls (${fmt(activeDrilldownPoint.windfallTotal)})` },
                  ] as const
                ).map((tab) => {
                  const active = overviewDrilldown.category === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setOverviewDrilldown((prev) =>
                          prev ? { ...prev, category: tab.id } : null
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

              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4">
                {visibleSections.length === 0 ? (
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No income sources active in {activeDrilldownPoint.year}.
                  </div>
                ) : (
                  visibleSections.map((section) => {
                    const SectionIcon = section.icon;
                    const sectionItems = activeDrilldownPoint.items.filter(
                      (i) => i.category === section.id
                    );
                    return (
                      <div
                        key={section.id}
                        className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      >
                        <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                          <div className="flex items-center gap-1.5">
                            <SectionIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {section.title} ({sectionItems.length})
                            </h3>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {fmt(section.total)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setOverviewDrilldown(null);
                                onSelectSubTab(section.manageTab);
                              }}
                              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              Manage
                            </button>
                          </div>
                        </div>
                        {sectionItems.length === 0 ? (
                          <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                            {section.emptyText}
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {sectionItems.map((item, idx) => (
                              <div
                                key={`${item.category}-${item.name}-${idx}`}
                                className="px-3.5 py-2 flex items-center justify-between gap-3"
                              >
                                <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                                  {item.name}
                                </span>
                                <span className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100 shrink-0">
                                  {fmt(item.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Total:{' '}
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                    {fmt(activeDrilldownPoint.totalIncome)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOverviewDrilldown(null)}
                  className="min-h-[32px] px-4 py-1 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
