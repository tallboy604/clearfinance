import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Combine,
  Eye,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type React from "react";
import { useId } from "react";
import type {
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Transaction,
} from "../types/finance";
import type { RuleConsolidationCandidate } from "../utils/categorizer";
import { formatCurrency } from "../utils/defaults";
import {
  type EditMatchStatusFilter,
  formatAppliesToLabel,
  formatMatchTypeLabel,
  MATCHES_PAGE_SIZE,
} from "../utils/rulesViewHelpers";
import { CategorySelect } from "./CategorySelect";
import { KeywordListInput, RuleKeywordChips } from "./RulesViewSections";

export function ModalPaginationFooter({
  safePage,
  totalPages,
  totalItems,
  onPrev,
  onNext,
  rightSlot,
  emptyHint,
}: {
  safePage: number;
  totalPages: number;
  totalItems: number;
  onPrev: () => void;
  onNext: () => void;
  rightSlot?: React.ReactNode;
  emptyHint?: string;
}) {
  const startItem = ((safePage - 1) * MATCHES_PAGE_SIZE + 1).toLocaleString();
  const endItem = Math.min(
    safePage * MATCHES_PAGE_SIZE,
    totalItems,
  ).toLocaleString();
  return (
    <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe">
      {totalPages > 1 ? (
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono">
            Showing {startItem}–{endItem} of {totalItems.toLocaleString()}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={onPrev}
              aria-label="Previous page"
              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono font-medium">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={onNext}
              aria-label="Next page"
              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        emptyHint && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {emptyHint}
          </span>
        )
      )}
      {rightSlot}
    </div>
  );
}

