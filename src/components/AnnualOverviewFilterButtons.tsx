import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Category, Tag } from "../types/finance";
import type { MonthSlot, ReportPeriod } from "../utils/dateRange";
import { compareTagsByName, getTagColor } from "../utils/tags";
import {
  CategoryFilterTree,
  filterButtonClass,
  getFilterCategoryIds,
  UNCATEGORIZED_FILTER_ID,
} from "./CategoryFilterTree";
import { ReportPeriodSelector } from "./ReportPeriodSelector";

export { UNCATEGORIZED_FILTER_ID };
export const UNTAGGED_TAG_FILTER_ID = "__UNTAGGED_TAG__";

interface AnnualOverviewFilterButtonsProps {
  monthSlots?: MonthSlot[];
  reportPeriod?: ReportPeriod;
  onChangeReportPeriod?: (period: ReportPeriod) => void;
  availableYears?: number[];
  periodLabel?: string;
  categories: Category[];
  selectedCategoryIds: Set<string>;
  onChangeCategoryIds: (next: Set<string>) => void;
  tags?: Tag[];
  selectedTagIds?: Set<string>;
  onChangeTagIds?: (next: Set<string>) => void;
  selectedMonths: Set<number>;
  onChangeMonths: (next: Set<number>) => void;
  transactionCount: number;
  hasExcludedInFilter: boolean;
}

function buildOverviewFilterSummary(params: {
  periodLabel?: string;
  isAllCategoriesSelected: boolean;
  isAllTagsSelected: boolean;
  hasTagFilter: boolean;
  selectedCategoryCount: number;
  totalCategoryCount: number;
  selectedTagCount: number;
  totalTagCount: number;
}): string {
  const parts: string[] = [];
  if (params.periodLabel) parts.push(params.periodLabel);
  if (params.isAllCategoriesSelected && params.isAllTagsSelected) {
    parts.push(
      params.hasTagFilter ? "All categories · All tags" : "All categories",
    );
  } else {
    parts.push(
      `${params.selectedCategoryCount}/${params.totalCategoryCount} categories`,
    );
    if (params.hasTagFilter) {
      parts.push(`${params.selectedTagCount}/${params.totalTagCount} tags`);
    }
  }
  return parts.join(" · ");
}

interface TagFilterSectionProps {
  sortedTags: Tag[];
  selectedTagIds: Set<string>;
  selectedTagCount: number;
  totalTagCount: number;
  allTagKeys: Set<string>;
  onChangeTagIds: (next: Set<string>) => void;
  onToggleTagKey: (key: string) => void;
}

