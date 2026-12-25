import {
  CategorizationRule,
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Transaction,
} from '../types/finance';

export interface PreparedRule {
  rule: CategorizationRule;
  appliesTo: 'all' | 'expense' | 'income';
  matchType: 'contains' | 'startsWith' | 'regex';
  regexes?: RegExp[];
  terms?: string[];
}

export function getRuleKeywords(
  rule: Pick<CategorizationRule, 'keyword' | 'keywords' | 'matchType'>
): string[] {
  if (Array.isArray(rule.keywords)) {
    return rule.keywords.map((k) => k.trim()).filter(Boolean);
  }
  const trimmed = rule.keyword.trim();
  if (!trimmed) return [];
  if (rule.matchType === 'regex') {
    return [trimmed];
  }
  return trimmed
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function compileRule(rule: CategorizationRule): PreparedRule {
  const rawKeywords = getRuleKeywords(rule);
  if (rule.matchType === 'regex') {
    const regexes: RegExp[] = [];
    for (const pattern of rawKeywords) {
      try {
        regexes.push(new RegExp(pattern, 'i'));
      } catch {
        // invalid regex fallback
      }
    }
    return { rule, appliesTo: rule.appliesTo, matchType: 'regex', regexes };
  }

  const terms = rawKeywords.map((t) => t.toLowerCase());

  return {
    rule,
    appliesTo: rule.appliesTo,
    matchType: rule.matchType,
    terms,
  };
}

/**
 * Pre-compiles and filters rules once to enable high-speed batch matching over 10k+ items
 */
export function prepareRules(
  rules: CategorizationRule[],
  categories: Category[]
): PreparedRule[] {
  const validCategoryIds = new Set(categories.map((c) => c.id));
  const sorted = [...rules]
    .filter((r) => r.enabled && getRuleKeywords(r).length > 0 && validCategoryIds.has(r.categoryId))
    .sort((a, b) => a.priority - b.priority);

  return sorted.map(compileRule);
}

export function doesPreparedRuleMatch(
  prep: PreparedRule,
  descTrimmed: string,
  descLower: string,
  flowDirection: 'income' | 'expense'
): boolean {
  if (prep.appliesTo !== 'all' && prep.appliesTo !== flowDirection) {
    return false;
  }

  if (prep.matchType === 'regex') {
    const regexes = prep.regexes;
    if (!regexes || regexes.length === 0) return false;
    for (let i = 0; i < regexes.length; i += 1) {
      if (regexes[i].test(descTrimmed)) return true;
    }
    return false;
  }

  const terms = prep.terms;
  if (!terms || terms.length === 0) return false;

  if (prep.matchType === 'startsWith') {
    for (let i = 0; i < terms.length; i += 1) {
      if (descLower.startsWith(terms[i])) return true;
    }
    return false;
  }

  for (let i = 0; i < terms.length; i += 1) {
    if (descLower.includes(terms[i])) return true;
  }
  return false;
}

export function matchTransactionAgainstPreparedRules(
  description: string,
  amount: number,
  preparedRules: PreparedRule[]
): CategorizationRule | null {
  const flowDirection = amount >= 0 ? 'income' : 'expense';
  const descTrimmed = description.trim();
  const descLower = descTrimmed.toLowerCase();

  for (const prep of preparedRules) {
    if (doesPreparedRuleMatch(prep, descTrimmed, descLower, flowDirection)) {
      return prep.rule;
    }
  }

  return null;
}

export function findAllMatchingRulesForTransaction(
  description: string,
  amount: number,
  preparedRules: PreparedRule[]
): CategorizationRule[] {
  if (preparedRules.length === 0) return [];
  const flowDirection = amount >= 0 ? 'income' : 'expense';
  const descTrimmed = description.trim();
  const descLower = descTrimmed.toLowerCase();
  const matches: CategorizationRule[] = [];

  for (let i = 0; i < preparedRules.length; i += 1) {
    if (doesPreparedRuleMatch(preparedRules[i], descTrimmed, descLower, flowDirection)) {
      matches.push(preparedRules[i].rule);
    }
  }

  return matches;
}

export type TransactionRuleMatchStatus = 'uncategorized' | 'conflict' | 'exact' | null;

export function getTransactionRuleMatchStatus(
  tx: Transaction,
  matchingRules: CategorizationRule[]
): TransactionRuleMatchStatus {
  if (matchingRules.length === 0) return null;
  if (tx.categoryId === null) return 'uncategorized';
  const primary = matchingRules[0];
  if (primary.categoryId !== tx.categoryId) return 'conflict';
  return 'exact';
}

export function matchTransactionAgainstRules(
  description: string,
  amount: number,
  rules: CategorizationRule[],
  categories: Category[]
): CategorizationRule | null {
  const prepared = prepareRules(rules, categories);
  return matchTransactionAgainstPreparedRules(description, amount, prepared);
}

export interface AutoCategorizeMatch {
  transactionId: string;
  date: string;
  description: string;
  amount: number;
  previousCategoryId: string | null;
  newCategoryId: string;
  matchedRuleId: string;
  matchedRuleKeyword: string;
}

export function previewRulesOnTransactions(
  transactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  overwriteExisting = false
): { updated: Transaction[]; matchedCount: number; matches: AutoCategorizeMatch[] } {
  const prepared = prepareRules(rules, categories);
  let matchedCount = 0;
  const matches: AutoCategorizeMatch[] = [];

  const updated = transactions.map((tx) => {
    if (!overwriteExisting && tx.categoryId !== null) {
      return tx;
    }
    const matched = matchTransactionAgainstPreparedRules(tx.description, tx.amount, prepared);
    if (matched) {
      matchedCount += 1;
      matches.push({
        transactionId: tx.id,
        date: tx.date,
        description: tx.description,
        amount: tx.amount,
        previousCategoryId: tx.categoryId,
        newCategoryId: matched.categoryId,
        matchedRuleId: matched.id,
        matchedRuleKeyword: getRuleKeywords(matched).join(' OR '),
      });
      return {
        ...tx,
        categoryId: matched.categoryId,
        autoMatchedRuleId: matched.id,
      };
    }
    return tx;
  });

  return { updated, matchedCount, matches };
}

export function applyRulesToTransactions(
  transactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[],
  overwriteExisting = false
): { updated: Transaction[]; matchedCount: number } {
  const { updated, matchedCount } = previewRulesOnTransactions(
    transactions,
    rules,
    categories,
    overwriteExisting
  );
  return { updated, matchedCount };
}

export interface RuleAnalysisResult {
  uncategorizedCount: number;
  uncategorizedMatches: AutoCategorizeMatch[];
  differingMatches: AutoCategorizeMatch[];
  applicableCount: number;
  uncategorizedUpdated: Transaction[];
}

export function analyzeRulesOnTransactions(
  transactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[]
): RuleAnalysisResult {
  const prepared = prepareRules(rules, categories);
  let uncategorizedCount = 0;
  const uncategorizedMatches: AutoCategorizeMatch[] = [];
  const differingMatches: AutoCategorizeMatch[] = [];

  const uncategorizedUpdated = transactions.map((tx) => {
    if (tx.categoryId === null) {
      uncategorizedCount += 1;
    }

    if (prepared.length === 0) return tx;

    const matched = matchTransactionAgainstPreparedRules(tx.description, tx.amount, prepared);
    if (!matched) return tx;

    const matchEntry: AutoCategorizeMatch = {
      transactionId: tx.id,
      date: tx.date,
      description: tx.description,
      amount: tx.amount,
      previousCategoryId: tx.categoryId,
      newCategoryId: matched.categoryId,
      matchedRuleId: matched.id,
      matchedRuleKeyword: getRuleKeywords(matched).join(' OR '),
    };

    if (tx.categoryId === null) {
      uncategorizedMatches.push(matchEntry);
      return {
        ...tx,
        categoryId: matched.categoryId,
        autoMatchedRuleId: matched.id,
      };
    }

    if (tx.categoryId !== matched.categoryId) {
      differingMatches.push(matchEntry);
    }

    return tx;
  });

  return {
    uncategorizedCount,
    uncategorizedMatches,
    differingMatches,
    applicableCount: uncategorizedMatches.length + differingMatches.length,
    uncategorizedUpdated,
  };
}

export function applySelectedRuleMatches(
  transactions: Transaction[],
  matchesToApply: Pick<AutoCategorizeMatch, 'transactionId' | 'newCategoryId' | 'matchedRuleId'>[]
): Transaction[] {
  if (matchesToApply.length === 0) return transactions;
  const byTxId = new Map(matchesToApply.map((m) => [m.transactionId, m]));
  return transactions.map((tx) => {
    const match = byTxId.get(tx.id);
    if (!match) return tx;
    return {
      ...tx,
      categoryId: match.newCategoryId,
      autoMatchedRuleId: match.matchedRuleId,
    };
  });
}

/**
 * Extracts a clean suggested keyword from a noisy bank description
 * e.g., "LOBLAWS #1042 TORONTO ON" -> "LOBLAWS"
 *       "UBER *TRIP 8H2K" -> "UBER"
 */
export function suggestKeywordFromDescription(description: string): string {
  const cleaned = description
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/[#*].*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return description.trim().slice(0, 24);

  const words = cleaned.split(' ').filter((w) => w.length > 1 && !/^\d+$/.test(w));
  if (words.length === 0) return cleaned.slice(0, 24);
  if (words.length === 1) return words[0];
  if (words[0].length <= 3 && words.length >= 2) {
    return `${words[0]} ${words[1]}`;
  }
  return words[0];
}

export interface RuleConsolidationCandidate {
  groupKey: string;
  categoryId: string;
  matchType: RuleMatchType;
  appliesTo: RuleAppliesTo;
  enabled: boolean;
  sourceRules: CategorizationRule[];
  mergedKeywords: string[];
  mergedRule: CategorizationRule;
}

export function identifyConsolidatableRules(
  rules: CategorizationRule[]
): RuleConsolidationCandidate[] {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const groups = new Map<string, CategorizationRule[]>();

  for (const rule of sorted) {
    if (getRuleKeywords(rule).length === 0) continue;
    const key = `${rule.categoryId}::${rule.matchType}::${rule.appliesTo}::${
      rule.enabled ? '1' : '0'
    }`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(rule);
    } else {
      groups.set(key, [rule]);
    }
  }

  const candidates: RuleConsolidationCandidate[] = [];
  for (const [groupKey, sourceRules] of groups.entries()) {
    if (sourceRules.length < 2) continue;

    const seen = new Set<string>();
    const mergedKeywords: string[] = [];
    const primary = sourceRules[0];

    for (const r of sourceRules) {
      for (const kw of getRuleKeywords(r)) {
        const dedupKey = primary.matchType === 'regex' ? kw : kw.toLowerCase();
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          mergedKeywords.push(kw);
        }
      }
    }

    if (mergedKeywords.length === 0) continue;

    candidates.push({
      groupKey,
      categoryId: primary.categoryId,
      matchType: primary.matchType,
      appliesTo: primary.appliesTo,
      enabled: primary.enabled,
      sourceRules,
      mergedKeywords,
      mergedRule: {
        ...primary,
        keyword: mergedKeywords.join(', '),
        keywords: mergedKeywords,
      },
    });
  }

  candidates.sort(
    (a, b) =>
      b.sourceRules.length - a.sourceRules.length ||
      a.sourceRules[0].priority - b.sourceRules[0].priority
  );

  return candidates;
}

