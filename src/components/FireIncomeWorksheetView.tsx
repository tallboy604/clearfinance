import { Briefcase, Gem, Landmark, LayoutDashboard } from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import type {
  FireCustomPensionItem,
  FireDocument,
  FireEmploymentIncomeItem,
  FireIncomeWorksheet,
  FirePensionPlan,
  FirePerson,
  FireWindfallIncomeItem,
} from "../types/fire";
import { formatCurrency, generateId } from "../utils/defaults";
import { createEmptyIncomeWorksheet } from "../utils/fireDefaults";
import {
  buildAnnualIncomeTimeline,
  calculateAgeFromBirthYear,
  ensureAdultPensions,
  getAdultPeople,
  summarizeIncomeWorksheet,
} from "../utils/fireIncomeWorksheet";
import type {
  FireIncomeSubTab,
  FirePeopleAccountsSubTab,
} from "../utils/urlRouting";
import { CppCalculatorModal } from "./CppCalculatorModal";
import { FireIncomeDrilldownPanel } from "./FireIncomeDrilldownPanel";
import {
  CustomPensionModal,
  EmploymentStreamModal,
  GovPensionModal,
  WindfallModal,
} from "./FireIncomeModals";
import {
  FireIncomeEmploymentTab,
  FireIncomeOverviewTab,
  FireIncomePensionsTab,
  FireIncomeWindfallsTab,
  type IncomeDrilldownCategory,
  type IncomeWorksheetSummary,
} from "./FireIncomeTabs";
import { type SubpageTabItem, SubpageTabs } from "./SubpageTabs";

const INCOME_SUBTABS: ReadonlyArray<SubpageTabItem<FireIncomeSubTab>> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "employment", label: "Employment", icon: Briefcase },
  { id: "pensions", label: "Pensions", icon: Landmark },
  { id: "windfalls", label: "Windfalls", icon: Gem },
];

interface FireIncomeWorksheetViewProps {
  fireDoc: FireDocument;
  subTab: FireIncomeSubTab;
  onSelectSubTab: (tab: FireIncomeSubTab) => void;
  onUpdateWorksheet: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string,
  ) => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
}

