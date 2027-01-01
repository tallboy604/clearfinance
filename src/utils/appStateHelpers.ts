import type {
  AccountType,
  CashflowSetupChecklistState,
  CategorizationRule,
  Category,
  LedgerDocument,
  Transaction,
} from "../types/finance";
import type {
  FireAccount,
  FireActiveDateRange,
  FireDocument,
  FireExpenseWorksheet,
  FireSetupChecklistState,
} from "../types/fire";
import { normalizeCategorySortKey } from "./categories";
import { summarizeExpenseWorksheet } from "./fireExpenseWorksheet";
import { calculateAgeFromBirthYear } from "./fireIncomeWorksheet";
import {
  collectInstitutions,
  getInstitutionKey,
  normalizeIsoDateOrNull,
} from "./firePortfolio";
import type { TxUrlFilters } from "./urlRouting";

export function areTxFiltersEqual(a: TxUrlFilters, b: TxUrlFilters): boolean {
  return (
    a.search === b.search &&
    a.flowFilter === b.flowFilter &&
    a.categoryFilter === b.categoryFilter &&
    a.tagFilter === b.tagFilter &&
    a.startYm === b.startYm &&
    a.endYm === b.endYm &&
    a.accountFilter === b.accountFilter &&
    a.minAmount === b.minAmount &&
    a.maxAmount === b.maxAmount &&
    a.sortField === b.sortField &&
    a.sortAsc === b.sortAsc &&
    a.page === b.page
  );
}

export function toggleChecklistItemState<
  T extends {
    checkedIds: string[];
    uncheckedAutoIds?: string[];
  },
>(
  current: T | undefined,
  item: { id: string; isAutoCompleted: boolean; isChecked: boolean },
): T {
  const base = current ?? ({ checkedIds: [] } as unknown as T);
  const checkedSet = new Set(base.checkedIds);
  const uncheckedAutoSet = new Set(base.uncheckedAutoIds ?? []);

  if (item.isAutoCompleted) {
    if (item.isChecked) {
      uncheckedAutoSet.add(item.id);
    } else {
      uncheckedAutoSet.delete(item.id);
    }
  } else if (checkedSet.has(item.id)) {
    checkedSet.delete(item.id);
  } else {
    checkedSet.add(item.id);
  }

  const nextUnchecked = Array.from(uncheckedAutoSet);
  return {
    ...base,
    checkedIds: Array.from(checkedSet),
    ...(nextUnchecked.length > 0
      ? { uncheckedAutoIds: nextUnchecked }
      : { uncheckedAutoIds: undefined }),
  };
}

export function resetChecklistChecksState<
  T extends FireSetupChecklistState | CashflowSetupChecklistState,
>(current: T | undefined): T | undefined {
  if (!current) return undefined;
  const { bannerDismissed, buttonHidden, buttonPosition, useCase } = current;
  const hasPrefs = Boolean(
    bannerDismissed || buttonHidden || buttonPosition || useCase,
  );
  if (!hasPrefs) return undefined;
  return {
    checkedIds: [],
    ...(bannerDismissed ? { bannerDismissed: true } : {}),
    ...(buttonHidden ? { buttonHidden: true } : {}),
    ...(buttonPosition ? { buttonPosition } : {}),
    ...(useCase ? { useCase } : {}),
  } as unknown as T;
}

function optionalRangesPatch(
  ranges: Record<string, FireActiveDateRange> | undefined,
): {
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
} {
  return ranges && Object.keys(ranges).length > 0
    ? { institutionActiveRanges: ranges }
    : { institutionActiveRanges: undefined };
}

function renameRangeKey(
  ranges: Record<string, FireActiveDateRange> | undefined,
  prevKey: string,
  nextKey: string,
): Record<string, FireActiveDateRange> | undefined {
  if (!ranges?.[prevKey]) return ranges;
  const next = { ...ranges };
  const moved = next[prevKey];
  delete next[prevKey];
  if (nextKey) next[nextKey] = moved;
  return next;
}

