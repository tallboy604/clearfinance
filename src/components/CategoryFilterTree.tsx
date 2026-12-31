import type React from "react";
import { useMemo } from "react";
import type { Category, FlowType } from "../types/finance";
import { compareCategoriesByName } from "../utils/categories";

export const UNCATEGORIZED_FILTER_ID = "__UNCATEGORIZED__";

const EXPENSE_DOT_COLORS = [
  "#2563eb", // blue-600
  "#e11d48", // rose-600
  "#d97706", // amber-600
  "#7c3aed", // violet-600
  "#ea580c", // orange-600
  "#0891b2", // cyan-600
  "#db2777", // pink-600
  "#4f46e5", // indigo-600
  "#ca8a04", // yellow-600
  "#dc2626", // red-600
  "#0d9488", // teal-600
  "#64748b", // slate-500
  "#3b82f6", // blue-500
  "#f43f5e", // rose-500
  "#f59e0b", // amber-500
  "#8b5cf6", // violet-500
];

const INCOME_DOT_COLORS = [
  "#059669", // emerald-600
  "#0284c7", // sky-600
  "#0d9488", // teal-600
  "#2563eb", // blue-600
  "#4f46e5", // indigo-600
  "#0891b2", // cyan-600
  "#10b981", // emerald-500
  "#38bdf8", // sky-400
  "#6366f1", // indigo-500
  "#14b8a6", // teal-500
];

const EXCLUDED_DOT_COLOR = "#64748b"; // slate-500

export function filterButtonClass(
  state: "selected" | "partial" | "unselected",
  compact = false,
): string {
  const size = compact
    ? "min-h-[28px] px-2 py-0.5 text-[11px] rounded-lg"
    : "min-h-[32px] px-2.5 py-1 text-xs rounded-xl";

  if (state === "selected") {
    return `${size} border font-medium bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/80 transition-colors cursor-pointer select-none`;
  }
  if (state === "partial") {
    return `${size} border font-medium bg-blue-50/45 dark:bg-blue-950/25 border-blue-200 dark:border-blue-900 text-blue-700/80 dark:text-blue-300/80 hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition-colors cursor-pointer select-none`;
  }
  return `${size} border font-medium bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer select-none`;
}

export function getFilterCategoryIds(
  categories: Category[],
  options?: { includeExcluded?: boolean; includeUncategorized?: boolean },
): Set<string> {
  const includeExcluded = options?.includeExcluded ?? true;
  const includeUncategorized = options?.includeUncategorized ?? true;
  const ids = new Set<string>();
  for (const c of categories) {
    if (!includeExcluded && c.type === "excluded") continue;
    ids.add(c.id);
  }
  if (includeUncategorized) {
    ids.add(UNCATEGORIZED_FILTER_ID);
  }
  return ids;
}

interface CategoryFilterTreeProps {
  categories: Category[];
  selectedCategoryIds: Set<string>;
  onChangeCategoryIds: (next: Set<string>) => void;
  includeExcluded?: boolean;
  includeUncategorized?: boolean;
}

function assignCategoryFlowColors(
  parents: Category[],
  palette: string[],
  childrenByParent: Map<string, Category[]>,
  colors: Map<string, string>,
): void {
  let idx = 0;
  const walkChildren = (parentId: string) => {
    for (const ch of childrenByParent.get(parentId) ?? []) {
      colors.set(ch.id, palette[idx % palette.length]);
      idx += 1;
      walkChildren(ch.id);
    }
  };
  for (const p of parents) {
    colors.set(p.id, palette[idx % palette.length]);
    idx += 1;
  }
  for (const p of parents) {
    walkChildren(p.id);
  }
}