function buildIncomeTabs(
  worksheet: FireIncomeWorksheet,
): ReadonlyArray<SubpageTabItem<FireIncomeSubTab>> {
  const needsEmployment = worksheet.employmentItems.length === 0;
  const hasGovPensions = worksheet.pensions.some(
    (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0,
  );
  const needsPensions =
    !hasGovPensions && (worksheet.customPensions?.length ?? 0) === 0;
  return INCOME_SUBTABS.map((tab) => {
    if (tab.id === "employment" && needsEmployment) {
      return {
        ...tab,
        todo: true,
        todoLabel: "Add employment income streams",
      };
    }
    if (tab.id === "pensions" && needsPensions) {
      return {
        ...tab,
        todo: true,
        todoLabel: "Add CPP, OAS, or employer pension estimates",
      };
    }
    return tab;
  });
}

function deriveIncomeMeta(
  summary: IncomeWorksheetSummary,
  currentYear: number,
  assumptions: FireDocument["assumptions"],
) {
  const primaryBirthYear = summary.primaryPerson
    ? Math.round(summary.primaryPerson.birthYear)
    : currentYear - Math.max(1, Math.round(assumptions.currentAge));
  const spouseBirthYear = summary.spousePerson
    ? Math.round(summary.spousePerson.birthYear)
    : null;
  const primaryAge =
    summary.primaryPerson && summary.primaryAge >= 1
      ? summary.primaryAge
      : Math.round(assumptions.currentAge);
  const effectiveCurrentAge = Math.max(1, primaryAge);
  const fullHorizonYears = Math.max(
    1,
    Math.round(assumptions.lifeExpectancyAge) - effectiveCurrentAge + 1,
  );
  const primaryDisplayName =
    summary.primaryPerson?.name.trim() || "Primary Planner";
  const spouseDisplayName =
    summary.spousePerson?.name.trim() || "Spouse / Partner";
  const ageTooltip =
    spouseBirthYear !== null
      ? `${primaryDisplayName} / ${spouseDisplayName}`
      : primaryDisplayName;
  const effectiveRetirementAge = Math.max(
    effectiveCurrentAge,
    Math.round(assumptions.targetRetirementAge),
  );
  return {
    primaryBirthYear,
    spouseBirthYear,
    effectiveCurrentAge,
    fullHorizonYears,
    ageTooltip,
    effectiveRetirementAge,
  };
}

function formatAgeTag(
  people: FirePerson[],
  primaryBirthYear: number,
  spouseBirthYear: number | null,
  personId: string | null | undefined,
  year: number,
): string {
  if (personId) {
    const matched = people.find((p) => p.id === personId);
    const birthYear = matched
      ? Math.round(matched.birthYear)
      : primaryBirthYear;
    return `age ${calculateAgeFromBirthYear(birthYear, year)}`;
  }
  const pAge = calculateAgeFromBirthYear(primaryBirthYear, year);
  if (spouseBirthYear !== null) {
    const sAge = calculateAgeFromBirthYear(spouseBirthYear, year);
    return `ages ${pAge}/${sAge}`;
  }
  return `age ${pAge}`;
}

function formatHouseholdAgeLabel(
  primaryBirthYear: number,
  spouseBirthYear: number | null,
  year: number,
): string {
  const pAge = calculateAgeFromBirthYear(primaryBirthYear, year);
  if (spouseBirthYear !== null) {
    const sAge = calculateAgeFromBirthYear(spouseBirthYear, year);
    return `Ages ${pAge} / ${sAge}`;
  }
  return `Age ${pAge}`;
}

function buildGovPensionPatch(
  type: "cpp" | "oas",
  rawAmount: string,
  rawStartAge: string,
  rawNotes: string,
): Partial<FirePensionPlan> {
  const amount = Math.max(0, Number(rawAmount) || 0);
  const trimmedNotes = rawNotes.trim();
  const parsedAge = Math.round(Number(rawStartAge) || 65);
  if (type === "cpp") {
    return {
      cppAnnualAmount: amount,
      cppStartAge: Math.min(85, Math.max(50, parsedAge)),
      cppNotes: trimmedNotes || undefined,
    };
  }
  return {
    oasAnnualAmount: amount,
    oasStartAge: Math.min(85, Math.max(55, parsedAge)),
    oasNotes: trimmedNotes || undefined,
  };
}

function parseEmploymentDraft(fields: {
  label: string;
  personId: string;
  amount: string;
  growth: string;
  inflationIndexed: boolean;
  startYear: number | null;
  endYear: number | null;
  continueInRetirement: boolean;
  notes: string;
}): Omit<FireEmploymentIncomeItem, "id"> | null {
  const label = fields.label.trim();
  if (!label) return null;
  const parsedAmount = Number(fields.amount);
  const annualAmount = Number.isFinite(parsedAmount)
    ? Math.max(0, parsedAmount)
    : 0;
  const parsedGrowth = Number(fields.growth);
  const annualGrowthPct = Number.isFinite(parsedGrowth)
    ? Math.min(50, Math.max(-20, parsedGrowth))
    : 0;
  const startYear = fields.startYear;
  const endYear =
    fields.endYear != null && startYear != null && fields.endYear < startYear
      ? startYear
      : fields.endYear;
  return {
    label,
    personId: fields.personId || null,
    annualAmount,
    annualGrowthPct,
    inflationIndexed: fields.inflationIndexed,
    startYear,
    endYear,
    continueInRetirement: fields.continueInRetirement,
    notes: fields.notes.trim(),
  };
}

function parseCustomPensionDraft(fields: {
  name: string;
  personId: string;
  fallbackPersonId: string;
  amount: string;
  startAge: string;
  endAge: string;
  inflationIndexed: boolean;
  notes: string;
}): Omit<FireCustomPensionItem, "id"> | null {
  const name = fields.name.trim();
  const personId = fields.personId || fields.fallbackPersonId;
  if (!name || !personId) return null;
  const annualAmount = Math.max(0, Number(fields.amount) || 0);
  const startAge = Math.min(
    100,
    Math.max(18, Math.round(Number(fields.startAge) || 65)),
  );
  const trimmedEnd = fields.endAge.trim();
  const parsedEnd = trimmedEnd === "" ? null : Number(trimmedEnd);
  const endAge =
    parsedEnd !== null && Number.isFinite(parsedEnd)
      ? Math.min(120, Math.max(startAge, Math.round(parsedEnd)))
      : null;
  const notes = fields.notes.trim();
  return {
    personId,
    name,
    annualAmount,
    startAge,
    endAge,
    inflationIndexed: fields.inflationIndexed,
    notes: notes || undefined,
  };
}

function parseWindfallDraft(
  fields: {
    name: string;
    personId: string;
    year: number;
    amount: string;
    inflationIndexed: boolean;
    notes: string;
  },
  currentYear: number,
): Omit<FireWindfallIncomeItem, "id"> | null {
  const name = fields.name.trim();
  if (!name) return null;
  const parsedAmount = Number(fields.amount);
  const amount = Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0;
  const year = Math.min(
    2200,
    Math.max(1950, Math.round(fields.year || currentYear)),
  );
  const notes = fields.notes.trim();
  return {
    name,
    personId: fields.personId || null,
    year,
    amount,
    inflationIndexed: fields.inflationIndexed,
    notes: notes || undefined,
  };
}

function getDefaultNewEmploymentDraft(
  worksheet: FireIncomeWorksheet,
  primaryPersonId: string,
  assumptions: FireDocument["assumptions"],
) {
  const isFirst = worksheet.employmentItems.length === 0;
  return {
    label: isFirst
      ? "Primary Salary"
      : `Income Stream ${worksheet.employmentItems.length + 1}`,
    personId: primaryPersonId,
    amount: String(isFirst ? Math.max(0, assumptions.annualIncome) : 0),
    growth: String(assumptions.incomeGrowthRatePct),
    inflationIndexed: true,
    startYear: null as number | null,
    endYear: null as number | null,
    continueInRetirement: false,
    notes: "",
  };
}

function applyEmploymentUpdate(
  mode: "add" | "edit",
  editingId: string | null,
  draft: Omit<FireEmploymentIncomeItem, "id">,
  onUpdateWorksheet: FireIncomeWorksheetViewProps["onUpdateWorksheet"],
) {
  if (mode === "add") {
    const created: FireEmploymentIncomeItem = {
      id: generateId("emp"),
      ...draft,
    };
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        employmentItems: [...prev.employmentItems, created],
      }),
      `Add employment stream "${draft.label}"`,
    );
    return;
  }
  if (!editingId) return;
  onUpdateWorksheet(
    (prev) => ({
      ...prev,
      employmentItems: prev.employmentItems.map((item) =>
        item.id === editingId ? { ...item, ...draft } : item,
      ),
    }),
    `Update employment stream "${draft.label}"`,
  );
}