export function AddRuleModal({
  keywords,
  onChangeKeywords,
  matchType,
  onChangeMatchType,
  appliesTo,
  onChangeAppliesTo,
  categoryId,
  onChangeCategoryId,
  categories,
  previewMatches,
  canSubmit,
  onClose,
  onSubmit,
}: {
  keywords: string[];
  onChangeKeywords: (next: string[]) => void;
  matchType: RuleMatchType;
  onChangeMatchType: (next: RuleMatchType) => void;
  appliesTo: RuleAppliesTo;
  onChangeAppliesTo: (next: RuleAppliesTo) => void;
  categoryId: string | null;
  onChangeCategoryId: (next: string | null) => void;
  categories: Category[];
  previewMatches: number;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const addMatchId = useId();
  const addAppliesId = useId();
  const addCatId = useId();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-rule-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <h2
            id="add-rule-title"
            className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
          >
            Add Automation Rule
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
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
            <KeywordListInput
              keywords={keywords}
              onChange={onChangeKeywords}
              matchCount={previewMatches}
              matchType={matchType}
              autoFocusFirst
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={addMatchId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Match Mode
                </label>
                <select
                  id={addMatchId}
                  value={matchType}
                  onChange={(e) =>
                    onChangeMatchType(e.target.value as RuleMatchType)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="contains">Contains</option>
                  <option value="startsWith">Starts with</option>
                  <option value="regex">Regex</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={addAppliesId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Applies To
                </label>
                <select
                  id={addAppliesId}
                  value={appliesTo}
                  onChange={(e) =>
                    onChangeAppliesTo(e.target.value as RuleAppliesTo)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="all">Any flow</option>
                  <option value="expense">Expenses only</option>
                  <option value="income">Income only</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={addCatId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Assign Category
              </label>
              <CategorySelect
                id={addCatId}
                categories={categories}
                value={categoryId}
                onChange={onChangeCategoryId}
                includeUncategorized={false}
                className="w-full min-h-[38px] px-2.5 py-1.5"
                ariaLabel="Rule target category"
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
              disabled={!canSubmit}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              Add Rule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditMatchDeltaLabel({
  previewMatches,
  baselineMatches,
}: {
  previewMatches: number;
  baselineMatches: number;
}) {
  const delta = previewMatches - baselineMatches;
  const deltaTone =
    delta > 0
      ? "text-emerald-600 dark:text-emerald-400 font-semibold"
      : delta < 0
        ? "text-rose-600 dark:text-rose-400 font-semibold"
        : "text-slate-400 dark:text-slate-500";
  const deltaLabel =
    delta > 0
      ? `+${delta.toLocaleString()}`
      : delta < 0
        ? delta.toLocaleString()
        : "0";
  return <span className={deltaTone}>({deltaLabel} to previous)</span>;
}

export function EditRuleModal({
  aboveConflicts,
  keywords,
  onChangeKeywords,
  keywordMatchCounts,
  matchType,
  onChangeMatchType,
  appliesTo,
  onChangeAppliesTo,
  categoryId,
  onChangeCategoryId,
  enabled,
  onChangeEnabled,
  categories,
  previewMatches,
  baselineMatches,
  hasKeywords,
  onOpenMatches,
  onDelete,
  onClose,
  onSubmit,
}: {
  aboveConflicts: boolean;
  keywords: string[];
  onChangeKeywords: (next: string[]) => void;
  keywordMatchCounts: number[];
  matchType: RuleMatchType;
  onChangeMatchType: (next: RuleMatchType) => void;
  appliesTo: RuleAppliesTo;
  onChangeAppliesTo: (next: RuleAppliesTo) => void;
  categoryId: string | null;
  onChangeCategoryId: (next: string | null) => void;
  enabled: boolean;
  onChangeEnabled: (next: boolean) => void;
  categories: Category[];
  previewMatches: number;
  baselineMatches: number;
  hasKeywords: boolean;
  onOpenMatches: () => void;
  onDelete: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const editMatchId = useId();
  const editAppliesId = useId();
  const editCatId = useId();
  const canOpenMatches = previewMatches > 0 && hasKeywords;

  return (
    <div
      className={`fixed inset-0 ${
        aboveConflicts ? "z-[60]" : "z-50"
      } flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-rule-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="edit-rule-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Edit Automation Rule
              </h2>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums">
                {canOpenMatches ? (
                  <button
                    type="button"
                    onClick={onOpenMatches}
                    title={`View ${previewMatches.toLocaleString()} matching transaction${
                      previewMatches === 1 ? "" : "s"
                    }`}
                    className="inline-flex items-center gap-1.5 cursor-pointer text-left group"
                  >
                    <span className="text-blue-600 dark:text-blue-400 group-hover:underline">
                      {previewMatches.toLocaleString()}{" "}
                      {previewMatches === 1 ? "match" : "matches"}
                    </span>
                    <EditMatchDeltaLabel
                      previewMatches={previewMatches}
                      baselineMatches={baselineMatches}
                    />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span>0 matches</span>
                    <EditMatchDeltaLabel
                      previewMatches={previewMatches}
                      baselineMatches={baselineMatches}
                    />
                  </span>
                )}
              </div>
            </div>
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
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <KeywordListInput
              keywords={keywords}
              onChange={onChangeKeywords}
              matchCount={previewMatches}
              matchType={matchType}
              autoFocusFirst
              keywordMatchCounts={keywordMatchCounts}
              hideHeaderMatchCount
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={editMatchId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Match Mode
                </label>
                <select
                  id={editMatchId}
                  value={matchType}
                  onChange={(e) =>
                    onChangeMatchType(e.target.value as RuleMatchType)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="contains">Contains</option>
                  <option value="startsWith">Starts with</option>
                  <option value="regex">Regex</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={editAppliesId}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Applies To
                </label>
                <select
                  id={editAppliesId}
                  value={appliesTo}
                  onChange={(e) =>
                    onChangeAppliesTo(e.target.value as RuleAppliesTo)
                  }
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="all">Any flow</option>
                  <option value="expense">Expenses only</option>
                  <option value="income">Income only</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={editCatId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Assign Category
              </label>
              <CategorySelect
                id={editCatId}
                categories={categories}
                value={categoryId}
                onChange={onChangeCategoryId}
                includeUncategorized={false}
                className="w-full min-h-[38px] px-2.5 py-1.5"
                ariaLabel="Edit rule target category"
              />
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 p-0">
                Status
              </legend>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                <button
                  type="button"
                  onClick={() => onChangeEnabled(true)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    enabled
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Enabled
                </button>
                <button
                  type="button"
                  onClick={() => onChangeEnabled(false)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    !enabled
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Disabled
                </button>
              </div>
            </fieldset>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete rule"
              title="Delete rule"
              className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Delete</span>
            </button>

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
                disabled={!hasKeywords || !categoryId}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                Save Rule
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditMatchRow({
  tx,
  editCategoryId,
  categoryDisplayNameMap,
  currency,
}: {
  tx: Transaction;
  editCategoryId: string | null;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
}) {
  const currentCatName = tx.categoryId
    ? (categoryDisplayNameMap.get(tx.categoryId) ?? "Unknown Category")
    : "Uncategorized";
  const matchesTarget = tx.categoryId === editCategoryId;
  const catToneClass =
    tx.categoryId === null
      ? "text-amber-600 dark:text-amber-400 italic font-medium"
      : matchesTarget
        ? "text-blue-700 dark:text-blue-300 font-medium"
        : "text-slate-600 dark:text-slate-300";

  return (
    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
      <td className="py-2 pl-4 pr-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {tx.date}
      </td>
      <td className="py-2 px-2 max-w-[260px]">
        <p
          className="font-medium text-slate-900 dark:text-slate-100 truncate"
          title={tx.description}
        >
          {tx.description}
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate sm:hidden">
          {tx.account}
        </p>
      </td>
      <td className="py-2 px-2 text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:table-cell">
        {tx.account}
      </td>
      <td className="py-2 px-2 whitespace-nowrap">
        <span className={catToneClass}>{currentCatName}</span>
      </td>
      <td
        className={`py-2 pl-2 pr-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
          tx.amount > 0
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {formatCurrency(tx.amount, currency, { showPlus: true })}
      </td>
    </tr>
  );
}

export function EditRuleMatchesModal({
  aboveConflicts,
  matchType,
  cleanedKeywords,
  appliesTo,
  categoryId,
  categoryDisplayNameMap,
  currency,
  searchQuery,
  onChangeSearch,
  statusFilter,
  onChangeStatus,
  allMatchesCount,
  filteredMatchesCount,
  displayedMatches,
  netTotal,
  safePage,
  totalPages,
  onPrevPage,
  onNextPage,
  onClose,
}: {
  aboveConflicts: boolean;
  matchType: RuleMatchType;
  cleanedKeywords: string[];
  appliesTo: RuleAppliesTo;
  categoryId: string | null;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  statusFilter: EditMatchStatusFilter;
  onChangeStatus: (s: EditMatchStatusFilter) => void;
  allMatchesCount: number;
  filteredMatchesCount: number;
  displayedMatches: Transaction[];
  netTotal: number;
  safePage: number;
  totalPages: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={`fixed inset-0 ${
        aboveConflicts ? "z-[70]" : "z-[60]"
      } flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rule-matches-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="rule-matches-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Matching Transactions
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span>{formatMatchTypeLabel(matchType)}</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                  {cleanedKeywords.join(" OR ")}
                </span>
                {appliesTo !== "all" && (
                  <>
                    <span>·</span>
                    <span>{formatAppliesToLabel(appliesTo)}</span>
                  </>
                )}
                {categoryId && (
                  <>
                    <span>·</span>
                    <span className="text-blue-600 dark:text-blue-400 font-medium">
                      →{" "}
                      {categoryDisplayNameMap.get(categoryId) ??
                        "Unknown Category"}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close matching transactions"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search matched transactions…"
              aria-label="Search matched transactions"
              className="w-full min-h-[34px] pl-8.5 pr-3 py-1 text-xs bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
            <select
              aria-label="Filter matches by assignment status"
              value={statusFilter}
              onChange={(e) =>
                onChangeStatus(e.target.value as EditMatchStatusFilter)
              }
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
            >
              <option value="all">
                All matches ({allMatchesCount.toLocaleString()})
              </option>
              <option value="target">Matches target category</option>
              <option value="uncategorized">Uncategorized</option>
              <option value="different">Different category</option>
            </select>

            <div className="flex items-center gap-2 text-xs font-mono tabular-nums whitespace-nowrap">
              <span className="text-slate-500 dark:text-slate-400">
                {filteredMatchesCount.toLocaleString()} shown
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span
                className={`font-semibold ${
                  netTotal > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {formatCurrency(netTotal, currency, { showPlus: true })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar">
          {filteredMatchesCount === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {allMatchesCount === 0
                ? "No transactions match this rule."
                : "No matched transactions fit your current filter."}
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                <tr>
                  <th className="py-2 pl-4 pr-2 text-left whitespace-nowrap">
                    Date
                  </th>
                  <th className="py-2 px-2 text-left min-w-[180px]">
                    Description
                  </th>
                  <th className="py-2 px-2 text-left whitespace-nowrap hidden sm:table-cell">
                    Account
                  </th>
                  <th className="py-2 px-2 text-left whitespace-nowrap">
                    Current Category
                  </th>
                  <th className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {displayedMatches.map((tx) => (
                  <EditMatchRow
                    key={tx.id}
                    tx={tx}
                    editCategoryId={categoryId}
                    categoryDisplayNameMap={categoryDisplayNameMap}
                    currency={currency}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>

        <ModalPaginationFooter
          safePage={safePage}
          totalPages={totalPages}
          totalItems={filteredMatchesCount}
          onPrev={onPrevPage}
          onNext={onNextPage}
          emptyHint="Matches reflect your current rule settings"
          rightSlot={
            <button
              type="button"
              onClick={onClose}
              className="ml-auto min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer shrink-0"
            >
              Back to Rule
            </button>
          }
        />
      </div>
    </div>
  );
}

function ConsolidationCandidateCard({
  candidate,
  categoryName,
  isSelected,
  isExpanded,
  shiftImpact,
  onToggleSelect,
  onToggleExpand,
}: {
  candidate: RuleConsolidationCandidate;
  categoryName: string;
  isSelected: boolean;
  isExpanded: boolean;
  shiftImpact: number;
  onToggleSelect: () => void;
  onToggleExpand: () => void;
}) {
  const maxPreview = 10;
  const hasMore = candidate.mergedKeywords.length > maxPreview;
  const visibleKeywords =
    hasMore && !isExpanded
      ? candidate.mergedKeywords.slice(0, maxPreview)
      : candidate.mergedKeywords;

  return (
    <div
      className={`rounded-xl border p-3 transition-colors ${
        isSelected
          ? "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/70"
          : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-800 opacity-70"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
          aria-label={`Select consolidation group for ${categoryName}`}
          className="mt-0.5 w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {categoryName}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {formatMatchTypeLabel(candidate.matchType)}
              </span>
              {candidate.appliesTo !== "all" && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatAppliesToLabel(candidate.appliesTo)}
                  </span>
                </>
              )}
              {!candidate.enabled && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Disabled
                  </span>
                </>
              )}
            </div>
            <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
              {candidate.sourceRules.length} rules → 1
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
            <RuleKeywordChips
              prefix={candidate.groupKey}
              keywords={visibleKeywords}
              className="font-mono text-slate-900 dark:text-slate-100"
              orClassName="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
            />
            {hasMore && (
              <button
                type="button"
                onClick={onToggleExpand}
                className="ml-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {isExpanded
                  ? "Show fewer"
                  : `+${candidate.mergedKeywords.length - maxPreview} more`}
              </button>
            )}
          </div>

          {shiftImpact > 0 && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Merging at rule #{candidate.sourceRules[0].priority} shifts
                priority ahead of another category for {shiftImpact} existing
                transaction{shiftImpact === 1 ? "" : "s"}.
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConsolidateRulesModal({
  candidates,
  totalRulesCount,
  selectedKeys,
  expandedKeys,
  priorityShiftImpacts,
  summary,
  categoryDisplayNameMap,
  onToggleSelectAll,
  onToggleKey,
  onToggleExpand,
  onConfirm,
  onClose,
}: {
  candidates: RuleConsolidationCandidate[];
  totalRulesCount: number;
  selectedKeys: Set<string>;
  expandedKeys: Set<string>;
  priorityShiftImpacts: Map<string, number>;
  summary: {
    mergedFrom: number;
    mergedInto: number;
    resultingRuleCount: number;
  };
  categoryDisplayNameMap: Map<string, string>;
  onToggleSelectAll: () => void;
  onToggleKey: (groupKey: string) => void;
  onToggleExpand: (groupKey: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const allSelected = selectedKeys.size === candidates.length;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consolidate-rules-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Combine className="w-4 h-4" />
            </span>
            <h2
              id="consolidate-rules-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              Consolidate Automation Rules
            </h2>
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

        {candidates.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No rules to consolidate
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              All automation rules are already consolidated. Multiple rules can
              be combined into a single multi-keyword OR rule when they share
              the same category, match mode, flow scope, and status.
            </p>
          </div>
        ) : (
          <>
            <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Identified{" "}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {candidates.length}
                </span>{" "}
                group{candidates.length === 1 ? "" : "s"} with matching
                category, mode, and flow.
                {summary.mergedInto > 0 && (
                  <span className="ml-1 font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    ({totalRulesCount} → {summary.resultingRuleCount} rules)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onToggleSelectAll}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 thin-scrollbar">
              {candidates.map((candidate) => (
                <ConsolidationCandidateCard
                  key={candidate.groupKey}
                  candidate={candidate}
                  categoryName={
                    categoryDisplayNameMap.get(candidate.categoryId) ??
                    "Uncategorized"
                  }
                  isSelected={selectedKeys.has(candidate.groupKey)}
                  isExpanded={expandedKeys.has(candidate.groupKey)}
                  shiftImpact={
                    priorityShiftImpacts.get(candidate.groupKey) ?? 0
                  }
                  onToggleSelect={() => onToggleKey(candidate.groupKey)}
                  onToggleExpand={() => onToggleExpand(candidate.groupKey)}
                />
              ))}
            </div>
          </>
        )}

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {candidates.length === 0 ? "Close" : "Cancel"}
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              disabled={summary.mergedInto === 0}
              onClick={onConfirm}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              Consolidate {summary.mergedInto} Group
              {summary.mergedInto === 1 ? "" : "s"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