function buildCategoryFilterTreeData(
  categories: Category[],
  includeExcluded: boolean,
  includeUncategorized: boolean,
) {
  const childrenByParent = new Map<string, Category[]>();
  const incomeParents: Category[] = [];
  const expenseParents: Category[] = [];
  const excludedParents: Category[] = [];
  const allCategoryIds = new Set<string>();

  for (const c of categories) {
    if (!includeExcluded && c.type === "excluded") continue;
    allCategoryIds.add(c.id);
    if (c.parentId) {
      const list = childrenByParent.get(c.parentId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    } else if (c.type === "income") {
      incomeParents.push(c);
    } else if (c.type === "expense") {
      expenseParents.push(c);
    } else if (c.type === "excluded") {
      excludedParents.push(c);
    }
  }
  if (includeUncategorized) {
    allCategoryIds.add(UNCATEGORIZED_FILTER_ID);
  }

  incomeParents.sort(compareCategoriesByName);
  expenseParents.sort(compareCategoriesByName);
  excludedParents.sort(compareCategoriesByName);
  for (const [, list] of childrenByParent) {
    list.sort(compareCategoriesByName);
  }

  const colorByCatId = new Map<string, string>();
  assignCategoryFlowColors(
    expenseParents,
    EXPENSE_DOT_COLORS,
    childrenByParent,
    colorByCatId,
  );
  assignCategoryFlowColors(
    incomeParents,
    INCOME_DOT_COLORS,
    childrenByParent,
    colorByCatId,
  );
  for (const p of excludedParents) {
    colorByCatId.set(p.id, EXCLUDED_DOT_COLOR);
    for (const ch of childrenByParent.get(p.id) ?? []) {
      colorByCatId.set(ch.id, EXCLUDED_DOT_COLOR);
    }
  }

  return {
    incomeParents,
    expenseParents,
    excludedParents,
    childrenByParent,
    colorByCatId,
    allCategoryIds,
  };
}

export function CategoryFilterTree({
  categories,
  selectedCategoryIds,
  onChangeCategoryIds,
  includeExcluded = true,
  includeUncategorized = true,
}: CategoryFilterTreeProps) {
  const {
    incomeParents,
    expenseParents,
    excludedParents,
    childrenByParent,
    colorByCatId,
    allCategoryIds,
  } = useMemo(
    () =>
      buildCategoryFilterTreeData(
        categories,
        includeExcluded,
        includeUncategorized,
      ),
    [categories, includeExcluded, includeUncategorized],
  );

  const totalCategoryCount = allCategoryIds.size;
  const selectedCategoryCount = useMemo(() => {
    let count = 0;
    for (const id of allCategoryIds) {
      if (selectedCategoryIds.has(id)) count += 1;
    }
    return count;
  }, [allCategoryIds, selectedCategoryIds]);

  const getSubtreeIds = (catId: string): string[] => {
    const result = [catId];
    const children = childrenByParent.get(catId);
    if (children) {
      for (const ch of children) {
        result.push(...getSubtreeIds(ch.id));
      }
    }
    return result;
  };

  const toggleCategoryBranch = (catId: string) => {
    const subtreeIds = getSubtreeIds(catId);
    const next = new Set(selectedCategoryIds);
    const allSelected = subtreeIds.every((id) => next.has(id));
    if (allSelected) {
      for (const id of subtreeIds) next.delete(id);
    } else {
      for (const id of subtreeIds) next.add(id);
    }
    onChangeCategoryIds(next);
  };

  const toggleSingleCategory = (catId: string) => {
    const next = new Set(selectedCategoryIds);
    if (next.has(catId)) {
      next.delete(catId);
    } else {
      next.add(catId);
    }
    onChangeCategoryIds(next);
  };

  const selectAllCategories = () =>
    onChangeCategoryIds(new Set(allCategoryIds));
  const clearAllCategories = () => onChangeCategoryIds(new Set());

  const selectAllInFlow = (flow: FlowType) => {
    const next = new Set(selectedCategoryIds);
    for (const c of categories) {
      if (c.type === flow) next.add(c.id);
    }
    onChangeCategoryIds(next);
  };

  const clearAllInFlow = (flow: FlowType) => {
    const next = new Set(selectedCategoryIds);
    for (const c of categories) {
      if (c.type === flow) next.delete(c.id);
    }
    onChangeCategoryIds(next);
  };

  const flattenDescendants = (parentId: string): Category[] => {
    const result: Category[] = [];
    for (const ch of childrenByParent.get(parentId) ?? []) {
      result.push(ch);
      result.push(...flattenDescendants(ch.id));
    }
    return result;
  };

  const isUncategorizedSelected = selectedCategoryIds.has(
    UNCATEGORIZED_FILTER_ID,
  );

  return (
    <div className="space-y-2.5">
      {/* Header Row matching Categories by Month filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Select categories or individual subcategories
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            ({selectedCategoryCount}/{totalCategoryCount} selected)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <button
            type="button"
            onClick={selectAllCategories}
            className="px-1.5 py-0.5 rounded font-medium text-blue-600 dark:text-blue-400 hover:underline transition-colors cursor-pointer"
          >
            All
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={clearAllCategories}
            className="px-1.5 py-0.5 rounded font-medium text-slate-500 dark:text-slate-400 hover:underline transition-colors cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Flow-Grouped Compact Horizontal-Wrap Grids */}
      <div className="space-y-2.5">
        <CategoryFlowSection
          title="Expenses"
          flow="expense"
          parents={expenseParents}
          emptyLabel="No expense categories"
          selectedCategoryIds={selectedCategoryIds}
          colorByCatId={colorByCatId}
          getSubtreeIds={getSubtreeIds}
          flattenDescendants={flattenDescendants}
          onToggleBranch={toggleCategoryBranch}
          onToggleSingle={toggleSingleCategory}
          onSelectAllInFlow={selectAllInFlow}
          onClearAllInFlow={clearAllInFlow}
        />
        <CategoryFlowSection
          title="Income"
          flow="income"
          parents={incomeParents}
          emptyLabel="No income categories"
          selectedCategoryIds={selectedCategoryIds}
          colorByCatId={colorByCatId}
          getSubtreeIds={getSubtreeIds}
          flattenDescendants={flattenDescendants}
          onToggleBranch={toggleCategoryBranch}
          onToggleSingle={toggleSingleCategory}
          onSelectAllInFlow={selectAllInFlow}
          onClearAllInFlow={clearAllInFlow}
        />
        {(includeExcluded || includeUncategorized) && (
          <CategoryFlowSection
            title={includeExcluded ? "Excluded & Other" : "Other"}
            flow="excluded"
            parents={includeExcluded ? excludedParents : []}
            emptyLabel="No other categories"
            selectedCategoryIds={selectedCategoryIds}
            colorByCatId={colorByCatId}
            getSubtreeIds={getSubtreeIds}
            flattenDescendants={flattenDescendants}
            onToggleBranch={toggleCategoryBranch}
            onToggleSingle={toggleSingleCategory}
            onSelectAllInFlow={selectAllInFlow}
            onClearAllInFlow={clearAllInFlow}
            extraContent={
              includeUncategorized ? (
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      toggleSingleCategory(UNCATEGORIZED_FILTER_ID)
                    }
                    className={`${filterButtonClass(
                      isUncategorizedSelected ? "selected" : "unselected",
                      false,
                    )} inline-flex items-center gap-1.5 text-left`}
                  >
                    <span
                      className={`w-2 h-2 rounded-xs shrink-0 ${
                        isUncategorizedSelected ? "" : "opacity-45"
                      }`}
                      style={{ backgroundColor: EXCLUDED_DOT_COLOR }}
                    />
                    <span>Uncategorized</span>
                  </button>
                </div>
              ) : undefined
            }
          />
        )}
      </div>
    </div>
  );
}

