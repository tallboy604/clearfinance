import { Check, Eye, EyeOff, Trash2, X } from "lucide-react";
import type React from "react";
import type {
  FireAccount,
  FireAccountCategory,
  FireAccountTaxType,
  FirePerson,
} from "../types/fire";
import {
  FIRE_ACCOUNT_CATEGORY_OPTIONS,
  FIRE_ACCOUNT_TAX_OPTIONS,
} from "../utils/fireDefaults";
import { PersonIcon } from "./PersonBadge";

function getPersonRoleLabel(person: FirePerson): string {
  if (person.name.trim()) return person.name.trim();
  if (person.role === "primary") return "Primary Planner";
  if (person.role === "spouse") return "Spouse / Partner";
  return "Child";
}

export function InstitutionModal({
  mode,
  instNameId,
  nameDraft,
  activeFromDraft,
  activeToDraft,
  dateRangeInvalid,
  editingOriginal,
  usage,
  onChangeName,
  onChangeActiveFrom,
  onChangeActiveTo,
  onClose,
  onSave,
  onDelete,
}: {
  mode: "add" | "edit";
  instNameId: string;
  nameDraft: string;
  activeFromDraft: string;
  activeToDraft: string;
  dateRangeInvalid: boolean;
  editingOriginal: string | null;
  usage: { accountCount: number; assetCount: number };
  onChangeName: (v: string) => void;
  onChangeActiveFrom: (v: string) => void;
  onChangeActiveTo: (v: string) => void;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
  onDelete: (name: string) => void;
}) {
  const deleteBlocked = usage.accountCount > 0 || usage.assetCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hierarchy-inst-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <h2
            id="hierarchy-inst-modal-title"
            className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
          >
            {mode === "add"
              ? "Add Financial Institution"
              : "Edit Financial Institution"}
          </h2>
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
          onSubmit={onSave}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div>
              <label
                htmlFor={instNameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Institution Name
              </label>
              <input
                id={instNameId}
                type="text"
                required
                autoFocus
                value={nameDraft}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="e.g., Wealthsimple, Questrade, TD Bank"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {mode === "edit" && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Renaming updates all linked accounts and assets underneath it.
                </p>
              )}
            </div>

            <ActiveDateRangeSection
              fromId="inst-active-from"
              toId="inst-active-to"
              fromValue={activeFromDraft}
              toValue={activeToDraft}
              dateRangeInvalid={dateRangeInvalid}
              helperText="Leave blank if always active. Accounts under this FI inherit these dates."
              onChangeFrom={onChangeActiveFrom}
              onChangeTo={onChangeActiveTo}
            />
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {mode === "edit" && editingOriginal && (
                <button
                  type="button"
                  aria-disabled={deleteBlocked}
                  onClick={() => {
                    if (deleteBlocked) return;
                    onClose();
                    onDelete(editingOriginal);
                  }}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    deleteBlocked
                      ? "text-red-600/35 dark:text-red-400/35 cursor-not-allowed"
                      : "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!nameDraft.trim() || dateRangeInvalid}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors cursor-pointer shrink-0"
              >
                {mode === "add" ? "Add Institution" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function ActiveDateRangeSection({
  fromId,
  toId,
  fromValue,
  toValue,
  dateRangeInvalid,
  parentRange,
  helperText,
  onChangeFrom,
  onChangeTo,
}: {
  fromId: string;
  toId: string;
  fromValue: string;
  toValue: string;
  dateRangeInvalid: boolean;
  parentRange?: { name: string; label: string } | null;
  helperText: string;
  onChangeFrom: (v: string) => void;
  onChangeTo: (v: string) => void;
}) {
  return (
    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
          Active Date Range{" "}
          <span className="font-normal text-slate-400">(optional)</span>
        </span>
        {(fromValue || toValue) && (
          <button
            type="button"
            onClick={() => {
              onChangeFrom("");
              onChangeTo("");
            }}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Clear dates
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor={fromId}
            className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            Active From
          </label>
          <input
            id={fromId}
            type="date"
            value={fromValue}
            onChange={(e) => onChangeFrom(e.target.value)}
            className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>
        <div>
          <label
            htmlFor={toId}
            className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            Active To
          </label>
          <input
            id={toId}
            type="date"
            value={toValue}
            min={fromValue || undefined}
            onChange={(e) => onChangeTo(e.target.value)}
            className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>
      </div>
      {dateRangeInvalid ? (
        <p className="text-[11px] text-rose-600 dark:text-rose-400">
          Active To date must be on or after Active From date.
        </p>
      ) : parentRange?.label ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Parent FI ({parentRange.name}) is active{" "}
          <span className="font-mono tabular-nums">{parentRange.label}</span>.
        </p>
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
    </div>
  );
}

function JointOwnersPicker({
  people,
  selectedIds,
  onChange,
}: {
  people: FirePerson[];
  selectedIds: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#141A1F] p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
          Specific People (optional)
        </span>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[10.5px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {people.map((p) => {
          const isSelected = selectedIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() =>
                onChange((prev) =>
                  prev.includes(p.id)
                    ? prev.filter((id) => id !== p.id)
                    : [...prev, p.id],
                )
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                isSelected
                  ? "bg-blue-50 dark:bg-blue-950/45 border-blue-400 dark:border-blue-600 text-slate-900 dark:text-slate-100"
                  : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
              }`}
            >
              <PersonIcon
                person={p}
                people={people}
                className="w-3 h-3 shrink-0"
              />
              <span className="truncate max-w-[140px]">
                {getPersonRoleLabel(p)}
              </span>
              {isSelected && (
                <Check className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-400 dark:text-slate-500">
        Leave unselected for a general joint account, or pick who shares it.
      </p>
    </div>
  );
}

export function AccountModal({
  mode,
  editingAccount,
  ids,
  instChoices,
  people,
  institutionDraft,
  customInstDraft,
  nameDraft,
  numberDraft,
  showNumberDraft,
  ownerIdDraft,
  jointOwnerIdsDraft,
  categoryDraft,
  taxDraft,
  activeFromDraft,
  activeToDraft,
  dateRangeInvalid,
  selectedParentInstRange,
  onChangeInstitution,
  onChangeCustomInst,
  onChangeName,
  onChangeNumber,
  onToggleShowNumber,
  onChangeOwnerId,
  onChangeJointOwnerIds,
  onChangeCategory,
  onChangeTax,
  onChangeActiveFrom,
  onChangeActiveTo,
  onClose,
  onSave,
  onDelete,
}: {
  mode: "add" | "edit";
  editingAccount: FireAccount | null;
  ids: {
    instId: string;
    nameId: string;
    ownerId: string;
    catId: string;
    taxId: string;
  };
  instChoices: string[];
  people: FirePerson[];
  institutionDraft: string;
  customInstDraft: string;
  nameDraft: string;
  numberDraft: string;
  showNumberDraft: boolean;
  ownerIdDraft: string;
  jointOwnerIdsDraft: string[];
  categoryDraft: FireAccountCategory;
  taxDraft: FireAccountTaxType;
  activeFromDraft: string;
  activeToDraft: string;
  dateRangeInvalid: boolean;
  selectedParentInstRange: { name: string; label: string } | null;
  onChangeInstitution: (v: string) => void;
  onChangeCustomInst: (v: string) => void;
  onChangeName: (v: string) => void;
  onChangeNumber: (v: string) => void;
  onToggleShowNumber: () => void;
  onChangeOwnerId: (v: string) => void;
  onChangeJointOwnerIds: React.Dispatch<React.SetStateAction<string[]>>;
  onChangeCategory: (v: FireAccountCategory) => void;
  onChangeTax: (v: FireAccountTaxType) => void;
  onChangeActiveFrom: (v: string) => void;
  onChangeActiveTo: (v: string) => void;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hierarchy-acct-modal-title"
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
              id="hierarchy-acct-modal-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {mode === "add" ? "Add Account" : "Edit Account"}
            </h2>
            {mode === "edit" && editingAccount && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Updating this account automatically updates all assets inside
                it.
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
          onSubmit={onSave}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <div>
              <label
                htmlFor={ids.instId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Financial Institution
              </label>
              {institutionDraft === "__CUSTOM__" ? (
                <div className="flex items-center gap-1.5">
                  <input
                    id={ids.instId}
                    type="text"
                    value={customInstDraft}
                    onChange={(e) => onChangeCustomInst(e.target.value)}
                    placeholder="Enter institution name"
                    className="flex-1 min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {instChoices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeInstitution(instChoices[0]);
                        onChangeCustomInst("");
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      List
                    </button>
                  )}
                </div>
              ) : (
                <select
                  id={ids.instId}
                  aria-label="Account financial institution"
                  value={institutionDraft}
                  onChange={(e) => onChangeInstitution(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {instChoices.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Add New Institution…</option>
                </select>
              )}
            </div>

            <div>
              <label
                htmlFor={ids.nameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Name
              </label>
              <input
                id={ids.nameId}
                type="text"
                required
                autoFocus
                value={nameDraft}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="e.g., Wealthsimple TFSA, TD HISA"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div>
              <label
                htmlFor="hierarchy-acct-number"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Number{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="hierarchy-acct-number"
                  type={showNumberDraft ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  value={numberDraft}
                  onChange={(e) => onChangeNumber(e.target.value)}
                  placeholder="e.g., 1234-5678-9012"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {numberDraft && (
                  <button
                    type="button"
                    onClick={onToggleShowNumber}
                    aria-label={
                      showNumberDraft
                        ? "Mask account number"
                        : "Show account number"
                    }
                    title={
                      showNumberDraft
                        ? "Mask account number"
                        : "Show account number"
                    }
                    className="absolute right-1.5 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {showNumberDraft ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                Stored locally. Only the last 4 digits are shown by default.
              </p>
            </div>

            <div className="space-y-2">
              <div>
                <label
                  htmlFor={ids.ownerId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Owner
                </label>
                <select
                  id={ids.ownerId}
                  aria-label="Account owner"
                  value={ownerIdDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    onChangeOwnerId(nextVal);
                    if (nextVal) onChangeJointOwnerIds([]);
                  }}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="">Joint</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPersonRoleLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
              {ownerIdDraft === "" && people.length > 0 && (
                <JointOwnersPicker
                  people={people}
                  selectedIds={jointOwnerIdsDraft}
                  onChange={onChangeJointOwnerIds}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={ids.catId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Category
                </label>
                <select
                  id={ids.catId}
                  aria-label="Account category"
                  value={categoryDraft}
                  onChange={(e) =>
                    onChangeCategory(e.target.value as FireAccountCategory)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {FIRE_ACCOUNT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor={ids.taxId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Tax Treatment
                </label>
                <select
                  id={ids.taxId}
                  aria-label="Account tax treatment"
                  value={taxDraft}
                  onChange={(e) =>
                    onChangeTax(e.target.value as FireAccountTaxType)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {FIRE_ACCOUNT_TAX_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <ActiveDateRangeSection
              fromId="acct-active-from"
              toId="acct-active-to"
              fromValue={activeFromDraft}
              toValue={activeToDraft}
              dateRangeInvalid={dateRangeInvalid}
              parentRange={selectedParentInstRange}
              helperText="Leave blank if this account is always active."
              onChangeFrom={onChangeActiveFrom}
              onChangeTo={onChangeActiveTo}
            />
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {mode === "edit" && editingAccount && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = editingAccount.id;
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
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!nameDraft.trim() || dateRangeInvalid}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors cursor-pointer shrink-0"
              >
                {mode === "add" ? "Add Account" : "Save Account"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeleteAccountConfirmModal({
  account,
  assetCount,
  onClose,
  onConfirm,
}: {
  account: FireAccount;
  assetCount: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hierarchy-delete-acct-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-sm max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <h3
              id="hierarchy-delete-acct-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              Delete &ldquo;{account.name}&rdquo;?
            </h3>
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
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A]">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {assetCount} portfolio asset
            {assetCount === 1 ? " belongs" : "s belong"} to this account.
            Deleting it will move{" "}
            {assetCount === 1 ? "that asset" : "those assets"} to{" "}
            <strong>Unassigned Assets</strong> so you can reassign them without
            losing balances.
          </p>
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
            type="button"
            onClick={onConfirm}
            className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
          >
            Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