function applyCustomPensionUpdate(
  mode: "add" | "edit",
  editingId: string | null,
  draft: Omit<FireCustomPensionItem, "id">,
  onUpdateWorksheet: FireIncomeWorksheetViewProps["onUpdateWorksheet"],
) {
  if (mode === "add") {
    const created: FireCustomPensionItem = {
      id: generateId("cpension"),
      ...draft,
    };
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        customPensions: [...(prev.customPensions ?? []), created],
      }),
      `Add pension "${draft.name}"`,
    );
    return;
  }
  if (!editingId) return;
  onUpdateWorksheet(
    (prev) => ({
      ...prev,
      customPensions: (prev.customPensions ?? []).map((item) =>
        item.id === editingId ? { ...item, ...draft } : item,
      ),
    }),
    `Update pension "${draft.name}"`,
  );
}

function applyWindfallUpdate(
  mode: "add" | "edit",
  editingId: string | null,
  draft: Omit<FireWindfallIncomeItem, "id">,
  onUpdateWorksheet: FireIncomeWorksheetViewProps["onUpdateWorksheet"],
) {
  if (mode === "add") {
    const created: FireWindfallIncomeItem = {
      id: generateId("windfall"),
      ...draft,
    };
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        windfallItems: [...(prev.windfallItems ?? []), created],
      }),
      `Add windfall "${draft.name}"`,
    );
    return;
  }
  if (!editingId) return;
  onUpdateWorksheet(
    (prev) => ({
      ...prev,
      windfallItems: (prev.windfallItems ?? []).map((item) =>
        item.id === editingId ? { ...item, ...draft } : item,
      ),
    }),
    `Update windfall "${draft.name}"`,
  );
}

