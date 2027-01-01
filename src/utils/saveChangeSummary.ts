import type { LedgerDocument } from "../types/finance";
import type { FireDocument } from "../types/fire";
import { formatCurrency } from "./defaults";

export interface UnsavedChangeEntry {
  label: string;
  timestamp: string;
}

export interface SaveChangeSummaryItem {
  key: string;
  label: string;
  detail?: string;
  tone?: "add" | "edit" | "remove" | "neutral";
}

export interface SaveChangeSummaryResult {
  items: SaveChangeSummaryItem[];
  recentEdits: SaveChangeSummaryItem[];
  source: "diff" | "log" | "fallback";
  editCount: number;
}

export const MAX_UNSAVED_CHANGE_LOG = 120;

export function normalizeUnsavedChangesLog(raw: unknown): UnsavedChangeEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: UnsavedChangeEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    if (!label) continue;
    const timestamp =
      typeof obj.timestamp === "string" && obj.timestamp
        ? obj.timestamp
        : new Date().toISOString();
    result.push({ label, timestamp });
  }
  return result.slice(-MAX_UNSAVED_CHANGE_LOG);
}

export function aggregateUnsavedChangesLog(
  entries: UnsavedChangeEntry[],
): SaveChangeSummaryItem[] {
  if (entries.length === 0) return [];
  const counts = new Map<string, { count: number; latestTs: string }>();
  const orderedLabels: string[] = [];

  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    const existing = counts.get(entry.label);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(entry.label, { count: 1, latestTs: entry.timestamp });
      orderedLabels.push(entry.label);
    }
  }

  return orderedLabels.map((label, idx) => {
    const meta = counts.get(label);
    const count = meta?.count ?? 1;
    const lower = label.toLowerCase();
    const tone: SaveChangeSummaryItem["tone"] =
      lower.startsWith("add") ||
      lower.startsWith("import") ||
      lower.startsWith("create")
        ? "add"
        : lower.startsWith("delete") ||
            lower.startsWith("remove") ||
            lower.startsWith("clear")
          ? "remove"
          : "edit";
    return {
      key: `log_${idx}_${label}`,
      label,
      detail: count > 1 ? `×${count}` : undefined,
      tone,
    };
  });
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}

function formatDeltaList(parts: string[]): string {
  return parts.filter(Boolean).join(", ");
}

function diffById<T extends { id: string }>(
  prevItems: T[],
  nextItems: T[],
  isEqual: (a: T, b: T) => boolean = (a, b) => stableJson(a) === stableJson(b),
): {
  added: T[];
  removed: T[];
  modified: { prev: T; next: T }[];
} {
  const prevMap = new Map<string, T>();
  for (let i = 0; i < prevItems.length; i += 1) {
    prevMap.set(prevItems[i].id, prevItems[i]);
  }
  const nextMap = new Map<string, T>();
  for (let i = 0; i < nextItems.length; i += 1) {
    nextMap.set(nextItems[i].id, nextItems[i]);
  }

  const added: T[] = [];
  const modified: { prev: T; next: T }[] = [];
  const removed: T[] = [];

  for (let i = 0; i < nextItems.length; i += 1) {
    const nextItem = nextItems[i];
    const prevItem = prevMap.get(nextItem.id);
    if (!prevItem) {
      added.push(nextItem);
    } else if (!isEqual(prevItem, nextItem)) {
      modified.push({ prev: prevItem, next: nextItem });
    }
  }

  for (let i = 0; i < prevItems.length; i += 1) {
    const prevItem = prevItems[i];
    if (!nextMap.has(prevItem.id)) {
      removed.push(prevItem);
    }
  }

  return { added, removed, modified };
}

function diffStringRecord(
  prevRec: Record<string, string> | undefined,
  nextRec: Record<string, string> | undefined,
): number {
  const prev = prevRec ?? {};
  const next = nextRec ?? {};
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  let changed = 0;
  for (const k of keys) {
    if ((prev[k] ?? "") !== (next[k] ?? "")) {
      changed += 1;
    }
  }
  return changed;
}

