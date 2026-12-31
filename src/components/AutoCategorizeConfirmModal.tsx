import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  CategorizationRule,
  Category,
  Tag,
  Transaction,
} from "../types/finance";
import { compareCategoryNames } from "../utils/categories";
import {
  type AutoCategorizeMatch,
  analyzeRulesOnTransactions,
  applySelectedRuleMatches,
} from "../utils/categorizer";
import { buildCategoryDisplayNameMap, formatCurrency } from "../utils/defaults";
import { getTagColor } from "../utils/tags";
import { ModalDialog } from "./ModalDialog";
import {
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";

interface AutoCategorizeConfirmModalProps {
  open: boolean;
  transactions: Transaction[];
  scopedTransactionIds?: string[] | null;
  scopeLabel?: string | null;
  rules: CategorizationRule[];
  categories: Category[];
  tags?: Tag[];
  currency: string;
  onClose: () => void;
  onUpdateRule?: (rule: CategorizationRule) => void;
  onConfirm: (
    updatedTransactions: Transaction[],
    matchedCount: number,
    options?: { keepOpen?: boolean; actionLabel?: string },
  ) => void;
}

interface CategoryApplySummary {
  categoryId: string;
  categoryName: string;
  flowLabel: string;
  count: number;
  totalAmount: number;
  sampleDescriptions: string[];
  ruleKeywords: string[];
  tagIds: string[];
}

interface DifferingRuleSummary {
  ruleId: string;
  ruleKeyword: string;
  targetCategoryId: string;
  targetCategoryName: string;
  previousCategories: Array<{
    categoryId: string;
    categoryName: string;
    count: number;
  }>;
  previousCategoriesSummary: string[];
  matches: AutoCategorizeMatch[];
  totalAmount: number;
  tagIds: string[];
}

function MatchTagBadges({
  tagIds,
  tagMap,
}: {
  tagIds?: string[];
  tagMap: ReadonlyMap<string, Tag>;
}) {
  if (!tagIds || tagIds.length === 0) return null;
  const resolved = tagIds
    .map((id) => tagMap.get(id))
    .filter((tag): tag is Tag => Boolean(tag));
  if (resolved.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 mt-0.5">
      {resolved.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-300"
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: getTagColor(tag) }}
          />
          <span>{tag.name}</span>
        </span>
      ))}
    </div>
  );
}

const TX_PAGE_SIZE = 75;

function resolveFlowLabel(cat: Category | undefined): string {
  if (cat?.type === "income") return "Income";
  if (cat?.type === "excluded") return "Excluded";
  return "Expense";
}

function buildCategoryApplySummaries(
  matches: AutoCategorizeMatch[],
  categoryMap: ReadonlyMap<string, Category>,
  categoryNames: ReadonlyMap<string, string>,
): CategoryApplySummary[] {
  const byCategory = new Map<
    string,
    {
      count: number;
      totalAmount: number;
      sampleSet: Set<string>;
      keywordSet: Set<string>;
      tagSet: Set<string>;
    }
  >();

  for (const m of matches) {
    let group = byCategory.get(m.newCategoryId);
    if (!group) {
      group = {
        count: 0,
        totalAmount: 0,
        sampleSet: new Set(),
        keywordSet: new Set(),
        tagSet: new Set(),
      };
      byCategory.set(m.newCategoryId, group);
    }
    group.count += 1;
    group.totalAmount += m.amount;
    if (group.sampleSet.size < 3) group.sampleSet.add(m.description);
    if (group.keywordSet.size < 3) group.keywordSet.add(m.matchedRuleKeyword);
    for (const tid of m.matchedTagIds ?? []) {
      group.tagSet.add(tid);
    }
  }

  return Array.from(byCategory.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      categoryName: categoryNames.get(categoryId) ?? "Unknown Category",
      flowLabel: resolveFlowLabel(categoryMap.get(categoryId)),
      count: data.count,
      totalAmount: data.totalAmount,
      sampleDescriptions: Array.from(data.sampleSet),
      ruleKeywords: Array.from(data.keywordSet),
      tagIds: Array.from(data.tagSet),
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        compareCategoryNames(a.categoryName, b.categoryName),
    );
}

