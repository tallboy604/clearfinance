import { LedgerDocument } from '../types/finance';
import { FireDocument } from '../types/fire';
import { formatCurrency } from './defaults';

export interface UnsavedChangeEntry {
  label: string;
  timestamp: string;
}

export interface SaveChangeSummaryItem {
  key: string;
  label: string;
  detail?: string;
  tone?: 'add' | 'edit' | 'remove' | 'neutral';
}

export interface SaveChangeSummaryResult {
  items: SaveChangeSummaryItem[];
  recentEdits: SaveChangeSummaryItem[];
  source: 'diff' | 'log' | 'fallback';
  editCount: number;
}

export const MAX_UNSAVED_CHANGE_LOG = 120;

export function normalizeUnsavedChangesLog(raw: unknown): UnsavedChangeEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: UnsavedChangeEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    if (!label) continue;
    const timestamp =
      typeof obj.timestamp === 'string' && obj.timestamp
        ? obj.timestamp
        : new Date().toISOString();
    result.push({ label, timestamp });
  }
  return result.slice(-MAX_UNSAVED_CHANGE_LOG);
}

export function aggregateUnsavedChangesLog(
  entries: UnsavedChangeEntry[]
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
    const meta = counts.get(label)!;
    const lower = label.toLowerCase();
    const tone: SaveChangeSummaryItem['tone'] =
      lower.startsWith('add') || lower.startsWith('import') || lower.startsWith('create')
        ? 'add'
        : lower.startsWith('delete') || lower.startsWith('remove') || lower.startsWith('clear')
        ? 'remove'
        : 'edit';
    return {
      key: `log_${idx}_${label}`,
      label,
      detail: meta.count > 1 ? `×${meta.count}` : undefined,
      tone,
    };
  });
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(',')}}`;
}

function formatDeltaList(parts: string[]): string {
  return parts.filter(Boolean).join(', ');
}

function diffById<T extends { id: string }>(
  prevItems: T[],
  nextItems: T[],
  isEqual: (a: T, b: T) => boolean = (a, b) => stableJson(a) === stableJson(b)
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
  nextRec: Record<string, string> | undefined
): number {
  const prev = prevRec ?? {};
  const next = nextRec ?? {};
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  let changed = 0;
  for (const k of keys) {
    if ((prev[k] ?? '') !== (next[k] ?? '')) {
      changed += 1;
    }
  }
  return changed;
}

export function summarizeLedgerChangesSinceSave(
  saved: LedgerDocument | null,
  current: LedgerDocument,
  changeLog: UnsavedChangeEntry[] = []
): SaveChangeSummaryResult {
  const recentEdits = aggregateUnsavedChangesLog(changeLog);

  if (!saved) {
    if (recentEdits.length > 0) {
      return {
        items: recentEdits,
        recentEdits,
        source: 'log',
        editCount: changeLog.length,
      };
    }
    return {
      items: [
        {
          key: 'unsaved_browser',
          label: 'Unsaved workspace data',
          detail: `${current.transactions.length.toLocaleString()} tx`,
          tone: 'neutral',
        },
      ],
      recentEdits,
      source: 'fallback',
      editCount: 0,
    };
  }

  const items: SaveChangeSummaryItem[] = [];

  // 1. Transactions diff
  const txDiff = diffById(saved.transactions, current.transactions, (a, b) => {
    return (
      a.date === b.date &&
      a.description === b.description &&
      a.amount === b.amount &&
      a.account === b.account &&
      (a.categoryId ?? null) === (b.categoryId ?? null) &&
      (a.notes ?? '') === (b.notes ?? '') &&
      stableJson(a.tagIds ?? []) === stableJson(b.tagIds ?? [])
    );
  });

  if (
    txDiff.added.length > 0 ||
    txDiff.removed.length > 0 ||
    txDiff.modified.length > 0
  ) {
    const parts: string[] = [];
    if (txDiff.added.length > 0) {
      parts.push(`+${txDiff.added.length.toLocaleString()} added`);
    }
    if (txDiff.removed.length > 0) {
      parts.push(`-${txDiff.removed.length.toLocaleString()} removed`);
    }
    if (txDiff.modified.length > 0) {
      let recategorized = 0;
      let accountEdited = 0;
      let detailsEdited = 0;
      for (let i = 0; i < txDiff.modified.length; i += 1) {
        const { prev, next } = txDiff.modified[i];
        if ((prev.categoryId ?? null) !== (next.categoryId ?? null)) recategorized += 1;
        if (prev.account !== next.account) accountEdited += 1;
        if (
          prev.date !== next.date ||
          prev.description !== next.description ||
          prev.amount !== next.amount ||
          (prev.notes ?? '') !== (next.notes ?? '') ||
          stableJson(prev.tagIds ?? []) !== stableJson(next.tagIds ?? [])
        ) {
          detailsEdited += 1;
        }
      }
      const modHints: string[] = [];
      if (recategorized > 0) modHints.push('categories');
      if (accountEdited > 0) modHints.push('accounts');
      if (detailsEdited > 0 && recategorized === 0 && accountEdited === 0) {
        modHints.push('details/notes/tags');
      }
      parts.push(
        `${txDiff.modified.length.toLocaleString()} updated${
          modHints.length > 0 ? ` (${modHints.join(', ')})` : ''
        }`
      );
    }
    items.push({
      key: 'tx',
      label: 'Transactions',
      detail: formatDeltaList(parts),
      tone:
        txDiff.removed.length > 0 && txDiff.added.length === 0 && txDiff.modified.length === 0
          ? 'remove'
          : txDiff.added.length > 0 && txDiff.removed.length === 0 && txDiff.modified.length === 0
          ? 'add'
          : 'edit',
    });
  }

  // 2. Categories diff
  const catDiff = diffById(saved.categories, current.categories);
  if (catDiff.added.length > 0 || catDiff.removed.length > 0 || catDiff.modified.length > 0) {
    const parts: string[] = [];
    if (catDiff.added.length > 0) parts.push(`+${catDiff.added.length} added`);
    if (catDiff.removed.length > 0) parts.push(`-${catDiff.removed.length} removed`);
    if (catDiff.modified.length > 0) parts.push(`${catDiff.modified.length} updated`);
    items.push({
      key: 'categories',
      label: 'Categories',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 3. Tags diff
  const tagDiff = diffById(saved.tags ?? [], current.tags ?? []);
  if (tagDiff.added.length > 0 || tagDiff.removed.length > 0 || tagDiff.modified.length > 0) {
    const parts: string[] = [];
    if (tagDiff.added.length > 0) parts.push(`+${tagDiff.added.length} added`);
    if (tagDiff.removed.length > 0) parts.push(`-${tagDiff.removed.length} removed`);
    if (tagDiff.modified.length > 0) parts.push(`${tagDiff.modified.length} updated`);
    items.push({
      key: 'tags',
      label: 'Tags',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 4. Rules diff
  const ruleDiff = diffById(saved.rules, current.rules);
  const rulesReordered =
    ruleDiff.added.length === 0 &&
    ruleDiff.removed.length === 0 &&
    ruleDiff.modified.length === 0 &&
    saved.rules.length === current.rules.length &&
    saved.rules.some((r, idx) => current.rules[idx]?.id !== r.id);
  if (
    ruleDiff.added.length > 0 ||
    ruleDiff.removed.length > 0 ||
    ruleDiff.modified.length > 0 ||
    rulesReordered
  ) {
    const parts: string[] = [];
    if (ruleDiff.added.length > 0) parts.push(`+${ruleDiff.added.length} added`);
    if (ruleDiff.removed.length > 0) parts.push(`-${ruleDiff.removed.length} removed`);
    if (ruleDiff.modified.length > 0) parts.push(`${ruleDiff.modified.length} updated`);
    if (rulesReordered) parts.push('reordered');
    items.push({
      key: 'rules',
      label: 'Automation Rules',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 5. Accounts & account metadata diff
  const acctParts: string[] = [];
  const prevCustom = new Set(saved.customAccounts ?? []);
  const nextCustom = new Set(current.customAccounts ?? []);
  const addedAccts = [...nextCustom].filter((a) => !prevCustom.has(a)).length;
  const removedAccts = [...prevCustom].filter((a) => !nextCustom.has(a)).length;
  if (addedAccts > 0) acctParts.push(`+${addedAccts} added`);
  if (removedAccts > 0) acctParts.push(`-${removedAccts} removed`);

  const typeChanges = diffStringRecord(
    saved.accountTypes as Record<string, string> | undefined,
    current.accountTypes as Record<string, string> | undefined
  );
  if (typeChanges > 0) acctParts.push(`${typeChanges} type${typeChanges === 1 ? '' : 's'} updated`);

  const numberChanges = diffStringRecord(saved.accountNumbers, current.accountNumbers);
  if (numberChanges > 0) {
    acctParts.push(`${numberChanges} account number${numberChanges === 1 ? '' : 's'} updated`);
  }

  const prevClosed = new Set(saved.closedAccounts ?? []);
  const nextClosed = new Set(current.closedAccounts ?? []);
  const closedDiff =
    [...nextClosed].filter((a) => !prevClosed.has(a)).length +
    [...prevClosed].filter((a) => !nextClosed.has(a)).length;
  if (closedDiff > 0) acctParts.push(`${closedDiff} status changed`);

  if (acctParts.length > 0) {
    items.push({
      key: 'accounts',
      label: 'Accounts',
      detail: formatDeltaList(acctParts),
      tone: 'edit',
    });
  }

  // 6. Preferences & settings diff
  const prefParts: string[] = [];
  if (saved.currency !== current.currency) {
    prefParts.push(`Currency (${saved.currency} → ${current.currency})`);
  }
  if ((saved.pageSize ?? 50) !== (current.pageSize ?? 50)) {
    prefParts.push(`Page size (${current.pageSize})`);
  }
  if (saved.darkMode !== current.darkMode && typeof current.darkMode === 'boolean') {
    prefParts.push(current.darkMode ? 'Dark mode' : 'Light mode');
  }
  if (stableJson(saved.exportSettings ?? null) !== stableJson(current.exportSettings ?? null)) {
    prefParts.push('Export settings');
  }
  if (
    stableJson(saved.ignoredDuplicatePairs ?? []) !==
    stableJson(current.ignoredDuplicatePairs ?? [])
  ) {
    prefParts.push('Ignored duplicate pairs');
  }
  if (stableJson(saved.setupChecklist ?? null) !== stableJson(current.setupChecklist ?? null)) {
    prefParts.push('Setup checklist');
  }
  if (prefParts.length > 0) {
    items.push({
      key: 'preferences',
      label: 'Settings',
      detail: prefParts.join(', '),
      tone: 'edit',
    });
  }

  if (items.length === 0 && recentEdits.length > 0) {
    return {
      items: recentEdits,
      recentEdits,
      source: 'log',
      editCount: changeLog.length,
    };
  }

  return {
    items,
    recentEdits,
    source: 'diff',
    editCount: changeLog.length,
  };
}

const FIRE_ASSUMPTION_LABELS: { key: keyof FireDocument['assumptions']; label: string }[] = [
  { key: 'currentAge', label: 'Current age' },
  { key: 'targetRetirementAge', label: 'Retirement age' },
  { key: 'lifeExpectancyAge', label: 'Horizon age' },
  { key: 'annualIncome', label: 'Annual income' },
  { key: 'annualExpenses', label: 'Annual expenses' },
  { key: 'retirementExpenseRatioPct', label: 'Retirement expense ratio' },
  { key: 'incomeGrowthRatePct', label: 'Income growth' },
  { key: 'inflationRatePct', label: 'Inflation' },
  { key: 'preRetirementReturnPct', label: 'Pre-retirement return' },
  { key: 'postRetirementReturnPct', label: 'Post-retirement return' },
  { key: 'matchPreRetirementReturn', label: 'Return matching' },
  { key: 'safeWithdrawalRatePct', label: 'Withdrawal rate (SWR)' },
  { key: 'retirementTaxRatePct', label: 'Retirement tax rate' },
  { key: 'taxBaseMode', label: 'Taxable base' },
  { key: 'taxBracketsEnabled', label: 'Tax bracket mode' },
  { key: 'taxBrackets', label: 'Tax brackets' },
  { key: 'taxIncomeSplittingEnabled', label: 'Spousal income splitting' },
  { key: 'taxSplitPrimaryPct', label: 'Income split ratio' },
  { key: 'startingPortfolioOverride', label: 'Starting balance override' },
  { key: 'displayInRealDollars', label: 'Dollar basis' },
];

export function summarizeFireChangesSinceSave(
  saved: FireDocument | null,
  current: FireDocument,
  changeLog: UnsavedChangeEntry[] = []
): SaveChangeSummaryResult {
  const recentEdits = aggregateUnsavedChangesLog(changeLog);

  if (!saved) {
    if (recentEdits.length > 0) {
      return {
        items: recentEdits,
        recentEdits,
        source: 'log',
        editCount: changeLog.length,
      };
    }
    return {
      items: [
        {
          key: 'unsaved_browser',
          label: 'Unsaved FIRE plan data',
          detail: `${current.portfolio.assets.length} asset${
            current.portfolio.assets.length === 1 ? '' : 's'
          }, ${current.accounts.length} account${current.accounts.length === 1 ? '' : 's'}`,
          tone: 'neutral',
        },
      ],
      recentEdits,
      source: 'fallback',
      editCount: 0,
    };
  }

  const items: SaveChangeSummaryItem[] = [];

  // 1. Portfolio assets diff & net balance delta
  const assetDiff = diffById(saved.portfolio.assets, current.portfolio.assets);
  const prevTotal = saved.portfolio.assets.reduce((sum, a) => sum + (a.value || 0), 0);
  const nextTotal = current.portfolio.assets.reduce((sum, a) => sum + (a.value || 0), 0);
  const netDelta = nextTotal - prevTotal;

  if (
    assetDiff.added.length > 0 ||
    assetDiff.removed.length > 0 ||
    assetDiff.modified.length > 0
  ) {
    const parts: string[] = [];
    if (assetDiff.added.length > 0) parts.push(`+${assetDiff.added.length} added`);
    if (assetDiff.removed.length > 0) parts.push(`-${assetDiff.removed.length} removed`);
    if (assetDiff.modified.length > 0) parts.push(`${assetDiff.modified.length} updated`);
    if (Math.abs(netDelta) >= 1) {
      parts.push(
        `total ${formatCurrency(netDelta, current.currency, {
          wholeDollars: true,
          showPlus: true,
        })}`
      );
    }
    items.push({
      key: 'portfolio_assets',
      label: 'Portfolio Assets',
      detail: formatDeltaList(parts),
      tone:
        assetDiff.removed.length > 0 &&
        assetDiff.added.length === 0 &&
        assetDiff.modified.length === 0
          ? 'remove'
          : assetDiff.added.length > 0 &&
            assetDiff.removed.length === 0 &&
            assetDiff.modified.length === 0
          ? 'add'
          : 'edit',
    });
  }

  // 2. Valuations diff
  const valDiff = diffById(
    saved.portfolio.valuations ?? [],
    current.portfolio.valuations ?? []
  );
  if (
    valDiff.added.length > 0 ||
    valDiff.removed.length > 0 ||
    valDiff.modified.length > 0 ||
    saved.portfolio.asOfDate !== current.portfolio.asOfDate
  ) {
    const parts: string[] = [];
    if (valDiff.added.length > 0) parts.push(`+${valDiff.added.length} added`);
    if (valDiff.removed.length > 0) parts.push(`-${valDiff.removed.length} removed`);
    if (valDiff.modified.length > 0) parts.push(`${valDiff.modified.length} updated`);
    if (parts.length === 0 && saved.portfolio.asOfDate !== current.portfolio.asOfDate) {
      parts.push(`as of ${current.portfolio.asOfDate}`);
    }
    items.push({
      key: 'valuations',
      label: 'Valuation History',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 3. Accounts & Institutions diff
  const acctDiff = diffById(saved.accounts, current.accounts);
  const prevInst = new Set(saved.institutions);
  const nextInst = new Set(current.institutions);
  const addedInst = [...nextInst].filter((i) => !prevInst.has(i)).length;
  const removedInst = [...prevInst].filter((i) => !nextInst.has(i)).length;
  const instRangesChanged =
    stableJson(saved.institutionActiveRanges ?? {}) !==
    stableJson(current.institutionActiveRanges ?? {});

  if (
    acctDiff.added.length > 0 ||
    acctDiff.removed.length > 0 ||
    acctDiff.modified.length > 0
  ) {
    const parts: string[] = [];
    if (acctDiff.added.length > 0) parts.push(`+${acctDiff.added.length} added`);
    if (acctDiff.removed.length > 0) parts.push(`-${acctDiff.removed.length} removed`);
    if (acctDiff.modified.length > 0) parts.push(`${acctDiff.modified.length} updated`);
    items.push({
      key: 'fire_accounts',
      label: 'Accounts',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  if (addedInst > 0 || removedInst > 0 || instRangesChanged) {
    const parts: string[] = [];
    if (addedInst > 0) parts.push(`+${addedInst} added`);
    if (removedInst > 0) parts.push(`-${removedInst} removed`);
    if (instRangesChanged) parts.push('active dates updated');
    items.push({
      key: 'institutions',
      label: 'Institutions',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 4. Income Worksheet diff
  const prevIncome = saved.incomeWorksheet;
  const nextIncome = current.incomeWorksheet;
  if (stableJson(prevIncome ?? null) !== stableJson(nextIncome ?? null)) {
    const parts: string[] = [];
    const empDiff = diffById(
      prevIncome?.employmentItems ?? [],
      nextIncome?.employmentItems ?? []
    );
    const empCount =
      empDiff.added.length + empDiff.removed.length + empDiff.modified.length;
    if (empCount > 0) parts.push('employment');

    const pplDiff = diffById(prevIncome?.people ?? [], nextIncome?.people ?? []);
    if (pplDiff.added.length + pplDiff.removed.length + pplDiff.modified.length > 0) {
      parts.push('household');
    }

    const penDiff = diffById(prevIncome?.pensions ?? [], nextIncome?.pensions ?? []);
    const cPenDiff = diffById(
      prevIncome?.customPensions ?? [],
      nextIncome?.customPensions ?? []
    );
    if (
      penDiff.added.length +
        penDiff.removed.length +
        penDiff.modified.length +
        cPenDiff.added.length +
        cPenDiff.removed.length +
        cPenDiff.modified.length >
      0
    ) {
      parts.push('pensions');
    }

    const wfDiff = diffById(prevIncome?.windfallItems ?? [], nextIncome?.windfallItems ?? []);
    if (wfDiff.added.length + wfDiff.removed.length + wfDiff.modified.length > 0) {
      parts.push('windfalls');
    }

    if (
      (prevIncome?.portfolioGrowthPct ?? null) !== (nextIncome?.portfolioGrowthPct ?? null) ||
      Boolean(prevIncome?.applyGrowthToPostRetirement) !==
        Boolean(nextIncome?.applyGrowthToPostRetirement)
    ) {
      parts.push('growth assumptions');
    }

    items.push({
      key: 'income_worksheet',
      label: 'Income Worksheet',
      detail: parts.length > 0 ? `${parts.join(', ')} updated` : 'Updated',
      tone: 'edit',
    });
  }

  // 5. Expense Worksheet diff
  const prevExp = saved.expenseWorksheet;
  const nextExp = current.expenseWorksheet;
  if (stableJson(prevExp ?? null) !== stableJson(nextExp ?? null)) {
    const annDiff = diffById(prevExp?.annualItems ?? [], nextExp?.annualItems ?? []);
    const perDiff = diffById(prevExp?.periodicItems ?? [], nextExp?.periodicItems ?? []);
    const totalAdded = annDiff.added.length + perDiff.added.length;
    const totalRemoved = annDiff.removed.length + perDiff.removed.length;
    const totalModified = annDiff.modified.length + perDiff.modified.length;
    const parts: string[] = [];
    if (totalAdded > 0) parts.push(`+${totalAdded} added`);
    if (totalRemoved > 0) parts.push(`-${totalRemoved} removed`);
    if (totalModified > 0) parts.push(`${totalModified} updated`);
    if (parts.length === 0) parts.push('updated');
    items.push({
      key: 'expense_worksheet',
      label: 'Expense Worksheet',
      detail: formatDeltaList(parts),
      tone: 'edit',
    });
  }

  // 6. Projection Assumptions & Modeling Settings & Year Overrides
  const changedAssumptions = FIRE_ASSUMPTION_LABELS.filter(
    ({ key }) => (saved.assumptions[key] ?? null) !== (current.assumptions[key] ?? null)
  ).map((entry) => entry.label);

  if (changedAssumptions.length > 0) {
    items.push({
      key: 'assumptions',
      label: 'Projection Assumptions',
      detail:
        changedAssumptions.length <= 3
          ? changedAssumptions.join(', ')
          : `${changedAssumptions.slice(0, 2).join(', ')} +${changedAssumptions.length - 2} more`,
      tone: 'edit',
    });
  }

  if (
    stableJson(saved.modelingSettings ?? null) !==
    stableJson(current.modelingSettings ?? null)
  ) {
    items.push({
      key: 'modeling_settings',
      label: 'Modeling Settings',
      detail: 'Return, volatility, or simulation parameters updated',
      tone: 'edit',
    });
  }

  if (stableJson(saved.yearOverrides ?? {}) !== stableJson(current.yearOverrides ?? {})) {
    const prevYears = new Set(Object.keys(saved.yearOverrides ?? {}));
    const nextYears = new Set(Object.keys(current.yearOverrides ?? {}));
    const allYears = new Set([...prevYears, ...nextYears]);
    let changedYears = 0;
    for (const y of allYears) {
      if (
        stableJson(saved.yearOverrides?.[Number(y)] ?? null) !==
        stableJson(current.yearOverrides?.[Number(y)] ?? null)
      ) {
        changedYears += 1;
      }
    }
    items.push({
      key: 'year_overrides',
      label: 'Year Overrides',
      detail: `${changedYears} year${changedYears === 1 ? '' : 's'} changed`,
      tone: 'edit',
    });
  }

  // 7. Setup Checklist & General Settings
  if (stableJson(saved.setupChecklist ?? null) !== stableJson(current.setupChecklist ?? null)) {
    items.push({
      key: 'setup_checklist',
      label: 'Setup Checklist',
      detail: 'Progress or display preferences updated',
      tone: 'edit',
    });
  }

  const settingParts: string[] = [];
  if (saved.currency !== current.currency) {
    settingParts.push(`Currency (${saved.currency} → ${current.currency})`);
  }
  if (saved.darkMode !== current.darkMode && typeof current.darkMode === 'boolean') {
    settingParts.push(current.darkMode ? 'Dark mode' : 'Light mode');
  }
  if (settingParts.length > 0) {
    items.push({
      key: 'fire_settings',
      label: 'Settings',
      detail: settingParts.join(', '),
      tone: 'edit',
    });
  }

  if (items.length === 0 && recentEdits.length > 0) {
    return {
      items: recentEdits,
      recentEdits,
      source: 'log',
      editCount: changeLog.length,
    };
  }

  return {
    items,
    recentEdits,
    source: 'diff',
    editCount: changeLog.length,
  };
}