function resolveDiffTone(
  addedCount: number,
  removedCount: number,
  modifiedCount: number,
): SaveChangeSummaryItem["tone"] {
  if (removedCount > 0 && addedCount === 0 && modifiedCount === 0) {
    return "remove";
  }
  if (addedCount > 0 && removedCount === 0 && modifiedCount === 0) {
    return "add";
  }
  return "edit";
}

function summarizeSimpleEntityDiff<T extends { id: string }>(
  key: string,
  label: string,
  prevItems: T[],
  nextItems: T[],
): SaveChangeSummaryItem | null {
  const diff = diffById(prevItems, nextItems);
  const total = diff.added.length + diff.removed.length + diff.modified.length;
  if (total === 0) return null;

  const parts: string[] = [];
  if (diff.added.length > 0) parts.push(`+${diff.added.length} added`);
  if (diff.removed.length > 0) parts.push(`-${diff.removed.length} removed`);
  if (diff.modified.length > 0) parts.push(`${diff.modified.length} updated`);
  return { key, label, detail: formatDeltaList(parts), tone: "edit" };
}

function areTransactionsEqualForSummary(
  a: LedgerDocument["transactions"][number],
  b: LedgerDocument["transactions"][number],
): boolean {
  return (
    a.date === b.date &&
    a.description === b.description &&
    a.amount === b.amount &&
    a.account === b.account &&
    (a.categoryId ?? null) === (b.categoryId ?? null) &&
    (a.notes ?? "") === (b.notes ?? "") &&
    stableJson(a.tagIds ?? []) === stableJson(b.tagIds ?? [])
  );
}

function hasTxDetailsChanged(
  prev: LedgerDocument["transactions"][number],
  next: LedgerDocument["transactions"][number],
): boolean {
  return (
    prev.date !== next.date ||
    prev.description !== next.description ||
    prev.amount !== next.amount ||
    (prev.notes ?? "") !== (next.notes ?? "") ||
    stableJson(prev.tagIds ?? []) !== stableJson(next.tagIds ?? [])
  );
}

function classifyModifiedTransactions(
  modified: {
    prev: LedgerDocument["transactions"][number];
    next: LedgerDocument["transactions"][number];
  }[],
) {
  let recategorized = 0;
  let accountEdited = 0;
  let detailsEdited = 0;

  for (const { prev, next } of modified) {
    if ((prev.categoryId ?? null) !== (next.categoryId ?? null)) {
      recategorized += 1;
    }
    if (prev.account !== next.account) accountEdited += 1;
    if (hasTxDetailsChanged(prev, next)) detailsEdited += 1;
  }

  return { recategorized, accountEdited, detailsEdited };
}

function formatModifiedTransactionsPart(
  modified: {
    prev: LedgerDocument["transactions"][number];
    next: LedgerDocument["transactions"][number];
  }[],
): string {
  const { recategorized, accountEdited, detailsEdited } =
    classifyModifiedTransactions(modified);

  const modHints: string[] = [];
  if (recategorized > 0) modHints.push("categories");
  if (accountEdited > 0) modHints.push("accounts");
  if (detailsEdited > 0 && recategorized === 0 && accountEdited === 0) {
    modHints.push("details/notes/tags");
  }
  const suffix = modHints.length > 0 ? ` (${modHints.join(", ")})` : "";
  return `${modified.length.toLocaleString()} updated${suffix}`;
}

function summarizeLedgerTransactionDiff(
  saved: LedgerDocument,
  current: LedgerDocument,
): SaveChangeSummaryItem | null {
  const txDiff = diffById(
    saved.transactions,
    current.transactions,
    areTransactionsEqualForSummary,
  );
  if (
    txDiff.added.length === 0 &&
    txDiff.removed.length === 0 &&
    txDiff.modified.length === 0
  ) {
    return null;
  }
  const parts: string[] = [];
  if (txDiff.added.length > 0) {
    parts.push(`+${txDiff.added.length.toLocaleString()} added`);
  }
  if (txDiff.removed.length > 0) {
    parts.push(`-${txDiff.removed.length.toLocaleString()} removed`);
  }
  if (txDiff.modified.length > 0) {
    parts.push(formatModifiedTransactionsPart(txDiff.modified));
  }
  return {
    key: "tx",
    label: "Transactions",
    detail: formatDeltaList(parts),
    tone: resolveDiffTone(
      txDiff.added.length,
      txDiff.removed.length,
      txDiff.modified.length,
    ),
  };
}