function buildDifferingRuleSummaries(
  matches: AutoCategorizeMatch[],
  categoryNames: ReadonlyMap<string, string>,
): DifferingRuleSummary[] {
  const byRule = new Map<
    string,
    {
      ruleId: string;
      ruleKeyword: string;
      targetCategoryId: string;
      prevCounts: Map<string, { categoryName: string; count: number }>;
      matches: AutoCategorizeMatch[];
      totalAmount: number;
      tagSet: Set<string>;
    }
  >();

  for (const m of matches) {
    let group = byRule.get(m.matchedRuleId);
    if (!group) {
      group = {
        ruleId: m.matchedRuleId,
        ruleKeyword: m.matchedRuleKeyword,
        targetCategoryId: m.newCategoryId,
        prevCounts: new Map(),
        matches: [],
        totalAmount: 0,
        tagSet: new Set(),
      };
      byRule.set(m.matchedRuleId, group);
    }
    group.matches.push(m);
    group.totalAmount += m.amount;
    for (const tid of m.matchedTagIds ?? []) {
      group.tagSet.add(tid);
    }
    if (m.previousCategoryId && m.previousCategoryId !== m.newCategoryId) {
      const prevLabel =
        categoryNames.get(m.previousCategoryId) ?? "Unknown Category";
      const existingPrev = group.prevCounts.get(m.previousCategoryId);
      if (existingPrev) {
        existingPrev.count += 1;
      } else {
        group.prevCounts.set(m.previousCategoryId, {
          categoryName: prevLabel,
          count: 1,
        });
      }
    }
  }

  return Array.from(byRule.values())
    .map((g) => {
      const previousCategories = Array.from(g.prevCounts.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .map(([categoryId, data]) => ({
          categoryId,
          categoryName: data.categoryName,
          count: data.count,
        }));
      return {
        ruleId: g.ruleId,
        ruleKeyword: g.ruleKeyword,
        targetCategoryId: g.targetCategoryId,
        targetCategoryName:
          categoryNames.get(g.targetCategoryId) ?? "Unknown Category",
        previousCategories,
        previousCategoriesSummary: previousCategories.map(
          (pc) => `${pc.categoryName} (${pc.count})`,
        ),
        matches: g.matches,
        totalAmount: g.totalAmount,
        tagIds: Array.from(g.tagSet),
      };
    })
    .sort(
      (a, b) =>
        b.matches.length - a.matches.length ||
        compareCategoryNames(a.targetCategoryName, b.targetCategoryName),
    );
}

function AutoCatPaginationBar({
  safePage,
  totalPages,
  totalCount,
  onChangePage,
}: {
  safePage: number;
  totalPages: number;
  totalCount: number;
  onChangePage: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  const startIdx = ((safePage - 1) * TX_PAGE_SIZE + 1).toLocaleString();
  const endIdx = Math.min(safePage * TX_PAGE_SIZE, totalCount).toLocaleString();
  return (
    <div className="px-5 py-2 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
      <span className="font-mono">
        Showing {startIdx}–{endIdx} of {totalCount.toLocaleString()}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onChangePage(Math.max(1, safePage - 1))}
          aria-label="Previous page"
          className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="px-2 font-mono font-medium">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onChangePage(Math.min(totalPages, safePage + 1))}
          aria-label="Next page"
          className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function UncategorizedMatchesPanel({
  uncatCount,
  diffCount,
  viewMode,
  categoryGroups,
  displayedTransactions,
  categoryNames,
  tagMap,
  currency,
  safePage,
  totalPages,
  totalListCount,
  onChangePage,
  onSwitchToDiffering,
}: {
  uncatCount: number;
  diffCount: number;
  viewMode: "categories" | "transactions";
  categoryGroups: CategoryApplySummary[];
  displayedTransactions: AutoCategorizeMatch[];
  categoryNames: ReadonlyMap<string, string>;
  tagMap: ReadonlyMap<string, Tag>;
  currency: string;
  safePage: number;
  totalPages: number;
  totalListCount: number;
  onChangePage: (next: number) => void;
  onSwitchToDiffering: () => void;
}) {
  if (uncatCount === 0) {
    return (
      <div className="p-8 text-center space-y-2">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          No uncategorized transactions matched your active rules
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {diffCount > 0
            ? `There are ${diffCount.toLocaleString()} already-categorized transaction${diffCount === 1 ? "" : "s"} whose category or tags differ from matching rules — check the Differing Assignments tab.`
            : "Add or update automation rules in Manage, or categorize entries directly in Transactions."}
        </p>
        {diffCount > 0 && (
          <button
            type="button"
            onClick={onSwitchToDiffering}
            className="mt-2 px-3 py-1.5 rounded-xl text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
          >
            View {diffCount.toLocaleString()} Differing Assignment
            {diffCount === 1 ? "" : "s"}
          </button>
        )}
      </div>
    );
  }

  if (viewMode === "categories") {
    return (
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
          <tr>
            <th className="py-2 pl-5 pr-2 text-left">Category to Apply</th>
            <th className="py-2 px-2 text-left whitespace-nowrap">Type</th>
            <th className="py-2 px-2 text-right whitespace-nowrap">Count</th>
            <th className="py-2 px-2 text-right whitespace-nowrap">
              Total Amount
            </th>
            <th className="py-2 pl-2 pr-5 text-left min-w-[200px]">
              Sample Matches
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {categoryGroups.map((group) => (
            <tr
              key={group.categoryId}
              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <td className="py-2.5 pl-5 pr-2 font-medium text-slate-900 dark:text-slate-100">
                <span>{group.categoryName}</span>
                <MatchTagBadges tagIds={group.tagIds} tagMap={tagMap} />
              </td>
              <td className="py-2.5 px-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                {group.flowLabel}
              </td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300">
                {group.count.toLocaleString()}
              </td>
              <td
                className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                  group.totalAmount > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {formatCurrency(group.totalAmount, currency, {
                  showPlus: true,
                })}
              </td>
              <td className="py-2.5 pl-2 pr-5 text-slate-500 dark:text-slate-400 max-w-[260px]">
                <p
                  className="truncate"
                  title={group.sampleDescriptions.join(", ")}
                >
                  {group.sampleDescriptions.join(" · ")}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  Rules: {group.ruleKeywords.join(", ")}
                </p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <>
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
          <tr>
            <th className="py-2 pl-5 pr-2 text-left whitespace-nowrap">Date</th>
            <th className="py-2 px-2 text-left min-w-[180px]">Description</th>
            <th className="py-2 px-2 text-left whitespace-nowrap">
              Matched Rule
            </th>
            <th className="py-2 px-2 text-left whitespace-nowrap">
              New Category
            </th>
            <th className="py-2 pl-2 pr-5 text-right whitespace-nowrap">
              Amount
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {displayedTransactions.map((m) => (
            <tr
              key={m.transactionId}
              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <td className="py-2 pl-5 pr-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {m.date}
              </td>
              <td className="py-2 px-2 font-medium text-slate-900 dark:text-slate-100 max-w-[240px] truncate">
                {m.description}
              </td>
              <td className="py-2 px-2 text-slate-500 dark:text-slate-400 max-w-[150px] truncate">
                {m.matchedRuleKeyword}
              </td>
              <td className="py-2 px-2 font-medium text-blue-700 dark:text-blue-300">
                <span className="whitespace-nowrap">
                  {categoryNames.get(m.newCategoryId) ?? "Unknown Category"}
                </span>
                <MatchTagBadges tagIds={m.matchedTagIds} tagMap={tagMap} />
              </td>
              <td
                className={`py-2 pl-2 pr-5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                  m.amount > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {formatCurrency(m.amount, currency, { showPlus: true })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <AutoCatPaginationBar
        safePage={safePage}
        totalPages={totalPages}
        totalCount={totalListCount}
        onChangePage={onChangePage}
      />
    </>
  );
}

function DifferingRuleRow({
  group,
  selectedRuleTargetByRuleId,
  categoryNames,
  tagMap,
  currency,
  canUpdateRule,
  onSelectRuleTarget,
  onUpdateRuleCategory,
  onApplyDiffering,
}: {
  group: DifferingRuleSummary;
  selectedRuleTargetByRuleId: Record<string, string>;
  categoryNames: ReadonlyMap<string, string>;
  tagMap: ReadonlyMap<string, Tag>;
  currency: string;
  canUpdateRule: boolean;
  onSelectRuleTarget: (ruleId: string, categoryId: string) => void;
  onUpdateRuleCategory: (
    ruleId: string,
    nextCategoryId: string,
    ruleKeywordLabel: string,
  ) => void;
  onApplyDiffering: (
    matchesToApply: AutoCategorizeMatch[],
    keepOpen: boolean,
    label?: string,
  ) => void;
}) {
  const chosenPrevId = selectedRuleTargetByRuleId[group.ruleId];
  const selectedPrevId =
    chosenPrevId &&
    group.previousCategories.some((pc) => pc.categoryId === chosenPrevId)
      ? chosenPrevId
      : (group.previousCategories[0]?.categoryId ?? "");
  const selectedPrevName =
    categoryNames.get(selectedPrevId) ?? "selected category";
  const count = group.matches.length;
  const txWord = count === 1 ? "" : "s";

  return (
    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
      <td className="py-2.5 pl-5 pr-2 max-w-[260px]">
        <p className="font-medium text-blue-700 dark:text-blue-300 truncate">
          → {group.targetCategoryName}
        </p>
        <MatchTagBadges tagIds={group.tagIds} tagMap={tagMap} />
        <p
          className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate"
          title={group.ruleKeyword}
        >
          {group.ruleKeyword}
        </p>
      </td>
      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 max-w-[220px]">
        {group.previousCategoriesSummary.length > 0 ? (
          <span className="line-clamp-2">
            {group.previousCategoriesSummary.join(", ")}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Category matches (missing rule tags)
          </span>
        )}
      </td>
      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
        {count.toLocaleString()}
      </td>
      <td
        className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
          group.totalAmount > 0
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {formatCurrency(group.totalAmount, currency, { showPlus: true })}
      </td>
      <td className="py-2.5 pl-2 pr-5 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1.5">
          {canUpdateRule && group.previousCategories.length > 0 && (
            <>
              {group.previousCategories.length > 1 && (
                <select
                  value={selectedPrevId}
                  onChange={(e) =>
                    onSelectRuleTarget(group.ruleId, e.target.value)
                  }
                  aria-label={`Choose category to update rule ${group.ruleKeyword}`}
                  className="max-w-[130px] px-2 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {group.previousCategories.map((pc) => (
                    <option key={pc.categoryId} value={pc.categoryId}>
                      {pc.categoryName} ({pc.count})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() =>
                  onUpdateRuleCategory(
                    group.ruleId,
                    selectedPrevId,
                    group.ruleKeyword,
                  )
                }
                title={`Update rule "${group.ruleKeyword}" to assign ${selectedPrevName}`}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Update Rule
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              onApplyDiffering(
                group.matches,
                true,
                `Apply rule "${group.ruleKeyword}" to ${count} transaction${txWord}`,
              )
            }
            title={`Apply rule to update ${count} transaction${txWord} to ${group.targetCategoryName}`}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
          >
            Apply Rule ({count})
          </button>
        </div>
      </td>
    </tr>
  );
}

function DifferingTxRow({
  m,
  isChecked,
  categoryNames,
  tagMap,
  currency,
  canUpdateRule,
  onToggleDiffSelection,
  onUpdateRuleCategory,
  onApplyDiffering,
}: {
  m: AutoCategorizeMatch;
  isChecked: boolean;
  categoryNames: ReadonlyMap<string, string>;
  tagMap: ReadonlyMap<string, Tag>;
  currency: string;
  canUpdateRule: boolean;
  onToggleDiffSelection: (txId: string) => void;
  onUpdateRuleCategory: (
    ruleId: string,
    nextCategoryId: string,
    ruleKeywordLabel: string,
  ) => void;
  onApplyDiffering: (
    matchesToApply: AutoCategorizeMatch[],
    keepOpen: boolean,
    label?: string,
  ) => void;
}) {
  const prevCat = m.previousCategoryId
    ? (categoryNames.get(m.previousCategoryId) ?? "Unknown Category")
    : "Uncategorized";
  const newCat = categoryNames.get(m.newCategoryId) ?? "Unknown Category";
  const prevCatId = m.previousCategoryId;
  const categoryDiffers = prevCatId !== m.newCategoryId;

  return (
    <tr
      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
        isChecked ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
      }`}
    >
      <td className="py-2 pl-4 pr-1 text-center">
        <input
          type="checkbox"
          checked={isChecked}
          onChange={() => onToggleDiffSelection(m.transactionId)}
          aria-label={`Select transaction ${m.description}`}
          className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
        />
      </td>
      <td className="py-2 px-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {m.date}
      </td>
      <td
        className="py-2 px-2 font-medium text-slate-900 dark:text-slate-100 max-w-[220px] truncate"
        title={m.description}
      >
        {m.description}
      </td>
      <td className="py-2 px-2 max-w-[260px]">
        <div className="flex flex-wrap items-center gap-1">
          {categoryDiffers ? (
            <>
              <span className="text-slate-500 dark:text-slate-400 line-through">
                {prevCat}
              </span>
              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="font-medium text-blue-700 dark:text-blue-300">
                {newCat}
              </span>
            </>
          ) : (
            <>
              <span className="font-medium text-blue-700 dark:text-blue-300">
                {newCat}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                (+ rule tags)
              </span>
            </>
          )}
        </div>
        <MatchTagBadges tagIds={m.matchedTagIds} tagMap={tagMap} />
        <p
          className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate"
          title={m.matchedRuleKeyword}
        >
          Rule: {m.matchedRuleKeyword}
        </p>
      </td>
      <td
        className={`py-2 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
          m.amount > 0
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {formatCurrency(m.amount, currency, { showPlus: true })}
      </td>
      <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1.5">
          {canUpdateRule && prevCatId && categoryDiffers && (
            <button
              type="button"
              onClick={() =>
                onUpdateRuleCategory(
                  m.matchedRuleId,
                  prevCatId,
                  m.matchedRuleKeyword,
                )
              }
              title={`Update rule "${m.matchedRuleKeyword}" to assign ${prevCat}`}
              aria-label={`Update rule ${m.matchedRuleKeyword} to ${prevCat}`}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Update Rule
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onApplyDiffering(
                [m],
                true,
                `Apply rule "${m.matchedRuleKeyword}" to "${m.description}"`,
              )
            }
            title={`Apply rule to change this transaction to ${newCat}`}
            aria-label={`Apply rule to ${m.description}`}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
          >
            Apply
          </button>
        </div>
      </td>
    </tr>
  );
}

function DifferingMatchesPanel({
  diffCount,
  diffViewMode,
  differingRuleGroups,
  displayedTransactions,
  selectedDiffIds,
  allDiffSelected,
  selectedRuleTargetByRuleId,
  categoryNames,
  tagMap,
  currency,
  canUpdateRule,
  safePage,
  totalPages,
  totalListCount,
  onChangePage,
  onToggleAllDiff,
  onToggleDiffSelection,
  onSelectRuleTarget,
  onUpdateRuleCategory,
  onApplyDiffering,
}: {
  diffCount: number;
  diffViewMode: "rules" | "transactions";
  differingRuleGroups: DifferingRuleSummary[];
  displayedTransactions: AutoCategorizeMatch[];
  selectedDiffIds: Set<string>;
  allDiffSelected: boolean;
  selectedRuleTargetByRuleId: Record<string, string>;
  categoryNames: ReadonlyMap<string, string>;
  tagMap: ReadonlyMap<string, Tag>;
  currency: string;
  canUpdateRule: boolean;
  safePage: number;
  totalPages: number;
  totalListCount: number;
  onChangePage: (next: number) => void;
  onToggleAllDiff: () => void;
  onToggleDiffSelection: (txId: string) => void;
  onSelectRuleTarget: (ruleId: string, categoryId: string) => void;
  onUpdateRuleCategory: (
    ruleId: string,
    nextCategoryId: string,
    ruleKeywordLabel: string,
  ) => void;
  onApplyDiffering: (
    matchesToApply: AutoCategorizeMatch[],
    keepOpen: boolean,
    label?: string,
  ) => void;
}) {
  if (diffCount === 0) {
    return (
      <div className="p-8 text-center space-y-2">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          No differing rule assignments found
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Every categorized transaction matched by an active rule already uses
          that rule&apos;s assigned category and tags.
        </p>
      </div>
    );
  }

  if (diffViewMode === "rules") {
    return (
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
          <tr>
            <th className="py-2 pl-5 pr-2 text-left min-w-[180px]">
              Rule Assignment
            </th>
            <th className="py-2 px-2 text-left min-w-[160px]">
              Current Categories
            </th>
            <th className="py-2 px-2 text-right whitespace-nowrap">Count</th>
            <th className="py-2 px-2 text-right whitespace-nowrap">
              Total Amount
            </th>
            <th className="py-2 pl-2 pr-5 text-right whitespace-nowrap">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {differingRuleGroups.map((group) => (
            <DifferingRuleRow
              key={group.ruleId}
              group={group}
              selectedRuleTargetByRuleId={selectedRuleTargetByRuleId}
              categoryNames={categoryNames}
              tagMap={tagMap}
              currency={currency}
              canUpdateRule={canUpdateRule}
              onSelectRuleTarget={onSelectRuleTarget}
              onUpdateRuleCategory={onUpdateRuleCategory}
              onApplyDiffering={onApplyDiffering}
            />
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <>
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
          <tr>
            <th className="py-2 pl-4 pr-1 w-8 text-center">
              <input
                type="checkbox"
                checked={allDiffSelected}
                onChange={onToggleAllDiff}
                aria-label="Select all differing transactions"
                className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
              />
            </th>
            <th className="py-2 px-2 text-left whitespace-nowrap">Date</th>
            <th className="py-2 px-2 text-left min-w-[160px]">Description</th>
            <th className="py-2 px-2 text-left min-w-[200px]">
              Current → Rule Assignment
            </th>
            <th className="py-2 px-2 text-right whitespace-nowrap">Amount</th>
            <th className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {displayedTransactions.map((m) => (
            <DifferingTxRow
              key={m.transactionId}
              m={m}
              isChecked={selectedDiffIds.has(m.transactionId)}
              categoryNames={categoryNames}
              tagMap={tagMap}
              currency={currency}
              canUpdateRule={canUpdateRule}
              onToggleDiffSelection={onToggleDiffSelection}
              onUpdateRuleCategory={onUpdateRuleCategory}
              onApplyDiffering={onApplyDiffering}
            />
          ))}
        </tbody>
      </table>
      <AutoCatPaginationBar
        safePage={safePage}
        totalPages={totalPages}
        totalCount={totalListCount}
        onChangePage={onChangePage}
      />
    </>
  );
}

function AutoCatSummaryStrip({
  activeSection,
  uncatCount,
  remainingUncategorized,
  viewMode,
  categoryGroupCount,
  diffCount,
  diffViewMode,
  differingRuleGroupCount,
  allDiffSelected,
  selectedDiffCount,
  onChangeViewMode,
  onChangeDiffViewMode,
  onToggleAllDiff,
}: {
  activeSection: "uncategorized" | "differing";
  uncatCount: number;
  remainingUncategorized: number;
  viewMode: "categories" | "transactions";
  categoryGroupCount: number;
  diffCount: number;
  diffViewMode: "rules" | "transactions";
  differingRuleGroupCount: number;
  allDiffSelected: boolean;
  selectedDiffCount: number;
  onChangeViewMode: (mode: "categories" | "transactions") => void;
  onChangeDiffViewMode: (mode: "rules" | "transactions") => void;
  onToggleAllDiff: () => void;
}) {
  if (activeSection === "uncategorized" && uncatCount > 0) {
    return (
      <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span>
            Will categorize:{" "}
            <strong className="font-mono tabular-nums text-blue-700 dark:text-blue-300">
              {uncatCount.toLocaleString()}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span>
            Remaining uncategorized:{" "}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {remainingUncategorized.toLocaleString()}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeViewMode("categories")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === "categories"
                ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            By Category ({categoryGroupCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode("transactions")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === "transactions"
                ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            Transactions ({uncatCount.toLocaleString()})
          </button>
        </div>
      </div>
    );
  }

  if (activeSection === "differing" && diffCount > 0) {
    return (
      <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span>
            Differing from rules:{" "}
            <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
              {diffCount.toLocaleString()}
            </strong>
          </span>
          {diffViewMode === "transactions" && (
            <>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={onToggleAllDiff}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {allDiffSelected ? "Deselect all" : "Select all"}
              </button>
              {selectedDiffCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  ({selectedDiffCount.toLocaleString()} selected)
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeDiffViewMode("transactions")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              diffViewMode === "transactions"
                ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            Transactions ({diffCount.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => onChangeDiffViewMode("rules")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              diffViewMode === "rules"
                ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            By Rule ({differingRuleGroupCount})
          </button>
        </div>
      </div>
    );
  }

  return null;
}

function AutoCatHeaderBlock({
  scopedTransactionIds,
  scopeLabel,
  targetCount,
  applicableCount,
  uncatCount,
  diffCount,
  onClose,
}: {
  scopedTransactionIds: string[] | null;
  scopeLabel: string | null;
  targetCount: number;
  applicableCount: number;
  uncatCount: number;
  diffCount: number;
  onClose: () => void;
}) {
  return (
    <div className={MODAL_HEADER}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={MODAL_ICON_BLUE}>
          <Sparkles className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <h2 id="autocat-confirm-title" className={MODAL_TITLE}>
            Apply Automation Rules
          </h2>
          <p className={MODAL_SUBTITLE}>
            {scopedTransactionIds && (
              <span className="font-medium text-blue-700 dark:text-blue-300 mr-1.5">
                Filtered{scopeLabel ? ` (${scopeLabel})` : ""} ·{" "}
                {targetCount.toLocaleString()} transaction
                {targetCount === 1 ? "" : "s"}:
              </span>
            )}
            {applicableCount > 0
              ? `${uncatCount.toLocaleString()} uncategorized match${uncatCount === 1 ? "" : "es"} and ${diffCount.toLocaleString()} existing assignment${diffCount === 1 ? "" : "s"} differing from rules.`
              : "All matching transactions already match your active automation rules."}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close dialog"
        className={MODAL_CLOSE_BTN}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function AutoCategorizeConfirmModal({
  open,
  transactions,
  scopedTransactionIds = null,
  scopeLabel = null,
  rules,
  categories,
  tags = [],
  currency,
  onClose,
  onUpdateRule,
  onConfirm,
}: AutoCategorizeConfirmModalProps) {
  const [activeSection, setActiveSection] = useState<
    "uncategorized" | "differing"
  >("uncategorized");
  const [viewMode, setViewMode] = useState<"categories" | "transactions">(
    "categories",
  );
  const [diffViewMode, setDiffViewMode] = useState<"rules" | "transactions">(
    "transactions",
  );
  const [page, setPage] = useState(1);
  const [selectedDiffIds, setSelectedDiffIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedRuleTargetByRuleId, setSelectedRuleTargetByRuleId] = useState<
    Record<string, string>
  >({});
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const categoryNames = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const targetTransactions = useMemo(() => {
    if (!scopedTransactionIds) return transactions;
    const scopeSet = new Set(scopedTransactionIds);
    return transactions.filter((tx) => scopeSet.has(tx.id));
  }, [transactions, scopedTransactionIds]);

  const analysis = useMemo(() => {
    if (!open) {
      return {
        uncategorizedCount: 0,
        uncategorizedMatches: [] as AutoCategorizeMatch[],
        differingMatches: [] as AutoCategorizeMatch[],
        applicableCount: 0,
        uncategorizedUpdated: [] as Transaction[],
      };
    }
    return analyzeRulesOnTransactions(targetTransactions, rules, categories);
  }, [open, targetTransactions, rules, categories]);

  const openSeedInputsRef = useRef({ targetTransactions, rules, categories });
  openSeedInputsRef.current = { targetTransactions, rules, categories };

  useEffect(() => {
    if (!open) return;
    setViewMode("categories");
    setDiffViewMode("transactions");
    setPage(1);
    setSelectedDiffIds(new Set());
    setSelectedRuleTargetByRuleId({});
    setFeedbackBanner(null);

    const {
      targetTransactions: txSnap,
      rules: rulesSnap,
      categories: categoriesSnap,
    } = openSeedInputsRef.current;
    const initial = analyzeRulesOnTransactions(
      txSnap,
      rulesSnap,
      categoriesSnap,
    );
    setActiveSection(
      initial.uncategorizedMatches.length === 0 &&
        initial.differingMatches.length > 0
        ? "differing"
        : "uncategorized",
    );
  }, [open]);

  useEffect(() => {
    void activeSection;
    void viewMode;
    void diffViewMode;
    setPage(1);
  }, [activeSection, viewMode, diffViewMode]);

  useEffect(() => {
    if (selectedDiffIds.size === 0) return;
    const validIds = new Set(
      analysis.differingMatches.map((m) => m.transactionId),
    );
    setSelectedDiffIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [analysis.differingMatches, selectedDiffIds.size]);

  const categoryGroups = useMemo<CategoryApplySummary[]>(
    () =>
      open
        ? buildCategoryApplySummaries(
            analysis.uncategorizedMatches,
            categoryMap,
            categoryNames,
          )
        : [],
    [open, analysis.uncategorizedMatches, categoryMap, categoryNames],
  );

  const differingRuleGroups = useMemo<DifferingRuleSummary[]>(
    () =>
      open
        ? buildDifferingRuleSummaries(analysis.differingMatches, categoryNames)
        : [],
    [open, analysis.differingMatches, categoryNames],
  );

  const activeTransactionList =
    activeSection === "uncategorized"
      ? analysis.uncategorizedMatches
      : analysis.differingMatches;

  const totalPages = Math.max(
    1,
    Math.ceil(activeTransactionList.length / TX_PAGE_SIZE),
  );
  const safePage = Math.min(Math.max(1, page), totalPages);

  const displayedTransactions = useMemo(() => {
    const start = (safePage - 1) * TX_PAGE_SIZE;
    return activeTransactionList.slice(start, start + TX_PAGE_SIZE);
  }, [activeTransactionList, safePage]);

  if (!open) return null;

  const uncatCount = analysis.uncategorizedMatches.length;
  const diffCount = analysis.differingMatches.length;
  const remainingUncategorized = Math.max(
    0,
    analysis.uncategorizedCount - uncatCount,
  );

  const toggleDiffSelection = (txId: string) => {
    setSelectedDiffIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  };

  const allDiffSelected =
    diffCount > 0 && selectedDiffIds.size === analysis.differingMatches.length;

  const handleToggleAllDiff = () => {
    setSelectedDiffIds(
      allDiffSelected
        ? new Set()
        : new Set(analysis.differingMatches.map((m) => m.transactionId)),
    );
  };

  const handleApplyDiffering = (
    matchesToApply: AutoCategorizeMatch[],
    keepOpen: boolean,
    label?: string,
  ) => {
    if (matchesToApply.length === 0) return;
    const updated = applySelectedRuleMatches(transactions, matchesToApply);
    const remainingTotal =
      uncatCount + Math.max(0, diffCount - matchesToApply.length);
    const shouldKeepOpen = keepOpen && remainingTotal > 0;
    const suffix = matchesToApply.length === 1 ? "" : "s";
    onConfirm(updated, matchesToApply.length, {
      keepOpen: shouldKeepOpen,
      actionLabel:
        label ??
        `Update ${matchesToApply.length} differing transaction${suffix} from rules`,
    });
    if (shouldKeepOpen) {
      setFeedbackBanner(
        `Updated ${matchesToApply.length} transaction${suffix} to match rule assignment.`,
      );
    }
  };

  const handleUpdateRuleCategory = (
    ruleId: string,
    nextCategoryId: string,
    ruleKeywordLabel: string,
  ) => {
    if (!onUpdateRule || !nextCategoryId) return;
    const targetRule = rules.find((r) => r.id === ruleId);
    if (!targetRule) return;
    onUpdateRule({ ...targetRule, categoryId: nextCategoryId });
    const nextCatName =
      categoryNames.get(nextCategoryId) ?? "selected category";
    setFeedbackBanner(
      `Updated rule "${ruleKeywordLabel}" to assign "${nextCatName}".`,
    );
  };

  const applyAllDiffering = () => {
    const toApply =
      selectedDiffIds.size > 0
        ? analysis.differingMatches.filter((m) =>
            selectedDiffIds.has(m.transactionId),
          )
        : analysis.differingMatches;
    handleApplyDiffering(
      toApply,
      selectedDiffIds.size > 0,
      `Update ${toApply.length} transaction${toApply.length === 1 ? "" : "s"} from rules`,
    );
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      ariaLabelledBy="autocat-confirm-title"
    >
      {/* Header */}
      <AutoCatHeaderBlock
        scopedTransactionIds={scopedTransactionIds}
        scopeLabel={scopeLabel}
        targetCount={targetTransactions.length}
        applicableCount={analysis.applicableCount}
        uncatCount={uncatCount}
        diffCount={diffCount}
        onClose={onClose}
      />

      {/* Section Tabs */}
      <div className="px-4 sm:px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
        <button
          type="button"
          onClick={() => setActiveSection("uncategorized")}
          className={`pb-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeSection === "uncategorized"
              ? "border-blue-600 text-blue-700 dark:text-blue-300"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          Uncategorized ({uncatCount.toLocaleString()})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("differing")}
          className={`pb-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
            activeSection === "differing"
              ? "border-blue-600 text-blue-700 dark:text-blue-300"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <span>Differing Assignments</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums ${
              diffCount > 0
                ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
            }`}
          >
            {diffCount.toLocaleString()}
          </span>
        </button>
      </div>

      {feedbackBanner && (
        <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {feedbackBanner}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Dismiss message"
            className="text-emerald-600 dark:text-emerald-400 hover:underline text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Strip & View Toggle */}
      <AutoCatSummaryStrip
        activeSection={activeSection}
        uncatCount={uncatCount}
        remainingUncategorized={remainingUncategorized}
        viewMode={viewMode}
        categoryGroupCount={categoryGroups.length}
        diffCount={diffCount}
        diffViewMode={diffViewMode}
        differingRuleGroupCount={differingRuleGroups.length}
        allDiffSelected={allDiffSelected}
        selectedDiffCount={selectedDiffIds.size}
        onChangeViewMode={setViewMode}
        onChangeDiffViewMode={setDiffViewMode}
        onToggleAllDiff={handleToggleAllDiff}
      />

      {/* Content Body */}
      <div className="flex-1 overflow-y-auto thin-scrollbar">
        {activeSection === "uncategorized" ? (
          <UncategorizedMatchesPanel
            uncatCount={uncatCount}
            diffCount={diffCount}
            viewMode={viewMode}
            categoryGroups={categoryGroups}
            displayedTransactions={displayedTransactions}
            categoryNames={categoryNames}
            tagMap={tagMap}
            currency={currency}
            safePage={safePage}
            totalPages={totalPages}
            totalListCount={activeTransactionList.length}
            onChangePage={setPage}
            onSwitchToDiffering={() => setActiveSection("differing")}
          />
        ) : (
          <DifferingMatchesPanel
            diffCount={diffCount}
            diffViewMode={diffViewMode}
            differingRuleGroups={differingRuleGroups}
            displayedTransactions={displayedTransactions}
            selectedDiffIds={selectedDiffIds}
            allDiffSelected={allDiffSelected}
            selectedRuleTargetByRuleId={selectedRuleTargetByRuleId}
            categoryNames={categoryNames}
            tagMap={tagMap}
            currency={currency}
            canUpdateRule={Boolean(onUpdateRule)}
            safePage={safePage}
            totalPages={totalPages}
            totalListCount={activeTransactionList.length}
            onChangePage={setPage}
            onToggleAllDiff={handleToggleAllDiff}
            onToggleDiffSelection={toggleDiffSelection}
            onSelectRuleTarget={(ruleId, catId) =>
              setSelectedRuleTargetByRuleId((prev) => ({
                ...prev,
                [ruleId]: catId,
              }))
            }
            onUpdateRuleCategory={handleUpdateRuleCategory}
            onApplyDiffering={handleApplyDiffering}
          />
        )}
      </div>

      {/* Footer */}
      <div className={`${MODAL_FOOTER} justify-end`}>
        <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN}>
          {analysis.applicableCount > 0 ? "Cancel" : "Close"}
        </button>

        {activeSection === "uncategorized" && uncatCount > 0 && (
          <button
            type="button"
            onClick={() =>
              onConfirm(
                applySelectedRuleMatches(
                  transactions,
                  analysis.uncategorizedMatches,
                ),
                uncatCount,
                {
                  keepOpen: false,
                  actionLabel: `Auto-categorize ${uncatCount} transaction${
                    uncatCount === 1 ? "" : "s"
                  }`,
                },
              )
            }
            className={`${MODAL_PRIMARY_BTN} inline-flex items-center gap-1.5 whitespace-nowrap`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {`Apply ${uncatCount.toLocaleString()} Categorization${uncatCount === 1 ? "" : "s"}`}
          </button>
        )}

        {activeSection === "differing" && diffCount > 0 && (
          <button
            type="button"
            onClick={applyAllDiffering}
            className={`${MODAL_PRIMARY_BTN} inline-flex items-center gap-1.5 whitespace-nowrap`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {selectedDiffIds.size > 0
              ? `Update ${selectedDiffIds.size.toLocaleString()} Selected`
              : `Update All ${diffCount.toLocaleString()}`}
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
