import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, CopyCheck, Pencil, Trash2, X } from 'lucide-react';
import { AccountType, Category, Transaction } from '../types/finance';
import { DuplicateGroup, getGroupPairKeys } from '../utils/duplicates';
import { formatCurrency } from '../utils/defaults';
import { AccountTypeIcon } from './AccountTypeIcon';
import { CategorySelect } from './CategorySelect';

interface DuplicateCheckModalProps {
  open: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  categories: Category[];
  categoryDisplayNameMap: Map<string, string>;
  accountTypes?: Record<string, AccountType>;
  currency: string;
  onMarkNotDuplicates: (pairKeys: string[]) => void;
  onDeleteTransaction: (txId: string) => void;
  onUpdateTransactionNote: (txId: string, notes: string) => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onEditTransaction: (tx: Transaction) => void;
}

interface DuplicateTxRowProps {
  tx: Transaction;
  categories: Category[];
  categoryLabel: string;
  accountType?: AccountType;
  currency: string;
  isEditingCategory: boolean;
  onStartEditCategory: (txId: string) => void;
  onCancelEditCategory: () => void;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onDeleteTransaction: (txId: string) => void;
  onUpdateTransactionNote: (txId: string, notes: string) => void;
  onEditTransaction: (tx: Transaction) => void;
}

