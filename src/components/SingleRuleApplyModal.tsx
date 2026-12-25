import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { CategorizationRule, Category, Transaction } from '../types/finance';
import { getRuleKeywords } from '../utils/categorizer';
import { buildCategoryDisplayNameMap, formatCurrency } from '../utils/defaults';

interface SingleRuleApplyModalProps {
  open: boolean;
  transaction: Transaction | null;
  matchingRules?: CategorizationRule[];
  rule?: CategorizationRule | null;
  categories: Category[];
  currency: string;
  onClose: () => void;
  onConfirm: (transaction: Transaction, rule: CategorizationRule) => void;
  onUpdateRule?: (rule: CategorizationRule) => void;
}

const MATCH_TYPE_LABELS: Record<CategorizationRule['matchType'], string> = {
  contains: 'Contains',
  startsWith: 'Starts with',
  regex: 'Regex',
};

const APPLIES_TO_LABELS: Record<CategorizationRule['appliesTo'], string> = {
  all: 'Any flow',
  expense: 'Expenses only',
  income: 'Income only',
};

export function SingleRuleApplyModal({
  open,
  transaction,
  matchingRules,
  rule,
  categories,
  currency,
  onClose,
  onConfirm,
  onUpdateRule,
}: SingleRuleApplyModalProps) {
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const categoryNames = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories]
  );

  const rulesList = useMemo(() => {
    if (matchingRules && matchingRules.length > 0) return matchingRules;
    if (rule) return [rule];
    return [];
  }, [matchingRules, rule]);

  useEffect(() => {
    if (!open) return;
    setFeedbackBanner(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !transaction || rulesList.length === 0) return null;

  const isUncategorized = transaction.categoryId === null;
  const primaryRule = rulesList[0];
  const isConflict = !isUncategorized && primaryRule.categoryId !== transaction.categoryId;
  const isExact = !isUncategorized && primaryRule.categoryId === transaction.categoryId;

  const currentCategoryLabel = transaction.categoryId
    ? categoryNames.get(transaction.categoryId) ?? 'Unknown Category'
    : 'Uncategorized';
  const primaryTargetCategoryLabel =
    categoryNames.get(primaryRule.categoryId) ?? 'Unknown Category';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="single-rule-apply-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                isUncategorized
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400'
                  : isConflict
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isConflict ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="single-rule-apply-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                {isUncategorized
                  ? 'Apply Automation Rule'
                  : isConflict
                  ? 'Rule Category Conflict'
                  : 'Matching Automation Rule'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isUncategorized
                  ? 'This transaction is uncategorized. Review matching rule(s) and apply.'
                  : isConflict
                  ? 'This transaction has a category that differs from your matching automation rule.'
                  : 'This transaction already matches your automation rule.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {feedbackBanner && (
          <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              {feedbackBanner}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-emerald-600 dark:text-emerald-400 hover:underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-xs thin-scrollbar">
          {/* Transaction summary */}
          <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Transaction
            </span>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                  {transaction.description}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono tabular-nums">{transaction.date}</span>
                  <span>·</span>
                  <span className="text-blue-700 dark:text-blue-300 font-medium">
                    {transaction.account}
                  </span>
                  <span>·</span>
                  <span>Current: </span>
                  <span
                    className={`font-medium ${
                      isUncategorized
                        ? 'text-amber-600 dark:text-amber-400 italic'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {currentCategoryLabel}
                  </span>
                </p>
              </div>
              <span
                className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap shrink-0 ${
                  transaction.amount > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCurrency(transaction.amount, currency, { showPlus: true })}
              </span>
            </div>
          </div>

          {/* Status Banner */}
          {isConflict && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-3 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                <p className="font-semibold">Category Conflict</p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  This transaction is categorized as <strong className="font-semibold">{currentCategoryLabel}</strong>, but Rule #{primaryRule.priority} assigns <strong className="font-semibold">{primaryTargetCategoryLabel}</strong>.
                </p>
              </div>
            </div>
          )}

          {isUncategorized && (
            <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl p-3 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-900 dark:text-blue-200 space-y-0.5">
                <p className="font-semibold">Uncategorized Transaction</p>
                <p className="text-[11px] text-blue-800 dark:text-blue-300">
                  Rule #{primaryRule.priority} matches this transaction and will assign <strong className="font-semibold">{primaryTargetCategoryLabel}</strong>.
                </p>
              </div>
            </div>
          )}

          {isExact && (
            <div className="bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-800 dark:text-slate-200 space-y-0.5">
                <p className="font-semibold">Exact Match</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  This transaction already matches Rule #{primaryRule.priority} assignment (<strong className="font-semibold text-slate-800 dark:text-slate-200">{currentCategoryLabel}</strong>).
                </p>
              </div>
            </div>
          )}

          {/* Applicable Rules List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Applicable Rule{rulesList.length === 1 ? '' : 's'} ({rulesList.length})
              </span>
              {rulesList.length > 1 && (
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  Evaluated in priority order
                </span>
              )}
            </div>

            {rulesList.map((r, idx) => {
              const ruleKeywords = getRuleKeywords(r);
              const targetCategoryName =
                categoryNames.get(r.categoryId) ?? 'Unknown Category';
              const ruleMatchesExact = r.categoryId === transaction.categoryId;

              return (
                <div
                  key={r.id}
                  className={`bg-slate-50/80 dark:bg-slate-900/60 border rounded-xl p-3 space-y-2 transition-colors ${
                    idx === 0 && rulesList.length > 1
                      ? 'border-blue-300 dark:border-blue-800'
                      : 'border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Rule #{r.priority}
                      </span>
                      {idx === 0 && rulesList.length > 1 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                          Winner
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({MATCH_TYPE_LABELS[r.matchType]} · {APPLIES_TO_LABELS[r.appliesTo]})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {ruleMatchesExact ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          Matches current
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                          Differs from current
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Keywords */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ruleKeywords.map((kw, kwIdx) => (
                      <span key={`${kw}-${kwIdx}`} className="inline-flex items-center gap-1">
                        {kwIdx > 0 && (
                          <span className="text-[10px] font-semibold uppercase text-slate-400 dark:text-slate-500">
                            OR
                          </span>
                        )}
                        <code className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                          {kw}
                        </code>
                      </span>
                    ))}
                  </div>

                  {/* Category Assignment Details & Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/70">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Assigns:</span>
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {targetCategoryName}
                      </span>
                      {!ruleMatchesExact && (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 inline-flex items-center gap-1 ml-1">
                          (<span>{currentCategoryLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                          <span>{targetCategoryName}</span>)
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 ml-auto">
                      {onUpdateRule && !ruleMatchesExact && transaction.categoryId && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateRule({
                              ...r,
                              categoryId: transaction.categoryId!,
                            });
                            setFeedbackBanner(
                              `Updated Rule #${r.priority} to assign "${currentCategoryLabel}".`
                            );
                          }}
                          title={`Update Rule #${r.priority} to assign "${currentCategoryLabel}"`}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          Update Rule
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onConfirm(transaction, r)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          ruleMatchesExact
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
                            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-2xs'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{ruleMatchesExact ? 'Re-apply Rule' : 'Apply Rule'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {isExact ? 'Close' : 'Cancel'}
          </button>
          {!isExact && (
            <button
              type="button"
              onClick={() => onConfirm(transaction, primaryRule)}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Apply Winning Rule ({primaryTargetCategoryLabel})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
