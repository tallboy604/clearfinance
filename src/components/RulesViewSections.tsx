import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Combine,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useId, useRef } from "react";
import type {
  CategorizationRule,
  Category,
  RuleMatchType,
  Tag,
} from "../types/finance";
import { getRuleKeywords } from "../utils/categorizer";
import {
  buildKeywordKeys,
  formatAppliesToLabel,
  formatMatchTypeLabel,
} from "../utils/rulesViewHelpers";
import { getTagColor } from "../utils/tags";
import { CategorySelect } from "./CategorySelect";
import { TodoBadge } from "./TodoMarker";

export interface KeywordListInputProps {
  keywords: string[];
  onChange: (next: string[]) => void;
  matchCount: number;
  matchType: RuleMatchType;
  autoFocusFirst?: boolean;
  keywordMatchCounts?: number[];
  hideHeaderMatchCount?: boolean;
}

export function KeywordListInput({
  keywords,
  onChange,
  matchCount,
  matchType,
  autoFocusFirst = false,
  keywordMatchCounts,
  hideHeaderMatchCount = false,
}: KeywordListInputProps) {
  const firstKwId = useId();
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const focusPendingIndex = useRef<number | null>(null);
  const nextRowIdRef = useRef(0);
  const rowIdsRef = useRef<string[]>([]);

  while (rowIdsRef.current.length < keywords.length) {
    nextRowIdRef.current += 1;
    rowIdsRef.current.push(`kw-input-${nextRowIdRef.current}`);
  }
  if (rowIdsRef.current.length > keywords.length) {
    rowIdsRef.current.length = keywords.length;
  }

  const hasAnyKeyword = keywords.some((k) => k.trim().length > 0);

  useEffect(() => {
    void keywords.length;
    if (focusPendingIndex.current !== null) {
      const target = inputRefs.current[focusPendingIndex.current];
      focusPendingIndex.current = null;
      target?.focus();
    }
  }, [keywords.length]);

  const handleUpdateAt = (index: number, value: string) => {
    const next = [...keywords];
    next[index] = value;
    onChange(next);
  };

  const handleRemoveAt = (index: number) => {
    if (keywords.length <= 1) {
      onChange([""]);
      return;
    }
    rowIdsRef.current.splice(index, 1);
    onChange(keywords.filter((_, i) => i !== index));
  };

  const handleAddKeyword = () => {
    focusPendingIndex.current = keywords.length;
    nextRowIdRef.current += 1;
    rowIdsRef.current.push(`kw-input-${nextRowIdRef.current}`);
    onChange([...keywords, ""]);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label
          htmlFor={firstKwId}
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
        >
          Keywords{" "}
          <span className="font-normal text-slate-400 dark:text-slate-500">
            (OR — matches any)
          </span>
        </label>
        {!hideHeaderMatchCount && hasAnyKeyword && (
          <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
            {matchCount.toLocaleString()} match{matchCount === 1 ? "" : "es"}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {keywords.map((kw, index) => {
          const kwCount = keywordMatchCounts?.[index];
          const showKwCount =
            typeof kwCount === "number" && kw.trim().length > 0;
          const rowKey = rowIdsRef.current[index] ?? `kw-fallback-${kw}`;
          const placeholder =
            matchType === "regex"
              ? "e.g., Direct Deposit.*Tax Refund"
              : index === 0
                ? "e.g., COSTCO"
                : "e.g., LOBLAWS";
          return (
            <div key={rowKey} className="flex items-center gap-1.5">
              {keywords.length > 1 && index > 0 && (
                <span className="w-6 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0 select-none">
                  OR
                </span>
              )}
              <input
                id={index === 0 ? firstKwId : undefined}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                required={index === 0 && !hasAnyKeyword}
                autoFocus={autoFocusFirst && index === 0}
                value={kw}
                onChange={(e) => handleUpdateAt(index, e.target.value)}
                placeholder={placeholder}
                aria-label={`Keyword ${index + 1}`}
                className="flex-1 min-w-0 min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {showKwCount && (
                <span
                  title={`${kwCount.toLocaleString()} transaction${
                    kwCount === 1 ? "" : "s"
                  } match "${kw.trim()}"`}
                  className="text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap px-1"
                >
                  {kwCount.toLocaleString()}{" "}
                  {kwCount === 1 ? "match" : "matches"}
                </span>
              )}
              {keywords.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveAt(index)}
                  aria-label={`Remove keyword ${index + 1}`}
                  title="Remove keyword"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleAddKeyword}
        className="mt-1.5 px-2 py-1 -ml-1 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Add keyword
      </button>
    </div>
  );
}

export function RuleKeywordChips({
  prefix,
  keywords,
  className = "font-mono text-slate-900 dark:text-slate-100",
  orClassName = "text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0",
}: {
  prefix: string;
  keywords: string[];
  className?: string;
  orClassName?: string;
}) {
  const keyed = buildKeywordKeys(prefix, keywords);
  return (
    <>
      {keyed.map(({ kw, key }, idx) => (
        <React.Fragment key={key}>
          {idx > 0 && <span className={orClassName}>OR</span>}
          <span className={className}>{kw}</span>
        </React.Fragment>
      ))}
    </>
  );
}

function getApplyButtonTitle(
  hasUncategorized: boolean,
  uncategorizedCount: number,
  applicableCount: number,
): string {
  if (hasUncategorized) {
    return `Apply rules (${uncategorizedCount.toLocaleString()} uncategorized match${
      uncategorizedCount === 1 ? "" : "es"
    })`;
  }
  if (applicableCount > 0) {
    return `Review ${applicableCount.toLocaleString()} differing assignment${
      applicableCount === 1 ? "" : "s"
    } (no uncategorized matches)`;
  }
  return "No rules can be applied to current transactions";
}

function getConflictButtonTitle(
  conflictTxCount: number,
  multiMatchCount: number,
): string {
  if (conflictTxCount > 0) {
    return `${conflictTxCount.toLocaleString()} transaction${
      conflictTxCount === 1 ? "" : "s"
    } match multiple rules with conflicting categories`;
  }
  if (multiMatchCount > 0) {
    return `${multiMatchCount.toLocaleString()} transaction${
      multiMatchCount === 1 ? "" : "s"
    } match multiple rules with the same category`;
  }
  return "Check for transactions matching multiple rules";
}

export function RulesHeaderToolbar({
  embedded,
  showRulesInfo,
  onToggleInfo,
  onRestoreDefaults,
  effectiveApplicableCount,
  effectiveUncategorizedMatchCount,
  onApply,
  conflictTxCount,
  multiMatchCount,
  conflictToolbarCount,
  onOpenConflicts,
  consolidationCount,
  onOpenConsolidate,
  onOpenAdd,
}: {
  embedded: boolean;
  showRulesInfo: boolean;
  onToggleInfo: () => void;
  onRestoreDefaults?: () => void;
  effectiveApplicableCount: number;
  effectiveUncategorizedMatchCount: number;
  onApply: () => void;
  conflictTxCount: number;
  multiMatchCount: number;
  conflictToolbarCount: number;
  onOpenConflicts: () => void;
  consolidationCount: number;
  onOpenConsolidate: () => void;
  onOpenAdd: () => void;
}) {
  const hasUncategorized = effectiveUncategorizedMatchCount > 0;
  const applyToneClass =
    effectiveApplicableCount === 0
      ? "text-slate-400 dark:text-slate-500 cursor-not-allowed"
      : hasUncategorized
        ? "text-blue-700 dark:text-blue-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs cursor-pointer"
        : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs cursor-pointer";
  const applySuffix = hasUncategorized
    ? ` (${effectiveUncategorizedMatchCount})`
    : "";

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center gap-2 ${
        embedded ? "sm:justify-end" : "sm:justify-between"
      }`}
    >
      {!embedded && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
              Automation Rules
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Match and categorize transactions automatically, top to bottom.{" "}
              <button
                type="button"
                onClick={onToggleInfo}
                aria-expanded={showRulesInfo}
                className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
              >
                <span>How rules run</span>
                {showRulesInfo ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </span>
          </div>
          {showRulesInfo && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
              Rules are evaluated in order from top to bottom. The first
              matching rule assigns its category—move specific merchants above
              broader keyword rules.
            </p>
          )}
        </div>
      )}

      <fieldset
        aria-label="Automation rule actions"
        className="inline-flex flex-wrap sm:flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 m-0 shrink-0"
      >
        <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
          Actions
        </span>
        <span
          aria-hidden="true"
          className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
        />

        {!embedded && onRestoreDefaults && (
          <button
            type="button"
            onClick={onRestoreDefaults}
            aria-label="Load Defaults"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="sm:hidden">Defaults</span>
            <span className="hidden sm:inline">Load Defaults</span>
          </button>
        )}
        <button
          type="button"
          disabled={effectiveApplicableCount === 0}
          onClick={onApply}
          aria-label={`Apply Rules${applySuffix}`}
          title={getApplyButtonTitle(
            hasUncategorized,
            effectiveUncategorizedMatchCount,
            effectiveApplicableCount,
          )}
          className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${applyToneClass}`}
        >
          <Sparkles
            className={`w-3.5 h-3.5 shrink-0 ${
              effectiveApplicableCount > 0 && !hasUncategorized
                ? "text-slate-500 dark:text-slate-400"
                : ""
            }`}
          />
          <span className="sm:hidden">Apply{applySuffix}</span>
          <span className="hidden sm:inline">Apply Rules{applySuffix}</span>
        </button>
        <button
          type="button"
          onClick={onOpenConflicts}
          aria-label={
            conflictToolbarCount > 0
              ? `Rule conflicts (${conflictToolbarCount})`
              : "Check rule conflicts"
          }
          title={getConflictButtonTitle(conflictTxCount, multiMatchCount)}
          className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
            conflictTxCount > 0
              ? "text-amber-700 dark:text-amber-300"
              : "text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-50"
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${
              conflictTxCount > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          />
          <span>
            Conflicts
            {conflictToolbarCount > 0 ? ` (${conflictToolbarCount})` : ""}
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenConsolidate}
          aria-label={`Consolidate rules (${consolidationCount})`}
          className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
        >
          <Combine className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span>
            Consolidate
            {consolidationCount > 0 ? ` (${consolidationCount})` : ""}
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenAdd}
          aria-label="Add Rule"
          className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Rule</span>
        </button>
      </fieldset>
    </div>
  );
}