function summarizeLedgerRulesDiff(
  saved: LedgerDocument,
  current: LedgerDocument,
): SaveChangeSummaryItem | null {
  const ruleDiff = diffById(saved.rules, current.rules);
  const rulesReordered =
    ruleDiff.added.length === 0 &&
    ruleDiff.removed.length === 0 &&
    ruleDiff.modified.length === 0 &&
    saved.rules.length === current.rules.length &&
    saved.rules.some((r, idx) => current.rules[idx]?.id !== r.id);

  if (
    ruleDiff.added.length === 0 &&
    ruleDiff.removed.length === 0 &&
    ruleDiff.modified.length === 0 &&
    !rulesReordered
  ) {
    return null;
  }
  const parts: string[] = [];
  if (ruleDiff.added.length > 0) parts.push(`+${ruleDiff.added.length} added`);
  if (ruleDiff.removed.length > 0) {
    parts.push(`-${ruleDiff.removed.length} removed`);
  }
  if (ruleDiff.modified.length > 0) {
    parts.push(`${ruleDiff.modified.length} updated`);
  }
  if (rulesReordered) parts.push("reordered");
  return {
    key: "rules",
    label: "Automation Rules",
    detail: formatDeltaList(parts),
    tone: "edit",
  };
}

function countSetDiff(prevList: string[], nextList: string[]) {
  const prevSet = new Set(prevList);
  const nextSet = new Set(nextList);
  const added = [...nextSet].filter((item) => !prevSet.has(item)).length;
  const removed = [...prevSet].filter((item) => !nextSet.has(item)).length;
  return { added, removed };
}

function summarizeLedgerAccountsDiff(
  saved: LedgerDocument,
  current: LedgerDocument,
): SaveChangeSummaryItem | null {
  const acctParts: string[] = [];
  const customDiff = countSetDiff(
    saved.customAccounts ?? [],
    current.customAccounts ?? [],
  );
  if (customDiff.added > 0) acctParts.push(`+${customDiff.added} added`);
  if (customDiff.removed > 0) acctParts.push(`-${customDiff.removed} removed`);

  const typeChanges = diffStringRecord(
    saved.accountTypes as Record<string, string> | undefined,
    current.accountTypes as Record<string, string> | undefined,
  );
  if (typeChanges > 0) {
    acctParts.push(
      `${typeChanges} type${typeChanges === 1 ? "" : "s"} updated`,
    );
  }

  const numberChanges = diffStringRecord(
    saved.accountNumbers,
    current.accountNumbers,
  );
  if (numberChanges > 0) {
    acctParts.push(
      `${numberChanges} account number${numberChanges === 1 ? "" : "s"} updated`,
    );
  }

  const closedDiff = countSetDiff(
    saved.closedAccounts ?? [],
    current.closedAccounts ?? [],
  );
  const closedTotal = closedDiff.added + closedDiff.removed;
  if (closedTotal > 0) acctParts.push(`${closedTotal} status changed`);

  return acctParts.length > 0
    ? {
        key: "accounts",
        label: "Accounts",
        detail: formatDeltaList(acctParts),
        tone: "edit",
      }
    : null;
}

function collectLedgerPreferenceParts(
  saved: LedgerDocument,
  current: LedgerDocument,
): string[] {
  const prefParts: string[] = [];
  if (saved.currency !== current.currency) {
    prefParts.push(`Currency (${saved.currency} → ${current.currency})`);
  }
  if ((saved.pageSize ?? 50) !== (current.pageSize ?? 50)) {
    prefParts.push(`Page size (${current.pageSize})`);
  }
  if (
    saved.darkMode !== current.darkMode &&
    typeof current.darkMode === "boolean"
  ) {
    prefParts.push(current.darkMode ? "Dark mode" : "Light mode");
  }
  const optionalSections: [string, unknown, unknown][] = [
    ["Export settings", saved.exportSettings, current.exportSettings],
    [
      "Ignored duplicate pairs",
      saved.ignoredDuplicatePairs ?? [],
      current.ignoredDuplicatePairs ?? [],
    ],
    ["Setup checklist", saved.setupChecklist, current.setupChecklist],
  ];
  for (const [label, prevVal, nextVal] of optionalSections) {
    if (stableJson(prevVal ?? null) !== stableJson(nextVal ?? null)) {
      prefParts.push(label);
    }
  }
  return prefParts;
}

