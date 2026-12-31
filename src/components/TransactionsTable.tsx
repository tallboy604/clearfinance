import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Pencil,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type {
  AccountType,
  CategorizationRule,
  Category,
  Tag,
  Transaction,
} from "../types/finance";
import {
  findAllMatchingRulesForTransaction,
  getTransactionRuleMatchStatus,
  type PreparedRule,
  type TransactionRuleMatchStatus,
} from "../utils/categorizer";
import { formatCurrency } from "../utils/defaults";
import { getTagColor, getTransactionTagIds } from "../utils/tags";
import type { TxSortField } from "../utils/urlRouting";
import { AccountTypeIcon } from "./AccountTypeIcon";
import { CategorySelect } from "./CategorySelect";

interface TransactionsTableProps {
  transactions: Transaction[];
  categories: Category[];
  tagMap: Map<string, Tag>;
  categoryMap: Map<string, Category>;
  categoryDisplayNameMap: Map<string, string>;
  accountTypes?: Record<string, AccountType>;
  currency: string;
  sortField: TxSortField;
  sortAsc: boolean;
  onSortColumn: (field: TxSortField) => void;
  selectedIds: Set<string>;
  allPageSelected: boolean;
  onToggleSelect: (txId: string) => void;
  onToggleSelectPage: () => void;
  editingCategoryTxId: string | null;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
  preparedRules: PreparedRule[];
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
}

