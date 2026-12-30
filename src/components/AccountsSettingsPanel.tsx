import React, { useEffect, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import { AccountType, DrillDownContext, Transaction } from '../types/finance';
import { ACCOUNT_TYPE_OPTIONS, getAccountTypeLabel, maskAccountNumber } from '../utils/defaults';
import { AccountTypeIcon } from './AccountTypeIcon';
import { TodoBadge } from './TodoMarker';

interface AccountTypeSelectProps {
  value: AccountType | '';
  onChange: (value: AccountType | '') => void;
  ariaLabel?: string;
}

function AccountTypeSelect({
  value,
  onChange,
  ariaLabel = 'Account Type',
}: AccountTypeSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const currentType = value ? (value as AccountType) : undefined;
  const currentLabel = getAccountTypeLabel(currentType) ?? 'Unassigned';

  return (
    <div ref={containerRef} className="relative">
      <button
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
            open ? 'rotate-180' : ''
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
            aria-selected={value === ''}
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className={`w-full px-2.5 py-2 text-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              value === ''
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <AccountTypeIcon type={undefined} className="w-4 h-4 shrink-0" />
              <span>Unassigned</span>
            </span>
            {value === '' && <Check className="w-3.5 h-3.5 shrink-0" />}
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
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AccountTypeIcon type={opt.value} className="w-4 h-4 shrink-0" />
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
    accountNumber?: string | null
  ) => void;
  onUpdateAccount?: (
    oldName: string,
    updates: {
      name: string;
      type: AccountType | null;
      closed: boolean;
      accountNumber?: string | null;
    }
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
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState<'all' | 'unassigned' | AccountType>(
    'all'
  );
  const [deleteBlockedNotice, setDeleteBlockedNotice] = useState<{
    account: string;
    count: number;
  } | null>(null);

  // Add Account Modal state
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<AccountType | ''>('');
  const [newClosed, setNewClosed] = useState(false);
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [showNewAccountNumber, setShowNewAccountNumber] = useState(false);

  // Edit Account Modal state
  const [editingAccount, setEditingAccount] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType | ''>('');
  const [editClosed, setEditClosed] = useState(false);
  const [editAccountNumber, setEditAccountNumber] = useState('');
  const [showEditAccountNumber, setShowEditAccountNumber] = useState(false);

  // Revealed account numbers (default all masked to last 4 digits)
  const [revealedAccountNumbers, setRevealedAccountNumbers] = useState<Set<string>>(() => new Set());
  const toggleRevealAccountNumber = (account: string) => {
    setRevealedAccountNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(account)) next.delete(account);
      else next.add(account);
      return next;
    });
  };

  const closeAddModal = () => {
    setNewName('');
    setNewType('');
    setNewClosed(false);
    setNewAccountNumber('');
    setShowNewAccountNumber(false);
    onCloseAddModal?.();
  };

  const openEditModal = (account: string) => {
    setEditingAccount(account);
    setEditName(account);
    setEditType(accountTypes[account] ?? '');
    setEditClosed(closedAccounts.includes(account));
    setEditAccountNumber(accountNumbers[account] ?? '');
    setShowEditAccountNumber(false);
  };

  const closeEditModal = () => {
    setEditingAccount(null);
    setEditName('');
    setEditType('');
    setEditClosed(false);
    setEditAccountNumber('');
    setShowEditAccountNumber(false);
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    setNewName('');
    setNewType('');
    setNewClosed(false);
    setNewAccountNumber('');
    setShowNewAccountNumber(false);
  }, [isAddModalOpen]);

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNewName('');
        setNewType('');
        setNewClosed(false);
        setNewAccountNumber('');
        setShowNewAccountNumber(false);
        onCloseAddModal?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, onCloseAddModal]);

  useEffect(() => {
    if (!editingAccount) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingAccount(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
      const acct = tx.account?.trim() || 'Uncategorized Account';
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
    const sorted = Array.from(allAccounts).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b)
    );

    return sorted.filter((a) => {
      if (query && !a.toLowerCase().includes(query)) return false;
      const t = accountTypes[a] ?? null;
      if (accountTypeFilter === 'unassigned') return t === null;
      if (accountTypeFilter !== 'all') return t === accountTypeFilter;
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

  const hasActiveFilters = accountSearch.trim() !== '' || accountTypeFilter !== 'all';

  const filterSummary = useMemo(() => {
    if (!hasActiveFilters) return 'All accounts';
    const parts: string[] = [];
    if (accountSearch.trim()) parts.push(`"${accountSearch.trim()}"`);
    if (accountTypeFilter === 'unassigned') {
      parts.push('Unassigned');
    } else if (accountTypeFilter !== 'all') {
      parts.push(getAccountTypeLabel(accountTypeFilter) ?? accountTypeFilter);
    }
    return parts.join(' · ');
  }, [hasActiveFilters, accountSearch, accountTypeFilter]);

  const handleResetFilters = () => {
    setAccountSearch('');
    setAccountTypeFilter('all');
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

  const editingAccountStats = editingAccount ? accountStats.get(editingAccount) : undefined;
  const editingAccountTxCount = editingAccountStats?.count ?? 0;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameTrimmed || newNameExists) return;
    const trimmedNumber = newAccountNumber.trim() || null;
    onAddAccount?.(newNameTrimmed, newType ? (newType as AccountType) : null, newClosed, trimmedNumber);
    closeAddModal();
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || !editNameTrimmed) return;
    const nextType = editType ? (editType as AccountType) : null;
    const trimmedNumber = editAccountNumber.trim() || null;

    if (onUpdateAccount) {
      onUpdateAccount(editingAccount, {
        name: editNameTrimmed,
        type: nextType,
        closed: editClosed,
        accountNumber: trimmedNumber,
      });
    } else {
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

  return (
    <div className="space-y-3">
      {/* Collapsible Filters matching Transactions / Reports style */}
      {allAccounts.length > 0 && (
        <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsFilterExpanded((prev) => !prev)}
              aria-expanded={isFilterExpanded}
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
                {isFilterExpanded ? (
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
                  onClick={handleResetFilters}
                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {hasActiveFilters
                  ? `${filteredAccounts.length.toLocaleString()} of ${allAccounts.length.toLocaleString()}`
                  : `${allAccounts.length.toLocaleString()} account${allAccounts.length === 1 ? '' : 's'}`}
              </span>
            </div>
          </div>

          {isFilterExpanded && (
            <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Filter accounts…"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <select
                aria-label="Filter by account type"
                value={accountTypeFilter}
                onChange={(e) =>
                  setAccountTypeFilter(e.target.value as 'all' | 'unassigned' | AccountType)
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
      )}

      {deleteBlockedNotice && (
        <div
          role="status"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{deleteBlockedNotice.account}</strong> cannot be deleted because it has{' '}
              {deleteBlockedNotice.count.toLocaleString()} transaction
              {deleteBlockedNotice.count === 1 ? '' : 's'}. Only accounts with 0 transactions can
              be deleted—reassign, merge, or delete its transactions first.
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

      {(() => {
        const renderAccountRow = (account: string) => {
          const stats = accountStats.get(account);
          const txCount = stats?.count ?? 0;
          const canDelete = txCount === 0;
          const typeLabel = getAccountTypeLabel(accountTypes[account] ?? null);

          return (
            <div
              key={account}
              onClick={() => openEditModal(account)}
              className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <AccountTypeIcon type={accountTypes[account]} />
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
                          subtitle: 'All Years',
                          year: 'all',
                          month: null,
                          account,
                          includeExcluded: true,
                        });
                      }}
                      title={`View ${txCount.toLocaleString()} transaction${txCount === 1 ? '' : 's'} for "${account}"`}
                      className="font-mono tabular-nums text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {txCount.toLocaleString()} transaction{txCount === 1 ? '' : 's'}
                    </button>
                  ) : (
                    <span className="font-mono tabular-nums">
                      {txCount.toLocaleString()} transaction{txCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {stats?.earliestDate && stats?.latestDate && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {stats.earliestDate} to {stats.latestDate}
                      </span>
                    </>
                  )}
                  {accountNumbers[account] && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                        <span>
                          {revealedAccountNumbers.has(account)
                            ? accountNumbers[account]
                            : maskAccountNumber(accountNumbers[account])}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRevealAccountNumber(account);
                          }}
                          aria-label={
                            revealedAccountNumbers.has(account)
                              ? `Hide account number for ${account}`
                              : `Show account number for ${account}`
                          }
                          title={
                            revealedAccountNumbers.has(account)
                              ? 'Mask account number'
                              : 'Show full account number'
                          }
                          className="inline-flex items-center justify-center p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        >
                          {revealedAccountNumbers.has(account) ? (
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

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditModal(account);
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
                    handleAttemptDelete(account, txCount);
                  }}
                  aria-label={
                    canDelete
                      ? `Delete ${account}`
                      : `Delete ${account} (disabled: has ${txCount} transactions)`
                  }
                  title={
                    canDelete
                      ? `Delete ${account}`
                      : 'Accounts with transactions cannot be deleted'
                  }
                  className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg transition-colors ${
                    canDelete
                      ? 'text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                      : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        };

        return (
          <div className="space-y-4">
            {/* Open Accounts */}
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
                            <TodoBadge label="Todo" title="Add at least one financial account" />
                          )}
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            No accounts created yet
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                          Create accounts to organize your transactions and balances by institution or type (for example, &quot;Chequing&quot;, &quot;Savings&quot;, or &quot;Credit Card&quot;). Accounts are also added automatically when you import transactions.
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
                        ? 'No open accounts match your filter.'
                        : 'No open accounts.'}
                    </div>
                  )
                ) : (
                  activeAccounts.map(renderAccountRow)
                )}
              </div>
            </section>

            {/* Closed Accounts */}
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
                  {closedFilteredAccounts.map(renderAccountRow)}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* Add Account Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-account-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <AccountTypeIcon type={newType || undefined} className="w-4 h-4" />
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
                onClick={closeAddModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleAddSubmit}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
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
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Account Type
                </label>
                <AccountTypeSelect
                  value={newType}
                  onChange={setNewType}
                  ariaLabel="New Account Type"
                />
              </div>

              <div>
                <label
                  htmlFor="new-account-number"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Account Number <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="new-account-number"
                    type={showNewAccountNumber ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={newAccountNumber}
                    onChange={(e) => setNewAccountNumber(e.target.value)}
                    placeholder="e.g., 1234-5678-9012"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {newAccountNumber && (
                    <button
                      type="button"
                      onClick={() => setShowNewAccountNumber((v) => !v)}
                      aria-label={
                        showNewAccountNumber ? 'Mask account number' : 'Show account number'
                      }
                      title={showNewAccountNumber ? 'Mask account number' : 'Show account number'}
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

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setNewClosed(false)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      !newClosed
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewClosed(true)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      newClosed
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Closed
                  </button>
                </div>
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={closeAddModal}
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
      )}

      {/* Edit Account Modal */}
      {editingAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-account-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditModal();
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
                  {editingAccountTxCount > 0 && onDrillDown ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = editingAccount;
                        closeEditModal();
                        onDrillDown({
                          title: target,
                          subtitle: 'All Years',
                          year: 'all',
                          month: null,
                          account: target,
                          includeExcluded: true,
                        });
                      }}
                      title={`View ${editingAccountTxCount.toLocaleString()} transaction${
                        editingAccountTxCount === 1 ? '' : 's'
                      } for "${editingAccount}"`}
                      className="font-mono tabular-nums text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {editingAccountTxCount.toLocaleString()} transaction
                      {editingAccountTxCount === 1 ? '' : 's'}
                    </button>
                  ) : (
                    <span className="font-mono tabular-nums">
                      {editingAccountTxCount.toLocaleString()} transaction
                      {editingAccountTxCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {editingAccountStats?.earliestDate && editingAccountStats?.latestDate && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {editingAccountStats.earliestDate} to {editingAccountStats.latestDate}
                      </span>
                    </>
                  )}
                </div>
              </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleEditSubmit}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {editMergeConflict && (
                  <div className="mt-1.5 flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      An account named &quot;{editNameTrimmed}&quot; already exists. Saving will
                      merge all {editingAccountTxCount.toLocaleString()} transactions from &quot;
                      {editingAccount}&quot; into &quot;{editNameTrimmed}&quot;.
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Account Type
                </label>
                <AccountTypeSelect
                  value={editType}
                  onChange={setEditType}
                  ariaLabel="Edit Account Type"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-account-number"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Account Number <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="edit-account-number"
                    type={showEditAccountNumber ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={editAccountNumber}
                    onChange={(e) => setEditAccountNumber(e.target.value)}
                    placeholder="e.g., 1234-5678-9012"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {editAccountNumber && (
                    <button
                      type="button"
                      onClick={() => setShowEditAccountNumber((v) => !v)}
                      aria-label={
                        showEditAccountNumber ? 'Mask account number' : 'Show account number'
                      }
                      title={showEditAccountNumber ? 'Mask account number' : 'Show account number'}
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

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEditClosed(false)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      !editClosed
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditClosed(true)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      editClosed
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Closed
                  </button>
                </div>
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div className="relative group">
                  <button
                    type="button"
                    aria-disabled={editingAccountTxCount > 0}
                    onClick={() => {
                      if (editingAccountTxCount > 0) return;
                      const target = editingAccount;
                      closeEditModal();
                      onDeleteAccount?.(target);
                    }}
                    aria-label={
                      editingAccountTxCount > 0
                        ? 'Delete account (disabled: transactions assigned)'
                        : 'Delete account'
                    }
                    title={
                      editingAccountTxCount > 0
                        ? 'Cannot be deleted while transactions are assigned to this account.'
                        : 'Delete account'
                    }
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                      editingAccountTxCount > 0
                        ? 'text-red-600/35 dark:text-red-400/35 cursor-not-allowed'
                        : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                    }`}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Delete</span>
                  </button>

                  {editingAccountTxCount > 0 && (
                    <div
                      role="tooltip"
                      className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 w-60 sm:w-64 z-30 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] leading-snug px-2.5 py-1.5 shadow-lg border border-slate-700/70"
                    >
                      Cannot be deleted while transactions are assigned to this account.
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={closeEditModal}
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
      )}
    </div>
  );
}
