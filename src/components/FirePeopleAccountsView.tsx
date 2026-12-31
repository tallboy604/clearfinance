import { Pencil, Plus, Trash2, UserPlus, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useState } from "react";
import type {
  FireDocument,
  FireIncomeWorksheet,
  FirePensionPlan,
  FirePerson,
} from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  createEmptyIncomeWorksheet,
  DEFAULT_FIRE_ASSUMPTIONS,
  FIRE_PERSON_COLOR_PALETTE,
  getDefaultPersonColor,
  getPersonColor,
} from "../utils/fireDefaults";
import {
  calculateAgeFromBirthYear,
  ensureAdultPensions,
  getAdultPeople,
  summarizeIncomeWorksheet,
} from "../utils/fireIncomeWorksheet";
import type { FireIncomeSubTab } from "../utils/urlRouting";
import { PersonBadge } from "./PersonBadge";
import { TodoBadge } from "./TodoMarker";
import { YearInput } from "./YearInput";

function getPersonRoleLabel(role: FirePerson["role"]): string {
  if (role === "primary") return "Primary Planner";
  if (role === "spouse") return "Spouse / Partner";
  return "Child";
}

function countAssetsForPerson(
  personId: string,
  assets: FireDocument["portfolio"]["assets"],
  accountById: Map<string, FireDocument["accounts"][number]>,
): number {
  let count = 0;
  for (const a of assets) {
    const linked = a.accountId ? accountById.get(a.accountId) : undefined;
    const ownerId = linked ? (linked.ownerId ?? null) : (a.ownerId ?? null);
    if (ownerId === personId) {
      count += 1;
      continue;
    }
    const jointIds =
      ownerId === null
        ? linked
          ? linked.jointOwnerIds
          : a.jointOwnerIds
        : undefined;
    if (jointIds?.includes(personId)) count += 1;
  }
  return count;
}

function countStreamsForPerson(
  person: FirePerson,
  worksheet: FireIncomeWorksheet,
  alignedPensions: FirePensionPlan[],
): number {
  const empCount = worksheet.employmentItems.filter(
    (item) => item.personId === person.id && item.annualAmount > 0,
  ).length;
  const customCount = (worksheet.customPensions ?? []).filter(
    (cp) => cp.personId === person.id && cp.annualAmount > 0,
  ).length;
  const windfallCount = (worksheet.windfallItems ?? []).filter(
    (wf) => wf.personId === person.id && wf.amount > 0,
  ).length;
  let pensionCount = 0;
  if (person.role === "primary" || person.role === "spouse") {
    const plan = alignedPensions.find((p) => p.personId === person.id);
    if (plan && plan.cppAnnualAmount > 0) pensionCount += 1;
    if (plan && plan.oasAnnualAmount > 0) pensionCount += 1;
  }
  return empCount + customCount + windfallCount + pensionCount;
}

interface HouseholdMemberRowProps {
  person: FirePerson;
  people: FirePerson[];
  displayName: string;
  roleLabel: string;
  age: number;
  currentYear: number;
  assetCount: number;
  incomeStreamCount: number;
  needsCustomization: boolean;
  canDelete: boolean;
  onEdit: (person: FirePerson) => void;
  onRemove: (personId: string) => void;
}

