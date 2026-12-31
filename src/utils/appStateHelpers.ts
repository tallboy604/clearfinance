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
