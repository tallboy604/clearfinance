import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type { AccountType, Category, Transaction } from "../types/finance";
import {
  compareCategoriesByName,
  groupCategoriesByFlow,
} from "../utils/categories";
import { formatCurrency } from "../utils/defaults";
import type { TransferPair } from "../utils/transfers";
import { AccountTypeIcon } from "./AccountTypeIcon";
import { MODAL_BACKDROP, MODAL_HEADER, MODAL_PANEL_BASE } from "./modalStyles";

interface TransferCheckModalProps {
  open: boolean;
  onClose: () => void;
  pairs: TransferPair[];
  categories: Category[];
  categoryDisplayNameMap: Map<string, string>;
  accountTypes?: Record<string, AccountType>;
  currency: string;
  onCategorizeTransactions: (txIds: string[], categoryId: string) => void;
}

interface ExcludedCategoryOption {
  id: string;
  label: string;
  sortKey: string;
}

function buildExcludedOptions(
  categories: Category[],
): ExcludedCategoryOption[] {
  const grouped = groupCategoriesByFlow(categories, "excluded");
  const options: ExcludedCategoryOption[] = [];
  const includedIds = new Set<string>();

  for (const parent of grouped.parents) {
    options.push({
      id: parent.id,
      label: parent.name,
      sortKey: parent.name.toLowerCase(),
    });
    includedIds.add(parent.id);
    const children = grouped.childrenByParent.get(parent.id) ?? [];
    for (const child of children) {
      const label = `${parent.name} › ${child.name}`;
      options.push({ id: child.id, label, sortKey: label.toLowerCase() });
      includedIds.add(child.id);
    }
  }

  const orphans = categories
    .filter((c) => c.type === "excluded" && !includedIds.has(c.id))
    .sort(compareCategoriesByName);

  for (const orphan of orphans) {
    options.push({
      id: orphan.id,
      label: orphan.name,
      sortKey: orphan.name.toLowerCase(),
    });
  }

  return options;
}

function pickDefaultExcludedCategoryId(
  options: ExcludedCategoryOption[],
): string {
  if (options.length === 0) return "";
  const transferMatch = options.find((opt) => opt.sortKey.includes("transfer"));
  return (transferMatch ?? options[0]).id;
}

interface TransferTxRowProps {
  tx: Transaction;
  directionLabel: "Outflow" | "Inflow";
  categoryLabel: string;
  accountType?: AccountType;
  currency: string;
}

function TransferTxRow({
  tx,
  directionLabel,
  categoryLabel,
  accountType,
  currency,
}: TransferTxRowProps) {
  const isCredit = tx.amount >= 0;

  return (
    <div className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 px-1.5 py-0.5 rounded ${
              isCredit
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400"
                : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400"
            }`}
          >
            {directionLabel}
          </span>
          <p
            className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate"
            title={
              tx.originalDescription &&
              tx.originalDescription !== tx.description
                ? `${tx.description} (Original: ${tx.originalDescription})`
                : tx.description
            }
          >
            {tx.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 min-w-0">
            <AccountTypeIcon
              type={accountType}
              className="w-3 h-3 shrink-0 text-slate-400 dark:text-slate-500"
            />
            <span className="truncate">{tx.account}</span>
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="truncate">{categoryLabel}</span>
          {tx.source && (
            <>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="uppercase font-mono text-[10px] text-slate-400 dark:text-slate-500">
                {tx.source}
              </span>
            </>
          )}
        </div>
      </div>

      <span
        className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
          isCredit
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-rose-600 dark:text-rose-400"
        }`}
      >
        {formatCurrency(tx.amount, currency, { showPlus: tx.amount > 0 })}
      </span>
    </div>
  );
}

