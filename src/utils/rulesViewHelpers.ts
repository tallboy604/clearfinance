import type {
  CategorizationRule,
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Transaction,
} from "../types/finance";
import {
  compileRule,
  doesPreparedRuleMatch,
  getRuleKeywords,
  type MultiRuleTransactionMatch,
  matchTransactionAgainstPreparedRules,
  type PreparedRule,
  prepareRules,
  type RuleConflictGroup,
  type RuleConsolidationCandidate,
} from "./categorizer";

export const MATCHES_PAGE_SIZE = 75;

export interface NormalizedTransaction {
  trimmed: string;
  lower: string;
  amount: number;
}

export type EditMatchStatusFilter =
  "all" | "target" | "uncategorized" | "different";

export type ConflictScope = "conflicts" | "all";
export type ConflictViewMode = "groups" | "transactions";

export function formatAppliesToLabel(appliesTo: RuleAppliesTo): string {
  if (appliesTo === "expense") return "Expense";
  if (appliesTo === "income") return "Income";
  return "All";
}

export function formatMatchTypeLabel(matchType: RuleMatchType): string {
  if (matchType === "contains") return "Contains";
  if (matchType === "startsWith") return "Starts with";
  return "Regex";
}

export function toggleStringInSet(
  prev: Set<string>,
  value: string,
): Set<string> {
  const next = new Set(prev);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export function buildKeywordKeys(
  prefix: string,
  keywords: string[],
): Array<{ kw: string; key: string }> {
  const seen = new Map<string, number>();
  return keywords.map((kw) => {
    const count = (seen.get(kw) ?? 0) + 1;
    seen.set(kw, count);
    const key = count === 1 ? `${prefix}-${kw}` : `${prefix}-${kw}#${count}`;
    return { kw, key };
  });
}

export function normalizeTransactions(
  transactions: Transaction[],
): NormalizedTransaction[] {
  return transactions.map((tx) => {
    const trimmed = tx.description.trim();
    return {
      trimmed,
      lower: trimmed.toLowerCase(),
      amount: tx.amount,
    };
  });
}

export function isPreparedRuleEmpty(prep: PreparedRule): boolean {
  if (prep.matchType === "regex") {
    return !prep.regexes || prep.regexes.length === 0;
  }
  return !prep.terms || prep.terms.length === 0;
}

export function countPreparedMatches(
  prep: PreparedRule,
  normalizedTxs: NormalizedTransaction[],
): number {
  if (normalizedTxs.length === 0 || isPreparedRuleEmpty(prep)) return 0;
  let count = 0;
  for (let i = 0; i < normalizedTxs.length; i += 1) {
    const tx = normalizedTxs[i];
    if (doesPreparedRuleMatch(prep, tx.trimmed, tx.lower, tx.amount)) {
      count += 1;
    }
  }
  return count;
}

export function buildRuleFilterSummary(params: {
  hasActiveFilters: boolean;
  searchQuery: string;
  matchModeFilter: "all" | RuleMatchType;
  activeCategoryFilter: string | null;
  categoryDisplayNameMap: Map<string, string>;
}): string {
  const {
    hasActiveFilters,
    searchQuery,
    matchModeFilter,
    activeCategoryFilter,
    categoryDisplayNameMap,
  } = params;
  if (!hasActiveFilters) return "All rules";
  const parts: string[] = [];
  const trimmed = searchQuery.trim();
  if (trimmed) parts.push(`"${trimmed}"`);
  if (matchModeFilter !== "all") {
    parts.push(formatMatchTypeLabel(matchModeFilter));
  }
  if (activeCategoryFilter) {
    parts.push(categoryDisplayNameMap.get(activeCategoryFilter) ?? "Category");
  }
  return parts.join(" · ");
}

export function matchesRuleFilter(
  rule: CategorizationRule,
  matchModeFilter: "all" | RuleMatchType,
  filterCategoryScope: Set<string> | null,
  lowerQuery: string,
  categoryDisplayNameMap: Map<string, string>,
): boolean {
  if (matchModeFilter !== "all" && rule.matchType !== matchModeFilter) {
    return false;
  }
  if (filterCategoryScope && !filterCategoryScope.has(rule.categoryId)) {
    return false;
  }
  if (!lowerQuery) return true;
  const catName = (
    categoryDisplayNameMap.get(rule.categoryId) ?? "Uncategorized"
  ).toLowerCase();
  return (
    getRuleKeywords(rule).some((kw) => kw.toLowerCase().includes(lowerQuery)) ||
    catName.includes(lowerQuery)
  );
}

function matchesEditStatus(
  txCategoryId: string | null,
  statusFilter: EditMatchStatusFilter,
  editCategoryId: string | null,
): boolean {
  if (statusFilter === "target") return txCategoryId === editCategoryId;
  if (statusFilter === "uncategorized") return txCategoryId === null;
  if (statusFilter === "different") {
    return txCategoryId !== null && txCategoryId !== editCategoryId;
  }
  return true;
}

export function matchesEditTxFilter(
  tx: Transaction,
  statusFilter: EditMatchStatusFilter,
  editCategoryId: string | null,
  lowerQuery: string,
  categoryDisplayNameMap: Map<string, string>,
): boolean {
  if (!matchesEditStatus(tx.categoryId, statusFilter, editCategoryId)) {
    return false;
  }
  if (!lowerQuery) return true;
  const catName = tx.categoryId
    ? (
        categoryDisplayNameMap.get(tx.categoryId) ?? "Uncategorized"
      ).toLowerCase()
    : "uncategorized";
  return (
    tx.description.toLowerCase().includes(lowerQuery) ||
    tx.account.toLowerCase().includes(lowerQuery) ||
    tx.date.includes(lowerQuery) ||
    catName.includes(lowerQuery)
  );
}

function doesRuleMatchQuery(
  rule: CategorizationRule,
  lowerQuery: string,
  categoryDisplayNameMap: Map<string, string>,
): boolean {
  const catName = (
    categoryDisplayNameMap.get(rule.categoryId) ?? "Uncategorized"
  ).toLowerCase();
  return (
    catName.includes(lowerQuery) ||
    getRuleKeywords(rule).some((kw) => kw.toLowerCase().includes(lowerQuery))
  );
}

export function matchesConflictGroupFilter(
  group: RuleConflictGroup,
  scope: ConflictScope,
  lowerQuery: string,
  categoryDisplayNameMap: Map<string, string>,
): boolean {
  if (scope === "conflicts" && !group.hasCategoryConflict) return false;
  if (!lowerQuery) return true;
  if (
    group.rules.some((r) =>
      doesRuleMatchQuery(r, lowerQuery, categoryDisplayNameMap),
    )
  ) {
    return true;
  }
  return group.transactions.some((tx) =>
    tx.description.toLowerCase().includes(lowerQuery),
  );
}

export function matchesConflictTxFilter(
  match: MultiRuleTransactionMatch,
  scope: ConflictScope,
  lowerQuery: string,
  categoryDisplayNameMap: Map<string, string>,
): boolean {
  if (scope === "conflicts" && !match.hasCategoryConflict) return false;
  if (!lowerQuery) return true;
  const tx = match.transaction;
  if (
    tx.description.toLowerCase().includes(lowerQuery) ||
    tx.account.toLowerCase().includes(lowerQuery) ||
    tx.date.includes(lowerQuery)
  ) {
    return true;
  }
  return match.matchedRules.some((r) =>
    doesRuleMatchQuery(r, lowerQuery, categoryDisplayNameMap),
  );
}

function doesMovedRuleStealTx(
  movedUpRules: PreparedRule[],
  basePriority: number,
  norm: NormalizedTransaction,
): boolean {
  return movedUpRules.some(
    (prep) =>
      prep.rule.priority > basePriority &&
      doesPreparedRuleMatch(prep, norm.trimmed, norm.lower, norm.amount),
  );
}

function countCandidateShiftImpact(
  candidate: RuleConsolidationCandidate,
  sortedRules: CategorizationRule[],
  baselineMatches: Array<CategorizationRule | null>,
  normalizedTxs: NormalizedTransaction[],
): number {
  if (!candidate.enabled) return 0;
  const minP = candidate.sourceRules[0].priority;
  const maxP = candidate.sourceRules[candidate.sourceRules.length - 1].priority;
  const hasInterveningRule = sortedRules.some(
    (r) =>
      r.enabled &&
      r.priority > minP &&
      r.priority < maxP &&
      r.categoryId !== candidate.categoryId,
  );
  if (!hasInterveningRule) return 0;

  const movedUpRules = candidate.sourceRules.slice(1).map(compileRule);
  let affected = 0;
  for (let i = 0; i < normalizedTxs.length; i += 1) {
    const baseMatch = baselineMatches[i];
    const inRange =
      baseMatch &&
      baseMatch.categoryId !== candidate.categoryId &&
      baseMatch.priority > minP &&
      baseMatch.priority < maxP;
    if (!inRange) continue;
    if (
      doesMovedRuleStealTx(movedUpRules, baseMatch.priority, normalizedTxs[i])
    ) {
      affected += 1;
    }
  }
  return affected;
}

export function computePriorityShiftImpacts(
  transactions: Transaction[],
  normalizedTxs: NormalizedTransaction[],
  consolidationCandidates: RuleConsolidationCandidate[],
  sortedRules: CategorizationRule[],
  categories: Category[],
): Map<string, number> {
  const impacts = new Map<string, number>();
  if (transactions.length === 0 || consolidationCandidates.length === 0) {
    return impacts;
  }
  const baselinePrepared = prepareRules(sortedRules, categories);
  const baselineMatches = transactions.map((tx) =>
    matchTransactionAgainstPreparedRules(
      tx.description,
      tx.amount,
      baselinePrepared,
    ),
  );
  for (const candidate of consolidationCandidates) {
    const affected = countCandidateShiftImpact(
      candidate,
      sortedRules,
      baselineMatches,
      normalizedTxs,
    );
    if (affected > 0) impacts.set(candidate.groupKey, affected);
  }
  return impacts;
}

export function resolveConsolidationSummary(
  candidates: RuleConsolidationCandidate[],
  selectedKeys: Set<string>,
  totalRules: number,
): { mergedFrom: number; mergedInto: number; resultingRuleCount: number } {
  let mergedFrom = 0;
  let mergedInto = 0;
  for (const c of candidates) {
    if (selectedKeys.has(c.groupKey)) {
      mergedFrom += c.sourceRules.length;
      mergedInto += 1;
    }
  }
  return {
    mergedFrom,
    mergedInto,
    resultingRuleCount: totalRules - mergedFrom + mergedInto,
  };
}

export function computeMatchedTransactionsForRule(
  rule: CategorizationRule,
  cleanedKeywords: string[],
  appliesTo: RuleAppliesTo,
  matchType: RuleMatchType,
  categoryId: string | null,
  transactions: Transaction[],
  normalizedTxs: NormalizedTransaction[],
): Transaction[] {
  if (cleanedKeywords.length === 0) return [];
  const prep = compileRule({
    id: rule.id,
    keyword: cleanedKeywords.join(", "),
    keywords: cleanedKeywords,
    appliesTo,
    matchType,
    categoryId: categoryId ?? rule.categoryId,
    priority: rule.priority,
    enabled: true,
  });
  const matched: Transaction[] = [];
  for (let i = 0; i < transactions.length; i += 1) {
    const norm = normalizedTxs[i];
    if (doesPreparedRuleMatch(prep, norm.trimmed, norm.lower, norm.amount)) {
      matched.push(transactions[i]);
    }
  }
  matched.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || Math.abs(b.amount) - Math.abs(a.amount),
  );
  return matched;
}

export function resolveDefaultRuleCategoryId(
  prefillCategoryId: string | null,
  categories: Category[],
): string | null {
  return (
    prefillCategoryId ??
    categories.find((c) => c.type === "expense")?.id ??
    null
  );
}

export function getNextRulePriority(rules: CategorizationRule[]): number {
  return rules.reduce((max, r) => Math.max(max, r.priority), 0) + 1;
}
