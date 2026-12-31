import type { Category, FlowType } from "../types/finance";
import { compareBaseStrings, compareLocaleStrings } from "./sortHelpers";

const CATEGORY_EMOJI_REGEX =
  /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Regional_Indicator}]|\uFE0E|\uFE0F|\u200D|\u20E3/gu;

export function normalizeCategorySortKey(name: string): string {
  return name.replace(CATEGORY_EMOJI_REGEX, "").replace(/\s+/g, " ").trim();
}

export function compareCategoryNames(a: string, b: string): number {
  if (a === b) return 0;
  const cleanA = normalizeCategorySortKey(a);
  const cleanB = normalizeCategorySortKey(b);
  return (
    compareBaseStrings(cleanA, cleanB) ||
    compareLocaleStrings(cleanA, cleanB) ||
    compareBaseStrings(a, b) ||
    compareLocaleStrings(a, b)
  );
}

export function compareCategoriesByName(a: Category, b: Category): number {
  return compareCategoryNames(a.name, b.name);
}

export interface GroupedFlowCategories {
  parents: Category[];
  childrenByParent: Map<string, Category[]>;
}

/**
 * Groups categories of a given flow into sorted top-level parents and sorted child lists.
 */
export function groupCategoriesByFlow(
  categories: Category[],
  flow: FlowType,
  filterChild?: (child: Category) => boolean,
): GroupedFlowCategories {
  const parents: Category[] = [];
  const childrenByParent = new Map<string, Category[]>();

  for (const cat of categories) {
    if (cat.type !== flow) continue;
    if (!cat.parentId) {
      parents.push(cat);
    } else {
      if (filterChild && !filterChild(cat)) continue;
      let list = childrenByParent.get(cat.parentId);
      if (!list) {
        list = [];
        childrenByParent.set(cat.parentId, list);
      }
      list.push(cat);
    }
  }

  parents.sort(compareCategoriesByName);
  for (const children of childrenByParent.values()) {
    children.sort(compareCategoriesByName);
  }

  return { parents, childrenByParent };
}

/**
 * Expands a list/set of selected category IDs to also include any child categories
 * whose parentId is present in the selection. Non-category sentinel IDs can be ignored
 * via `ignoredIds`.
 */
export function expandCategoryIdsWithDescendants(
  selectedIds: Iterable<string>,
  categories: Category[],
  ignoredIds?: ReadonlySet<string>,
): Set<string> {
  const expanded = new Set<string>();
  for (const id of selectedIds) {
    if (ignoredIds?.has(id)) continue;
    expanded.add(id);
  }

  if (expanded.size === 0) return expanded;

  for (const cat of categories) {
    if (cat.parentId && expanded.has(cat.parentId)) {
      expanded.add(cat.id);
    }
  }

  return expanded;
}

export function buildCategoryDisplayNameMap(
  categories: Category[],
): Map<string, string> {
  const byId = new Map<string, Category>();
  for (const cat of categories) {
    byId.set(cat.id, cat);
  }
  const names = new Map<string, string>();
  for (const cat of categories) {
    if (cat.parentId) {
      const parent = byId.get(cat.parentId);
      names.set(cat.id, parent ? `${parent.name} › ${cat.name}` : cat.name);
    } else {
      names.set(cat.id, cat.name);
    }
  }
  return names;
}

export function getCategoryDisplayName(
  categoryId: string | null,
  categories: Category[],
): string {
  if (!categoryId) return "Uncategorized";
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return "Uncategorized";
  if (cat.parentId) {
    const parent = categories.find((p) => p.id === cat.parentId);
    if (parent) return `${parent.name} › ${cat.name}`;
  }
  return cat.name;
}
