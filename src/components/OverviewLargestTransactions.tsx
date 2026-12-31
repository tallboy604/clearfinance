import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  CategorizationRule,
  Category,
  Tag,
  Transaction,
} from "../types/finance";
import {
  findAllMatchingRulesForTransaction,
  getTransactionRuleMatchStatus,
  prepareRules,
} from "../utils/categorizer";
import { getCurrencySymbol } from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import { NumericInput } from "./NumericInput";
import { TransactionRowItem } from "./TransactionRowItem";

interface OverviewLargestTransactionsProps {
  activePeriodLabel: string;
  currency: string;
  minAmountInput: string;
  onChangeMinAmountInput: (value: string) => void;
  minLargeThreshold: number;
  includeExcludedLarge: boolean;
  onChangeIncludeExcludedLarge: (checked: boolean) => void;
  topIncomeTransactions: Transaction[];
  topExpenseTransactions: Transaction[];
  categories: Category[];
  tags?: Tag[];
  rules?: CategorizationRule[];
  categoryMap: Map<string, Category>;
  categoryDisplayNames: Map<string, string>;
  onQuickCategorize?: (txId: string, categoryId: string | null) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
}

export function OverviewLargestTransactions({
  activePeriodLabel,
  currency,
  minAmountInput,
  onChangeMinAmountInput,
  minLargeThreshold,
  includeExcludedLarge,
  onChangeIncludeExcludedLarge,
  topIncomeTransactions,
  topExpenseTransactions,
  categories,
  tags = [],
  rules,
  categoryMap,
  categoryDisplayNames,
  onQuickCategorize,
  onEditTransaction,
  onApplyRuleForTransaction,
  onOpenRuleModal,
}: OverviewLargestTransactionsProps) {
  const currencySymbol = getCurrencySymbol(currency);
  const [expandedIncome, setExpandedIncome] = useState(false);
  const [expandedExpense, setExpandedExpense] = useState(false);
  const [editingCategoryTxId, setEditingCategoryTxId] = useState<string | null>(
    null,
  );

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const preparedRules = useMemo(
    () => (rules ? prepareRules(rules, categories) : []),
    [rules, categories],
  );

  const fmt = (amount: number, showPlus = false) =>
    formatCurrency(amount, currency, { wholeDollars: true, showPlus });

  const groups = [
    {
      key: "income",
      title: "Largest Income",
      rows: topIncomeTransactions,
      emptyMsg:
        minLargeThreshold > 0
          ? `No income transactions over ${fmt(minLargeThreshold)} in ${activePeriodLabel}.`
          : `No income transactions in ${activePeriodLabel}.`,
    },
    {
      key: "expense",
      title: "Largest Expenses",
      rows: topExpenseTransactions,
      emptyMsg:
        minLargeThreshold > 0
          ? `No expense transactions over ${fmt(minLargeThreshold)} in ${activePeriodLabel}.`
          : `No expense transactions in ${activePeriodLabel}.`,
    },
  ] as const;

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Largest Transactions ({activePeriodLabel})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {minLargeThreshold > 0
              ? `Amounts over ${fmt(minLargeThreshold)}`
              : "All non-zero amounts"}
            {onEditTransaction ? " · Click a row to edit" : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="largest-tx-threshold"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Over
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-2.5 text-xs font-mono text-slate-400">
                {currencySymbol}
              </span>
              <NumericInput
                id="largest-tx-threshold"
                min={0}
                step={50}
                allowEmpty
                value={
                  minAmountInput.trim() === "" ? null : Number(minAmountInput)
                }
                onChange={(val) => onChangeMinAmountInput(String(val))}
                onEmpty={() => onChangeMinAmountInput("")}
                ariaLabel="Minimum transaction amount threshold"
                className="w-24"
                inputClassName="min-h-[32px] pl-6 pr-2 py-1 bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700"
              />
            </div>
            {minLargeThreshold !== 500 && (
              <button
                type="button"
                onClick={() => onChangeMinAmountInput("500")}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Reset ({currencySymbol}500)
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeExcludedLarge}
              onChange={(e) => onChangeIncludeExcludedLarge(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
            />
            <span>Include excluded</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 items-start">
        {groups.map((group) => {
          const isExpanded =
            group.key === "income" ? expandedIncome : expandedExpense;
          const setExpanded =
            group.key === "income" ? setExpandedIncome : setExpandedExpense;
          const visibleRows = isExpanded ? group.rows : group.rows.slice(0, 10);

          return (
            <div
              key={group.key}
              className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                  {group.title}
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {group.rows.length.toLocaleString()} transaction
                  {group.rows.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.rows.length === 0 ? (
                  <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {group.emptyMsg}
                  </div>
                ) : (
                  visibleRows.map((tx) => {
                    const cat = tx.categoryId
                      ? categoryMap.get(tx.categoryId)
                      : undefined;
                    const isExcluded = cat?.type === "excluded";
                    const catLabel = tx.categoryId
                      ? (categoryDisplayNames.get(tx.categoryId) ??
                        "Uncategorized")
                      : "Uncategorized";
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
                      ? (categoryDisplayNames.get(primaryRule.categoryId) ??
                        "Unknown Category")
                      : undefined;

                    return (
                      <TransactionRowItem
                        key={tx.id}
                        tx={tx}
                        categories={categories}
                        tagMap={tagMap}
                        categoryLabel={catLabel}
                        currency={currency}
                        isExcluded={isExcluded}
                        isEditingCategory={editingCategoryTxId === tx.id}
                        onStartEditCategory={setEditingCategoryTxId}
                        onCancelEditCategory={() =>
                          setEditingCategoryTxId(null)
                        }
                        onQuickCategorize={onQuickCategorize ?? (() => {})}
                        onEditTransaction={(rowTx) =>
                          onEditTransaction?.(rowTx)
                        }
                        matchingRules={matchingRules}
                        ruleMatchStatus={ruleMatchStatus}
                        applicableRuleCategoryLabel={
                          applicableRuleCategoryLabel
                        }
                        onOpenRuleModal={onOpenRuleModal}
                        onApplyRuleForTransaction={onApplyRuleForTransaction}
                      />
                    );
                  })
                )}
              </div>

              {group.rows.length > 10 && (
                <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    <span>
                      {isExpanded
                        ? "Show top 10 only"
                        : `Show all ${group.rows.length.toLocaleString()} transactions`}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