export function applyFireInstitutionRename(
  prev: FireDocument,
  prevTrimmed: string,
  nextTrimmed: string,
): FireDocument {
  const prevKey = getInstitutionKey(prevTrimmed);
  const nextKey = getInstitutionKey(nextTrimmed);
  const nextAccounts: FireAccount[] = prev.accounts.map((acct) =>
    getInstitutionKey(acct.institution) === prevKey
      ? { ...acct, institution: nextTrimmed }
      : acct,
  );
  const nextAssets = prev.portfolio.assets.map((asset) =>
    getInstitutionKey(asset.institution) === prevKey
      ? { ...asset, institution: nextTrimmed }
      : asset,
  );
  const baseInstitutions = prev.institutions.map((inst) =>
    getInstitutionKey(inst) === prevKey ? nextTrimmed : inst,
  );
  const nextRanges = renameRangeKey(
    prev.institutionActiveRanges,
    prevKey,
    nextKey,
  );
  return {
    ...prev,
    accounts: nextAccounts,
    portfolio: { ...prev.portfolio, assets: nextAssets },
    institutions: collectInstitutions(
      baseInstitutions,
      nextAccounts,
      nextAssets,
    ),
    ...optionalRangesPatch(nextRanges),
  };
}

export function applyFireInstitutionRange(
  prev: FireDocument,
  key: string,
  range: FireActiveDateRange | null,
): FireDocument {
  const activeFrom = normalizeIsoDateOrNull(range?.activeFrom);
  const activeTo = normalizeIsoDateOrNull(range?.activeTo);
  const nextRanges: Record<string, FireActiveDateRange> = {
    ...(prev.institutionActiveRanges ?? {}),
  };
  if (!activeFrom && !activeTo) {
    delete nextRanges[key];
  } else {
    nextRanges[key] = {
      ...(activeFrom ? { activeFrom } : {}),
      ...(activeTo ? { activeTo } : {}),
    };
  }
  return {
    ...prev,
    ...optionalRangesPatch(nextRanges),
  };
}

export function applyFireInstitutionDelete(
  prev: FireDocument,
  targetKey: string,
): FireDocument {
  const nextRanges = renameRangeKey(
    prev.institutionActiveRanges,
    targetKey,
    "",
  );
  return {
    ...prev,
    institutions: prev.institutions.filter(
      (inst) => getInstitutionKey(inst) !== targetKey,
    ),
    ...optionalRangesPatch(nextRanges),
  };
}

export function applyFireExpenseWorksheetUpdate(
  prev: FireDocument,
  updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
): FireDocument {
  const current: FireExpenseWorksheet = prev.expenseWorksheet ?? {
    annualItems: [],
    periodicItems: [],
  };
  const nextWorksheet = updater(current);
  const hasExpenseRows =
    nextWorksheet.annualItems.length > 0 ||
    nextWorksheet.periodicItems.length > 0;
  const currentYear = new Date().getFullYear();
  const people = prev.incomeWorksheet?.people ?? [];
  const primaryPerson =
    people.find((p) => p.role === "primary") ?? people[0] ?? null;
  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : prev.assumptions.currentAge;
  const lifespanYears = Math.max(
    1,
    Math.round(prev.assumptions.lifeExpectancyAge) - Math.round(primaryAge) + 1,
  );
  const nextAnnualExpenses = hasExpenseRows
    ? Math.max(
        0,
        Math.round(
          summarizeExpenseWorksheet(nextWorksheet, {
            currentYear,
            lifespanYears,
          }).combinedAnnualExpenses,
        ),
      )
    : prev.assumptions.annualExpenses;
  return {
    ...prev,
    expenseWorksheet: nextWorksheet,
    assumptions:
      nextAnnualExpenses !== prev.assumptions.annualExpenses
        ? { ...prev.assumptions, annualExpenses: nextAnnualExpenses }
        : prev.assumptions,
  };
}

function resolveMappedCategoryId(
  oldCat: Category | undefined,
  nextCatByName: Map<string, string>,
  nextCatByNormalizedName: Map<string, string>,
): string | null {
  if (!oldCat) return null;
  const exactKey = `${oldCat.type}:${oldCat.name.trim().toLowerCase()}`;
  const normKey = `${oldCat.type}:${normalizeCategorySortKey(oldCat.name).toLowerCase()}`;
  return (
    nextCatByName.get(exactKey) ?? nextCatByNormalizedName.get(normKey) ?? null
  );
}