interface CategoryBranchGroupProps {
  parent: Category;
  descendants: Category[];
  subtreeIds: string[];
  selectedCategoryIds: Set<string>;
  colorByCatId: Map<string, string>;
  onToggleBranch: (catId: string) => void;
  onToggleSingle: (catId: string) => void;
}

function CategoryBranchGroup({
  parent,
  descendants,
  subtreeIds,
  selectedCategoryIds,
  colorByCatId,
  onToggleBranch,
  onToggleSingle,
}: CategoryBranchGroupProps) {
  const hasChildren = descendants.length > 0;
  const selectedInSubtree = subtreeIds.filter((id) =>
    selectedCategoryIds.has(id),
  ).length;
  const parentState: "selected" | "partial" | "unselected" =
    selectedInSubtree === subtreeIds.length
      ? "selected"
      : selectedInSubtree > 0
        ? "partial"
        : "unselected";
  const parentColor = colorByCatId.get(parent.id) ?? EXCLUDED_DOT_COLOR;

  return (
    <div className="space-y-1.5">
      <div>
        <button
          type="button"
          onClick={() =>
            hasChildren ? onToggleBranch(parent.id) : onToggleSingle(parent.id)
          }
          title={
            hasChildren
              ? `${parent.name} (${selectedInSubtree}/${subtreeIds.length} selected)`
              : parent.name
          }
          className={`${filterButtonClass(parentState, false)} inline-flex items-center gap-1.5 text-left`}
        >
          <span
            className={`w-2 h-2 rounded-xs shrink-0 ${
              parentState === "unselected" ? "opacity-45" : ""
            }`}
            style={{ backgroundColor: parentColor }}
          />
          <span className="truncate max-w-[180px]">{parent.name}</span>
          {hasChildren && (
            <span className="text-[10px] font-mono tabular-nums opacity-70 shrink-0">
              {selectedInSubtree}/{subtreeIds.length}
            </span>
          )}
        </button>
      </div>

      {hasChildren && (
        <div className="ml-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-700/80 flex flex-wrap gap-1.5">
          {descendants.map((ch) => {
            const isSelected = selectedCategoryIds.has(ch.id);
            const chColor = colorByCatId.get(ch.id) ?? parentColor;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onToggleSingle(ch.id)}
                title={`${parent.name} › ${ch.name} (${isSelected ? "Selected" : "Unselected"})`}
                className={`${filterButtonClass(isSelected ? "selected" : "unselected", true)} inline-flex items-center gap-1.5 text-left`}
              >
                <span
                  className={`w-2 h-2 rounded-xs shrink-0 ${isSelected ? "" : "opacity-45"}`}
                  style={{ backgroundColor: chColor }}
                />
                <span className="truncate max-w-[180px]">{ch.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CategoryFlowSectionProps {
  title: string;
  flow: FlowType;
  parents: Category[];
  emptyLabel: string;
  selectedCategoryIds: Set<string>;
  colorByCatId: Map<string, string>;
  getSubtreeIds: (catId: string) => string[];
  flattenDescendants: (parentId: string) => Category[];
  onToggleBranch: (catId: string) => void;
  onToggleSingle: (catId: string) => void;
  onSelectAllInFlow: (flow: FlowType) => void;
  onClearAllInFlow: (flow: FlowType) => void;
  extraContent?: React.ReactNode;
}

function CategoryFlowSection({
  title,
  flow,
  parents,
  emptyLabel,
  selectedCategoryIds,
  colorByCatId,
  getSubtreeIds,
  flattenDescendants,
  onToggleBranch,
  onToggleSingle,
  onSelectAllInFlow,
  onClearAllInFlow,
  extraContent,
}: CategoryFlowSectionProps) {
  return (
    <div className="space-y-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 first:pt-0 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          {title}
        </span>
        {parents.length > 0 && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSelectAllInFlow(flow)}
              className="px-1 py-0.5 rounded font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Select all
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onClearAllInFlow(flow)}
              className="px-1 py-0.5 rounded font-medium text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {parents.length > 0 || extraContent ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
          {parents.map((p) => {
            const descendants = flattenDescendants(p.id);
            const subtreeIds =
              descendants.length > 0 ? getSubtreeIds(p.id) : [p.id];
            return (
              <CategoryBranchGroup
                key={p.id}
                parent={p}
                descendants={descendants}
                subtreeIds={subtreeIds}
                selectedCategoryIds={selectedCategoryIds}
                colorByCatId={colorByCatId}
                onToggleBranch={onToggleBranch}
                onToggleSingle={onToggleSingle}
              />
            );
          })}
          {extraContent}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400">{emptyLabel}</p>
      )}
    </div>
  );
}