function DuplicateTxRow({
  tx,
  categories,
  categoryLabel,
  accountType,
  currency,
  isEditingCategory,
  onStartEditCategory,
  onCancelEditCategory,
  onQuickCategorize,
  onDeleteTransaction,
  onUpdateTransactionNote,
  onEditTransaction,
}: DuplicateTxRowProps) {
  const [noteDraft, setNoteDraft] = useState(tx.notes ?? '');
  const [savedFlash, setSavedFlash] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setNoteDraft(tx.notes ?? '');
  }, [tx.notes]);

  useEffect(() => {
    if (!savedFlash) return;
    const t = window.setTimeout(() => setSavedFlash(false), 1400);
    return () => window.clearTimeout(t);
  }, [savedFlash]);

  const commitNote = () => {
    if (noteDraft === (tx.notes ?? '')) return;
    onUpdateTransactionNote(tx.id, noteDraft);
    setSavedFlash(true);
  };

  const isDirty = noteDraft !== (tx.notes ?? '');

  return (
    <div className="px-3.5 py-2.5 flex flex-col gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words"
              title={
                tx.originalDescription && tx.originalDescription !== tx.description
                  ? `Original: ${tx.originalDescription}`
                  : undefined
              }
            >
              {tx.description}
            </p>
            <span
              className={`font-mono tabular-nums text-xs font-bold ${
                tx.amount >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatCurrency(tx.amount, currency, { showPlus: true })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{tx.date}</span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="inline-flex items-center gap-1 min-w-0">
              <AccountTypeIcon
                type={accountType}
                className="w-3 h-3 shrink-0 text-slate-400 dark:text-slate-500"
              />
              <span className="truncate">{tx.account}</span>
            </span>
            {tx.source && (
              <>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="uppercase font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  {tx.source}
                </span>
              </>
            )}
          </div>

          {/* Category editing view */}
          <div className="pt-0.5">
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
              <div className="flex flex-wrap items-center gap-1.5 min-h-[24px]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartEditCategory(tx.id);
                  }}
                  className="group inline-flex items-center gap-1.5 text-left rounded-md px-1 py-0.5 -mx-1 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer max-w-full"
                  title="Click to change category"
                  aria-label={`Category: ${categoryLabel}. Click to change`}
                >
                  <span
                    className={`text-[11px] truncate ${
                      tx.categoryId
                        ? 'text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-100 font-medium'
                        : 'text-amber-600 dark:text-amber-400 font-medium italic'
                    }`}
                  >
                    {categoryLabel}
                  </span>
                  <span className="inline-flex items-center text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors shrink-0">
                    <Pencil className="w-3 h-3" />
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Note and action toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <label
            htmlFor={`dup-note-${tx.id}`}
            className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0 w-9"
          >
            Note
          </label>
          <input
            id={`dup-note-${tx.id}`}
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onBlur={commitNote}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNote();
                (e.currentTarget as HTMLInputElement).blur();
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                setNoteDraft(tx.notes ?? '');
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            placeholder="Add or edit note…"
            className="flex-1 min-w-0 min-h-[28px] px-2.5 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:bg-white dark:focus:bg-[#161D22]"
          />
          {isDirty ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={commitNote}
              className="min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
            >
              Save
            </button>
          ) : savedFlash ? (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0 px-1">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => onEditTransaction(tx)}
            className="min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            title="Open full transaction details & edit modal"
          >
            <Pencil className="w-3 h-3 text-slate-500" />
            <span>Full Edit</span>
          </button>

          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={() => onDeleteTransaction(tx.id)}
                className="min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Delete transaction ${tx.description}`}
              title="Delete this transaction"
              className="min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DuplicateCheckModal({
  open,
  onClose,
  groups,
  categories,
  categoryDisplayNameMap,
  accountTypes,
  currency,
  onMarkNotDuplicates,
  onDeleteTransaction,
  onUpdateTransactionNote,
  onQuickCategorize,
  onEditTransaction,
}: DuplicateCheckModalProps) {
  const [editingCategoryTxId, setEditingCategoryTxId] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'amount-desc' | 'amount-asc' | 'date-desc' | 'date-asc'>('amount-desc');

  useEffect(() => {
    if (!open) {
      setEditingCategoryTxId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sortedGroups = useMemo(() => {
    const list = [...groups];
    list.sort((a, b) => {
      if (sortOrder === 'amount-desc') {
        return Math.abs(b.amount) - Math.abs(a.amount) || b.date.localeCompare(a.date);
      }
      if (sortOrder === 'amount-asc') {
        return Math.abs(a.amount) - Math.abs(b.amount) || b.date.localeCompare(a.date);
      }
      if (sortOrder === 'date-desc') {
        return b.date.localeCompare(a.date) || Math.abs(b.amount) - Math.abs(a.amount);
      }
      return a.date.localeCompare(b.date) || Math.abs(b.amount) - Math.abs(a.amount);
    });
    return list;
  }, [groups, sortOrder]);

  if (!open) return null;

  const totalTxCount = groups.reduce((sum, g) => sum + g.transactions.length, 0);
  const totalDuplicateValue = groups.reduce((sum, g) => sum + Math.abs(g.amount) * (g.transactions.length - 1), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-check-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <CopyCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="duplicate-check-modal-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Duplicate Check
              </h2>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {groups.length === 0
                  ? 'No possible duplicates found'
                  : `${groups.length} group${groups.length === 1 ? '' : 's'} · ${totalTxCount} transactions · Total value: ${formatCurrency(totalDuplicateValue, currency)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close duplicate check"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sort & Summary bar */}
        {groups.length > 0 && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Showing {groups.length} duplicate group{groups.length === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <label
                htmlFor="duplicate-sort-order"
                className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Sort by
              </label>
              <select
                id="duplicate-sort-order"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as any)}
                className="min-h-[30px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-600/30 cursor-pointer"
              >
                <option value="amount-desc">Biggest amount first</option>
                <option value="amount-asc">Smallest amount first</option>
                <option value="date-desc">Newest date first</option>
                <option value="date-asc">Oldest date first</option>
              </select>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 space-y-3 bg-slate-50/50 dark:bg-[#11161A]">
          {groups.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                All clear — no possible duplicates
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                No unreviewed transactions share the same date, exact amount, account, and type. Pairs you previously marked as not duplicates are ignored.
              </p>
            </div>
          ) : (
            sortedGroups.map((group) => (
              <div
                key={group.key}
                className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 font-mono tabular-nums text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {group.date}
                    </span>
                    <span
                      className={`font-bold ${
                        group.amount >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrency(group.amount, currency, { showPlus: group.amount > 0 })}
                    </span>
                    <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                      ({group.transactions.length} matching)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onMarkNotDuplicates(getGroupPairKeys(group.transactions))}
                    className="min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Not duplicates</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {group.transactions.map((tx) => (
                    <DuplicateTxRow
                      key={tx.id}
                      tx={tx}
                      categories={categories}
                      categoryLabel={
                        tx.categoryId
                          ? categoryDisplayNameMap.get(tx.categoryId) ?? 'Uncategorized'
                          : 'Uncategorized'
                      }
                      accountType={accountTypes?.[tx.account]}
                      currency={currency}
                      isEditingCategory={editingCategoryTxId === tx.id}
                      onStartEditCategory={setEditingCategoryTxId}
                      onCancelEditCategory={() => setEditingCategoryTxId(null)}
                      onQuickCategorize={onQuickCategorize}
                      onDeleteTransaction={onDeleteTransaction}
                      onUpdateTransactionNote={onUpdateTransactionNote}
                      onEditTransaction={onEditTransaction}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            View or edit categories, notes, or open full transaction details from any row.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