export function applyConfigRemapToLedger(
  prev: LedgerDocument,
  nextCategories: Category[],
  nextRules: CategorizationRule[],
): LedgerDocument {
  const nextCatIds = new Set(nextCategories.map((c) => c.id));
  const nextCatByName = new Map(
    nextCategories.map((c) => [
      `${c.type}:${c.name.trim().toLowerCase()}`,
      c.id,
    ]),
  );
  const nextCatByNormalizedName = new Map(
    nextCategories.map((c) => [
      `${c.type}:${normalizeCategorySortKey(c.name).toLowerCase()}`,
      c.id,
    ]),
  );
  const prevCatMap = new Map(prev.categories.map((c) => [c.id, c]));
  const remappedTransactions = prev.transactions.map((tx) => {
    if (!tx.categoryId || nextCatIds.has(tx.categoryId)) {
      return tx;
    }
    return {
      ...tx,
      categoryId: resolveMappedCategoryId(
        prevCatMap.get(tx.categoryId),
        nextCatByName,
        nextCatByNormalizedName,
      ),
    };
  });
  return {
    ...prev,
    categories: nextCategories,
    rules: nextRules,
    transactions: remappedTransactions,
  };
}

function moveRecordKey<V>(
  record: Record<string, V> | undefined,
  oldName: string,
  newName: string,
): Record<string, V> {
  const next: Record<string, V> = { ...(record ?? {}) };
  if (next[oldName] !== undefined) {
    if (next[newName] === undefined) next[newName] = next[oldName];
    delete next[oldName];
  }
  return next;
}

function replaceAccountInList(
  list: string[] | undefined,
  oldName: string,
  newName: string,
): string[] {
  return Array.from(
    new Set((list ?? []).map((a) => (a === oldName ? newName : a))),
  );
}

export function applyRenameAccountToLedger(
  prev: LedgerDocument,
  oldName: string,
  trimmed: string,
): { ledger: LedgerDocument; affectedCount: number } {
  let affectedCount = 0;
  const nextTxs: Transaction[] = prev.transactions.map((tx) => {
    const acct = tx.account?.trim() || "Uncategorized Account";
    if (acct === oldName) {
      affectedCount += 1;
      return { ...tx, account: trimmed };
    }
    return tx;
  });
  return {
    ledger: {
      ...prev,
      transactions: nextTxs,
      closedAccounts: replaceAccountInList(
        prev.closedAccounts,
        oldName,
        trimmed,
      ),
      accountTypes: moveRecordKey(prev.accountTypes, oldName, trimmed),
      accountNumbers: moveRecordKey(prev.accountNumbers, oldName, trimmed),
      customAccounts: replaceAccountInList(
        prev.customAccounts,
        oldName,
        trimmed,
      ),
    },
    affectedCount,
  };
}

function setOptionalRecordKey<V>(
  record: Record<string, V> | undefined,
  key: string,
  value: V | null | undefined | "",
): Record<string, V> {
  const next: Record<string, V> = { ...(record ?? {}) };
  if (value) next[key] = value;
  else delete next[key];
  return next;
}

export function applyAddAccountToLedger(
  prev: LedgerDocument,
  trimmed: string,
  type: AccountType | null,
  closed: boolean,
  trimmedNumber: string,
): LedgerDocument {
  const nextClosed = closed
    ? Array.from(new Set([...(prev.closedAccounts ?? []), trimmed]))
    : (prev.closedAccounts ?? []).filter((a) => a !== trimmed);
  return {
    ...prev,
    customAccounts: Array.from(
      new Set([...(prev.customAccounts ?? []), trimmed]),
    ),
    accountTypes: setOptionalRecordKey(prev.accountTypes, trimmed, type),
    accountNumbers: setOptionalRecordKey(
      prev.accountNumbers,
      trimmed,
      trimmedNumber,
    ),
    closedAccounts: nextClosed,
  };
}

export function applyDeleteAccountFromLedger(
  prev: LedgerDocument,
  account: string,
): LedgerDocument {
  const nextTypes: Record<string, AccountType> = {
    ...(prev.accountTypes ?? {}),
  };
  delete nextTypes[account];
  const nextNumbers: Record<string, string> = {
    ...(prev.accountNumbers ?? {}),
  };
  delete nextNumbers[account];
  return {
    ...prev,
    customAccounts: (prev.customAccounts ?? []).filter((a) => a !== account),
    closedAccounts: (prev.closedAccounts ?? []).filter((a) => a !== account),
    accountTypes: nextTypes,
    accountNumbers: nextNumbers,
  };
}

export function reorderRulesByDirection(
  rules: CategorizationRule[],
  ruleId: string,
  direction: "up" | "down" | "top" | "bottom",
): CategorizationRule[] | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const idx = sorted.findIndex((r) => r.id === ruleId);
  if (idx < 0) return null;

  if (direction === "top") {
    if (idx === 0) return null;
    const [item] = sorted.splice(idx, 1);
    sorted.unshift(item);
  } else if (direction === "bottom") {
    if (idx === sorted.length - 1) return null;
    const [item] = sorted.splice(idx, 1);
    sorted.push(item);
  } else {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return null;
    [sorted[idx], sorted[targetIdx]] = [sorted[targetIdx], sorted[idx]];
  }
  return sorted.map((r, i) => ({ ...r, priority: i + 1 }));
}