function TableRuleSparklesButton({
  tx,
  catLabel,
  matchingRules,
  ruleMatchStatus,
  primaryRule,
  targetLabel,
  onOpenRuleModal,
  onApplyRuleForTransaction,
}: {
  tx: Transaction;
  catLabel: string;
  matchingRules: CategorizationRule[];
  ruleMatchStatus: TransactionRuleMatchStatus;
  primaryRule: CategorizationRule | null;
  targetLabel: string;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
}) {
  if (!ruleMatchStatus || !primaryRule) return null;

  const title =
    ruleMatchStatus === "uncategorized"
      ? `Rule can be applied: assigns "${targetLabel}" (click to review and apply)`
      : ruleMatchStatus === "conflict"
        ? `Rule conflict: rule assigns "${targetLabel}" (differs from current "${catLabel}")`
        : `Rule matches: "${catLabel}" (exact match)`;

  const ariaLabel =
    ruleMatchStatus === "uncategorized"
      ? `Auto-categorize ${tx.description} using matching rule`
      : ruleMatchStatus === "conflict"
        ? `Review rule conflict for ${tx.description}`
        : `Rule matches ${tx.description}`;

  const colorClass =
    ruleMatchStatus === "uncategorized"
      ? "text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60"
      : ruleMatchStatus === "conflict"
        ? "text-amber-500 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60"
        : "text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (onOpenRuleModal) {
          onOpenRuleModal(tx, matchingRules);
        } else if (onApplyRuleForTransaction) {
          onApplyRuleForTransaction(tx, primaryRule);
        }
      }}
      title={title}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center p-0.5 rounded transition-colors cursor-pointer shrink-0 ${colorClass}`}
    >
      <Sparkles className="w-3.5 h-3.5" />
    </button>
  );
}

function TableCategoryCell({
  tx,
  catLabel,
  categories,
  isEditingCategory,
  matchingRules,
  ruleMatchStatus,
  primaryRule,
  targetLabel,
  onStartEditCategory,
  onCancelEditCategory,
  onQuickCategorize,
  onOpenRuleModal,
  onApplyRuleForTransaction,
}: {
  tx: Transaction;
  catLabel: string;
  categories: Category[];
  isEditingCategory: boolean;
  matchingRules: CategorizationRule[];
  ruleMatchStatus: TransactionRuleMatchStatus;
  primaryRule: CategorizationRule | null;
  targetLabel: string;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
}) {
  if (isEditingCategory) {
    return (
      <fieldset
        onClick={(e) => e.stopPropagation()}
        className="border-0 p-0 m-0 flex items-center gap-1 min-w-0"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancelEditCategory();
          }
        }}
      >
        <CategorySelect
          categories={categories}
          value={tx.categoryId}
          autoFocus
          onChange={(catId) => {
            onQuickCategorize(tx.id, catId);
            onCancelEditCategory();
          }}
          highlightUncategorized
          className="text-xs py-1 w-full min-w-0"
          ariaLabel={`Recategorize ${tx.description}`}
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCancelEditCategory();
          }}
          aria-label="Cancel editing category"
          title="Close"
          className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </fieldset>
    );
  }

  return (
    <div className="flex items-center gap-1 min-w-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onStartEditCategory(tx.id);
        }}
        className="group/cat min-w-0 inline-flex items-center gap-1 text-left rounded px-1 py-0.5 -mx-1 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer max-w-full"
        title="Click to change category"
        aria-label={`Category: ${catLabel}. Click to change`}
      >
        <span
          className={`text-xs truncate ${
            tx.categoryId
              ? "text-slate-600 dark:text-slate-300 group-hover/cat:text-slate-900 dark:group-hover/cat:text-slate-100"
              : "text-amber-600 dark:text-amber-400 font-medium italic"
          }`}
        >
          {catLabel}
        </span>
        <Pencil className="w-3 h-3 text-slate-300 dark:text-slate-600 group-hover/cat:text-blue-600 dark:group-hover/cat:text-blue-400 opacity-0 group-hover/row:opacity-100 transition-opacity shrink-0" />
      </button>

      <TableRuleSparklesButton
        tx={tx}
        catLabel={catLabel}
        matchingRules={matchingRules}
        ruleMatchStatus={ruleMatchStatus}
        primaryRule={primaryRule}
        targetLabel={targetLabel}
        onOpenRuleModal={onOpenRuleModal}
        onApplyRuleForTransaction={onApplyRuleForTransaction}
      />
    </div>
  );
}

function TransactionTableRow({
  tx,
  categories,
  tagMap,
  categoryMap,
  categoryDisplayNameMap,
  accountTypes,
  currency,
  isSelected,
  isEditingCategory,
  preparedRules,
  onToggleSelect,
  onStartEditCategory,
  onCancelEditCategory,
  onQuickCategorize,
  onEditTransaction,
  onOpenRuleModal,
  onApplyRuleForTransaction,
}: {
  tx: Transaction;
  categories: Category[];
  tagMap: Map<string, Tag>;
  categoryMap: Map<string, Category>;
  categoryDisplayNameMap: Map<string, string>;
  accountTypes?: Record<string, AccountType>;
  currency: string;
  isSelected: boolean;
  isEditingCategory: boolean;
  preparedRules: PreparedRule[];
  onToggleSelect: (txId: string) => void;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenRuleModal?: (
    tx: Transaction,
    matchingRules: CategorizationRule[],
  ) => void;
  onApplyRuleForTransaction?: (
    tx: Transaction,
    rule: CategorizationRule,
  ) => void;
}) {
  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
  const isExcluded = cat?.type === "excluded";
  const catLabel = tx.categoryId
    ? (categoryDisplayNameMap.get(tx.categoryId) ?? "Uncategorized")
    : "Uncategorized";
  const resolvedAccountType = accountTypes?.[tx.account];

  const matchingRules =
    preparedRules.length > 0
      ? findAllMatchingRulesForTransaction(
          tx.description,
          tx.amount,
          preparedRules,
        )
      : [];
  const ruleMatchStatus = getTransactionRuleMatchStatus(tx, matchingRules);
  const primaryRule = matchingRules[0] ?? null;
  const targetLabel = primaryRule
    ? (categoryDisplayNameMap.get(primaryRule.categoryId) ?? "Unknown Category")
    : "rule category";

  const txTags: Tag[] = [];
  for (const id of getTransactionTagIds(tx)) {
    const t = tagMap.get(id);
    if (t) txTags.push(t);
  }

  return (
    <tr
      onClick={() => onEditTransaction(tx)}
      className={`group/row transition-colors cursor-pointer ${
        isSelected
          ? "bg-blue-50/70 dark:bg-blue-950/30"
          : "hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
      } ${isExcluded ? "opacity-65" : ""}`}
    >
      <td className="pl-3.5 pr-1 py-2 align-middle">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(tx.id);
          }}
          aria-label={`Select ${tx.description}`}
          className="flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
        >
          {isSelected ? (
            <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          ) : (
            <Square className="w-4 h-4" />
          )}
        </button>
      </td>

      <td className="px-2.5 py-2 align-middle font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
        {tx.date}
      </td>

      <td className="px-2.5 py-2 align-middle max-w-[340px]">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 group-hover/row:text-blue-600 dark:group-hover/row:text-blue-400 transition-colors truncate">
            {tx.description}
          </div>
          {tx.notes && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate mt-0.5">
              {tx.notes}
            </div>
          )}
        </div>
      </td>

      <td className="px-2.5 py-2 align-middle max-w-[180px]">
        <span
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 max-w-full"
          title={tx.account}
        >
          <AccountTypeIcon
            type={resolvedAccountType}
            className="w-3.5 h-3.5 shrink-0"
          />
          <span className="truncate">{tx.account}</span>
        </span>
      </td>

      <td className="px-2.5 py-2 align-middle max-w-[230px]">
        <TableCategoryCell
          tx={tx}
          catLabel={catLabel}
          categories={categories}
          isEditingCategory={isEditingCategory}
          matchingRules={matchingRules}
          ruleMatchStatus={ruleMatchStatus}
          primaryRule={primaryRule}
          targetLabel={targetLabel}
          onStartEditCategory={onStartEditCategory}
          onCancelEditCategory={onCancelEditCategory}
          onQuickCategorize={onQuickCategorize}
          onOpenRuleModal={onOpenRuleModal}
          onApplyRuleForTransaction={onApplyRuleForTransaction}
        />
      </td>

      <td className="px-2.5 py-2 align-middle max-w-[180px]">
        {txTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {txTags.map((tag, idx) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 max-w-[120px]"
                title={`Tag: ${tag.name}`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: getTagColor(tag, idx) }}
                />
                <span className="truncate">{tag.name}</span>
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-slate-300 dark:text-slate-700">
            —
          </span>
        )}
      </td>

      <td className="pl-2.5 pr-4 py-2 align-middle text-right whitespace-nowrap">
        <span
          className={`font-mono tabular-nums text-xs font-semibold ${
            isExcluded
              ? "text-slate-400 line-through"
              : tx.amount > 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {formatCurrency(tx.amount, currency, { showPlus: true })}
        </span>
      </td>
    </tr>
  );
}

