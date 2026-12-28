import React, { useEffect, useMemo, useState } from 'react';
import { ReceiptText, Sparkles, Trash2, X } from 'lucide-react';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_TITLE,
} from './modalStyles';
import {
  CategorizationRule,
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Tag,
  Transaction,
} from '../types/finance';
import {
  compileRule,
  doesPreparedRuleMatch,
  suggestKeywordFromDescription,
} from '../utils/categorizer';
import { CategorySelect } from './CategorySelect';
import { NumericInput } from './NumericInput';
import { TagPicker } from './TagPicker';

interface TransactionEditorModalProps {
  open: boolean;
  transaction: Transaction | null; // null = creating a new manual transaction
  title?: string;
  categories: Category[];
  tags?: Tag[];
  accounts: string[];
  transactions?: Transaction[];
  onClose: () => void;
  onSave: (data: Omit<Transaction, 'id' | 'importHash' | 'source' | 'originalDescription'>, existingId?: string) => void;
  onDelete?: (id: string) => void;
  onCreateTag?: (name: string) => Tag;
  onCreateRuleFromTransaction?: (
    keyword: string,
    categoryId: string,
    appliesTo: RuleAppliesTo,
    matchType: RuleMatchType
  ) => void;
}

export function TransactionEditorModal({
  open,
  transaction,
  title,
  categories,
  tags = [],
  accounts,
  transactions,
  onClose,
  onSave,
  onDelete,
  onCreateTag,
  onCreateRuleFromTransaction,
}: TransactionEditorModalProps) {
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [direction, setDirection] = useState<'expense' | 'income'>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [selectedAccountOption, setSelectedAccountOption] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [notes, setNotes] = useState('');
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleMatchType, setRuleMatchType] = useState<RuleMatchType>('contains');
  const [ruleAppliesTo, setRuleAppliesTo] = useState<RuleAppliesTo>('expense');
  const [ruleCategoryId, setRuleCategoryId] = useState<string | null>(null);
  const [showRuleCreator, setShowRuleCreator] = useState(false);
  const [ruleFeedback, setRuleFeedback] = useState<string | null>(null);

  const isCreatingNewAccount = selectedAccountOption === '__new__';
  const resolvedAccount = isCreatingNewAccount
    ? newAccountName.trim()
    : selectedAccountOption.trim();

  useEffect(() => {
    if (!open) return;
    setShowRuleCreator(false);
    setRuleFeedback(null);
    if (transaction) {
      setDate(transaction.date);
      setDescription(transaction.description);
      setDirection(transaction.amount >= 0 ? 'income' : 'expense');
      setAmountInput(Math.abs(transaction.amount).toFixed(2));
      setCategoryId(transaction.categoryId);
      setTagIds(transaction.tagIds ?? []);
      setRuleCategoryId(transaction.categoryId);
      setRuleMatchType('contains');
      setRuleAppliesTo(transaction.amount >= 0 ? 'income' : 'expense');
      const txAccount = transaction.account?.trim() || '';
      if (txAccount && accounts.includes(txAccount)) {
        setSelectedAccountOption(txAccount);
        setNewAccountName('');
      } else if (txAccount) {
        setSelectedAccountOption('__new__');
        setNewAccountName(txAccount);
      } else {
        setSelectedAccountOption('');
        setNewAccountName('');
      }
      setNotes(transaction.notes);
      setRuleKeyword(suggestKeywordFromDescription(transaction.description));
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setDate(today);
      setDescription('');
      setDirection('expense');
      setAmountInput('');
      setCategoryId(null);
      setTagIds([]);
      setRuleCategoryId(null);
      setRuleMatchType('contains');
      setRuleAppliesTo('expense');
      setSelectedAccountOption('');
      setNewAccountName('');
      setNotes('');
      setRuleKeyword('');
    }
  }, [open, transaction, accounts]);

  const draftMatchCount = useMemo(() => {
    if (!transactions || !ruleKeyword.trim()) return 0;
    const rawKeywords =
      ruleMatchType === 'regex'
        ? [ruleKeyword.trim()]
        : ruleKeyword
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
    if (rawKeywords.length === 0) return 0;
    const draftRule: CategorizationRule = {
      id: '__draft__',
      keyword: rawKeywords.join(', '),
      keywords: rawKeywords,
      matchType: ruleMatchType,
      appliesTo: ruleAppliesTo,
      categoryId: ruleCategoryId || '',
      priority: 1,
      enabled: true,
    };
    const prep = compileRule(draftRule);
    let count = 0;
    for (let i = 0; i < transactions.length; i += 1) {
      const t = transactions[i];
      const flow = t.amount >= 0 ? 'income' : 'expense';
      const descTrimmed = t.description.trim();
      const descLower = descTrimmed.toLowerCase();
      if (doesPreparedRuleMatch(prep, descTrimmed, descLower, flow)) {
        count += 1;
      }
    }
    return count;
  }, [transactions, ruleKeyword, ruleMatchType, ruleAppliesTo, ruleCategoryId]);

  if (!open) return null;

  const parsedMagnitude = Math.abs(Number(amountInput));
  const isValid =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    description.trim().length > 0 &&
    !Number.isNaN(parsedMagnitude) &&
    parsedMagnitude > 0 &&
    resolvedAccount.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    const signedAmount = direction === 'expense' ? -parsedMagnitude : parsedMagnitude;
    onSave(
      {
        date,
        description: description.trim(),
        amount: signedAmount,
        categoryId,
        account: resolvedAccount,
        notes: notes.trim(),
        tagIds: tagIds.length > 0 ? tagIds : undefined,
      },
      transaction?.id
    );
    onClose();
  };

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-lg`}>
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_BLUE}>
              <ReceiptText className="w-4 h-4" />
            </span>
            <h2 id="tx-editor-title" className={MODAL_TITLE}>
              {transaction ? 'Edit Transaction' : title ?? 'Add Transaction'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className={`${MODAL_BODY} space-y-2.5`}>
          {/* Flow segmented switch */}
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
            <button
              type="button"
              onClick={() => setDirection('expense')}
              className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                direction === 'expense'
                  ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Expense</span>
              <span className="hidden sm:inline">Expense / Outflow</span>
            </button>
            <button
              type="button"
              onClick={() => setDirection('income')}
              className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                direction === 'income'
                  ? 'bg-white dark:bg-[#1B2329] text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Income</span>
              <span className="hidden sm:inline">Income / Inflow</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Amount
              </label>
              <NumericInput
                step={0.01}
                min={0.01}
                required
                allowEmpty
                placeholder="0.00"
                ariaLabel="Transaction amount"
                value={amountInput.trim() === '' ? null : Number(amountInput)}
                onChange={(val) => setAmountInput(String(val))}
                onEmpty={() => setAmountInput('')}
                className="w-full"
                inputClassName="min-h-[38px] bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Merchant or description"
              className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            {transaction && transaction.originalDescription !== description && (
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                Original: {transaction.originalDescription}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <CategorySelect
                categories={categories}
                value={categoryId}
                onChange={(cat) => {
                  setCategoryId(cat);
                  if (!showRuleCreator) {
                    setRuleCategoryId(cat);
                  }
                }}
                className="w-full min-h-[38px] px-2.5 py-1.5"
                ariaLabel="Transaction category"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Account
              </label>
              <select
                required
                aria-label="Transaction account"
                value={selectedAccountOption}
                onChange={(e) => setSelectedAccountOption(e.target.value)}
                className={`w-full min-h-[38px] bg-white dark:bg-[#1B2329] border rounded-xl px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
                  selectedAccountOption === ''
                    ? 'border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                    : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                }`}
              >
                <option value="">Select account…</option>
                {accounts.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
                <option value="__new__">+ Add account…</option>
              </select>
            </div>
          </div>

          {isCreatingNewAccount && (
            <input
              type="text"
              required
              autoFocus
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="Enter new account name"
              aria-label="New account name"
              className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-blue-500/60 dark:border-blue-500/60 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Tags (optional)
            </label>
            <TagPicker
              tags={tags}
              selectedTagIds={tagIds}
              onChange={setTagIds}
              onCreateTag={onCreateTag}
              placeholder="Select existing or type to create…"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note or split memo"
              className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          {/* 1-click Auto-Categorization Rule builder */}
          {onCreateRuleFromTransaction && (
            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
              {!showRuleCreator ? (
                <button
                  type="button"
                  onClick={() => {
                    setRuleKeyword(suggestKeywordFromDescription(description));
                    setRuleCategoryId(categoryId);
                    setRuleAppliesTo(direction);
                    setRuleMatchType('contains');
                    setShowRuleCreator(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline py-0.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create auto-categorization rule</span>
                </button>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 rounded-xl p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Create Auto-Categorization Rule</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRuleCreator(false)}
                      aria-label="Close rule creator"
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 -mr-1 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Keyword(s) input */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Keyword(s)
                      </label>
                      {draftMatchCount > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 font-medium">
                          {draftMatchCount.toLocaleString()} match{draftMatchCount === 1 ? '' : 'es'} in ledger
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={ruleKeyword}
                      onChange={(e) => setRuleKeyword(e.target.value)}
                      placeholder={
                        ruleMatchType === 'regex'
                          ? 'e.g. UBER.*TRIP'
                          : 'e.g. UBER or UBER, LYFT (comma-separated)'
                      }
                      aria-label="Rule keywords"
                      className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>

                  {/* Mode and Applies To */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Match Mode
                      </label>
                      <select
                        value={ruleMatchType}
                        onChange={(e) => setRuleMatchType(e.target.value as RuleMatchType)}
                        aria-label="Rule match mode"
                        className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                      >
                        <option value="contains">Contains</option>
                        <option value="startsWith">Starts with</option>
                        <option value="regex">Regex</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Applies To
                      </label>
                      <select
                        value={ruleAppliesTo}
                        onChange={(e) => setRuleAppliesTo(e.target.value as RuleAppliesTo)}
                        aria-label="Rule applies to flow"
                        className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                      >
                        <option value="expense">Expenses only (-)</option>
                        <option value="income">Income only (+)</option>
                        <option value="all">Any flow (all)</option>
                      </select>
                    </div>
                  </div>

                  {/* Category Assignment */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Category Assignment
                    </label>
                    <CategorySelect
                      categories={categories}
                      value={ruleCategoryId}
                      onChange={setRuleCategoryId}
                      includeUncategorized={false}
                      className="w-full min-h-[36px] px-2.5 py-1.5 text-xs"
                      ariaLabel="Rule category assignment"
                    />
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      Matching transactions will automatically be assigned to this category.
                    </p>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowRuleCreator(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!ruleKeyword.trim() || !ruleCategoryId}
                      onClick={() => {
                        if (!ruleKeyword.trim() || !ruleCategoryId) return;
                        onCreateRuleFromTransaction(
                          ruleKeyword.trim(),
                          ruleCategoryId,
                          ruleAppliesTo,
                          ruleMatchType
                        );
                        setRuleFeedback('Rule saved and applied to matching transactions.');
                        setShowRuleCreator(false);
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Save Rule</span>
                    </button>
                  </div>
                </div>
              )}
              {ruleFeedback && (
                <p className="mt-1.5 text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                  {ruleFeedback}
                </p>
              )}
            </div>
          )}

          </div>

          <div className={MODAL_FOOTER}>
            {transaction && onDelete ? (
              <button
                type="button"
                aria-label="Delete transaction"
                title="Delete transaction"
                onClick={() => {
                  onDelete(transaction.id);
                  onClose();
                }}
                className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className={MODAL_SECONDARY_BTN}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isValid}
                className={`${MODAL_PRIMARY_BTN} whitespace-nowrap`}
              >
                Save Transaction
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