export function moveRuleBefore(
  rules: CategorizationRule[],
  ruleId: string,
  targetRuleId: string,
): CategorizationRule[] | null {
  if (ruleId === targetRuleId) return null;
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const fromIdx = sorted.findIndex((r) => r.id === ruleId);
  const targetIdx = sorted.findIndex((r) => r.id === targetRuleId);
  if (fromIdx < 0 || targetIdx < 0 || fromIdx <= targetIdx) return null;

  const [moved] = sorted.splice(fromIdx, 1);
  const nextTargetIdx = sorted.findIndex((r) => r.id === targetRuleId);
  sorted.splice(nextTargetIdx, 0, moved);
  return sorted.map((r, i) => ({ ...r, priority: i + 1 }));
}

export function applyTagUpdateToTransaction(
  tx: Transaction,
  targetTagIds: string[],
  targetSet: Set<string>,
  mode: "add" | "replace" | "remove",
): Transaction {
  const current = tx.tagIds ?? [];
  let nextIds: string[];
  if (mode === "add") {
    nextIds = Array.from(new Set([...current, ...targetTagIds]));
  } else if (mode === "replace") {
    nextIds = Array.from(new Set(targetTagIds));
  } else {
    nextIds = current.filter((id) => !targetSet.has(id));
  }
  if (nextIds.length === 0) {
    if (!tx.tagIds || tx.tagIds.length === 0) return tx;
    const copy = { ...tx };
    delete copy.tagIds;
    return copy;
  }
  return { ...tx, tagIds: nextIds };
}

function replaceTagIdInList(
  tagIds: string[] | undefined,
  sourceTagId: string,
  targetTagId: string,
): string[] | null {
  if (!tagIds?.includes(sourceTagId)) return null;
  return Array.from(
    new Set(tagIds.map((id) => (id === sourceTagId ? targetTagId : id))),
  );
}

function removeTagIdFromItem<T extends { tagIds?: string[] }>(
  item: T,
  tagId: string,
): T {
  if (!item.tagIds?.includes(tagId)) return item;
  const nextIds = item.tagIds.filter((id) => id !== tagId);
  if (nextIds.length === 0) {
    const copy = { ...item };
    delete copy.tagIds;
    return copy;
  }
  return { ...item, tagIds: nextIds };
}

export function applyMergeTagToLedger(
  prev: LedgerDocument,
  sourceTagId: string,
  targetTagId: string,
): LedgerDocument {
  if (sourceTagId === targetTagId) return prev;
  return {
    ...prev,
    tags: (prev.tags ?? []).filter((t) => t.id !== sourceTagId),
    transactions: prev.transactions.map((tx) => {
      const nextIds = replaceTagIdInList(tx.tagIds, sourceTagId, targetTagId);
      return nextIds ? { ...tx, tagIds: nextIds } : tx;
    }),
    rules: prev.rules.map((r) => {
      const nextIds = replaceTagIdInList(r.tagIds, sourceTagId, targetTagId);
      return nextIds ? { ...r, tagIds: nextIds } : r;
    }),
  };
}

export function applyDeleteTagFromLedger(
  prev: LedgerDocument,
  tagId: string,
): LedgerDocument {
  return {
    ...prev,
    tags: (prev.tags ?? []).filter((t) => t.id !== tagId),
    transactions: prev.transactions.map((tx) => removeTagIdFromItem(tx, tagId)),
    rules: prev.rules.map((r) => removeTagIdFromItem(r, tagId)),
  };
}

export function applyDeleteCategoryFromLedger(
  prev: LedgerDocument,
  categoryId: string,
  reassignToId: string | null,
): LedgerDocument {
  const childIds = new Set(
    prev.categories.filter((c) => c.parentId === categoryId).map((c) => c.id),
  );
  return {
    ...prev,
    categories: prev.categories.filter(
      (c) => c.id !== categoryId && !childIds.has(c.id),
    ),
    transactions: prev.transactions.map((tx) =>
      tx.categoryId === categoryId ||
      (tx.categoryId && childIds.has(tx.categoryId))
        ? { ...tx, categoryId: reassignToId }
        : tx,
    ),
    rules: prev.rules.filter(
      (r) => r.categoryId !== categoryId && !childIds.has(r.categoryId),
    ),
  };
}