function summarizeLedgerPreferencesDiff(
  saved: LedgerDocument,
  current: LedgerDocument,
): SaveChangeSummaryItem | null {
  const prefParts = collectLedgerPreferenceParts(saved, current);
  if (prefParts.length === 0) return null;
  return {
    key: "preferences",
    label: "Settings",
    detail: prefParts.join(", "),
    tone: "edit",
  };
}

function finalizeChangeSummaryResult(
  items: SaveChangeSummaryItem[],
  recentEdits: SaveChangeSummaryItem[],
  editCount: number,
): SaveChangeSummaryResult {
  if (items.length === 0 && recentEdits.length > 0) {
    return { items: recentEdits, recentEdits, source: "log", editCount };
  }
  return { items, recentEdits, source: "diff", editCount };
}

export function summarizeLedgerChangesSinceSave(
  saved: LedgerDocument | null,
  current: LedgerDocument,
  changeLog: UnsavedChangeEntry[] = [],
): SaveChangeSummaryResult {
  const recentEdits = aggregateUnsavedChangesLog(changeLog);

  if (!saved) {
    if (recentEdits.length > 0) {
      return {
        items: recentEdits,
        recentEdits,
        source: "log",
        editCount: changeLog.length,
      };
    }
    return {
      items: [
        {
          key: "unsaved_browser",
          label: "Unsaved workspace data",
          detail: `${current.transactions.length.toLocaleString()} tx`,
          tone: "neutral",
        },
      ],
      recentEdits,
      source: "fallback",
      editCount: 0,
    };
  }

  const candidates = [
    summarizeLedgerTransactionDiff(saved, current),
    summarizeSimpleEntityDiff(
      "categories",
      "Categories",
      saved.categories,
      current.categories,
    ),
    summarizeSimpleEntityDiff(
      "tags",
      "Tags",
      saved.tags ?? [],
      current.tags ?? [],
    ),
    summarizeLedgerRulesDiff(saved, current),
    summarizeLedgerAccountsDiff(saved, current),
    summarizeLedgerPreferencesDiff(saved, current),
  ];

  const items = candidates.filter(
    (entry): entry is SaveChangeSummaryItem => entry !== null,
  );
  return finalizeChangeSummaryResult(items, recentEdits, changeLog.length);
}

const FIRE_ASSUMPTION_LABELS: {
  key: keyof FireDocument["assumptions"];
  label: string;
}[] = [
  { key: "currentAge", label: "Current age" },
  { key: "targetRetirementAge", label: "Retirement age" },
  { key: "lifeExpectancyAge", label: "Horizon age" },
  { key: "annualIncome", label: "Annual income" },
  { key: "annualExpenses", label: "Annual expenses" },
  { key: "retirementExpenseRatioPct", label: "Retirement expense ratio" },
  { key: "incomeGrowthRatePct", label: "Income growth" },
  { key: "inflationRatePct", label: "Inflation" },
  { key: "preRetirementReturnPct", label: "Pre-retirement return" },
  { key: "postRetirementReturnPct", label: "Post-retirement return" },
  { key: "matchPreRetirementReturn", label: "Return matching" },
  { key: "safeWithdrawalRatePct", label: "Withdrawal rate (SWR)" },
  { key: "retirementTaxRatePct", label: "Retirement tax rate" },
  { key: "taxBaseMode", label: "Taxable base" },
  { key: "taxBracketsEnabled", label: "Tax bracket mode" },
  { key: "taxBrackets", label: "Tax brackets" },
  { key: "taxIncomeSplittingEnabled", label: "Spousal income splitting" },
  { key: "taxSplitPrimaryPct", label: "Income split ratio" },
  { key: "startingPortfolioOverride", label: "Starting balance override" },
  { key: "displayInRealDollars", label: "Dollar basis" },
];

function summarizeFirePortfolioAssetsDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem | null {
  const assetDiff = diffById(saved.portfolio.assets, current.portfolio.assets);
  const total =
    assetDiff.added.length +
    assetDiff.removed.length +
    assetDiff.modified.length;
  if (total === 0) return null;

  const prevTotal = saved.portfolio.assets.reduce(
    (sum, a) => sum + (a.value || 0),
    0,
  );
  const nextTotal = current.portfolio.assets.reduce(
    (sum, a) => sum + (a.value || 0),
    0,
  );
  const netDelta = nextTotal - prevTotal;

  const parts: string[] = [];
  if (assetDiff.added.length > 0) {
    parts.push(`+${assetDiff.added.length} added`);
  }
  if (assetDiff.removed.length > 0) {
    parts.push(`-${assetDiff.removed.length} removed`);
  }
  if (assetDiff.modified.length > 0) {
    parts.push(`${assetDiff.modified.length} updated`);
  }
  if (Math.abs(netDelta) >= 1) {
    parts.push(
      `total ${formatCurrency(netDelta, current.currency, {
        wholeDollars: true,
        showPlus: true,
      })}`,
    );
  }
  return {
    key: "portfolio_assets",
    label: "Portfolio Assets",
    detail: formatDeltaList(parts),
    tone: resolveDiffTone(
      assetDiff.added.length,
      assetDiff.removed.length,
      assetDiff.modified.length,
    ),
  };
}

function summarizeFireValuationsDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem | null {
  const valDiff = diffById(
    saved.portfolio.valuations ?? [],
    current.portfolio.valuations ?? [],
  );
  const dateChanged = saved.portfolio.asOfDate !== current.portfolio.asOfDate;
  if (
    valDiff.added.length === 0 &&
    valDiff.removed.length === 0 &&
    valDiff.modified.length === 0 &&
    !dateChanged
  ) {
    return null;
  }
  const parts: string[] = [];
  if (valDiff.added.length > 0) parts.push(`+${valDiff.added.length} added`);
  if (valDiff.removed.length > 0) {
    parts.push(`-${valDiff.removed.length} removed`);
  }
  if (valDiff.modified.length > 0) {
    parts.push(`${valDiff.modified.length} updated`);
  }
  if (parts.length === 0 && dateChanged) {
    parts.push(`as of ${current.portfolio.asOfDate}`);
  }
  return {
    key: "valuations",
    label: "Valuation History",
    detail: formatDeltaList(parts),
    tone: "edit",
  };
}

function summarizeFireInstitutionsDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem | null {
  const instDiff = countSetDiff(saved.institutions, current.institutions);
  const instRangesChanged =
    stableJson(saved.institutionActiveRanges ?? {}) !==
    stableJson(current.institutionActiveRanges ?? {});
  if (instDiff.added === 0 && instDiff.removed === 0 && !instRangesChanged) {
    return null;
  }
  const parts: string[] = [];
  if (instDiff.added > 0) parts.push(`+${instDiff.added} added`);
  if (instDiff.removed > 0) parts.push(`-${instDiff.removed} removed`);
  if (instRangesChanged) parts.push("active dates updated");
  return {
    key: "institutions",
    label: "Institutions",
    detail: formatDeltaList(parts),
    tone: "edit",
  };
}

function hasIdDiffChanged<T extends { id: string }>(
  prev: T[],
  next: T[],
): boolean {
  const diff = diffById(prev, next);
  return diff.added.length + diff.removed.length + diff.modified.length > 0;
}

function hasIncomeGrowthAssumptionsChanged(
  prevIncome: FireDocument["incomeWorksheet"],
  nextIncome: FireDocument["incomeWorksheet"],
): boolean {
  return (
    (prevIncome?.portfolioGrowthPct ?? null) !==
      (nextIncome?.portfolioGrowthPct ?? null) ||
    Boolean(prevIncome?.applyGrowthToPostRetirement) !==
      Boolean(nextIncome?.applyGrowthToPostRetirement)
  );
}

