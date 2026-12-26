import { CheckSquare, Pencil, Sparkles, Square, X } from 'lucide-react';
import { AccountType, CategorizationRule, Category, Tag, Transaction } from '../types/finance';
import { TransactionRuleMatchStatus } from '../utils/categorizer';
import { formatCurrency } from '../utils/defaults';
import { getTagColor, getTransactionTagIds } from '../utils/tags';
import { AccountTypeIcon } from './AccountTypeIcon';
import { CategorySelect } from './CategorySelect';

interface TransactionRowItemProps {
  tx: Transaction;
  categories: Category[];
  tagMap?: Map<string, Tag>;
  categoryLabel: string;
  currency: string;
  isExcluded?: boolean;
  isEditingCategory: boolean;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
  matchingRules?: CategorizationRule[];
  ruleMatchStatus?: TransactionRuleMatchStatus;
  applicableRuleCategoryLabel?: string;
  onOpenRuleModal?: (tx: Transaction, matchingRules: CategorizationRule[]) => void;
  applicableRule?: CategorizationRule | null;
  onApplyRuleForTransaction?: (tx: Transaction, rule: CategorizationRule) => void;
  selectable?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (txId: string) => void;
  accountTypes?: Record<string, AccountType>;
  accountType?: AccountType;
}

export function TransactionRowItem({
  tx,
  categories,
  tagMap,
  categoryLabel,
  currency,
  isExcluded = false,
  isEditingCategory,
  onStartEditCategory,
  onCancelEditCategory,
  onQuickCategorize,
  onEditTransaction,
  matchingRules,
  ruleMatchStatus,
  applicableRuleCategoryLabel,
  onOpenRuleModal,
  applicableRule = null,
  onApplyRuleForTransaction,
  selectable = false,
  isSelected = false,
  onToggleSelect,
  accountTypes,
  accountType,
}: TransactionRowItemProps) {
  const resolvedAccountType = accountType ?? accountTypes?.[tx.account];

  const txTags = (() => {
    if (!tagMap) return [];
    const list: Tag[] = [];
    for (const id of getTransactionTagIds(tx)) {
      const t = tagMap.get(id);
      if (t) list.push(t);
    }
    return list;
  })();

  const rowContent = (
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-[13px] sm:text-sm leading-snug break-words">
          <span className="font-medium text-slate-900 dark:text-slate-100 group-hover/tx:text-blue-600 dark:group-hover/tx:text-blue-400 transition-colors">
            {tx.description}
          </span>
          {tx.notes && (
            <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 italic font-normal">
              {tx.notes}
            </span>
          )}
        </p>

        <span
          className={`shrink-0 font-mono tabular-nums text-[13px] sm:text-sm font-semibold leading-snug ${
            isExcluded
              ? 'text-slate-400 line-through'
              : tx.amount > 0
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {formatCurrency(tx.amount, currency, { showPlus: true })}
        </span>
      </div>

      <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
        <span className="font-mono tabular-nums">{tx.date}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium min-w-0">
          <AccountTypeIcon type={resolvedAccountType} className="w-3 h-3 shrink-0" />
          <span className="truncate">{tx.account}</span>
        </span>
      </p>

      <div className="mt-1">
        {isEditingCategory ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 min-h-[26px]"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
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
              className="text-xs py-1 w-full max-w-[240px] min-w-0"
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
              className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-h-[22px]">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartEditCategory(tx.id);
              }}
              className={`group min-w-0 inline-flex items-center gap-1 text-left rounded-md px-1.5 py-0.5 transition-colors cursor-pointer max-w-full ${
                tx.categoryId
                  ? 'bg-sky-50 hover:bg-sky-100/80 dark:bg-sky-950/50 dark:hover:bg-sky-900/60'
                  : 'bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/40 dark:hover:bg-amber-900/50'
              }`}
              title="Click to change category"
              aria-label={`Category: ${categoryLabel}. Click to change`}
            >
              <span
                className={`text-[11px] sm:text-xs leading-tight truncate ${
                  tx.categoryId
                    ? 'text-sky-700 dark:text-sky-300 group-hover:text-sky-800 dark:group-hover:text-sky-200 font-medium'
                    : 'text-amber-700 dark:text-amber-400 font-medium italic'
                }`}
              >
                {categoryLabel}
              </span>
              <span
                className={`inline-flex items-center transition-colors shrink-0 ${
                  tx.categoryId
                    ? 'text-sky-500/80 group-hover:text-sky-700 dark:text-sky-400/70 dark:group-hover:text-sky-200'
                    : 'text-amber-500/80 group-hover:text-amber-700 dark:text-amber-400/70 dark:group-hover:text-amber-200'
                }`}
              >
                <Pencil className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              </span>
            </button>

              {(() => {
                const effectiveMatchingRules =
                  matchingRules && matchingRules.length > 0
                    ? matchingRules
                    : applicableRule
                    ? [applicableRule]
                    : [];

                const effectiveStatus: TransactionRuleMatchStatus =
                  ruleMatchStatus !== undefined
                    ? ruleMatchStatus
                    : effectiveMatchingRules.length > 0
                    ? tx.categoryId === null
                      ? 'uncategorized'
                      : effectiveMatchingRules[0].categoryId !== tx.categoryId
                      ? 'conflict'
                      : 'exact'
                    : null;

                if (!effectiveStatus || effectiveMatchingRules.length === 0) return null;
                const primaryRule = effectiveMatchingRules[0];
                const targetLabel = applicableRuleCategoryLabel ?? 'rule category';

                return (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onOpenRuleModal) {
                        onOpenRuleModal(tx, effectiveMatchingRules);
                      } else if (onApplyRuleForTransaction) {
                        onApplyRuleForTransaction(tx, primaryRule);
                      }
                    }}
                    title={
                      effectiveStatus === 'uncategorized'
                        ? `Rule can be applied: assigns "${targetLabel}" (click to review and apply)`
                        : effectiveStatus === 'conflict'
                        ? `Rule conflict: rule assigns "${targetLabel}" (differs from current "${categoryLabel}")`
                        : `Rule matches: "${categoryLabel}" (exact match)`
                    }
                    aria-label={
                      effectiveStatus === 'uncategorized'
                        ? `Auto-categorize ${tx.description} using matching rule`
                        : effectiveStatus === 'conflict'
                        ? `Review rule conflict for ${tx.description}`
                        : `Rule matches ${tx.description}`
                    }
                    className={`inline-flex items-center justify-center p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                      effectiveStatus === 'uncategorized'
                        ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-700 dark:hover:text-blue-300'
                        : effectiveStatus === 'conflict'
                        ? 'text-amber-500 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60 hover:text-amber-600 dark:hover:text-amber-300'
                        : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                );
              })()}

              {txTags.length > 0 && (
                <div className="inline-flex flex-wrap items-center gap-1 min-w-0">
                  {txTags.map((tag, idx) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded bg-slate-100 dark:bg-slate-800/90 text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-tight max-w-[130px]"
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
              )}
            </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      onClick={() => onEditTransaction(tx)}
      className={`group/tx px-3 py-1.5 sm:px-4 sm:py-2 transition-colors cursor-pointer ${
        isSelected
          ? 'bg-blue-50/70 dark:bg-blue-950/30'
          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
      } ${isExcluded ? 'opacity-65' : ''}`}
    >
      {selectable ? (
        <div className="flex items-start gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(tx.id);
            }}
            aria-label={`Select ${tx.description}`}
            className="pt-0.5 p-0.5 -ml-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
          >
            {isSelected ? (
              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            ) : (
              <Square className="w-4 h-4" />
            )}
          </button>
          {rowContent}
        </div>
      ) : (
        rowContent
      )}
    </div>
  );
}