export function consolidateRuleGroups(
  rules: CategorizationRule[],
  candidates: RuleConsolidationCandidate[],
  selectedGroupKeys: Set<string>
): { nextRules: CategorizationRule[]; mergedFrom: number; mergedInto: number } {
  const replacementById = new Map<string, CategorizationRule>();
  const removedIds = new Set<string>();
  let mergedFrom = 0;
  let mergedInto = 0;

  for (const candidate of candidates) {
    if (!selectedGroupKeys.has(candidate.groupKey)) continue;
    const [primary, ...rest] = candidate.sourceRules;
    replacementById.set(primary.id, candidate.mergedRule);
    for (const r of rest) {
      removedIds.add(r.id);
    }
    mergedFrom += candidate.sourceRules.length;
    mergedInto += 1;
  }

  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const nextRules: CategorizationRule[] = [];

  for (const rule of sorted) {
    if (removedIds.has(rule.id)) continue;
    const replacement = replacementById.get(rule.id);
    nextRules.push({
      ...(replacement ?? rule),
      priority: nextRules.length + 1,
    });
  }

  return { nextRules, mergedFrom, mergedInto };
}

export interface MultiRuleTransactionMatch {
  transaction: Transaction;
  matchedRules: CategorizationRule[];
  hasCategoryConflict: boolean;
  distinctCategoryCount: number;
}