function collectFireIncomeChangedParts(
  prevIncome: FireDocument["incomeWorksheet"],
  nextIncome: FireDocument["incomeWorksheet"],
): string[] {
  const parts: string[] = [];
  const checks: Array<[string, boolean]> = [
    [
      "employment",
      hasIdDiffChanged(
        prevIncome?.employmentItems ?? [],
        nextIncome?.employmentItems ?? [],
      ),
    ],
    [
      "household",
      hasIdDiffChanged(prevIncome?.people ?? [], nextIncome?.people ?? []),
    ],
    [
      "pensions",
      hasIdDiffChanged(
        prevIncome?.pensions ?? [],
        nextIncome?.pensions ?? [],
      ) ||
        hasIdDiffChanged(
          prevIncome?.customPensions ?? [],
          nextIncome?.customPensions ?? [],
        ),
    ],
    [
      "windfalls",
      hasIdDiffChanged(
        prevIncome?.windfallItems ?? [],
        nextIncome?.windfallItems ?? [],
      ),
    ],
    [
      "growth assumptions",
      hasIncomeGrowthAssumptionsChanged(prevIncome, nextIncome),
    ],
  ];
  for (const [label, changed] of checks) {
    if (changed) parts.push(label);
  }
  return parts;
}

function summarizeFireIncomeWorksheetDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem | null {
  const prevIncome = saved.incomeWorksheet;
  const nextIncome = current.incomeWorksheet;
  if (stableJson(prevIncome ?? null) === stableJson(nextIncome ?? null)) {
    return null;
  }

  const parts = collectFireIncomeChangedParts(prevIncome, nextIncome);
  return {
    key: "income_worksheet",
    label: "Income Worksheet",
    detail: parts.length > 0 ? `${parts.join(", ")} updated` : "Updated",
    tone: "edit",
  };
}

function summarizeFireExpenseWorksheetDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem | null {
  const prevExp = saved.expenseWorksheet;
  const nextExp = current.expenseWorksheet;
  if (stableJson(prevExp ?? null) === stableJson(nextExp ?? null)) {
    return null;
  }
  const annDiff = diffById(
    prevExp?.annualItems ?? [],
    nextExp?.annualItems ?? [],
  );
  const perDiff = diffById(
    prevExp?.periodicItems ?? [],
    nextExp?.periodicItems ?? [],
  );
  const totalAdded = annDiff.added.length + perDiff.added.length;
  const totalRemoved = annDiff.removed.length + perDiff.removed.length;
  const totalModified = annDiff.modified.length + perDiff.modified.length;
  const parts: string[] = [];
  if (totalAdded > 0) parts.push(`+${totalAdded} added`);
  if (totalRemoved > 0) parts.push(`-${totalRemoved} removed`);
  if (totalModified > 0) parts.push(`${totalModified} updated`);
  if (parts.length === 0) parts.push("updated");
  return {
    key: "expense_worksheet",
    label: "Expense Worksheet",
    detail: formatDeltaList(parts),
    tone: "edit",
  };
}

function summarizeYearOverridesDiff(
  savedOverrides: FireDocument["yearOverrides"],
  currentOverrides: FireDocument["yearOverrides"],
): SaveChangeSummaryItem | null {
  if (stableJson(savedOverrides ?? {}) === stableJson(currentOverrides ?? {})) {
    return null;
  }
  const allYears = new Set([
    ...Object.keys(savedOverrides ?? {}),
    ...Object.keys(currentOverrides ?? {}),
  ]);
  let changedYears = 0;
  for (const y of allYears) {
    const yearNum = Number(y);
    if (
      stableJson(savedOverrides?.[yearNum] ?? null) !==
      stableJson(currentOverrides?.[yearNum] ?? null)
    ) {
      changedYears += 1;
    }
  }
  return {
    key: "year_overrides",
    label: "Year Overrides",
    detail: `${changedYears} year${changedYears === 1 ? "" : "s"} changed`,
    tone: "edit",
  };
}

function summarizeFireAssumptionsAndModelingDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem[] {
  const result: SaveChangeSummaryItem[] = [];
  const changedAssumptions = FIRE_ASSUMPTION_LABELS.filter(
    ({ key }) =>
      (saved.assumptions[key] ?? null) !== (current.assumptions[key] ?? null),
  ).map((entry) => entry.label);

  if (changedAssumptions.length > 0) {
    result.push({
      key: "assumptions",
      label: "Projection Assumptions",
      detail:
        changedAssumptions.length <= 3
          ? changedAssumptions.join(", ")
          : `${changedAssumptions.slice(0, 2).join(", ")} +${changedAssumptions.length - 2} more`,
      tone: "edit",
    });
  }

  if (
    stableJson(saved.modelingSettings ?? null) !==
    stableJson(current.modelingSettings ?? null)
  ) {
    result.push({
      key: "modeling_settings",
      label: "Modeling Settings",
      detail: "Return, volatility, or simulation parameters updated",
      tone: "edit",
    });
  }

  const overridesItem = summarizeYearOverridesDiff(
    saved.yearOverrides,
    current.yearOverrides,
  );
  if (overridesItem) result.push(overridesItem);

  return result;
}

function summarizeFireSettingsDiff(
  saved: FireDocument,
  current: FireDocument,
): SaveChangeSummaryItem[] {
  const result: SaveChangeSummaryItem[] = [];
  if (
    stableJson(saved.setupChecklist ?? null) !==
    stableJson(current.setupChecklist ?? null)
  ) {
    result.push({
      key: "setup_checklist",
      label: "Setup Checklist",
      detail: "Progress or display preferences updated",
      tone: "edit",
    });
  }

  const settingParts: string[] = [];
  if (saved.currency !== current.currency) {
    settingParts.push(`Currency (${saved.currency} → ${current.currency})`);
  }
  if (
    saved.darkMode !== current.darkMode &&
    typeof current.darkMode === "boolean"
  ) {
    settingParts.push(current.darkMode ? "Dark mode" : "Light mode");
  }
  if (settingParts.length > 0) {
    result.push({
      key: "fire_settings",
      label: "Settings",
      detail: settingParts.join(", "),
      tone: "edit",
    });
  }
  return result;
}

export function summarizeFireChangesSinceSave(
  saved: FireDocument | null,
  current: FireDocument,
  changeLog: UnsavedChangeEntry[] = [],
): SaveChangeSummaryResult {
  const recentEdits = aggregateUnsavedChangesLog(changeLog);

  if (!saved) {
    if (recentEdits.length > 0) {
      return {
        items: recentEdits,
        recentEdits,
        source: "log",
        editCount: changeLog.length,
      };
    }
    return {
      items: [
        {
          key: "unsaved_browser",
          label: "Unsaved FIRE plan data",
          detail: `${current.portfolio.assets.length} asset${
            current.portfolio.assets.length === 1 ? "" : "s"
          }, ${current.accounts.length} account${current.accounts.length === 1 ? "" : "s"}`,
          tone: "neutral",
        },
      ],
      recentEdits,
      source: "fallback",
      editCount: 0,
    };
  }

  const optionalItems = [
    summarizeFirePortfolioAssetsDiff(saved, current),
    summarizeSimpleEntityDiff(
      "fire_securities",
      "Stocks & ETFs",
      saved.portfolio.securities ?? [],
      current.portfolio.securities ?? [],
    ),
    summarizeFireValuationsDiff(saved, current),
    summarizeSimpleEntityDiff(
      "fire_accounts",
      "Accounts",
      saved.accounts,
      current.accounts,
    ),
    summarizeFireInstitutionsDiff(saved, current),
    summarizeFireIncomeWorksheetDiff(saved, current),
    summarizeFireExpenseWorksheetDiff(saved, current),
  ];

  const items: SaveChangeSummaryItem[] = [
    ...optionalItems.filter(
      (entry): entry is SaveChangeSummaryItem => entry !== null,
    ),
    ...summarizeFireAssumptionsAndModelingDiff(saved, current),
    ...summarizeFireSettingsDiff(saved, current),
  ];

  return finalizeChangeSummaryResult(items, recentEdits, changeLog.length);
}