export function FireIncomeWorksheetView({
  fireDoc,
  subTab,
  onSelectSubTab,
  onUpdateWorksheet,
  onGoToPeopleAccounts,
}: FireIncomeWorksheetViewProps) {
  const { currency, assumptions } = fireDoc;
  const currentYear = new Date().getFullYear();

  const worksheet: FireIncomeWorksheet = useMemo(
    () =>
      fireDoc.incomeWorksheet ??
      createEmptyIncomeWorksheet(
        assumptions.currentAge,
        assumptions.preRetirementReturnPct,
      ),
    [
      assumptions.currentAge,
      assumptions.preRetirementReturnPct,
      fireDoc.incomeWorksheet,
    ],
  );

  const summary = useMemo(
    () => summarizeIncomeWorksheet(worksheet, currentYear),
    [currentYear, worksheet],
  );
  const adults = useMemo(
    () => getAdultPeople(worksheet.people),
    [worksheet.people],
  );
  const alignedPensions = useMemo(
    () => ensureAdultPensions(worksheet),
    [worksheet],
  );
  const meta = deriveIncomeMeta(summary, currentYear, assumptions);
  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const getRefBirthYear = (personId?: string | null): number => {
    const matched = personId
      ? worksheet.people.find((p) => p.id === personId)
      : null;
    return matched ? Math.round(matched.birthYear) : meta.primaryBirthYear;
  };
  const formatAgeTagForYear = (
    personId: string | null | undefined,
    year: number,
  ) =>
    formatAgeTag(
      worksheet.people,
      meta.primaryBirthYear,
      meta.spouseBirthYear,
      personId,
      year,
    );

  const [empModalMode, setEmpModalMode] = useState<"add" | "edit" | null>(null);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [empDraft, setEmpDraft] = useState(() =>
    getDefaultNewEmploymentDraft(worksheet, "", assumptions),
  );

  const [editingGovPension, setEditingGovPension] = useState<{
    person: FirePerson;
    type: "cpp" | "oas";
  } | null>(null);
  const [govDraft, setGovDraft] = useState({
    amount: "",
    startAge: "65",
    notes: "",
  });

  const [customPensionModalMode, setCustomPensionModalMode] = useState<
    "add" | "edit" | null
  >(null);
  const [editingCustomPensionId, setEditingCustomPensionId] = useState<
    string | null
  >(null);
  const [customDraft, setCustomDraft] = useState({
    personId: "",
    name: "",
    amount: "",
    startAge: "65",
    endAge: "",
    inflationIndexed: true,
    notes: "",
  });

  const [windfallModalMode, setWindfallModalMode] = useState<
    "add" | "edit" | null
  >(null);
  const [editingWindfallId, setEditingWindfallId] = useState<string | null>(
    null,
  );
  const [wfDraft, setWfDraft] = useState({
    name: "",
    personId: "",
    year: currentYear + 1,
    amount: "",
    inflationIndexed: true,
    notes: "",
  });

  const [cppCalcPersonId, setCppCalcPersonId] = useState<string | null>(null);
  const [overviewDrilldown, setOverviewDrilldown] = useState<{
    year: number;
    category: IncomeDrilldownCategory;
  } | null>(null);

  const overviewTimeline = useMemo(
    () =>
      buildAnnualIncomeTimeline(worksheet, currentYear, meta.fullHorizonYears, {
        currentAge: meta.effectiveCurrentAge,
        retirementAge: meta.effectiveRetirementAge,
        inflationRatePct: assumptions.inflationRatePct,
      }),
    [
      assumptions.inflationRatePct,
      currentYear,
      meta.effectiveCurrentAge,
      meta.effectiveRetirementAge,
      meta.fullHorizonYears,
      worksheet,
    ],
  );

  const customPensions = worksheet.customPensions ?? [];
  const windfallItems = worksheet.windfallItems ?? [];
  const sortedWindfallItems = useMemo(
    () =>
      [...windfallItems].sort(
        (a, b) =>
          a.year - b.year ||
          b.amount - a.amount ||
          a.name.localeCompare(b.name),
      ),
    [windfallItems],
  );
  const activeDrilldownPoint = overviewDrilldown
    ? (overviewTimeline.find((pt) => pt.year === overviewDrilldown.year) ??
      null)
    : null;
  const editingEmp = editingEmpId
    ? (worksheet.employmentItems.find((item) => item.id === editingEmpId) ??
      null)
    : null;
  const editingCustomPension = editingCustomPensionId
    ? (customPensions.find((item) => item.id === editingCustomPensionId) ??
      null)
    : null;
  const editingWindfall = editingWindfallId
    ? (windfallItems.find((item) => item.id === editingWindfallId) ?? null)
    : null;

  const anyModalOpen = Boolean(
    empModalMode ||
      editingGovPension ||
      customPensionModalMode ||
      windfallModalMode,
  );

  useEffect(() => {
    if (!anyModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setEmpModalMode(null);
      setEditingEmpId(null);
      setEditingGovPension(null);
      setCustomPensionModalMode(null);
      setEditingCustomPensionId(null);
      setWindfallModalMode(null);
      setEditingWindfallId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [anyModalOpen]);

  const openAddEmploymentModal = () => {
    setEditingEmpId(null);
    setEmpDraft(
      getDefaultNewEmploymentDraft(
        worksheet,
        summary.primaryPerson?.id ?? "",
        assumptions,
      ),
    );
    setEmpModalMode("add");
  };

  const openEditEmploymentModal = (item: FireEmploymentIncomeItem) => {
    setEditingEmpId(item.id);
    setEmpDraft({
      label: item.label,
      personId: item.personId ?? "",
      amount: String(item.annualAmount),
      growth: String(item.annualGrowthPct),
      inflationIndexed: item.inflationIndexed !== false,
      startYear: item.startYear ?? null,
      endYear: item.endYear ?? null,
      continueInRetirement: item.continueInRetirement === true,
      notes: item.notes ?? "",
    });
    setEmpModalMode("edit");
  };

  const closeEmpModal = () => {
    setEmpModalMode(null);
    setEditingEmpId(null);
  };

  const handleSaveEmploymentModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseEmploymentDraft(empDraft);
    if (!parsed || !empModalMode) return;
    applyEmploymentUpdate(
      empModalMode,
      editingEmpId,
      parsed,
      onUpdateWorksheet,
    );
    closeEmpModal();
  };

  const handleDeleteEmployment = (id: string) => {
    const target = worksheet.employmentItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        employmentItems: prev.employmentItems.filter((item) => item.id !== id),
      }),
      `Remove employment income "${target?.label ?? ""}"`,
    );
  };

  const handleUpdatePension = (
    personId: string,
    patch: Partial<FirePensionPlan>,
  ) => {
    onUpdateWorksheet((prev) => {
      const currentPensions = ensureAdultPensions(prev);
      return {
        ...prev,
        pensions: currentPensions.map((plan) =>
          plan.personId === personId ? { ...plan, ...patch } : plan,
        ),
      };
    }, "Update pension plan");
  };

  const openEditGovPensionModal = (
    person: FirePerson,
    plan: FirePensionPlan,
    type: "cpp" | "oas",
  ) => {
    setEditingGovPension({ person, type });
    setGovDraft(
      type === "cpp"
        ? {
            amount: String(plan.cppAnnualAmount),
            startAge: String(plan.cppStartAge),
            notes: plan.cppNotes ?? "",
          }
        : {
            amount: String(plan.oasAnnualAmount),
            startAge: String(plan.oasStartAge),
            notes: plan.oasNotes ?? "",
          },
    );
  };

  const handleSaveGovPensionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGovPension) return;
    handleUpdatePension(
      editingGovPension.person.id,
      buildGovPensionPatch(
        editingGovPension.type,
        govDraft.amount,
        govDraft.startAge,
        govDraft.notes,
      ),
    );
    setEditingGovPension(null);
  };

  const openAddCustomPensionModal = (personId?: string) => {
    setEditingCustomPensionId(null);
    setCustomDraft({
      personId: personId || adults[0]?.id || summary.primaryPerson?.id || "",
      name: "",
      amount: "",
      startAge: "65",
      endAge: "",
      inflationIndexed: true,
      notes: "",
    });
    setCustomPensionModalMode("add");
  };

  const openEditCustomPensionModal = (item: FireCustomPensionItem) => {
    setEditingCustomPensionId(item.id);
    setCustomDraft({
      personId: item.personId,
      name: item.name,
      amount: String(item.annualAmount),
      startAge: String(item.startAge),
      endAge: item.endAge != null ? String(item.endAge) : "",
      inflationIndexed: item.inflationIndexed,
      notes: item.notes ?? "",
    });
    setCustomPensionModalMode("edit");
  };

  const closeCustomPensionModal = () => {
    setCustomPensionModalMode(null);
    setEditingCustomPensionId(null);
  };

  const handleSaveCustomPensionModal = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackPersonId = adults[0]?.id || summary.primaryPerson?.id || "";
    const parsed = parseCustomPensionDraft({
      ...customDraft,
      fallbackPersonId,
    });
    if (!parsed || !customPensionModalMode) return;
    applyCustomPensionUpdate(
      customPensionModalMode,
      editingCustomPensionId,
      parsed,
      onUpdateWorksheet,
    );
    closeCustomPensionModal();
  };

  const handleDeleteCustomPension = (id: string) => {
    const target = customPensions.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        customPensions: (prev.customPensions ?? []).filter(
          (item) => item.id !== id,
        ),
      }),
      `Remove pension "${target?.name ?? ""}"`,
    );
  };

  const openAddWindfallModal = () => {
    setEditingWindfallId(null);
    setWfDraft({
      name: "",
      personId: "",
      year: currentYear + 1,
      amount: "",
      inflationIndexed: true,
      notes: "",
    });
    setWindfallModalMode("add");
  };

  const openEditWindfallModal = (item: FireWindfallIncomeItem) => {
    setEditingWindfallId(item.id);
    setWfDraft({
      name: item.name,
      personId: item.personId ?? "",
      year: Math.round(item.year),
      amount: String(item.amount),
      inflationIndexed: item.inflationIndexed,
      notes: item.notes ?? "",
    });
    setWindfallModalMode("edit");
  };

  const closeWindfallModal = () => {
    setWindfallModalMode(null);
    setEditingWindfallId(null);
  };

  const handleSaveWindfallModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseWindfallDraft(wfDraft, currentYear);
    if (!parsed || !windfallModalMode) return;
    applyWindfallUpdate(
      windfallModalMode,
      editingWindfallId,
      parsed,
      onUpdateWorksheet,
    );
    closeWindfallModal();
  };

  const handleDeleteWindfall = (id: string) => {
    const target = windfallItems.find((item) => item.id === id);
    onUpdateWorksheet(
      (prev) => ({
        ...prev,
        windfallItems: (prev.windfallItems ?? []).filter(
          (item) => item.id !== id,
        ),
      }),
      `Remove windfall "${target?.name ?? ""}"`,
    );
  };

  const incomeTabs = useMemo(() => buildIncomeTabs(worksheet), [worksheet]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Income Worksheet
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Model{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("employment")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            employment income
          </button>
          , government and workplace{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("pensions")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            pensions
          </button>
          , and one-time{" "}
          <button
            type="button"
            onClick={() => onSelectSubTab("windfalls")}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            windfalls
          </button>
          .
        </p>
      </div>

      <SubpageTabs
        ariaLabel="Income Worksheet sections"
        tabs={incomeTabs}
        activeId={subTab}
        onSelect={onSelectSubTab}
      />

      {subTab === "overview" && (
        <FireIncomeOverviewTab
          worksheet={worksheet}
          summary={summary}
          overviewTimeline={overviewTimeline}
          effectiveCurrentAge={meta.effectiveCurrentAge}
          effectiveRetirementAge={meta.effectiveRetirementAge}
          inflationRatePct={assumptions.inflationRatePct}
          fullHorizonYears={meta.fullHorizonYears}
          currency={currency}
          primaryBirthYear={meta.primaryBirthYear}
          spouseBirthYear={meta.spouseBirthYear}
          ageTooltip={meta.ageTooltip}
          fmt={fmt}
          onSelectDrilldown={(year, category) =>
            setOverviewDrilldown({ year, category })
          }
        />
      )}

      {subTab === "employment" && (
        <FireIncomeEmploymentTab
          worksheet={worksheet}
          summary={summary}
          currentYear={currentYear}
          effectiveRetirementAge={meta.effectiveRetirementAge}
          getRefBirthYear={getRefBirthYear}
          formatAgeTagForYear={formatAgeTagForYear}
          fmt={fmt}
          onAdd={openAddEmploymentModal}
          onEdit={openEditEmploymentModal}
          onDelete={handleDeleteEmployment}
        />
      )}

      {subTab === "pensions" && (
        <FireIncomePensionsTab
          worksheet={worksheet}
          summary={summary}
          adults={adults}
          alignedPensions={alignedPensions}
          customPensions={customPensions}
          currentYear={currentYear}
          fmt={fmt}
          onGoToPeopleAccounts={onGoToPeopleAccounts}
          onOpenCppCalc={setCppCalcPersonId}
          onEditGovPension={openEditGovPensionModal}
          onAddCustomPension={openAddCustomPensionModal}
          onEditCustomPension={openEditCustomPensionModal}
          onDeleteCustomPension={handleDeleteCustomPension}
        />
      )}

      {subTab === "windfalls" && (
        <FireIncomeWindfallsTab
          people={worksheet.people}
          sortedWindfallItems={sortedWindfallItems}
          summary={summary}
          currentYear={currentYear}
          formatAgeTagForYear={formatAgeTagForYear}
          fmt={fmt}
          onAdd={openAddWindfallModal}
          onEdit={openEditWindfallModal}
          onDelete={handleDeleteWindfall}
        />
      )}

      {empModalMode && (
        <EmploymentStreamModal
          mode={empModalMode}
          editingEmp={editingEmp}
          currency={currency}
          currentYear={currentYear}
          effectiveRetirementAge={meta.effectiveRetirementAge}
          adults={adults}
          draftLabel={empDraft.label}
          draftPersonId={empDraft.personId}
          draftAmount={empDraft.amount}
          draftGrowth={empDraft.growth}
          draftInflationIndexed={empDraft.inflationIndexed}
          draftStartYear={empDraft.startYear}
          draftEndYear={empDraft.endYear}
          draftContinueInRetirement={empDraft.continueInRetirement}
          draftNotes={empDraft.notes}
          onChangeLabel={(label) => setEmpDraft((p) => ({ ...p, label }))}
          onChangePersonId={(personId) =>
            setEmpDraft((p) => ({ ...p, personId }))
          }
          onChangeAmount={(amount) => setEmpDraft((p) => ({ ...p, amount }))}
          onChangeGrowth={(growth) => setEmpDraft((p) => ({ ...p, growth }))}
          onChangeInflationIndexed={(inflationIndexed) =>
            setEmpDraft((p) => ({ ...p, inflationIndexed }))
          }
          onChangeStartYear={(startYear) =>
            setEmpDraft((p) => ({ ...p, startYear }))
          }
          onChangeEndYear={(endYear) => setEmpDraft((p) => ({ ...p, endYear }))}
          onChangeContinueInRetirement={(continueInRetirement) =>
            setEmpDraft((p) => ({ ...p, continueInRetirement }))
          }
          onChangeNotes={(notes) => setEmpDraft((p) => ({ ...p, notes }))}
          formatAgeTagForYear={formatAgeTagForYear}
          fmt={fmt}
          onClose={closeEmpModal}
          onSubmit={handleSaveEmploymentModal}
          onDelete={handleDeleteEmployment}
        />
      )}

      {editingGovPension && (
        <GovPensionModal
          editing={editingGovPension}
          people={worksheet.people}
          currency={currency}
          currentYear={currentYear}
          draftAmount={govDraft.amount}
          draftStartAge={govDraft.startAge}
          draftNotes={govDraft.notes}
          onChangeAmount={(amount) => setGovDraft((p) => ({ ...p, amount }))}
          onChangeStartAge={(startAge) =>
            setGovDraft((p) => ({ ...p, startAge }))
          }
          onChangeNotes={(notes) => setGovDraft((p) => ({ ...p, notes }))}
          onClose={() => setEditingGovPension(null)}
          onOpenCppCalc={setCppCalcPersonId}
          onSubmit={handleSaveGovPensionModal}
        />
      )}

      {customPensionModalMode && (
        <CustomPensionModal
          mode={customPensionModalMode}
          editingItem={editingCustomPension}
          adults={adults}
          currency={currency}
          currentYear={currentYear}
          draftPersonId={customDraft.personId}
          draftName={customDraft.name}
          draftAmount={customDraft.amount}
          draftStartAge={customDraft.startAge}
          draftEndAge={customDraft.endAge}
          draftInflationIndexed={customDraft.inflationIndexed}
          draftNotes={customDraft.notes}
          onChangePersonId={(personId) =>
            setCustomDraft((p) => ({ ...p, personId }))
          }
          onChangeName={(name) => setCustomDraft((p) => ({ ...p, name }))}
          onChangeAmount={(amount) => setCustomDraft((p) => ({ ...p, amount }))}
          onChangeStartAge={(startAge) =>
            setCustomDraft((p) => ({ ...p, startAge }))
          }
          onChangeEndAge={(endAge) => setCustomDraft((p) => ({ ...p, endAge }))}
          onChangeInflationIndexed={(inflationIndexed) =>
            setCustomDraft((p) => ({ ...p, inflationIndexed }))
          }
          onChangeNotes={(notes) => setCustomDraft((p) => ({ ...p, notes }))}
          getRefBirthYear={getRefBirthYear}
          fmt={fmt}
          onClose={closeCustomPensionModal}
          onSubmit={handleSaveCustomPensionModal}
          onDelete={handleDeleteCustomPension}
        />
      )}

      {windfallModalMode && (
        <WindfallModal
          mode={windfallModalMode}
          editingItem={editingWindfall}
          adults={adults}
          currency={currency}
          currentYear={currentYear}
          draftName={wfDraft.name}
          draftPersonId={wfDraft.personId}
          draftYear={wfDraft.year}
          draftAmount={wfDraft.amount}
          draftInflationIndexed={wfDraft.inflationIndexed}
          draftNotes={wfDraft.notes}
          onChangeName={(name) => setWfDraft((p) => ({ ...p, name }))}
          onChangePersonId={(personId) =>
            setWfDraft((p) => ({ ...p, personId }))
          }
          onChangeYear={(year) => setWfDraft((p) => ({ ...p, year }))}
          onChangeAmount={(amount) => setWfDraft((p) => ({ ...p, amount }))}
          onChangeInflationIndexed={(inflationIndexed) =>
            setWfDraft((p) => ({ ...p, inflationIndexed }))
          }
          onChangeNotes={(notes) => setWfDraft((p) => ({ ...p, notes }))}
          formatAgeTagForYear={formatAgeTagForYear}
          fmt={fmt}
          onClose={closeWindfallModal}
          onSubmit={handleSaveWindfallModal}
          onDelete={handleDeleteWindfall}
        />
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

      {overviewDrilldown && activeDrilldownPoint && (
        <FireIncomeDrilldownPanel
          drilldown={overviewDrilldown}
          point={activeDrilldownPoint}
          timeline={overviewTimeline}
          worksheet={worksheet}
          customPensions={customPensions}
          windfallItems={windfallItems}
          ageTooltip={meta.ageTooltip}
          ageLabel={formatHouseholdAgeLabel(
            meta.primaryBirthYear,
            meta.spouseBirthYear,
            activeDrilldownPoint.year,
          )}
          fmt={fmt}
          onClose={() => setOverviewDrilldown(null)}
          onSelectCategory={(category) =>
            setOverviewDrilldown((prev) =>
              prev ? { ...prev, category } : null,
            )
          }
          onSelectYear={(year) =>
            setOverviewDrilldown((prev) => (prev ? { ...prev, year } : null))
          }
          onManageTab={onSelectSubTab}
          onEditEmployment={openEditEmploymentModal}
          onEditGovPension={openEditGovPensionModal}
          onEditCustomPension={openEditCustomPensionModal}
          onEditWindfall={openEditWindfallModal}
        />
      )}
    </div>
  );
}
