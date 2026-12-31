import {
  AlertTriangle,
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
  Tag,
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
import { getTagColor } from "../utils/tags";
import { CategorySelect } from "./CategorySelect";
import { ModalDialog } from "./ModalDialog";
import {
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_TITLE,
} from "./modalStyles";
import { PaginationControls } from "./PaginationControls";
import { KeywordListInput, RuleKeywordChips } from "./RulesViewSections";
import { TagPicker } from "./TagPicker";

export function AddRuleModal({
  keywords,
  onChangeKeywords,
  appliesTo,
  onChangeAppliesTo,
  matchType,
  onChangeMatchType,
  categoryId,
  onChangeCategoryId,
  tagIds,
  onChangeTagIds,
  categories,
  tags,
  onCreateTag,
  previewMatches,
  canSubmit,
  onClose,
  onSubmit,
}: {
  keywords: string[];
  onChangeKeywords: (next: string[]) => void;
  appliesTo: RuleAppliesTo;
  onChangeAppliesTo: (next: RuleAppliesTo) => void;
  matchType: RuleMatchType;
  onChangeMatchType: (next: RuleMatchType) => void;
  categoryId: string | null;
  onChangeCategoryId: (next: string | null) => void;
  tagIds: string[];
  onChangeTagIds: (next: string[]) => void;
  categories: Category[];
  tags: Tag[];
  onCreateTag?: (name: string) => Tag;
  previewMatches: number;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const addAppliesId = useId();
  const addMatchId = useId();
  const addCatId = useId();
  const addTagsId = useId();
  return (
    <ModalDialog
      open
      onClose={onClose}
      maxWidthClass="max-w-lg"
      ariaLabelledBy="add-rule-title"
    >
      <div className={MODAL_HEADER}>
        <h2 id="add-rule-title" className={MODAL_TITLE}>
          Add Automation Rule
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={MODAL_CLOSE_BTN}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className={`${MODAL_BODY} space-y-3`}>
          <KeywordListInput
            keywords={keywords}
            onChange={onChangeKeywords}
            matchCount={previewMatches}
            matchType={matchType}
            autoFocusFirst
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <option value="all">All (Expenses &amp; Income)</option>
                <option value="expense">Expense / Outflow (-)</option>
                <option value="income">Income / Inflow (+)</option>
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

          <div>
            <label
              htmlFor={addTagsId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Assign Tags (optional)
            </label>
            <TagPicker
              id={addTagsId}
              tags={tags}
              selectedTagIds={tagIds}
              onChange={onChangeTagIds}
              onCreateTag={onCreateTag}
              placeholder="Assign tags (optional)…"
              ariaLabel="Rule target tags"
            />
          </div>
        </div>

        <div className={`${MODAL_FOOTER} justify-end`}>
          <button
            type="button"
            onClick={onClose}
            className={MODAL_SECONDARY_BTN}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className={`${MODAL_PRIMARY_BTN} whitespace-nowrap`}
          >
            Add Rule
          </button>
        </div>
      </form>
    </ModalDialog>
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
  appliesTo,
  onChangeAppliesTo,
  matchType,
  onChangeMatchType,
  categoryId,
  onChangeCategoryId,
  tagIds,
  onChangeTagIds,
  enabled,
  onChangeEnabled,
  categories,
  tags,
  onCreateTag,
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
  appliesTo: RuleAppliesTo;
  onChangeAppliesTo: (next: RuleAppliesTo) => void;
  matchType: RuleMatchType;
  onChangeMatchType: (next: RuleMatchType) => void;
  categoryId: string | null;
  onChangeCategoryId: (next: string | null) => void;
  tagIds: string[];
  onChangeTagIds: (next: string[]) => void;
  enabled: boolean;
  onChangeEnabled: (next: boolean) => void;
  categories: Category[];
  tags: Tag[];
  onCreateTag?: (name: string) => Tag;
  previewMatches: number;
  baselineMatches: number;
  hasKeywords: boolean;
  onOpenMatches: () => void;
  onDelete: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const editAppliesId = useId();
  const editMatchId = useId();
  const editCatId = useId();
  const editTagsId = useId();
  const editEnabledId = useId();
  const canOpenMatches = previewMatches > 0 && hasKeywords;

  return (
    <ModalDialog
      open
      onClose={onClose}
      zIndexClass={aboveConflicts ? "z-[60]" : undefined}
      maxWidthClass="max-w-lg"
      ariaLabelledBy="edit-rule-title"
    >
      <div className={MODAL_HEADER}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={MODAL_ICON_BLUE}>
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 id="edit-rule-title" className={MODAL_TITLE}>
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
          className={MODAL_CLOSE_BTN}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className={`${MODAL_BODY} space-y-2.5`}>
          <KeywordListInput
            keywords={keywords}
            onChange={onChangeKeywords}
            matchCount={previewMatches}
            matchType={matchType}
            autoFocusFirst
            keywordMatchCounts={keywordMatchCounts}
            hideHeaderMatchCount
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                <option value="all">All (Expenses &amp; Income)</option>
                <option value="expense">Expense / Outflow (-)</option>
                <option value="income">Income / Inflow (+)</option>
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

          <div>
            <label
              htmlFor={editTagsId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Assign Tags (optional)
            </label>
            <TagPicker
              id={editTagsId}
              tags={tags}
              selectedTagIds={tagIds}
              onChange={onChangeTagIds}
              onCreateTag={onCreateTag}
              placeholder="Assign tags (optional)…"
              ariaLabel="Edit rule target tags"
            />
          </div>

          <label
            htmlFor={editEnabledId}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer select-none"
          >
            <input
              id={editEnabledId}
              type="checkbox"
              checked={enabled}
              onChange={(e) => onChangeEnabled(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
            />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Rule enabled
            </span>
          </label>
        </div>

        <div className={MODAL_FOOTER}>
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
              className={MODAL_SECONDARY_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!hasKeywords || !categoryId}
              className={`${MODAL_PRIMARY_BTN} whitespace-nowrap`}
            >
              Save Rule
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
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
  appliesTo,
  matchType,
  cleanedKeywords,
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
  appliesTo: RuleAppliesTo;
  matchType: RuleMatchType;
  cleanedKeywords: string[];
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
    <ModalDialog
      open
      onClose={onClose}
      zIndexClass={aboveConflicts ? "z-[70]" : "z-[60]"}
      maxWidthClass="max-w-3xl"
      ariaLabelledBy="rule-matches-title"
    >
      <div className={MODAL_HEADER}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={MODAL_ICON_BLUE}>
            <Eye className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 id="rule-matches-title" className={MODAL_TITLE}>
              Matching Transactions
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{formatAppliesToLabel(appliesTo)}</span>
              <span>·</span>
              <span>{formatMatchTypeLabel(matchType)}</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                {cleanedKeywords.join(" OR ")}
              </span>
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
          className={MODAL_CLOSE_BTN}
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

      <PaginationControls
        variant="modalFooter"
        page={safePage}
        totalPages={totalPages}
        pageSize={MATCHES_PAGE_SIZE}
        totalItems={filteredMatchesCount}
        onPageChange={(nextPage) =>
          nextPage < safePage ? onPrevPage() : onNextPage()
        }
        emptyHint="Matches reflect your current rule settings"
        rightSlot={
          <button
            type="button"
            onClick={onClose}
            className={`ml-auto ${MODAL_PRIMARY_BTN}`}
          >
            Back to Rule
          </button>
        }
      />
    </ModalDialog>
  );
}

function ConsolidationCandidateCard({
  candidate,
  categoryName,
  tagMap,
  isSelected,
  isExpanded,
  shiftImpact,
  onToggleSelect,
  onToggleExpand,
}: {
  candidate: RuleConsolidationCandidate;
  categoryName: string;
  tagMap?: ReadonlyMap<string, { tag: Tag; index: number }>;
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
  const candidateTags: Array<{ tag: Tag; index: number }> = [];
  if (tagMap && candidate.tagIds) {
    for (const id of candidate.tagIds) {
      const entry = tagMap.get(id);
      if (entry) candidateTags.push(entry);
    }
  }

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
                {formatAppliesToLabel(candidate.appliesTo)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {formatMatchTypeLabel(candidate.matchType)}
              </span>
              {candidateTags.map(({ tag, index }) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: getTagColor(tag, index) }}
                  />
                  <span>{tag.name}</span>
                </span>
              ))}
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
  tagMap,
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
  tagMap?: ReadonlyMap<string, { tag: Tag; index: number }>;
  onToggleSelectAll: () => void;
  onToggleKey: (groupKey: string) => void;
  onToggleExpand: (groupKey: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const allSelected = selectedKeys.size === candidates.length;
  return (
    <ModalDialog
      open
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      ariaLabelledBy="consolidate-rules-title"
    >
      <div className={MODAL_HEADER}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={MODAL_ICON_BLUE}>
            <Combine className="w-4 h-4" />
          </span>
          <h2 id="consolidate-rules-title" className={MODAL_TITLE}>
            Consolidate Automation Rules
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={MODAL_CLOSE_BTN}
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
            All automation rules are already consolidated. Multiple rules can be
            combined into a single multi-keyword OR rule when they share the
            same category, flow, match mode, tags, and status.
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
              group{candidates.length === 1 ? "" : "s"} with matching category,
              flow, mode, tags, and status.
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
                tagMap={tagMap}
                isSelected={selectedKeys.has(candidate.groupKey)}
                isExpanded={expandedKeys.has(candidate.groupKey)}
                shiftImpact={priorityShiftImpacts.get(candidate.groupKey) ?? 0}
                onToggleSelect={() => onToggleKey(candidate.groupKey)}
                onToggleExpand={() => onToggleExpand(candidate.groupKey)}
              />
            ))}
          </div>
        </>
      )}

      <div className={`${MODAL_FOOTER} justify-end`}>
        <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN}>
          {candidates.length === 0 ? "Close" : "Cancel"}
        </button>
        {candidates.length > 0 && (
          <button
            type="button"
            disabled={summary.mergedInto === 0}
            onClick={onConfirm}
            className={`${MODAL_PRIMARY_BTN} whitespace-nowrap`}
          >
            Consolidate {summary.mergedInto} Group
            {summary.mergedInto === 1 ? "" : "s"}
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