export function TransferCheckModal({
  open,
  onClose,
  pairs,
  categories,
  categoryDisplayNameMap,
  accountTypes,
  currency,
  onCategorizeTransactions,
}: TransferCheckModalProps) {
  const excludedOptions = useMemo(
    () => buildExcludedOptions(categories),
    [categories],
  );
  const excludedIdSet = useMemo(
    () => new Set(excludedOptions.map((o) => o.id)),
    [excludedOptions],
  );
  const fallbackCategoryId = useMemo(
    () => pickDefaultExcludedCategoryId(excludedOptions),
    [excludedOptions],
  );

  const [selectedDefaultCategoryId, setSelectedDefaultCategoryId] =
    useState("");
  const [pairCategoryOverrides, setPairCategoryOverrides] = useState<
    Record<string, string>
  >({});
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setPairCategoryOverrides({});
      setConfirmMarkAll(false);
    }
  }, [open]);

  useEscapeKey(open, onClose);

  if (!open) return null;

  const effectiveDefaultCategoryId =
    selectedDefaultCategoryId && excludedIdSet.has(selectedDefaultCategoryId)
      ? selectedDefaultCategoryId
      : fallbackCategoryId;

  const effectiveDefaultLabel =
    excludedOptions.find((o) => o.id === effectiveDefaultCategoryId)?.label ??
    "";

  const hasExcludedCategories = excludedOptions.length > 0;
  const totalTxCount = pairs.length * 2;

  const handleMarkPairExcluded = (pair: TransferPair, categoryId: string) => {
    if (!categoryId) return;
    onCategorizeTransactions([pair.debit.id, pair.credit.id], categoryId);
    setPairCategoryOverrides((prev) => {
      if (!(pair.key in prev)) return prev;
      const next = { ...prev };
      delete next[pair.key];
      return next;
    });
  };

  const handleMarkAllExcluded = () => {
    if (!effectiveDefaultCategoryId || pairs.length === 0) return;
    const ids: string[] = [];
    for (let i = 0; i < pairs.length; i += 1) {
      ids.push(pairs[i].debit.id, pairs[i].credit.id);
    }
    onCategorizeTransactions(ids, effectiveDefaultCategoryId);
    setConfirmMarkAll(false);
    setPairCategoryOverrides({});
  };

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-check-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-2xl`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-900/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="transfer-check-modal-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Transfer Check
              </h2>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {pairs.length === 0
                  ? "No unexcluded transfers detected"
                  : `${pairs.length} transfer pair${pairs.length === 1 ? "" : "s"} · ${totalTxCount} transactions across accounts`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close transfer check"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Default Excluded Category Bar */}
        {pairs.length > 0 && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            {hasExcludedCategories ? (
              <>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <label
                    htmlFor="transfer-default-category"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    Excluded category
                  </label>
                  <select
                    id="transfer-default-category"
                    value={effectiveDefaultCategoryId}
                    onChange={(e) => {
                      setSelectedDefaultCategoryId(e.target.value);
                      setConfirmMarkAll(false);
                    }}
                    className="min-h-[32px] max-w-[260px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600/30 cursor-pointer"
                  >
                    {excludedOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {pairs.length > 1 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {confirmMarkAll ? (
                      <>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 hidden sm:inline">
                          Exclude all {pairs.length}?
                        </span>
                        <button
                          type="button"
                          onClick={handleMarkAllExcluded}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-600 hover:bg-sky-700 text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Confirm ({pairs.length} pairs)
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmMarkAll(false)}
                          className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmMarkAll(true)}
                        title={`Mark all ${pairs.length} transfer pairs as ${effectiveDefaultLabel}`}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-600 hover:bg-sky-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Mark all ({pairs.length})</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  No Excluded categories exist yet. Create one under{" "}
                  <strong className="font-semibold">
                    Settings → Categories
                  </strong>{" "}
                  to mark transfers.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 space-y-3 bg-slate-50/50 dark:bg-[#11161A]">
          {pairs.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                All clear — no unexcluded transfers found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                No matching debit and credit transactions share the same date
                and amount across two different accounts. Transactions already
                categorized as Excluded are hidden.
              </p>
            </div>
          ) : (
            pairs.map((pair) => {
              const overrideCategoryId = pairCategoryOverrides[pair.key];
              const pairCategoryId =
                overrideCategoryId && excludedIdSet.has(overrideCategoryId)
                  ? overrideCategoryId
                  : effectiveDefaultCategoryId;

              return (
                <div
                  key={pair.key}
                  className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {pair.date}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                        {formatCurrency(pair.amount, currency)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
                        <span className="truncate max-w-[130px]">
                          {pair.debit.account}
                        </span>
                        <ArrowRight className="w-3 h-3 shrink-0 text-slate-400" />
                        <span className="truncate max-w-[130px]">
                          {pair.credit.account}
                        </span>
                      </span>
                    </div>

                    {hasExcludedCategories && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          aria-label={`Excluded category for transfer on ${pair.date}`}
                          value={pairCategoryId}
                          onChange={(e) =>
                            setPairCategoryOverrides((prev) => ({
                              ...prev,
                              [pair.key]: e.target.value,
                            }))
                          }
                          className="min-h-[28px] max-w-[170px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-600/30 cursor-pointer"
                        >
                          {excludedOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkPairExcluded(pair, pairCategoryId)
                          }
                          className="min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Exclude</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    <TransferTxRow
                      tx={pair.debit}
                      directionLabel="Outflow"
                      categoryLabel={
                        pair.debit.categoryId
                          ? (categoryDisplayNameMap.get(
                              pair.debit.categoryId,
                            ) ?? "Uncategorized")
                          : "Uncategorized"
                      }
                      accountType={accountTypes?.[pair.debit.account]}
                      currency={currency}
                    />
                    <TransferTxRow
                      tx={pair.credit}
                      directionLabel="Inflow"
                      categoryLabel={
                        pair.credit.categoryId
                          ? (categoryDisplayNameMap.get(
                              pair.credit.categoryId,
                            ) ?? "Uncategorized")
                          : "Uncategorized"
                      }
                      accountType={accountTypes?.[pair.credit.account]}
                      currency={currency}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Matches same-day debits and credits of equal amount in different
            accounts. Already-excluded transactions are skipped.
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
