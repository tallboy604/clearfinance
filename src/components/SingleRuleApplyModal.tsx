import { AlertTriangle, ArrowRight, Check, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  CategorizationRule,
  Category,
  Tag,
  Transaction,
} from "../types/finance";
import { getMissingRuleTagIds, getRuleKeywords } from "../utils/categorizer";
import { buildCategoryDisplayNameMap, formatCurrency } from "../utils/defaults";
import { getTagColor } from "../utils/tags";
import { ModalDialog } from "./ModalDialog";
import {
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";

interface SingleRuleApplyModalProps {
  open: boolean;
  transaction: Transaction | null;
  matchingRules?: CategorizationRule[];
  rule?: CategorizationRule | null;
  categories: Category[];
  tags?: Tag[];
  currency: string;
  onClose: () => void;
  onConfirm: (transaction: Transaction, rule: CategorizationRule) => void;
  onUpdateRule?: (rule: CategorizationRule) => void;
}

const MATCH_TYPE_LABELS: Record<CategorizationRule["matchType"], string> = {
  contains: "Contains",
  startsWith: "Starts with",
  regex: "Regex",
};

const APPLIES_TO_LABELS: Record<CategorizationRule["appliesTo"], string> = {
  all: "All transactions",
  expense: "Expenses only",
  income: "Income only",
};

function buildKeyedKeywords(keywords: string[]) {
  const seenKws = new Map<string, number>();
  return keywords.map((kw, kwIdx) => {
    const count = (seenKws.get(kw) ?? 0) + 1;
    seenKws.set(kw, count);
    return {
      kw,
      kwIdx,
      kwKey: count === 1 ? kw : `${kw}#${count}`,
    };
  });
}

function RuleTagBadges({
  tagIds,
  tagMap,
  missingTagIds,
}: {
  tagIds?: string[];
  tagMap: ReadonlyMap<string, Tag>;
  missingTagIds: Set<string>;
}) {
  if (!tagIds || tagIds.length === 0) return null;
  const resolved = tagIds
    .map((id) => tagMap.get(id))
    .filter((tag): tag is Tag => Boolean(tag));
  if (resolved.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      <span className="text-[11px] text-slate-500 dark:text-slate-400">
        Tags:
      </span>
      {resolved.map((tag) => {
        const isMissing = missingTagIds.has(tag.id);
        return (
          <span
            key={tag.id}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border ${
              isMissing
                ? "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: getTagColor(tag) }}
            />
            <span>{tag.name}</span>
          </span>
        );
      })}
    </div>
  );
}

function RuleCardStatusBadge({
  ruleMatchesExact,
  categoryMatches,
}: {
  ruleMatchesExact: boolean;
  categoryMatches: boolean;
}) {
  if (ruleMatchesExact) {
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
        <Check className="w-3 h-3" />
        Matches current
      </span>
    );
  }
  if (categoryMatches) {
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300">
        Adds rule tags
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
      Differs from current
    </span>
  );
}

function ApplicableRuleCard({
  ruleItem,
  idx,
  totalRules,
  transaction,
  categoryNames,
  tagMap,
  currentCategoryLabel,
  canUpdateRule,
  onUpdateRule,
  onConfirm,
}: {
  ruleItem: CategorizationRule;
  idx: number;
  totalRules: number;
  transaction: Transaction;
  categoryNames: Map<string, string>;
  tagMap: ReadonlyMap<string, Tag>;
  currentCategoryLabel: string;
  canUpdateRule: boolean;
  onUpdateRule: (nextRule: CategorizationRule) => void;
  onConfirm: (transaction: Transaction, rule: CategorizationRule) => void;
}) {
  const ruleKeywords = buildKeyedKeywords(getRuleKeywords(ruleItem));
  const targetCategoryName =
    categoryNames.get(ruleItem.categoryId) ?? "Unknown Category";
  const missingTagIds = getMissingRuleTagIds(
    transaction.tagIds,
    ruleItem.tagIds,
  );
  const missingTagSet = new Set(missingTagIds);
  const categoryMatches = ruleItem.categoryId === transaction.categoryId;
  const ruleMatchesExact = categoryMatches && missingTagIds.length === 0;
  const isWinner = idx === 0 && totalRules > 1;
  const appliesToLabel = APPLIES_TO_LABELS[ruleItem.appliesTo ?? "all"];

  return (
    <div
      className={`bg-slate-50/80 dark:bg-slate-900/60 border rounded-xl p-3 space-y-2 transition-colors ${
        isWinner
          ? "border-blue-300 dark:border-blue-800"
          : "border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Rule #{ruleItem.priority}
          </span>
          {isWinner && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
              Winner
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ({MATCH_TYPE_LABELS[ruleItem.matchType]})
          </span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {appliesToLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <RuleCardStatusBadge
            ruleMatchesExact={ruleMatchesExact}
            categoryMatches={categoryMatches}
          />
        </div>
      </div>

      {/* Keywords */}
      <div className="flex flex-wrap items-center gap-1.5">
        {ruleKeywords.map(({ kw, kwIdx, kwKey }) => (
          <span key={kwKey} className="inline-flex items-center gap-1">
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

      <RuleTagBadges
        tagIds={ruleItem.tagIds}
        tagMap={tagMap}
        missingTagIds={missingTagSet}
      />

      {/* Category Assignment Details & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/70">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Assigns:</span>
          <span className="font-semibold text-blue-700 dark:text-blue-300">
            {targetCategoryName}
          </span>
          {!categoryMatches && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 inline-flex items-center gap-1 ml-1">
              (<span>{currentCategoryLabel}</span>
              <ArrowRight className="w-3 h-3" />
              <span>{targetCategoryName}</span>)
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 ml-auto">
          {canUpdateRule && !categoryMatches && transaction.categoryId && (
            <button
              type="button"
              onClick={() => {
                const nextCatId = transaction.categoryId;
                if (!nextCatId) return;
                onUpdateRule({ ...ruleItem, categoryId: nextCatId });
              }}
              title={`Update Rule #${ruleItem.priority} to assign "${currentCategoryLabel}"`}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Update Rule
            </button>
          )}

          <button
            type="button"
            onClick={() => onConfirm(transaction, ruleItem)}
            className={`px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              ruleMatchesExact
                ? "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                : "bg-blue-600 hover:bg-blue-700 text-white shadow-2xs"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{ruleMatchesExact ? "Re-apply Rule" : "Apply Rule"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function resolveSingleRuleHeaderMeta(
  isUncategorized: boolean,
  isConflict: boolean,
  hasMissingTagsOnly: boolean,
) {
  if (isUncategorized) {
    return {
      iconStyle:
        "bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400",
      titleText: "Apply Automation Rule",
      subtitleText:
        "This transaction is uncategorized. Review matching rule(s) and apply.",
    };
  }
  if (isConflict) {
    return {
      iconStyle:
        "bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400",
      titleText: "Rule Category Conflict",
      subtitleText:
        "This transaction has a category that differs from your matching automation rule.",
    };
  }
  if (hasMissingTagsOnly) {
    return {
      iconStyle:
        "bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400",
      titleText: "Missing Rule Tags",
      subtitleText:
        "The category already matches, and the rule has additional tags to apply.",
    };
  }
  return {
    iconStyle:
      "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300",
    titleText: "Matching Automation Rule",
    subtitleText: "This transaction already matches your automation rule.",
  };
}

function SingleRuleModalHeader({
  isUncategorized,
  isConflict,
  hasMissingTagsOnly,
  onClose,
}: {
  isUncategorized: boolean;
  isConflict: boolean;
  hasMissingTagsOnly: boolean;
  onClose: () => void;
}) {
  const { iconStyle, titleText, subtitleText } = resolveSingleRuleHeaderMeta(
    isUncategorized,
    isConflict,
    hasMissingTagsOnly,
  );

  return (
    <div className={MODAL_HEADER}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconStyle}`}
        >
          {isConflict ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
        </span>
        <div className="min-w-0">
          <h2 id="single-rule-apply-title" className={MODAL_TITLE}>
            {titleText}
          </h2>
          <p className={MODAL_SUBTITLE}>{subtitleText}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close dialog"
        className={MODAL_CLOSE_BTN}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function SingleRuleStatusBanner({
  isConflict,
  isUncategorized,
  hasMissingTagsOnly,
  isExact,
  primaryPriority,
  currentCategoryLabel,
  primaryTargetCategoryLabel,
}: {
  isConflict: boolean;
  isUncategorized: boolean;
  hasMissingTagsOnly: boolean;
  isExact: boolean;
  primaryPriority: number;
  currentCategoryLabel: string;
  primaryTargetCategoryLabel: string;
}) {
  if (isConflict) {
    return (
      <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-3 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
          <p className="font-semibold">Category Conflict</p>
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            This transaction is categorized as{" "}
            <strong className="font-semibold">{currentCategoryLabel}</strong>,
            but Rule #{primaryPriority} assigns{" "}
            <strong className="font-semibold">
              {primaryTargetCategoryLabel}
            </strong>
            .
          </p>
        </div>
      </div>
    );
  }
  if (isUncategorized) {
    return (
      <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl p-3 flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 dark:text-blue-200 space-y-0.5">
          <p className="font-semibold">Uncategorized Transaction</p>
          <p className="text-[11px] text-blue-800 dark:text-blue-300">
            Rule #{primaryPriority} matches this transaction and will assign{" "}
            <strong className="font-semibold">
              {primaryTargetCategoryLabel}
            </strong>
            .
          </p>
        </div>
      </div>
    );
  }
  if (hasMissingTagsOnly) {
    return (
      <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl p-3 flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 dark:text-blue-200 space-y-0.5">
          <p className="font-semibold">Additional Rule Tags Available</p>
          <p className="text-[11px] text-blue-800 dark:text-blue-300">
            Category matches{" "}
            <strong className="font-semibold">{currentCategoryLabel}</strong>,
            and Rule #{primaryPriority} will add its assigned tags.
          </p>
        </div>
      </div>
    );
  }
  if (isExact) {
    return (
      <div className="bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-start gap-2.5">
        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-800 dark:text-slate-200 space-y-0.5">
          <p className="font-semibold">Exact Match</p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            This transaction already matches Rule #{primaryPriority} assignment
            (
            <strong className="font-semibold text-slate-800 dark:text-slate-200">
              {currentCategoryLabel}
            </strong>
            ).
          </p>
        </div>
      </div>
    );
  }
  return null;
}

export function SingleRuleApplyModal({
  open,
  transaction,
  matchingRules,
  rule,
  categories,
  tags = [],
  currency,
  onClose,
  onConfirm,
  onUpdateRule,
}: SingleRuleApplyModalProps) {
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const categoryNames = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const rulesList = useMemo(() => {
    if (matchingRules && matchingRules.length > 0) return matchingRules;
    if (rule) return [rule];
    return [];
  }, [matchingRules, rule]);

  useEffect(() => {
    if (!open) return;
    setFeedbackBanner(null);
  }, [open]);

  if (!open || !transaction || rulesList.length === 0) return null;

  const isUncategorized = transaction.categoryId === null;
  const primaryRule = rulesList[0];
  const isConflict =
    !isUncategorized && primaryRule.categoryId !== transaction.categoryId;
  const primaryMissingTagIds = getMissingRuleTagIds(
    transaction.tagIds,
    primaryRule.tagIds,
  );
  const hasMissingTagsOnly =
    !isUncategorized && !isConflict && primaryMissingTagIds.length > 0;
  const isExact = !isUncategorized && !isConflict && !hasMissingTagsOnly;

  const currentCategoryLabel = transaction.categoryId
    ? (categoryNames.get(transaction.categoryId) ?? "Unknown Category")
    : "Uncategorized";
  const primaryTargetCategoryLabel =
    categoryNames.get(primaryRule.categoryId) ?? "Unknown Category";

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      ariaLabelledBy="single-rule-apply-title"
    >
      <SingleRuleModalHeader
        isUncategorized={isUncategorized}
        isConflict={isConflict}
        hasMissingTagsOnly={hasMissingTagsOnly}
        onClose={onClose}
      />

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
                <span className="font-mono tabular-nums">
                  {transaction.date}
                </span>
                <span>·</span>
                <span className="text-blue-700 dark:text-blue-300 font-medium">
                  {transaction.account}
                </span>
                <span>·</span>
                <span>Current: </span>
                <span
                  className={`font-medium ${
                    isUncategorized
                      ? "text-amber-600 dark:text-amber-400 italic"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {currentCategoryLabel}
                </span>
              </p>
            </div>
            <span
              className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap shrink-0 ${
                transaction.amount > 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {formatCurrency(transaction.amount, currency, {
                showPlus: true,
              })}
            </span>
          </div>
        </div>

        <SingleRuleStatusBanner
          isConflict={isConflict}
          isUncategorized={isUncategorized}
          hasMissingTagsOnly={hasMissingTagsOnly}
          isExact={isExact}
          primaryPriority={primaryRule.priority}
          currentCategoryLabel={currentCategoryLabel}
          primaryTargetCategoryLabel={primaryTargetCategoryLabel}
        />

        {/* Applicable Rules List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Applicable Rule{rulesList.length === 1 ? "" : "s"} (
              {rulesList.length})
            </span>
            {rulesList.length > 1 && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Evaluated in priority order
              </span>
            )}
          </div>

          {rulesList.map((r, idx) => (
            <ApplicableRuleCard
              key={r.id}
              ruleItem={r}
              idx={idx}
              totalRules={rulesList.length}
              transaction={transaction}
              categoryNames={categoryNames}
              tagMap={tagMap}
              currentCategoryLabel={currentCategoryLabel}
              canUpdateRule={Boolean(onUpdateRule)}
              onUpdateRule={(nextRule) => {
                onUpdateRule?.(nextRule);
                setFeedbackBanner(
                  `Updated Rule #${r.priority} to assign "${currentCategoryLabel}".`,
                );
              }}
              onConfirm={onConfirm}
            />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className={`${MODAL_FOOTER} justify-end`}>
        <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN}>
          {isExact ? "Close" : "Cancel"}
        </button>
        {!isExact && (
          <button
            type="button"
            onClick={() => onConfirm(transaction, primaryRule)}
            className={`${MODAL_PRIMARY_BTN} inline-flex items-center justify-center gap-1.5`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Apply Winning Rule ({primaryTargetCategoryLabel})</span>
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