function TagFilterSection({
  sortedTags,
  selectedTagIds,
  selectedTagCount,
  totalTagCount,
  allTagKeys,
  onChangeTagIds,
  onToggleTagKey,
}: TagFilterSectionProps) {
  const untaggedSelected = selectedTagIds.has(UNTAGGED_TAG_FILTER_ID);
  return (
    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tags
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            ({selectedTagCount}/{totalTagCount} selected)
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => onChangeTagIds(new Set(allTagKeys))}
            className="px-2 py-0.5 rounded text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline transition-colors cursor-pointer"
          >
            All
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => onChangeTagIds(new Set())}
            className="px-2 py-0.5 rounded text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:underline transition-colors cursor-pointer"
          >
            None
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {sortedTags.map((tag, idx) => {
          const isSelected = selectedTagIds.has(tag.id);
          return (
            <button
              key={tag.id}
              type="button"
              onClick={() => onToggleTagKey(tag.id)}
              className={`${filterButtonClass(isSelected ? "selected" : "unselected", true)} inline-flex items-center gap-1.5`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? "" : "opacity-45"}`}
                style={{ backgroundColor: getTagColor(tag, idx) }}
              />
              <span className="truncate max-w-[160px]">{tag.name}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onToggleTagKey(UNTAGGED_TAG_FILTER_ID)}
          className={`${filterButtonClass(untaggedSelected ? "selected" : "unselected", true)} inline-flex items-center gap-1.5`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 bg-slate-500 ${untaggedSelected ? "" : "opacity-45"}`}
          />
          <span>Untagged</span>
        </button>
      </div>
    </div>
  );
}

export function AnnualOverviewFilterButtons({
  monthSlots,
  reportPeriod,
  onChangeReportPeriod,
  availableYears = [],
  periodLabel,
  categories,
  selectedCategoryIds,
  onChangeCategoryIds,
  tags = [],
  selectedTagIds,
  onChangeTagIds,
  selectedMonths,
  onChangeMonths,
  transactionCount,
  hasExcludedInFilter,
}: AnnualOverviewFilterButtonsProps) {
  // Collapsible filter panel (collapsed by default)
  const [isExpanded, setIsExpanded] = useState(false);

  const slots = useMemo<MonthSlot[]>(() => monthSlots ?? [], [monthSlots]);

  const allMonthIndices = useMemo(() => slots.map((_, idx) => idx), [slots]);

  const allCategoryIds = useMemo(
    () =>
      getFilterCategoryIds(categories, {
        includeExcluded: true,
        includeUncategorized: true,
      }),
    [categories],
  );

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);

  const allTagKeys = useMemo(() => {
    const keys = new Set<string>(sortedTags.map((t) => t.id));
    keys.add(UNTAGGED_TAG_FILTER_ID);
    return keys;
  }, [sortedTags]);

  const hasTagFilter =
    sortedTags.length > 0 && Boolean(selectedTagIds) && Boolean(onChangeTagIds);

  const totalCategoryCount = allCategoryIds.size;
  const selectedCategoryCount = useMemo(() => {
    let count = 0;
    for (const id of allCategoryIds) {
      if (selectedCategoryIds.has(id)) count += 1;
    }
    return count;
  }, [allCategoryIds, selectedCategoryIds]);

  const totalTagCount = allTagKeys.size;
  const selectedTagCount = useMemo(() => {
    if (!selectedTagIds) return totalTagCount;
    let count = 0;
    for (const key of allTagKeys) {
      if (selectedTagIds.has(key)) count += 1;
    }
    return count;
  }, [allTagKeys, selectedTagIds, totalTagCount]);

  const isAllCategoriesSelected = selectedCategoryCount >= totalCategoryCount;
  const isAllTagsSelected = !hasTagFilter || selectedTagCount >= totalTagCount;
  const hasActiveFilters = !isAllCategoriesSelected || !isAllTagsSelected;

  const toggleTagKey = (key: string) => {
    if (!selectedTagIds || !onChangeTagIds) return;
    const next = new Set(selectedTagIds);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    onChangeTagIds(next);
  };

  const resetAllFilters = () => {
    if (
      allMonthIndices.length > 0 &&
      selectedMonths.size < allMonthIndices.length
    ) {
      onChangeMonths(new Set(allMonthIndices));
    }
    onChangeCategoryIds(new Set(allCategoryIds));
    if (onChangeTagIds) {
      onChangeTagIds(new Set(allTagKeys));
    }
  };

  const summaryText = buildOverviewFilterSummary({
    periodLabel,
    isAllCategoriesSelected,
    isAllTagsSelected,
    hasTagFilter,
    selectedCategoryCount,
    totalCategoryCount,
    selectedTagCount,
    totalTagCount,
  });

  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Collapsible Header Bar */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {summaryText}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}

          {hasExcludedInFilter && (
            <span className="text-[11px] text-amber-700 dark:text-amber-400 hidden sm:inline">
              Excluded categories omitted from cashflow sums
            </span>
          )}

          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
            {transactionCount.toLocaleString()} transaction
            {transactionCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {/* Expandable Filter Content */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-3 bg-white dark:bg-[#161D22]">
          {reportPeriod && onChangeReportPeriod && (
            <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800/80 space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Date Range
              </span>
              <ReportPeriodSelector
                period={reportPeriod}
                availableYears={availableYears}
                onChangePeriod={onChangeReportPeriod}
                ariaLabel="Select overview report date range"
              />
            </div>
          )}

          {/* Category Tree Filter Section */}
          <div>
            <CategoryFilterTree
              categories={categories}
              selectedCategoryIds={selectedCategoryIds}
              onChangeCategoryIds={onChangeCategoryIds}
              includeExcluded={true}
              includeUncategorized={true}
            />
          </div>

          {/* Tag Filter Section */}
          {hasTagFilter && selectedTagIds && onChangeTagIds && (
            <TagFilterSection
              sortedTags={sortedTags}
              selectedTagIds={selectedTagIds}
              selectedTagCount={selectedTagCount}
              totalTagCount={totalTagCount}
              allTagKeys={allTagKeys}
              onChangeTagIds={onChangeTagIds}
              onToggleTagKey={toggleTagKey}
            />
          )}
        </div>
      )}
    </div>
  );
}
