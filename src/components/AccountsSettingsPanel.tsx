import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  AccountType,
  DrillDownContext,
  Transaction,
} from "../types/finance";
import {
  ACCOUNT_TYPE_OPTIONS,
  getAccountTypeLabel,
  maskAccountNumber,
} from "../utils/defaults";
import { AccountTypeIcon } from "./AccountTypeIcon";
import { TodoBadge } from "./TodoMarker";

interface AccountTypeSelectProps {
  id?: string;
  value: AccountType | "";
  onChange: (value: AccountType | "") => void;
  ariaLabel?: string;
}

function AccountTypeSelect({
  id,
  value,
  onChange,
  ariaLabel = "Account Type",
}: AccountTypeSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const currentType = value ? (value as AccountType) : undefined;
  const currentLabel = getAccountTypeLabel(currentType) ?? "Unassigned";

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <AccountTypeIcon type={currentType} className="w-4 h-4 shrink-0" />
          <span className="truncate">{currentLabel}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 mt-1 z-30 bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 overflow-hidden"
        >
          <button
            type="button"
            role="option"
            aria-selected={value === ""}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className={`w-full px-2.5 py-2 text-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              value === ""
                ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <AccountTypeIcon type={undefined} className="w-4 h-4 shrink-0" />
              <span>Unassigned</span>
            </span>
            {value === "" && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          {ACCOUNT_TYPE_OPTIONS.map((opt) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 text-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  selected
                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AccountTypeIcon
                    type={opt.value}
                    className="w-4 h-4 shrink-0"
                  />
                  <span>{opt.label}</span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface AccountsSettingsPanelProps {
  allAccounts: string[];
  transactions: Transaction[];
  closedAccounts: string[];
  accountTypes: Record<string, AccountType>;
  accountNumbers?: Record<string, string>;
  onAddAccount?: (
    name: string,
    type: AccountType | null,
    closed?: boolean,
    accountNumber?: string | null,
  ) => void;
  onUpdateAccount?: (
    oldName: string,
    updates: {
      name: string;
      type: AccountType | null;
      closed: boolean;
      accountNumber?: string | null;
    },
  ) => void;
  onDeleteAccount?: (account: string) => void;
  onRenameAccount: (oldName: string, newName: string) => void;
  onSetAccountType?: (account: string, type: AccountType | null) => void;
  onToggleAccountClosed?: (account: string) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
  isAddModalOpen?: boolean;
  onOpenAddModal?: () => void;
  onCloseAddModal?: () => void;
  showAddAccountTodo?: boolean;
}

interface AccountEditSubmissionParams {
  editingAccount: string;
  editNameTrimmed: string;
  nextType: AccountType | null;
  editClosed: boolean;
  trimmedNumber: string | null;
  accountTypes: Record<string, AccountType>;
  closedAccounts: string[];
  onUpdateAccount?: AccountsSettingsPanelProps["onUpdateAccount"];
  onRenameAccount: (oldName: string, newName: string) => void;
  onSetAccountType?: (account: string, type: AccountType | null) => void;
  onToggleAccountClosed?: (account: string) => void;
}

function submitAccountEditUpdate({
  editingAccount,
  editNameTrimmed,
  nextType,
  editClosed,
  trimmedNumber,
  accountTypes,
  closedAccounts,
  onUpdateAccount,
  onRenameAccount,
  onSetAccountType,
  onToggleAccountClosed,
}: AccountEditSubmissionParams) {
  if (onUpdateAccount) {
    onUpdateAccount(editingAccount, {
      name: editNameTrimmed,
      type: nextType,
      closed: editClosed,
      accountNumber: trimmedNumber,
    });
    return;
  }

  const isRenaming = editNameTrimmed !== editingAccount;
  if (isRenaming) {
    onRenameAccount(editingAccount, editNameTrimmed);
  }
  const targetName = isRenaming ? editNameTrimmed : editingAccount;
  if (onSetAccountType && (accountTypes[editingAccount] ?? null) !== nextType) {
    onSetAccountType(targetName, nextType);
  }
  const wasClosed = closedAccounts.includes(editingAccount);
  if (onToggleAccountClosed && wasClosed !== editClosed) {
    onToggleAccountClosed(targetName);
  }
}

interface AccountStatsEntry {
  count: number;
  earliestDate: string | null;
  latestDate: string | null;
}

interface AccountsFilterBarProps {
  allCount: number;
  filteredCount: number;
  hasActiveFilters: boolean;
  filterSummary: string;
  isExpanded: boolean;
  accountSearch: string;
  accountTypeFilter: "all" | "unassigned" | AccountType;
  onToggleExpanded: () => void;
  onResetFilters: () => void;
  onChangeSearch: (value: string) => void;
  onChangeTypeFilter: (value: "all" | "unassigned" | AccountType) => void;
}

function AccountsFilterBar({
  allCount,
  filteredCount,
  hasActiveFilters,
  filterSummary,
  isExpanded,
  accountSearch,
  accountTypeFilter,
  onToggleExpanded,
  onResetFilters,
  onChangeSearch,
  onChangeTypeFilter,
}: AccountsFilterBarProps) {
  const countLabel = hasActiveFilters
    ? `${filteredCount.toLocaleString()} of ${allCount.toLocaleString()}`
    : `${allCount.toLocaleString()} account${allCount === 1 ? "" : "s"}`;

  return (
    <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-2 text-left group cursor-pointer min-w-0"
        >
          <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center group-hover:bg-slate-100 dark:group-hover:bg-slate-700 transition-colors shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
            Filters
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[200px] sm:max-w-md">
            {filterSummary}
          </span>
          <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0">
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className="flex items-center gap-2.5 text-xs">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {countLabel}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Filter accounts…"
              value={accountSearch}
              onChange={(e) => onChangeSearch(e.target.value)}
              className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <select
            aria-label="Filter by account type"
            value={accountTypeFilter}
            onChange={(e) =>
              onChangeTypeFilter(
                e.target.value as "all" | "unassigned" | AccountType,
              )
            }
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            <option value="all">All types</option>
            {ACCOUNT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            <option value="unassigned">Unassigned</option>
          </select>
        </div>
      )}
    </div>
  );
}

interface AccountListRowProps {
  account: string;
  accountType?: AccountType;
  accountNumber?: string;
  isNumberRevealed: boolean;
  stats?: AccountStatsEntry;
  onEdit: (account: string) => void;
  onToggleRevealNumber: (account: string) => void;
  onAttemptDelete: (account: string, txCount: number) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
}

function AccountListRow({
  account,
  accountType,
  accountNumber,
  isNumberRevealed,
  stats,
  onEdit,
  onToggleRevealNumber,
  onAttemptDelete,
  onDrillDown,
}: AccountListRowProps) {
  const txCount = stats?.count ?? 0;
  const canDelete = txCount === 0;
  const typeLabel = getAccountTypeLabel(accountType ?? null);
  const txLabel = `${txCount.toLocaleString()} transaction${txCount === 1 ? "" : "s"}`;

  return (
    <div className="relative px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
      <button
        type="button"
        onClick={() => onEdit(account)}
        aria-label={`Edit account ${account}`}
        className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      />
      <div className="relative pointer-events-none min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <AccountTypeIcon type={accountType} />
          <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
            {account}
          </span>
          {typeLabel && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              {typeLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          {txCount > 0 && onDrillDown ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDrillDown({
                  title: account,
                  subtitle: "All Years",
                  year: "all",
                  month: null,
                  account,
                  includeExcluded: true,
                });
              }}
              title={`View ${txLabel} for "${account}"`}
              className="relative z-10 pointer-events-auto font-mono tabular-nums text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {txLabel}
            </button>
          ) : (
            <span className="font-mono tabular-nums">{txLabel}</span>
          )}
          {stats?.earliestDate && stats?.latestDate && (
            <>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {stats.earliestDate} to {stats.latestDate}
              </span>
            </>
          )}
          {accountNumber && (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                <span>
                  {isNumberRevealed
                    ? accountNumber
                    : maskAccountNumber(accountNumber)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleRevealNumber(account);
                  }}
                  aria-label={
                    isNumberRevealed
                      ? `Hide account number for ${account}`
                      : `Show account number for ${account}`
                  }
                  title={
                    isNumberRevealed
                      ? "Mask account number"
                      : "Show full account number"
                  }
                  className="relative z-10 pointer-events-auto inline-flex items-center justify-center p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  {isNumberRevealed ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(account);
          }}
          aria-label={`Edit ${account}`}
          title={`Edit ${account}`}
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-disabled={!canDelete}
          onClick={(e) => {
            e.stopPropagation();
            onAttemptDelete(account, txCount);
          }}
          aria-label={
            canDelete
              ? `Delete ${account}`
              : `Delete ${account} (disabled: has ${txCount} transactions)`
          }
          title={
            canDelete
              ? `Delete ${account}`
              : "Accounts with transactions cannot be deleted"
          }
          className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg transition-colors ${
            canDelete
              ? "text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              : "text-slate-300 dark:text-slate-700 cursor-not-allowed"
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

interface AddAccountModalProps {
  nameId: string;
  typeId: string;
  newName: string;
  newNameTrimmed: string;
  newNameExists: boolean;
  newType: AccountType | "";
  newClosed: boolean;
  newAccountNumber: string;
  showNewAccountNumber: boolean;
  onChangeName: (value: string) => void;
  onChangeType: (value: AccountType | "") => void;
  onChangeClosed: (closed: boolean) => void;
  onChangeAccountNumber: (value: string) => void;
  onToggleShowAccountNumber: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

function AddAccountModal({
  nameId,
  typeId,
  newName,
  newNameTrimmed,
  newNameExists,
  newType,
  newClosed,
  newAccountNumber,
  showNewAccountNumber,
  onChangeName,
  onChangeType,
  onChangeClosed,
  onChangeAccountNumber,
  onToggleShowAccountNumber,
  onClose,
  onSubmit,
}: AddAccountModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <AccountTypeIcon
                type={newType || undefined}
                className="w-4 h-4"
              />
            </span>
            <h2
              id="add-account-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              Add Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <div>
              <label
                htmlFor={nameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Name
              </label>
              <input
                id={nameId}
                type="text"
                required
                autoFocus
                value={newName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="e.g., Chequing, Visa Infinite"
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {newNameExists && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                  An account named &quot;{newNameTrimmed}&quot; already exists.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={typeId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Type
              </label>
              <AccountTypeSelect
                id={typeId}
                value={newType}
                onChange={onChangeType}
                ariaLabel="New Account Type"
              />
            </div>

            <div>
              <label
                htmlFor="new-account-number"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Number{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="new-account-number"
                  type={showNewAccountNumber ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  value={newAccountNumber}
                  onChange={(e) => onChangeAccountNumber(e.target.value)}
                  placeholder="e.g., 1234-5678-9012"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {newAccountNumber && (
                  <button
                    type="button"
                    onClick={onToggleShowAccountNumber}
                    aria-label={
                      showNewAccountNumber
                        ? "Mask account number"
                        : "Show account number"
                    }
                    title={
                      showNewAccountNumber
                        ? "Mask account number"
                        : "Show account number"
                    }
                    className="absolute right-1.5 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {showNewAccountNumber ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                Stored locally. Only the last 4 digits are shown by default.
              </p>
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 p-0">
                Status
              </legend>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                <button
                  type="button"
                  onClick={() => onChangeClosed(false)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    !newClosed
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onChangeClosed(true)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    newClosed
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Closed
                </button>
              </div>
            </fieldset>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newNameTrimmed || newNameExists}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              Add Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditAccountModalProps {
  nameId: string;
  typeId: string;
  editingAccount: string;
  editingAccountStats?: AccountStatsEntry;
  editName: string;
  editNameTrimmed: string;
  editMergeConflict: boolean;
  editType: AccountType | "";
  editClosed: boolean;
  editAccountNumber: string;
  showEditAccountNumber: boolean;
  onChangeName: (value: string) => void;
  onChangeType: (value: AccountType | "") => void;
  onChangeClosed: (closed: boolean) => void;
  onChangeAccountNumber: (value: string) => void;
  onToggleShowAccountNumber: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDeleteAccount?: (account: string) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
}

function EditAccountModal({
  nameId,
  typeId,
  editingAccount,
  editingAccountStats,
  editName,
  editNameTrimmed,
  editMergeConflict,
  editType,
  editClosed,
  editAccountNumber,
  showEditAccountNumber,
  onChangeName,
  onChangeType,
  onChangeClosed,
  onChangeAccountNumber,
  onToggleShowAccountNumber,
  onClose,
  onSubmit,
  onDeleteAccount,
  onDrillDown,
}: EditAccountModalProps) {
  const txCount = editingAccountStats?.count ?? 0;
  const txLabel = `${txCount.toLocaleString()} transaction${txCount === 1 ? "" : "s"}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-account-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="edit-account-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Edit Account
              </h2>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {txCount > 0 && onDrillDown ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingAccount;
                      onClose();
                      onDrillDown({
                        title: target,
                        subtitle: "All Years",
                        year: "all",
                        month: null,
                        account: target,
                        includeExcluded: true,
                      });
                    }}
                    title={`View ${txLabel} for "${editingAccount}"`}
                    className="font-mono tabular-nums text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {txLabel}
                  </button>
                ) : (
                  <span className="font-mono tabular-nums">{txLabel}</span>
                )}
                {editingAccountStats?.earliestDate &&
                  editingAccountStats?.latestDate && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {editingAccountStats.earliestDate} to{" "}
                        {editingAccountStats.latestDate}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <div>
              <label
                htmlFor={nameId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Name
              </label>
              <input
                id={nameId}
                type="text"
                required
                autoFocus
                value={editName}
                onChange={(e) => onChangeName(e.target.value)}
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {editMergeConflict && (
                <div className="mt-1.5 flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    An account named &quot;{editNameTrimmed}&quot; already
                    exists. Saving will merge all {txCount.toLocaleString()}{" "}
                    transactions from &quot;{editingAccount}&quot; into &quot;
                    {editNameTrimmed}&quot;.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor={typeId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Type
              </label>
              <AccountTypeSelect
                id={typeId}
                value={editType}
                onChange={onChangeType}
                ariaLabel="Edit Account Type"
              />
            </div>

            <div>
              <label
                htmlFor="edit-account-number"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Account Number{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="edit-account-number"
                  type={showEditAccountNumber ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  value={editAccountNumber}
                  onChange={(e) => onChangeAccountNumber(e.target.value)}
                  placeholder="e.g., 1234-5678-9012"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {editAccountNumber && (
                  <button
                    type="button"
                    onClick={onToggleShowAccountNumber}
                    aria-label={
                      showEditAccountNumber
                        ? "Mask account number"
                        : "Show account number"
                    }
                    title={
                      showEditAccountNumber
                        ? "Mask account number"
                        : "Show account number"
                    }
                    className="absolute right-1.5 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {showEditAccountNumber ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                Stored locally. Only the last 4 digits are shown by default.
              </p>
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 p-0">
                Status
              </legend>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                <button
                  type="button"
                  onClick={() => onChangeClosed(false)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    !editClosed
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onChangeClosed(true)}
                  className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    editClosed
                      ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  Closed
                </button>
              </div>
            </fieldset>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div className="relative group">
              <button
                type="button"
                aria-disabled={txCount > 0}
                onClick={() => {
                  if (txCount > 0) return;
                  const target = editingAccount;
                  onClose();
                  onDeleteAccount?.(target);
                }}
                aria-label={
                  txCount > 0
                    ? "Delete account (disabled: transactions assigned)"
                    : "Delete account"
                }
                title={
                  txCount > 0
                    ? "Cannot be deleted while transactions are assigned to this account."
                    : "Delete account"
                }
                className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                  txCount > 0
                    ? "text-red-600/35 dark:text-red-400/35 cursor-not-allowed"
                    : "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                }`}
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Delete</span>
              </button>

              {txCount > 0 && (
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 w-60 sm:w-64 z-30 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] leading-snug px-2.5 py-1.5 shadow-lg border border-slate-700/70"
                >
                  Cannot be deleted while transactions are assigned to this
                  account.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editNameTrimmed}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                Save Account
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AccountsSettingsPanel({
  allAccounts,
  transactions,
  closedAccounts,
  accountTypes,
  accountNumbers = {},
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onRenameAccount,
  onSetAccountType,
  onToggleAccountClosed,
  onDrillDown,
  isAddModalOpen = false,
  onOpenAddModal,
  onCloseAddModal,
  showAddAccountTodo = false,
}: AccountsSettingsPanelProps) {
  const addAccountNameId = useId();
  const addAccountTypeId = useId();
  const editAccountNameId = useId();
  const editAccountTypeId = useId();
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountTypeFilter, setAccountTypeFilter] = useState<
    "all" | "unassigned" | AccountType
  >("all");
  const [deleteBlockedNotice, setDeleteBlockedNotice] = useState<{
    account: string;
    count: number;
  } | null>(null);

  // Add Account Modal state
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<AccountType | "">("");
  const [newClosed, setNewClosed] = useState(false);
  const [newAccountNumber, setNewAccountNumber] = useState("");
  const [showNewAccountNumber, setShowNewAccountNumber] = useState(false);

  // Edit Account Modal state
  const [editingAccount, setEditingAccount] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<AccountType | "">("");
  const [editClosed, setEditClosed] = useState(false);
  const [editAccountNumber, setEditAccountNumber] = useState("");
  const [showEditAccountNumber, setShowEditAccountNumber] = useState(false);

  // Revealed account numbers (default all masked to last 4 digits)
  const [revealedAccountNumbers, setRevealedAccountNumbers] = useState<
    Set<string>
  >(() => new Set());
  const toggleRevealAccountNumber = (account: string) => {
    setRevealedAccountNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(account)) next.delete(account);
      else next.add(account);
      return next;
    });
  };

  const closeAddModal = () => {
    setNewName("");
    setNewType("");
    setNewClosed(false);
    setNewAccountNumber("");
    setShowNewAccountNumber(false);
    onCloseAddModal?.();
  };

  const openEditModal = (account: string) => {
    setEditingAccount(account);
    setEditName(account);
    setEditType(accountTypes[account] ?? "");
    setEditClosed(closedAccounts.includes(account));
    setEditAccountNumber(accountNumbers[account] ?? "");
    setShowEditAccountNumber(false);
  };

  const closeEditModal = () => {
    setEditingAccount(null);
    setEditName("");
    setEditType("");
    setEditClosed(false);
    setEditAccountNumber("");
    setShowEditAccountNumber(false);
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    setNewName("");
    setNewType("");
    setNewClosed(false);
    setNewAccountNumber("");
    setShowNewAccountNumber(false);
  }, [isAddModalOpen]);

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNewName("");
        setNewType("");
        setNewClosed(false);
        setNewAccountNumber("");
        setShowNewAccountNumber(false);
        onCloseAddModal?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddModalOpen, onCloseAddModal]);

  useEffect(() => {
    if (!editingAccount) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingAccount(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingAccount]);

  const accountStats = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        earliestDate: string | null;
        latestDate: string | null;
      }
    >();

    for (const acct of allAccounts) {
      map.set(acct, {
        count: 0,
        earliestDate: null,
        latestDate: null,
      });
    }

    for (let i = 0; i < transactions.length; i += 1) {
      const tx = transactions[i];
      const acct = tx.account?.trim() || "Uncategorized Account";
      let entry = map.get(acct);
      if (!entry) {
        entry = {
          count: 0,
          earliestDate: null,
          latestDate: null,
        };
        map.set(acct, entry);
      }
      entry.count += 1;

      if (!entry.earliestDate || tx.date < entry.earliestDate) {
        entry.earliestDate = tx.date;
      }
      if (!entry.latestDate || tx.date > entry.latestDate) {
        entry.latestDate = tx.date;
      }
    }

    return map;
  }, [allAccounts, transactions]);

  const filteredAccounts = useMemo(() => {
    const query = accountSearch.trim().toLowerCase();
    const sorted = Array.from(allAccounts).sort(
      (a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }) ||
        a.localeCompare(b),
    );

    return sorted.filter((a) => {
      if (query && !a.toLowerCase().includes(query)) return false;
      const t = accountTypes[a] ?? null;
      if (accountTypeFilter === "unassigned") return t === null;
      if (accountTypeFilter !== "all") return t === accountTypeFilter;
      return true;
    });
  }, [allAccounts, accountSearch, accountTypeFilter, accountTypes]);

  const closedSet = useMemo(() => new Set(closedAccounts), [closedAccounts]);

  const { activeAccounts, closedFilteredAccounts } = useMemo(() => {
    const active: string[] = [];
    const closed: string[] = [];
    for (const account of filteredAccounts) {
      if (closedSet.has(account)) {
        closed.push(account);
      } else {
        active.push(account);
      }
    }
    return { activeAccounts: active, closedFilteredAccounts: closed };
  }, [filteredAccounts, closedSet]);

  const hasActiveFilters =
    accountSearch.trim() !== "" || accountTypeFilter !== "all";

  const filterSummary = useMemo(() => {
    if (!hasActiveFilters) return "All accounts";
    const parts: string[] = [];
    if (accountSearch.trim()) parts.push(`"${accountSearch.trim()}"`);
    if (accountTypeFilter === "unassigned") {
      parts.push("Unassigned");
    } else if (accountTypeFilter !== "all") {
      parts.push(getAccountTypeLabel(accountTypeFilter) ?? accountTypeFilter);
    }
    return parts.join(" · ");
  }, [hasActiveFilters, accountSearch, accountTypeFilter]);

  const handleResetFilters = () => {
    setAccountSearch("");
    setAccountTypeFilter("all");
  };

  const newNameTrimmed = newName.trim();
  const newNameExists =
    newNameTrimmed.length > 0 &&
    allAccounts.some((a) => a.toLowerCase() === newNameTrimmed.toLowerCase());

  const editNameTrimmed = editName.trim();
  const editMergeConflict =
    editingAccount !== null &&
    editNameTrimmed.length > 0 &&
    editNameTrimmed.toLowerCase() !== editingAccount.toLowerCase() &&
    allAccounts.some((a) => a.toLowerCase() === editNameTrimmed.toLowerCase());

  const editingAccountStats = editingAccount
    ? accountStats.get(editingAccount)
    : undefined;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameTrimmed || newNameExists) return;
    const trimmedNumber = newAccountNumber.trim() || null;
    onAddAccount?.(
      newNameTrimmed,
      newType ? (newType as AccountType) : null,
      newClosed,
      trimmedNumber,
    );
    closeAddModal();
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || !editNameTrimmed) return;
    submitAccountEditUpdate({
      editingAccount,
      editNameTrimmed,
      nextType: editType ? (editType as AccountType) : null,
      editClosed,
      trimmedNumber: editAccountNumber.trim() || null,
      accountTypes,
      closedAccounts,
      onUpdateAccount,
      onRenameAccount,
      onSetAccountType,
      onToggleAccountClosed,
    });
    closeEditModal();
  };

  const handleAttemptDelete = (account: string, txCount: number) => {
    if (txCount > 0) {
      setDeleteBlockedNotice({ account, count: txCount });
      return;
    }
    setDeleteBlockedNotice(null);
    onDeleteAccount?.(account);
  };

  const renderRow = (account: string) => (
    <AccountListRow
      key={account}
      account={account}
      accountType={accountTypes[account]}
      accountNumber={accountNumbers[account]}
      isNumberRevealed={revealedAccountNumbers.has(account)}
      stats={accountStats.get(account)}
      onEdit={openEditModal}
      onToggleRevealNumber={toggleRevealAccountNumber}
      onAttemptDelete={handleAttemptDelete}
      onDrillDown={onDrillDown}
    />
  );

  return (
    <div className="space-y-3">
      {allAccounts.length > 0 && (
        <AccountsFilterBar
          allCount={allAccounts.length}
          filteredCount={filteredAccounts.length}
          hasActiveFilters={hasActiveFilters}
          filterSummary={filterSummary}
          isExpanded={isFilterExpanded}
          accountSearch={accountSearch}
          accountTypeFilter={accountTypeFilter}
          onToggleExpanded={() => setIsFilterExpanded((prev) => !prev)}
          onResetFilters={handleResetFilters}
          onChangeSearch={setAccountSearch}
          onChangeTypeFilter={setAccountTypeFilter}
        />
      )}

      {deleteBlockedNotice && (
        <div
          role="status"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{deleteBlockedNotice.account}</strong> cannot be deleted
              because it has {deleteBlockedNotice.count.toLocaleString()}{" "}
              transaction
              {deleteBlockedNotice.count === 1 ? "" : "s"}. Only accounts with 0
              transactions can be deleted—reassign, merge, or delete its
              transactions first.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteBlockedNotice(null)}
            aria-label="Dismiss notice"
            className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="space-y-4">
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Open Accounts
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {activeAccounts.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {activeAccounts.length === 0 ? (
              allAccounts.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2">
                      {showAddAccountTodo && (
                        <TodoBadge
                          label="Todo"
                          title="Add at least one financial account"
                        />
                      )}
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        No accounts created yet
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Create accounts to organize your transactions and balances
                      by institution or type (for example, &quot;Chequing&quot;,
                      &quot;Savings&quot;, or &quot;Credit Card&quot;). Accounts
                      are also added automatically when you import transactions.
                    </p>
                  </div>
                  {onOpenAddModal && (
                    <button
                      type="button"
                      onClick={onOpenAddModal}
                      className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Account</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  {hasActiveFilters
                    ? "No open accounts match your filter."
                    : "No open accounts."}
                </div>
              )
            ) : (
              activeAccounts.map(renderRow)
            )}
          </div>
        </section>

        {closedFilteredAccounts.length > 0 && (
          <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Closed Accounts
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {closedFilteredAccounts.length}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {closedFilteredAccounts.map(renderRow)}
            </div>
          </section>
        )}
      </div>

      {isAddModalOpen && (
        <AddAccountModal
          nameId={addAccountNameId}
          typeId={addAccountTypeId}
          newName={newName}
          newNameTrimmed={newNameTrimmed}
          newNameExists={newNameExists}
          newType={newType}
          newClosed={newClosed}
          newAccountNumber={newAccountNumber}
          showNewAccountNumber={showNewAccountNumber}
          onChangeName={setNewName}
          onChangeType={setNewType}
          onChangeClosed={setNewClosed}
          onChangeAccountNumber={setNewAccountNumber}
          onToggleShowAccountNumber={() => setShowNewAccountNumber((v) => !v)}
          onClose={closeAddModal}
          onSubmit={handleAddSubmit}
        />
      )}

      {editingAccount && (
        <EditAccountModal
          nameId={editAccountNameId}
          typeId={editAccountTypeId}
          editingAccount={editingAccount}
          editingAccountStats={editingAccountStats}
          editName={editName}
          editNameTrimmed={editNameTrimmed}
          editMergeConflict={editMergeConflict}
          editType={editType}
          editClosed={editClosed}
          editAccountNumber={editAccountNumber}
          showEditAccountNumber={showEditAccountNumber}
          onChangeName={setEditName}
          onChangeType={setEditType}
          onChangeClosed={setEditClosed}
          onChangeAccountNumber={setEditAccountNumber}
          onToggleShowAccountNumber={() => setShowEditAccountNumber((v) => !v)}
          onClose={closeEditModal}
          onSubmit={handleEditSubmit}
          onDeleteAccount={onDeleteAccount}
          onDrillDown={onDrillDown}
        />
      )}
    </div>
  );
}