export function TransactionsTable({
  transactions,
  categories,
  tagMap,
  categoryMap,
  categoryDisplayNameMap,
  accountTypes,
  currency,
  sortField,
  sortAsc,
  onSortColumn,
  selectedIds,
  allPageSelected,
  onToggleSelect,
  onToggleSelectPage,
  editingCategoryTxId,
  onStartEditCategory,
  onCancelEditCategory,
  onQuickCategorize,
  onEditTransaction,
  preparedRules,
  onOpenRuleModal,
  onApplyRuleForTransaction,
}: TransactionsTableProps) {
  const renderSortIcon = (field: TxSortField) => {
    if (sortField !== field) return null;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
    );
  };

  const thSortBtnClass = (field: TxSortField, alignRight = false) =>
    `inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
      alignRight ? "justify-end ml-auto" : ""
    } ${
      sortField === field
        ? "text-slate-900 dark:text-slate-100"
        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
    }`;

  return (
    <div className="hidden lg:block bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
              <th className="w-10 pl-3.5 pr-1 py-2.5 align-middle">
                <button
                  type="button"
                  onClick={onToggleSelectPage}
                  aria-label={
                    allPageSelected
                      ? "Deselect all transactions on this page"
                      : "Select all transactions on this page"
                  }
                  className="flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {allPageSelected ? (
                    <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
              </th>
              <th className="w-[104px] px-2.5 py-2.5 align-middle">
                <button
                  type="button"
                  onClick={() => onSortColumn("date")}
                  className={thSortBtnClass("date")}
                >
                  <span>Date</span>
                  {renderSortIcon("date")}
                </button>
              </th>
              <th className="min-w-[220px] px-2.5 py-2.5 align-middle">
                <button
                  type="button"
                  onClick={() => onSortColumn("description")}
                  className={thSortBtnClass("description")}
                >
                  <span>Description</span>
                  {renderSortIcon("description")}
                </button>
              </th>
              <th className="w-[165px] px-2.5 py-2.5 align-middle">
                <button
                  type="button"
                  onClick={() => onSortColumn("account")}
                  className={thSortBtnClass("account")}
                >
                  <span>Account</span>
                  {renderSortIcon("account")}
                </button>
              </th>
              <th className="w-[215px] px-2.5 py-2.5 align-middle">
                <button
                  type="button"
                  onClick={() => onSortColumn("category")}
                  className={thSortBtnClass("category")}
                >
                  <span>Category</span>
                  {renderSortIcon("category")}
                </button>
              </th>
              <th className="w-[160px] px-2.5 py-2.5 align-middle text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Tags
              </th>
              <th className="w-[116px] pl-2.5 pr-4 py-2.5 align-middle text-right">
                <button
                  type="button"
                  onClick={() => onSortColumn("amount")}
                  className={thSortBtnClass("amount", true)}
                >
                  {renderSortIcon("amount")}
                  <span>Amount</span>
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {transactions.map((tx) => (
              <TransactionTableRow
                key={tx.id}
                tx={tx}
                categories={categories}
                tagMap={tagMap}
                categoryMap={categoryMap}
                categoryDisplayNameMap={categoryDisplayNameMap}
                accountTypes={accountTypes}
                currency={currency}
                isSelected={selectedIds.has(tx.id)}
                isEditingCategory={editingCategoryTxId === tx.id}
                preparedRules={preparedRules}
                onToggleSelect={onToggleSelect}
                onStartEditCategory={onStartEditCategory}
                onCancelEditCategory={onCancelEditCategory}
                onQuickCategorize={onQuickCategorize}
                onEditTransaction={onEditTransaction}
                onOpenRuleModal={onOpenRuleModal}
                onApplyRuleForTransaction={onApplyRuleForTransaction}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