export interface RuleConflictGroup {
  groupKey: string;
  rules: CategorizationRule[];
  hasCategoryConflict: boolean;
  distinctCategoryIds: string[];
  transactions: Transaction[];
}

export interface RuleConflictAnalysis {
  multiMatches: MultiRuleTransactionMatch[];
  conflictTxCount: number;
  sameCategoryOverlapTxCount: number;
  groups: RuleConflictGroup[];
  conflictGroupCount: number;
  sameCategoryGroupCount: number;
}

export function identifyRuleConflicts(
  transactions: Transaction[],
  rules: CategorizationRule[],
  categories: Category[]
): RuleConflictAnalysis {
  const prepared = prepareRules(rules, categories);
  if (prepared.length < 2 || transactions.length === 0) {
    return {
      multiMatches: [],
      conflictTxCount: 0,
      sameCategoryOverlapTxCount: 0,
      groups: [],
      conflictGroupCount: 0,
      sameCategoryGroupCount: 0,
    };
  }

  const multiMatches: MultiRuleTransactionMatch[] = [];
  const groupsByKey = new Map<string, RuleConflictGroup>();
  let conflictTxCount = 0;
  let sameCategoryOverlapTxCount = 0;

  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    const descTrimmed = tx.description.trim();
    const descLower = descTrimmed.toLowerCase();
    const flow: 'income' | 'expense' = tx.amount >= 0 ? 'income' : 'expense';

    let firstMatch: CategorizationRule | null = null;
    let extraMatches: CategorizationRule[] | null = null;

    for (let j = 0; j < prepared.length; j += 1) {
      const prep = prepared[j];
      if (doesPreparedRuleMatch(prep, descTrimmed, descLower, flow)) {
        if (firstMatch === null) {
          firstMatch = prep.rule;
        } else if (extraMatches === null) {
          extraMatches = [firstMatch, prep.rule];
        } else {
          extraMatches.push(prep.rule);
        }
      }
    }

    if (extraMatches === null) continue;

    const distinctCats = Array.from(new Set(extraMatches.map((r) => r.categoryId)));
    const hasCategoryConflict = distinctCats.length > 1;
    if (hasCategoryConflict) {
      conflictTxCount += 1;
    } else {
      sameCategoryOverlapTxCount += 1;
    }

    multiMatches.push({
      transaction: tx,
      matchedRules: extraMatches,
      hasCategoryConflict,
      distinctCategoryCount: distinctCats.length,
    });

    const groupKey = extraMatches.map((r) => r.id).join('>');
    let group = groupsByKey.get(groupKey);
    if (!group) {
      group = {
        groupKey,
        rules: extraMatches,
        hasCategoryConflict,
        distinctCategoryIds: distinctCats,
        transactions: [],
      };
      groupsByKey.set(groupKey, group);
    }
    group.transactions.push(tx);
  }

  multiMatches.sort((a, b) => {
    if (a.hasCategoryConflict !== b.hasCategoryConflict) {
      return a.hasCategoryConflict ? -1 : 1;
    }
    return (
      b.transaction.date.localeCompare(a.transaction.date) ||
      Math.abs(b.transaction.amount) - Math.abs(a.transaction.amount)
    );
  });

  const groups = Array.from(groupsByKey.values());
  for (const g of groups) {
    g.transactions.sort(
      (a, b) => b.date.localeCompare(a.date) || Math.abs(b.amount) - Math.abs(a.amount)
    );
  }
  groups.sort((a, b) => {
    if (a.hasCategoryConflict !== b.hasCategoryConflict) {
      return a.hasCategoryConflict ? -1 : 1;
    }
    return (
      b.transactions.length - a.transactions.length ||
      a.rules[0].priority - b.rules[0].priority
    );
  });

  let conflictGroupCount = 0;
  let sameCategoryGroupCount = 0;
  for (const g of groups) {
    if (g.hasCategoryConflict) {
      conflictGroupCount += 1;
    } else {
      sameCategoryGroupCount += 1;
    }
  }

  return {
    multiMatches,
    conflictTxCount,
    sameCategoryOverlapTxCount,
    groups,
    conflictGroupCount,
    sameCategoryGroupCount,
  };
}