function HouseholdMemberRow({
  person,
  people,
  displayName,
  roleLabel,
  age,
  currentYear,
  assetCount,
  incomeStreamCount,
  needsCustomization,
  canDelete,
  onEdit,
  onRemove,
}: HouseholdMemberRowProps) {
  return (
    <div className="relative px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={() => onEdit(person)}
        aria-label={`Edit ${displayName}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <PersonBadge
            person={person}
            people={people}
            iconClassName="w-3.5 h-3.5 shrink-0"
            className="font-semibold text-xs sm:text-sm px-2 py-0.5 rounded-md"
          >
            {displayName}
          </PersonBadge>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            {roleLabel}
          </span>
          {needsCustomization && (
            <TodoBadge title="Click to update your name and birth year" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>Born {person.birthYear}</span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-700 dark:text-slate-300 font-medium">
            Age {age} in {currentYear}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {assetCount} portfolio asset
            {assetCount === 1 ? "" : "s"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {incomeStreamCount} income stream
            {incomeStreamCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(person);
          }}
          aria-label={`Edit ${displayName}`}
          title={`Edit ${displayName}`}
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-disabled={!canDelete}
          onClick={(e) => {
            e.stopPropagation();
            if (canDelete) onRemove(person.id);
          }}
          aria-label={
            canDelete
              ? `Remove ${displayName}`
              : "Primary planner cannot be deleted"
          }
          title={
            canDelete
              ? `Remove ${displayName}`
              : "Primary planner cannot be deleted"
          }
          className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg transition-colors ${
            canDelete
              ? "text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              : "text-slate-300 dark:text-slate-700 cursor-not-allowed"
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

interface FirePeopleAccountsViewProps {
  fireDoc: FireDocument;
  onUpdateIncomeWorksheet: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string,
  ) => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToPortfolio?: (subTab?: "overview" | "assets" | "valuations") => void;
}

export function FirePeopleAccountsView({
  fireDoc,
  onUpdateIncomeWorksheet,
  onGoToIncome,
  onGoToPortfolio,
}: FirePeopleAccountsViewProps) {
  const personNameInputId = useId();
  const personBirthYearInputId = useId();
  const { assumptions, portfolio } = fireDoc;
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
  const children = useMemo(
    () => worksheet.people.filter((p) => p.role === "child"),
    [worksheet.people],
  );
  const accountById = useMemo(
    () => new Map(fireDoc.accounts.map((a) => [a.id, a])),
    [fireDoc.accounts],
  );
  const alignedPensions = useMemo(
    () => ensureAdultPensions(worksheet),
    [worksheet],
  );

  // People Add / Edit Modal State
  const [personModalMode, setPersonModalMode] = useState<"add" | "edit" | null>(
    null,
  );
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personRoleDraft, setPersonRoleDraft] = useState<"spouse" | "child">(
    "child",
  );
  const [personNameDraft, setPersonNameDraft] = useState("");
  const [personBirthYearDraft, setPersonBirthYearDraft] = useState<
    number | null
  >(currentYear - 35);
  const [personColorDraft, setPersonColorDraft] = useState<string>("#2563EB");

  const editingPerson = useMemo(
    () =>
      editingPersonId
        ? (worksheet.people.find((p) => p.id === editingPersonId) ?? null)
        : null,
    [editingPersonId, worksheet.people],
  );

  // Escape key dismissal for open modal
  useEffect(() => {
    if (!personModalMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPersonModalMode(null);
        setEditingPersonId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [personModalMode]);

  // People modal helpers
  const openAddPersonModal = (preferredRole?: "spouse" | "child") => {
    const canAddSpouse = !summary.spousePerson;
    const role: "spouse" | "child" =
      preferredRole === "spouse" && canAddSpouse
        ? "spouse"
        : preferredRole === "child"
          ? "child"
          : canAddSpouse
            ? "spouse"
            : "child";
    const defaultBirth =
      role === "spouse"
        ? (summary.primaryPerson?.birthYear ?? currentYear - 35)
        : currentYear - 5;
    setEditingPersonId(null);
    setPersonRoleDraft(role);
    setPersonNameDraft(
      role === "spouse" ? "Spouse / Partner" : `Child ${children.length + 1}`,
    );
    setPersonBirthYearDraft(defaultBirth);
    setPersonColorDraft(getDefaultPersonColor(role, children.length));
    setPersonModalMode("add");
  };

  const openEditPersonModal = (person: FirePerson) => {
    setEditingPersonId(person.id);
    setPersonRoleDraft(person.role === "spouse" ? "spouse" : "child");
    setPersonNameDraft(person.name);
    setPersonBirthYearDraft(person.birthYear);
    setPersonColorDraft(getPersonColor(person, worksheet.people));
    setPersonModalMode("edit");
  };

  const closePersonModal = () => {
    setPersonModalMode(null);
    setEditingPersonId(null);
  };

  const handleSavePersonModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = personNameDraft.trim();
    if (!trimmedName) return;
    const safeBirthYear =
      personBirthYearDraft !== null && Number.isFinite(personBirthYearDraft)
        ? Math.min(
            currentYear + 5,
            Math.max(1900, Math.round(personBirthYearDraft)),
          )
        : currentYear - 35;

    if (personModalMode === "add") {
      const role =
        personRoleDraft === "spouse" && !summary.spousePerson
          ? "spouse"
          : "child";
      const newId = generateId(
        role === "spouse" ? "person_spouse" : "person_child",
      );
      onUpdateIncomeWorksheet(
        (prev) => {
          const nextPeople: FirePerson[] = [
            ...prev.people,
            {
              id: newId,
              name: trimmedName,
              role,
              birthYear: safeBirthYear,
              color: personColorDraft,
            },
          ];
          const nextPensions: FirePensionPlan[] =
            role === "spouse"
              ? ensureAdultPensions({ ...prev, people: nextPeople })
              : prev.pensions;
          return {
            ...prev,
            people: nextPeople,
            pensions: nextPensions,
          };
        },
        role === "spouse" ? "Add spouse / partner" : "Add child to household",
      );
    } else if (personModalMode === "edit" && editingPersonId) {
      onUpdateIncomeWorksheet(
        (prev) => ({
          ...prev,
          people: prev.people.map((p) =>
            p.id === editingPersonId
              ? {
                  ...p,
                  name: trimmedName,
                  birthYear: safeBirthYear,
                  color: personColorDraft,
                }
              : p,
          ),
        }),
        `Update ${trimmedName}`,
      );
    }

    closePersonModal();
  };

  const handleRemovePerson = (personId: string) => {
    onUpdateIncomeWorksheet((prev) => {
      const nextPeople = prev.people.filter((p) => p.id !== personId);
      const nextPensions = prev.pensions.filter(
        (pen) => pen.personId !== personId,
      );
      const nextCustomPensions = (prev.customPensions ?? []).filter(
        (cp) => cp.personId !== personId,
      );
      const nextEmployment = prev.employmentItems.map((item) =>
        item.personId === personId ? { ...item, personId: null } : item,
      );
      return {
        ...prev,
        people: nextPeople,
        pensions: nextPensions,
        customPensions: nextCustomPensions,
        employmentItems: nextEmployment,
      };
    }, "Remove household member");
  };

  const draftCalculatedAge =
    personBirthYearDraft !== null && Number.isFinite(personBirthYearDraft)
      ? calculateAgeFromBirthYear(personBirthYearDraft, currentYear)
      : null;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
            People
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage household members used for{" "}
            {onGoToIncome ? (
              <button
                type="button"
                onClick={() => onGoToIncome("pensions")}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                pensions
              </button>
            ) : (
              "pensions"
            )}
            ,{" "}
            {onGoToPortfolio ? (
              <button
                type="button"
                onClick={() => onGoToPortfolio("assets")}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                ownership
              </button>
            ) : (
              "ownership"
            )}
            , and timelines.
          </p>
        </div>

        <fieldset
          aria-label="People actions"
          className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 m-0 shrink-0"
        >
          <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            Actions
          </span>
          <span
            aria-hidden="true"
            className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
          />
          {!summary.spousePerson && (
            <button
              type="button"
              onClick={() => openAddPersonModal("spouse")}
              className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              Add Spouse
            </button>
          )}
          <button
            type="button"
            onClick={() => openAddPersonModal("child")}
            className="min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Add Child
          </button>
        </fieldset>
      </div>

      {/* PEOPLE */}
      <div className="space-y-3">
        {/* Adults Card */}
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Adults
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {adults.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {adults.map((person) => {
              const isPrimary = person.role === "primary";
              const displayName =
                person.name.trim() || getPersonRoleLabel(person.role);
              const needsCustomization =
                isPrimary &&
                worksheet.people.length === 1 &&
                person.name.trim() === "Primary Planner" &&
                person.birthYear ===
                  currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge;

              return (
                <HouseholdMemberRow
                  key={person.id}
                  person={person}
                  people={worksheet.people}
                  displayName={displayName}
                  roleLabel={getPersonRoleLabel(person.role)}
                  age={calculateAgeFromBirthYear(person.birthYear, currentYear)}
                  currentYear={currentYear}
                  assetCount={countAssetsForPerson(
                    person.id,
                    portfolio.assets,
                    accountById,
                  )}
                  incomeStreamCount={countStreamsForPerson(
                    person,
                    worksheet,
                    alignedPensions,
                  )}
                  needsCustomization={needsCustomization}
                  canDelete={!isPrimary}
                  onEdit={openEditPersonModal}
                  onRemove={handleRemovePerson}
                />
              );
            })}
          </div>
        </section>

        {/* Children Card */}
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Children
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {children.length}
            </span>
          </div>

          {children.length === 0 ? (
            <div className="py-7 px-4 text-center space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No children added yet. Adding children is optional for tracking
                RESP assets and timelines.
              </p>
              <button
                type="button"
                onClick={() => openAddPersonModal("child")}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Child
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {children.map((child, idx) => (
                <HouseholdMemberRow
                  key={child.id}
                  person={child}
                  people={worksheet.people}
                  displayName={child.name.trim() || `Child ${idx + 1}`}
                  roleLabel="Child"
                  age={calculateAgeFromBirthYear(child.birthYear, currentYear)}
                  currentYear={currentYear}
                  assetCount={countAssetsForPerson(
                    child.id,
                    portfolio.assets,
                    accountById,
                  )}
                  incomeStreamCount={countStreamsForPerson(
                    child,
                    worksheet,
                    alignedPensions,
                  )}
                  needsCustomization={false}
                  canDelete={true}
                  onEdit={openEditPersonModal}
                  onRemove={handleRemovePerson}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ADD / EDIT PERSON MODAL */}
      {personModalMode && (
        <PersonEditorModal
          personModalMode={personModalMode}
          editingPerson={editingPerson}
          editingPersonId={editingPersonId}
          personRoleDraft={personRoleDraft}
          personNameDraft={personNameDraft}
          personBirthYearDraft={personBirthYearDraft}
          personColorDraft={personColorDraft}
          draftCalculatedAge={draftCalculatedAge}
          currentYear={currentYear}
          hasSpouse={Boolean(summary.spousePerson)}
          primaryBirthYear={summary.primaryPerson?.birthYear}
          childrenCount={children.length}
          personNameInputId={personNameInputId}
          personBirthYearInputId={personBirthYearInputId}
          onClose={closePersonModal}
          onSubmit={handleSavePersonModal}
          onChangeRole={setPersonRoleDraft}
          onChangeName={setPersonNameDraft}
          onChangeBirthYear={setPersonBirthYearDraft}
          onChangeColor={setPersonColorDraft}
          onRemovePerson={handleRemovePerson}
        />
      )}
    </div>
  );
}

function PersonEditorModal({
  personModalMode,
  editingPerson,
  editingPersonId,
  personRoleDraft,
  personNameDraft,
  personBirthYearDraft,
  personColorDraft,
  draftCalculatedAge,
  currentYear,
  hasSpouse,
  primaryBirthYear,
  childrenCount,
  personNameInputId,
  personBirthYearInputId,
  onClose,
  onSubmit,
  onChangeRole,
  onChangeName,
  onChangeBirthYear,
  onChangeColor,
  onRemovePerson,
}: {
  personModalMode: "add" | "edit";
  editingPerson: FirePerson | null;
  editingPersonId: string | null;
  personRoleDraft: "spouse" | "child";
  personNameDraft: string;
  personBirthYearDraft: number | null;
  personColorDraft: string;
  draftCalculatedAge: number | null;
  currentYear: number;
  hasSpouse: boolean;
  primaryBirthYear: number | undefined;
  childrenCount: number;
  personNameInputId: string;
  personBirthYearInputId: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onChangeRole: (role: "spouse" | "child") => void;
  onChangeName: (name: string) => void;
  onChangeBirthYear: (year: number | null) => void;
  onChangeColor: (color: string) => void;
  onRemovePerson: (id: string) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-modal-title"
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
              id="person-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {personModalMode === "add"
                ? "Add Household Member"
                : "Edit Household Member"}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {personModalMode === "edit" && editingPerson
                ? getPersonRoleLabel(editingPerson.role)
                : getPersonRoleLabel(personRoleDraft)}
              {draftCalculatedAge !== null
                ? ` · Age ${draftCalculatedAge} in ${currentYear}`
                : ""}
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
            {personModalMode === "add" && !hasSpouse && (
              <fieldset className="border-0 p-0 m-0">
                <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 p-0">
                  Role
                </legend>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRole("spouse");
                      if (
                        !personNameDraft.trim() ||
                        personNameDraft.startsWith("Child ")
                      ) {
                        onChangeName("Spouse / Partner");
                      }
                      onChangeBirthYear(primaryBirthYear ?? currentYear - 35);
                      onChangeColor(getDefaultPersonColor("spouse"));
                    }}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      personRoleDraft === "spouse"
                        ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    Spouse / Partner
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRole("child");
                      if (
                        !personNameDraft.trim() ||
                        personNameDraft === "Spouse / Partner"
                      ) {
                        onChangeName(`Child ${childrenCount + 1}`);
                      }
                      onChangeBirthYear(currentYear - 5);
                      onChangeColor(
                        getDefaultPersonColor("child", childrenCount),
                      );
                    }}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      personRoleDraft === "child"
                        ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    Child
                  </button>
                </div>
              </fieldset>
            )}

            <div>
              <label
                htmlFor={personNameInputId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Name
              </label>
              <input
                id={personNameInputId}
                type="text"
                required
                autoFocus
                value={personNameDraft}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="Enter name"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={personBirthYearInputId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Birth Year
                </label>
                <YearInput
                  id={personBirthYearInputId}
                  ariaLabel="Birth year"
                  min={1900}
                  max={currentYear + 5}
                  value={personBirthYearDraft}
                  placeholder="YYYY"
                  onChange={onChangeBirthYear}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Calculated Age ({currentYear})
                </span>
                <div className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100">
                  <span className="font-semibold">
                    {draftCalculatedAge !== null
                      ? `${draftCalculatedAge} yrs`
                      : "—"}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="person-custom-color"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Icon Colour
                </label>
                <PersonBadge
                  person={{
                    id: editingPersonId ?? "preview",
                    name: personNameDraft || "Preview",
                    role:
                      personModalMode === "edit" && editingPerson
                        ? editingPerson.role
                        : personRoleDraft,
                    birthYear: personBirthYearDraft ?? currentYear - 35,
                    color: personColorDraft,
                  }}
                  iconClassName="w-3.5 h-3.5 shrink-0"
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                >
                  <span className="truncate max-w-[140px]">
                    {personNameDraft.trim() || "Preview"}
                  </span>
                </PersonBadge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {FIRE_PERSON_COLOR_PALETTE.map((swatch) => {
                  const isSelected =
                    personColorDraft.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onChangeColor(swatch.hex)}
                      title={swatch.label}
                      aria-label={`Select ${swatch.label} colour`}
                      aria-pressed={isSelected}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        isSelected
                          ? "border-slate-900 dark:border-white scale-110 ring-2 ring-blue-500/30"
                          : "border-white dark:border-slate-800 hover:scale-105"
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
                <label
                  htmlFor="person-custom-color"
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <input
                    id="person-custom-color"
                    type="color"
                    value={personColorDraft}
                    onChange={(e) =>
                      onChangeColor(e.target.value.toUpperCase())
                    }
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                  <span>Custom</span>
                </label>
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {personModalMode === "edit" &&
                editingPerson &&
                editingPerson.role !== "primary" && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = editingPerson.id;
                      onClose();
                      onRemovePerson(targetId);
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Remove</span>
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
                disabled={!personNameDraft.trim()}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {personModalMode === "add" ? "Add Member" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
