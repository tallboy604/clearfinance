import { ArrowDownUp, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  AccountType,
  CategorizationRule,
  Category,
  DrillDownContext,
  Tag,
  Transaction,
} from "../types/finance";
import { buildCategoryDisplayNameMap } from "../utils/categories";
import {
  findAllMatchingRulesForTransaction,
  getTransactionRuleMatchStatus,
  prepareRules,
} from "../utils/categorizer";
import {
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  formatCurrency,
  normalizePageSize,
} from "../utils/defaults";
import { PaginationControls } from "./PaginationControls";
import { TransactionRowItem } from "./TransactionRowItem";

interface DrillDownSheetProps {
  context: DrillDownContext | null;
  transactions: Transaction[];
  categories: Category[];
  tags?: Tag[];
  rules?: CategorizationRule[];
  accountTypes?: Record<string, AccountType>;
  currency: string;
  pageSize?: number;
  onClose: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
}

export type DrillDownSortOrder =
  | "amount:desc"
  | "amount:asc"
  | "date:desc"
  | "date:asc"
  | "description:asc"
  | "description:desc";

function compareDrillDownTransactions(
  a: Transaction,
  b: Transaction,
  order: DrillDownSortOrder,
): number {
  switch (order) {
    case "amount:desc": {
      // Primary: largest magnitude first; tie-breakers: positive before negative, then newest date
      const diff = Math.abs(b.amount) - Math.abs(a.amount);
      if (Math.abs(diff) > 0.0001) return diff;
      if (b.amount !== a.amount) return b.amount - a.amount;
      return b.date.localeCompare(a.date);
    }
    case "amount:asc": {
      // Primary: smallest magnitude first; tie-breakers: oldest date
      const diff = Math.abs(a.amount) - Math.abs(b.amount);
      if (Math.abs(diff) > 0.0001) return diff;
      if (a.amount !== b.amount) return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    }
    case "date:desc": {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return Math.abs(b.amount) - Math.abs(a.amount);
    }
    case "date:asc": {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return Math.abs(b.amount) - Math.abs(a.amount);
    }
    case "description:asc": {
      const cmp = a.description.localeCompare(b.description);
      if (cmp !== 0) return cmp;
      return b.date.localeCompare(a.date);
    }
    case "description:desc": {
      const cmp = b.description.localeCompare(a.description);
      if (cmp !== 0) return cmp;
      return b.date.localeCompare(a.date);
    }
    default:
      return 0;
  }
}

const PAGE_SIZE_FALLBACK = DEFAULT_TRANSACTIONS_PAGE_SIZE;

export function DrillDownSheet({
  context,
  transactions,
  categories,
  tags = [],
  rules,
  accountTypes,
  currency,
  pageSize,
  onClose,
  onQuickCategorize,
  onEditTransaction,
  onApplyRuleForTransaction,
  onOpenRuleModal,
}: DrillDownSheetProps) {
  const [sortOrder, setSortOrder] = useState<DrillDownSortOrder>("amount:desc");
  const [editingCategoryTxId, setEditingCategoryTxId] = useState<string | null>(
    null,
  );
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!context) return;
    setPage(1);
    setSortOrder("amount:desc");
    setEditingCategoryTxId(null);
  }, [context]);

  const categoryNameMap = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const preparedRules = useMemo(
    () => (rules ? prepareRules(rules, categories) : []),
    [rules, categories],
  );

  const total = useMemo(
    () => transactions.reduce((sum, tx) => sum + tx.amount, 0),
    [transactions],
  );

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) =>
      compareDrillDownTransactions(a, b, sortOrder),
    );
  }, [transactions, sortOrder]);

  const effectivePageSize = normalizePageSize(pageSize ?? PAGE_SIZE_FALLBACK);
  const totalPages = Math.max(
    1,
    Math.ceil(sortedTransactions.length / effectivePageSize),
  );
  const safePage = Math.min(Math.max(1, page), totalPages);

  const displayedSlice = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return sortedTransactions.slice(start, start + effectivePageSize);
  }, [sortedTransactions, safePage, effectivePageSize]);

  if (!context) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drilldown-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full sm:max-w-xl h-full bg-white dark:bg-[#161D22] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3
              id="drilldown-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {context.title}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span>{context.subtitle}</span>
              <span>·</span>
              <span className="font-mono font-medium">
                {transactions.length.toLocaleString()} transaction(s)
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drill-down"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & Sort strip */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Net Total:</span>
            <span
              className={`font-mono tabular-nums text-sm font-semibold ${
                total > 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {formatCurrency(total, currency, { showPlus: true })}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label
              htmlFor="drilldown-sort"
              className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Sort:
            </label>
            <select
              id="drilldown-sort"
              aria-label="Sort drilldown transactions"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as DrillDownSortOrder);
                setPage(1);
              }}
              className="text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="amount:desc">Amount (highest)</option>
              <option value="amount:asc">Amount (lowest)</option>
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
              <option value="description:asc">Description (A–Z)</option>
              <option value="description:desc">Description (Z–A)</option>
            </select>
          </div>
        </div>

        {/* Transaction rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar">
          {sortedTransactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No transactions match this selection.
            </div>
          ) : (
            displayedSlice.map((tx) => {
              const matchingRules =
                preparedRules.length > 0
                  ? findAllMatchingRulesForTransaction(
                      tx.description,
                      tx.amount,
                      preparedRules,
                    )
                  : [];
              const ruleMatchStatus = getTransactionRuleMatchStatus(
                tx,
                matchingRules,
              );
              const primaryRule = matchingRules[0] ?? null;
              const applicableRuleCategoryLabel = primaryRule
                ? (categoryNameMap.get(primaryRule.categoryId) ??
                  "Unknown Category")
                : undefined;
              return (
                <TransactionRowItem
                  key={tx.id}
                  tx={tx}
                  categories={categories}
                  tagMap={tagMap}
                  categoryLabel={
                    tx.categoryId
                      ? (categoryNameMap.get(tx.categoryId) ?? "Uncategorized")
                      : "Uncategorized"
                  }
                  currency={currency}
                  isEditingCategory={editingCategoryTxId === tx.id}
                  onStartEditCategory={setEditingCategoryTxId}
                  onCancelEditCategory={() => setEditingCategoryTxId(null)}
                  onQuickCategorize={onQuickCategorize}
                  onEditTransaction={onEditTransaction}
                  matchingRules={matchingRules}
                  ruleMatchStatus={ruleMatchStatus}
                  applicableRuleCategoryLabel={applicableRuleCategoryLabel}
                  onOpenRuleModal={onOpenRuleModal}
                  onApplyRuleForTransaction={onApplyRuleForTransaction}
                  accountTypes={accountTypes}
                />
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <PaginationControls
          page={safePage}
          totalPages={totalPages}
          pageSize={effectivePageSize}
          totalItems={transactions.length}
          onPageChange={setPage}
          variant="sheetFooter"
        />
      </div>
    </div>
  );
}