export function RulesReviewBanner({
  onMarkReviewed,
}: {
  onMarkReviewed: () => void;
}) {
  return (
    <div className="bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <TodoBadge label="Todo" title="Review starter categorization rules" />
        <p className="text-xs text-slate-700 dark:text-slate-200">
          Review the starter merchant rules or add keywords for your recurring
          payees, then mark rules reviewed.
        </p>
      </div>
      <button
        type="button"
        onClick={onMarkReviewed}
        className="min-h-[30px] px-3 py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-amber-300/80 dark:border-amber-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>Mark rules reviewed</span>
      </button>
    </div>
  );
}

export function RulesFilterBar({
  isFilterExpanded,
  onToggleExpanded,
  filterSummary,
  hasActiveFilters,
  onResetFilters,
  filteredCount,
  totalCount,
  searchQuery,
  onChangeSearch,
  matchModeFilter,
  onChangeMatchMode,
  categories,
  categoryFilter,
  onChangeCategoryFilter,
}: {
  isFilterExpanded: boolean;
  onToggleExpanded: () => void;
  filterSummary: string;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  filteredCount: number;
  totalCount: number;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  matchModeFilter: "all" | RuleMatchType;
  onChangeMatchMode: (mode: "all" | RuleMatchType) => void;
  categories: Category[];
  categoryFilter: string;
  onChangeCategoryFilter: (next: string) => void;
}) {
  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isFilterExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer min-w-0"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[200px] sm:max-w-md">
            {filterSummary}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0">
            {isFilterExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex items-center gap-2.5 text-xs">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {hasActiveFilters
              ? `${filteredCount.toLocaleString()} of ${totalCount.toLocaleString()}`
              : `${totalCount.toLocaleString()} rule${totalCount === 1 ? "" : "s"}`}
          </span>
        </div>
      </div>

      {isFilterExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Filter rules by keyword or category…"
              aria-label="Filter automation rules"
              className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by match mode"
              value={matchModeFilter}
              onChange={(e) =>
                onChangeMatchMode(e.target.value as "all" | RuleMatchType)
              }
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
            >
              <option value="all">All modes</option>
              <option value="contains">Contains</option>
              <option value="startsWith">Starts with</option>
              <option value="regex">Regex</option>
            </select>

            <CategorySelect
              categories={categories}
              value={categoryFilter}
              onChange={(val) => onChangeCategoryFilter(val ?? "__ALL__")}
              includeAllOption
              allLabel="All categories"
              includeUncategorized={false}
              compact
              className="min-h-[36px] py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] rounded-xl max-w-[200px] cursor-pointer"
              ariaLabel="Filter rules by category"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function RulesEmptyState({
  hasAnyRules,
  onOpenAdd,
}: {
  hasAnyRules: boolean;
  onOpenAdd: () => void;
}) {
  if (hasAnyRules) {
    return (
      <div className="p-6 text-center text-xs text-slate-400">
        No automation rules match your current filter.
      </div>
    );
  }
  return (
    <div className="p-8 text-center space-y-3">
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
        <Sparkles className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          No automation rules created yet
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Create keyword or regex rules to automatically categorize transactions
          (for example, &quot;Groceries&quot;, &quot;Utilities&quot;, or
          &quot;Coffee&quot;). You can also create rules directly while editing
          transactions.
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenAdd}
        className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add Rule</span>
      </button>
    </div>
  );
}

export function RuleRow({
  rule,
  priorityIndex,
  totalRules,
  matchCount,
  categoryName,
  tagMap,
  isKeywordsExpanded,
  onToggleKeywordsExpanded,
  onUpdateRule,
  onEditRule,
  onMoveRule,
  onDeleteRule,
}: {
  rule: CategorizationRule;
  priorityIndex: number;
  totalRules: number;
  matchCount: number;
  categoryName: string;
  tagMap?: ReadonlyMap<string, { tag: Tag; index: number }>;
  isKeywordsExpanded: boolean;
  onToggleKeywordsExpanded: (ruleId: string) => void;
  onUpdateRule: (rule: CategorizationRule) => void;
  onEditRule: (rule: CategorizationRule) => void;
  onMoveRule: (
    ruleId: string,
    direction: "up" | "down" | "top" | "bottom",
  ) => void;
  onDeleteRule: (ruleId: string) => void;
}) {
  const ruleKeywords = getRuleKeywords(rule);
  const ruleKeywordsLabel = ruleKeywords.join(" OR ");
  const maxInlineKeywords = 3;
  const hasMoreKeywords = ruleKeywords.length > maxInlineKeywords;
  const visibleKeywords =
    hasMoreKeywords && !isKeywordsExpanded
      ? ruleKeywords.slice(0, maxInlineKeywords)
      : ruleKeywords;
  const disableUp = priorityIndex <= 0;
  const disableDown = priorityIndex === -1 || priorityIndex >= totalRules - 1;
  const appliesTo = rule.appliesTo ?? "all";
  const appliesToToneClass =
    appliesTo === "expense"
      ? "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70"
      : appliesTo === "income"
        ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70"
        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700";
  const ruleTags: Array<{ tag: Tag; index: number }> = [];
  if (tagMap && rule.tagIds) {
    for (const id of rule.tagIds) {
      const entry = tagMap.get(id);
      if (entry) ruleTags.push(entry);
    }
  }

  return (
    <div
      className={`px-3.5 py-1.5 flex items-center justify-between gap-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
        !rule.enabled ? "opacity-55" : ""
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <input
          type="checkbox"
          checked={rule.enabled}
          onChange={(e) => onUpdateRule({ ...rule, enabled: e.target.checked })}
          aria-label={`Enable rule ${ruleKeywordsLabel}`}
          className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer shrink-0"
        />
        <div className="relative min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-2.5 text-left group">
          <button
            type="button"
            onClick={() => onEditRule(rule)}
            aria-label={`Edit rule ${ruleKeywordsLabel}`}
            className="absolute inset-0 z-0 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
          <div className="relative pointer-events-none flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0 max-w-full">
            <span
              className={`px-1.5 py-0.2 rounded border text-[10px] font-medium shrink-0 self-center ${appliesToToneClass}`}
            >
              {formatAppliesToLabel(appliesTo)}
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
              {formatMatchTypeLabel(rule.matchType)}
            </span>
            <RuleKeywordChips
              prefix={rule.id}
              keywords={visibleKeywords}
              className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 max-w-full truncate"
            />
            {hasMoreKeywords && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleKeywordsExpanded(rule.id);
                }}
                aria-expanded={isKeywordsExpanded}
                className="relative z-10 pointer-events-auto ml-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer shrink-0"
              >
                {isKeywordsExpanded
                  ? "Show fewer"
                  : `+${ruleKeywords.length - maxInlineKeywords} more`}
              </button>
            )}
          </div>
          <p className="relative pointer-events-none text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-blue-600 dark:text-blue-400 font-medium">
              → {categoryName}
            </span>
            {ruleTags.map(({ tag, index }) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: getTagColor(tag, index) }}
                />
                <span className="truncate max-w-[110px]">{tag.name}</span>
              </span>
            ))}
            <span className="font-mono tabular-nums">
              ({matchCount.toLocaleString()}{" "}
              {matchCount === 1 ? "match" : "matches"})
            </span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:flex sm:items-center sm:justify-end gap-0.5 shrink-0">
        <button
          type="button"
          disabled={disableUp}
          onClick={() => onMoveRule(rule.id, "top")}
          title="Move rule to top"
          aria-label="Move rule to top"
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-2"
        >
          <ArrowUpToLine className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disableUp}
          onClick={() => onMoveRule(rule.id, "up")}
          title="Move rule up"
          aria-label="Move rule higher priority"
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-3"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onEditRule(rule)}
          title="Edit rule"
          aria-label={`Edit rule ${ruleKeywordsLabel}`}
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer sm:order-1"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disableDown}
          onClick={() => onMoveRule(rule.id, "bottom")}
          title="Move rule to bottom"
          aria-label="Move rule to bottom"
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-5"
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disableDown}
          onClick={() => onMoveRule(rule.id, "down")}
          title="Move rule down"
          aria-label="Move rule lower priority"
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-4"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteRule(rule.id)}
          title="Delete rule"
          aria-label="Delete rule"
          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer sm:order-6"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