function updateRecordKey<T>(
  record: Record<string, T> | undefined,
  oldName: string,
  newName: string,
  isRenaming: boolean,
  hasUpdate: boolean,
  nextValue: T | null | undefined,
): Record<string, T> {
  const next: Record<string, T> = { ...(record ?? {}) };
  if (isRenaming) delete next[oldName];
  if (hasUpdate) {
    if (nextValue) next[newName] = nextValue;
    else delete next[newName];
  }
  return next;
}

export function applyUpdateAccountInLedger(
  prev: LedgerDocument,
  oldName: string,
  updates: {
    name: string;
    type: AccountType | null;
    closed: boolean;
    accountNumber?: string | null;
  },
): { ledger: LedgerDocument; isRenaming: boolean; affectedCount: number } {
  const trimmed = updates.name.trim();
  const isRenaming = trimmed !== oldName;
  const hasNumberUpdate = updates.accountNumber !== undefined;
  const trimmedNumber = updates.accountNumber?.trim() || "";

  let affectedCount = 0;
  const nextTxs = isRenaming
    ? prev.transactions.map((tx) => {
        const acct = tx.account?.trim() || "Uncategorized Account";
        if (acct !== oldName) return tx;
        affectedCount += 1;
        return { ...tx, account: trimmed };
      })
    : prev.transactions;

  const closedSet = new Set(prev.closedAccounts ?? []);
  if (isRenaming) closedSet.delete(oldName);
  if (updates.closed) closedSet.add(trimmed);
  else closedSet.delete(trimmed);

  return {
    ledger: {
      ...prev,
      transactions: nextTxs,
      customAccounts: replaceAccountInList(
        prev.customAccounts,
        oldName,
        trimmed,
      ),
      accountTypes: updateRecordKey(
        prev.accountTypes,
        oldName,
        trimmed,
        isRenaming,
        true,
        updates.type,
      ),
      accountNumbers: updateRecordKey(
        prev.accountNumbers,
        oldName,
        trimmed,
        isRenaming,
        hasNumberUpdate,
        trimmedNumber || null,
      ),
      closedAccounts: Array.from(closedSet),
    },
    isRenaming,
    affectedCount,
  };
}

export function deriveAccountsList(
  transactions: Transaction[],
  customAccounts?: string[],
): string[] {
  const set = new Set<string>();
  for (const tx of transactions) {
    if (tx.account?.trim()) set.add(tx.account.trim());
  }
  for (const acct of customAccounts ?? []) {
    if (acct.trim()) set.add(acct.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function deriveLedgerAccounts(
  transactions: Transaction[],
  customAccounts?: string[],
): string[] {
  const set = new Set<string>();
  for (let i = 0; i < transactions.length; i += 1) {
    set.add(transactions[i].account?.trim() || "Uncategorized Account");
  }
  for (const acct of customAccounts ?? []) {
    if (acct.trim()) set.add(acct.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function groupTransactionsByYear(transactions: Transaction[]) {
  const byYear = new Map<number, Transaction[]>();
  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    const y = Number(tx.date.slice(0, 4));
    if (Number.isNaN(y) || y <= 0) continue;
    let bucket = byYear.get(y);
    if (!bucket) {
      bucket = [];
      byYear.set(y, bucket);
    }
    bucket.push(tx);
  }
  const years = Array.from(byYear.keys()).sort((a, b) => b - a);
  if (years.length === 0) {
    years.push(new Date().getFullYear());
  }
  return { availableYears: years, transactionsByYear: byYear };
}

export function computeCashflowAnnualSummary(
  transactions: Transaction[],
  categories: Category[],
  availableYears: number[],
  transactionsByYear: Map<number, Transaction[]>,
) {
  if (transactions.length === 0) return null;
  const catTypeMap = new Map(categories.map((c) => [c.id, c.type]));
  const targetYear = availableYears[0];
  const yearTxs = transactionsByYear.get(targetYear) ?? [];
  if (yearTxs.length === 0) return null;
  let income = 0;
  let expenses = 0;
  for (const tx of yearTxs) {
    const cType = tx.categoryId ? catTypeMap.get(tx.categoryId) : undefined;
    if (cType === "excluded") continue;
    if (tx.amount >= 0) {
      income += tx.amount;
    } else {
      expenses += Math.abs(tx.amount);
    }
  }
  return {
    year: targetYear,
    income,
    expenses,
    txCount: yearTxs.length,
  };
}
