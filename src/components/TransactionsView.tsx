import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CopyCheck,
  Download,
  FileInput,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { NumericInput } from './NumericInput';
import {
  AccountType,
  CategorizationRule,
  Category,
  FlowType,
  Tag,
  Transaction,
  TransactionExportSettings,
} from '../types/finance';
import { compareCategoryNames, expandCategoryIdsWithDescendants } from '../utils/categories';
import {
  analyzeRulesOnTransactions,
  findAllMatchingRulesForTransaction,
  getTransactionRuleMatchStatus,
  prepareRules,
} from '../utils/categorizer';
import {
  formatTxDateRangeLabel,
  getDefaultTxDateRange,
  getPeriodEndYm,
  getPresetPeriod,
  getSelectableYears,
  isValidYearMonth,
  parseYearMonth,
  toYearMonth,
} from '../utils/dateRange';
import { getCurrencySymbol } from '../utils/chartHelpers';
import {
  buildCategoryDisplayNameMap,
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  formatCurrency,
  MONTH_NAMES,
  normalizePageSize,
} from '../utils/defaults';
import { findDuplicateGroups, getDuplicateTransactionIds } from '../utils/duplicates';
import { findTransferPairs } from '../utils/transfers';
import { exportTransactions, TransactionExportFormat } from '../utils/transactionExport';
import { compareTagsByName, getTransactionTagIds } from '../utils/tags';
import { CategorySelect } from './CategorySelect';
import { DuplicateCheckModal } from './DuplicateCheckModal';
import { TransferCheckModal } from './TransferCheckModal';
import { PaginationControls } from './PaginationControls';
import { TagPicker } from './TagPicker';
import { TransactionRowItem } from './TransactionRowItem';
import { TransactionsTable } from './TransactionsTable';
import { TodoBadge } from './TodoMarker';

import { TxSortField, TxUrlFilters } from '../utils/urlRouting';

interface TransactionsViewProps {
  transactions: Transaction[];
  categories: Category[];
  tags?: Tag[];
  rules?: CategorizationRule[];
  accounts: string[];
  accountTypes?: Record<string, AccountType>;
  currency: string;
  pageSize?: number;
  onQuickCategorize: (txId: string, categoryId: string | null) => void;
  onBulkCategorize: (txIds: string[], categoryId: string | null) => void;
  onBulkSetFlow: (txIds: string[], direction: 'income' | 'expense') => void;
  onBulkSetAccount: (txIds: string[], account: string) => void;
  onBulkSetNote: (txIds: string[], note: string) => void;
  onBulkUpdateTags?: (txIds: string[], tagIds: string[], mode: 'add' | 'replace' | 'remove') => void;
  onCreateTag?: (name: string) => Tag;
  onBulkDelete: (txIds: string[]) => void;
  onEditTransaction: (tx: Transaction) => void;
  onAddTransaction: () => void;
  onOpenImport: () => void;
  onRunAutoCategorize: (scope?: { transactionIds: string[]; label: string } | null) => void;
  onApplyRuleForTransaction?: (tx: Transaction, rule: CategorizationRule) => void;
  onOpenRuleModal?: (tx: Transaction, matchingRules: CategorizationRule[]) => void;
  applicableRuleCount?: number;
  uncategorizedRuleMatchCount?: number;
  ignoredDuplicatePairs?: string[];
  onMarkNotDuplicates?: (pairKeys: string[]) => void;
  onDeleteTransaction?: (txId: string) => void;
  onUpdateTransactionNote?: (txId: string, notes: string) => void;
  exportSettings?: TransactionExportSettings;
  onOpenExportSettings?: () => void;
  initialFilters?: TxUrlFilters;
  onFilterChange?: (filters: TxUrlFilters) => void;
}

type SortField = TxSortField;

const PAGE_SIZE_FALLBACK = DEFAULT_TRANSACTIONS_PAGE_SIZE;

export function TransactionsView({
  transactions,
  categories,
  tags = [],
  rules,
  accounts,
  accountTypes,
  currency,
  pageSize,
  onQuickCategorize,
  onBulkCategorize,
  onBulkSetFlow,
  onBulkSetAccount,
  onBulkSetNote,
  onBulkUpdateTags,
  onCreateTag,
  onBulkDelete,
  onEditTransaction,
  onAddTransaction,
  onOpenImport,
  onRunAutoCategorize,
  onApplyRuleForTransaction,
  onOpenRuleModal,
  applicableRuleCount,
  uncategorizedRuleMatchCount,
  ignoredDuplicatePairs = [],
  onMarkNotDuplicates,
  onDeleteTransaction,
  onUpdateTransactionNote,
  exportSettings,
  onOpenExportSettings,
  initialFilters,
  onFilterChange,
}: TransactionsViewProps) {
  const defaultRange = useMemo(() => getDefaultTxDateRange(), []);

  const [search, setSearch] = useState(initialFilters?.search ?? '');
  const [flowFilter, setFlowFilter] = useState<'all' | FlowType | 'uncategorized' | 'duplicates'>(
    initialFilters?.flowFilter ?? 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(initialFilters?.categoryFilter ?? '__ALL__');
  const [tagFilter, setTagFilter] = useState<string>(initialFilters?.tagFilter ?? '__ALL__');
  const [startYm, setStartYm] = useState<string>(
    initialFilters?.startYm !== undefined ? initialFilters.startYm : defaultRange.startYm
  );
  const [endYm, setEndYm] = useState<string>(
    initialFilters?.endYm !== undefined ? initialFilters.endYm : defaultRange.endYm
  );
  const [accountFilter, setAccountFilter] = useState<string>(initialFilters?.accountFilter ?? 'all');
  const [minAmount, setMinAmount] = useState<string>(initialFilters?.minAmount ?? '');
  const [maxAmount, setMaxAmount] = useState<string>(initialFilters?.maxAmount ?? '');
  const [sortField, setSortField] = useState<SortField>(initialFilters?.sortField ?? 'date');
  const [sortAsc, setSortAsc] = useState<boolean>(initialFilters?.sortAsc ?? false);
  const [page, setPage] = useState<number>(initialFilters?.page ?? 1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategoryId, setBulkCategoryId] = useState<string | null>(null);
  const [bulkFlowDirection, setBulkFlowDirection] = useState<'expense' | 'income'>('expense');
  const [bulkAccountOption, setBulkAccountOption] = useState<string>('');
  const [bulkNewAccountName, setBulkNewAccountName] = useState<string>('');
  const [bulkNote, setBulkNote] = useState<string>('');
  const [bulkTagIds, setBulkTagIds] = useState<string[]>([]);
  const [bulkTagMode, setBulkTagMode] = useState<'add' | 'replace' | 'remove'>('add');

  const hasActiveAdvancedFilters = Boolean(
    (initialFilters?.categoryFilter && initialFilters.categoryFilter !== '__ALL__') ||
    (initialFilters?.tagFilter && initialFilters.tagFilter !== '__ALL__') ||
    (initialFilters?.startYm !== undefined && initialFilters.startYm !== defaultRange.startYm) ||
    (initialFilters?.endYm !== undefined && initialFilters.endYm !== defaultRange.endYm) ||
    (initialFilters?.accountFilter && initialFilters.accountFilter !== 'all') ||
    (initialFilters?.minAmount && initialFilters.minAmount.trim() !== '') ||
    (initialFilters?.maxAmount && initialFilters.maxAmount.trim() !== '')
  );
  const [isFilterExpanded, setIsFilterExpanded] = useState(hasActiveAdvancedFilters);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'filtered' | 'all'>('filtered');
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [editingCategoryTxId, setEditingCategoryTxId] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const isFirstRender = useRef(true);
  const prevFilterHash = useRef('');
  const lastEmittedFiltersRef = useRef('');
  const lastEmittedFiltersObjRef = useRef<TxUrlFilters | null>(null);

  // Synchronize when external initialFilters change (e.g. popstate / Back button)
  useEffect(() => {
    if (!initialFilters || initialFilters === lastEmittedFiltersObjRef.current) return;
    const nextSearch = initialFilters.search ?? '';
    const nextFlow: 'all' | FlowType | 'uncategorized' | 'duplicates' =
      initialFilters.flowFilter && initialFilters.flowFilter !== 'excluded'
        ? initialFilters.flowFilter
        : 'all';
    const nextCategory = initialFilters.categoryFilter ?? '__ALL__';
    const nextTag = initialFilters.tagFilter ?? '__ALL__';
    const nextStartYm =
      initialFilters.startYm !== undefined ? initialFilters.startYm : defaultRange.startYm;
    const nextEndYm =
      initialFilters.endYm !== undefined ? initialFilters.endYm : defaultRange.endYm;
    const nextAccount = initialFilters.accountFilter ?? 'all';
    const nextMin = initialFilters.minAmount ?? '';
    const nextMax = initialFilters.maxAmount ?? '';
    const nextSortField: SortField = initialFilters.sortField ?? 'date';
    const nextSortAsc = initialFilters.sortAsc ?? false;
    const nextPage = initialFilters.page ?? 1;

    prevFilterHash.current = `${nextSearch}|${nextFlow}|${nextCategory}|${nextTag}|${nextStartYm}|${nextEndYm}|${nextAccount}|${nextMin}|${nextMax}|${nextSortField}|${nextSortAsc}`;

    setSearch((prev) => (prev === nextSearch ? prev : nextSearch));
    setFlowFilter((prev) => (prev === nextFlow ? prev : nextFlow));
    setCategoryFilter((prev) => (prev === nextCategory ? prev : nextCategory));
    setTagFilter((prev) => (prev === nextTag ? prev : nextTag));
    setStartYm((prev) => (prev === nextStartYm ? prev : nextStartYm));
    setEndYm((prev) => (prev === nextEndYm ? prev : nextEndYm));
    setAccountFilter((prev) => (prev === nextAccount ? prev : nextAccount));
    setMinAmount((prev) => (prev === nextMin ? prev : nextMin));
    setMaxAmount((prev) => (prev === nextMax ? prev : nextMax));
    setSortField((prev) => (prev === nextSortField ? prev : nextSortField));
    setSortAsc((prev) => (prev === nextSortAsc ? prev : nextSortAsc));
    setPage((prev) => (prev === nextPage ? prev : nextPage));
  }, [defaultRange.endYm, defaultRange.startYm, initialFilters]);

  // Reset page when user actively modifies any filter (excluding initial mount),
  // and emit current filters upward so URL query params stay synchronized without stale page echoes.
  useEffect(() => {
    const currentHash = `${search}|${flowFilter}|${categoryFilter}|${tagFilter}|${startYm}|${endYm}|${accountFilter}|${minAmount}|${maxAmount}|${sortField}|${sortAsc}`;
    let effectivePage = page;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevFilterHash.current = currentHash;
    } else if (prevFilterHash.current !== currentHash) {
      prevFilterHash.current = currentHash;
      effectivePage = 1;
      setPage((prev) => (prev === 1 ? prev : 1));
      setEditingCategoryTxId(null);
    }

    const filtersPayload: TxUrlFilters = {
      search,
      flowFilter,
      categoryFilter,
      tagFilter,
      startYm,
      endYm,
      accountFilter,
      minAmount,
      maxAmount,
      sortField,
      sortAsc,
      page: effectivePage,
    };
    const serialized = JSON.stringify(filtersPayload);
    if (lastEmittedFiltersRef.current !== serialized) {
      lastEmittedFiltersRef.current = serialized;
      lastEmittedFiltersObjRef.current = filtersPayload;
      onFilterChange?.(filtersPayload);
    }
  }, [
    search,
    flowFilter,
    categoryFilter,
    tagFilter,
    startYm,
    endYm,
    accountFilter,
    minAmount,
    maxAmount,
    sortField,
    sortAsc,
    page,
    onFilterChange,
  ]);

  useEffect(() => {
    setEditingCategoryTxId(null);
  }, [page]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const categoryDisplayNameMap = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories]
  );

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const currencySymbol = useMemo(() => getCurrencySymbol(currency), [currency]);

  const preparedRules = useMemo(
    () => (rules ? prepareRules(rules, categories) : []),
    [rules, categories]
  );

  const selectableYears = useMemo(() => {
    const txYears: number[] = [];
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isFinite(y)) txYears.push(y);
    }
    const extra: number[] = [];
    const sParsed = parseYearMonth(startYm);
    const eParsed = parseYearMonth(endYm);
    if (sParsed) extra.push(sParsed.year);
    if (eParsed) extra.push(eParsed.year);
    return getSelectableYears(txYears, extra);
  }, [transactions, startYm, endYm]);

  const availableAccounts = useMemo(() => {
    const accts = new Set<string>();
    for (const tx of transactions) {
      if (tx.account) accts.add(tx.account);
    }
    return Array.from(accts).sort();
  }, [transactions]);

  const uncategorizedCount = useMemo(() => {
    let count = 0;
    for (const t of transactions) {
      if (!t.categoryId) count += 1;
    }
    return count;
  }, [transactions]);

  const ignoredDuplicatePairSet = useMemo(
    () => new Set(ignoredDuplicatePairs),
    [ignoredDuplicatePairs]
  );

  const duplicateGroups = useMemo(
    () => findDuplicateGroups(transactions, ignoredDuplicatePairSet, categories),
    [transactions, ignoredDuplicatePairSet, categories]
  );

  const duplicateIds = useMemo(
    () => getDuplicateTransactionIds(duplicateGroups),
    [duplicateGroups]
  );

  const transferPairs = useMemo(
    () => findTransferPairs(transactions, categories),
    [transactions, categories]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minTrimmed = minAmount.trim();
    const maxTrimmed = maxAmount.trim();
    const parsedMin = minTrimmed !== '' ? Number(minTrimmed) : NaN;
    const parsedMax = maxTrimmed !== '' ? Number(maxTrimmed) : NaN;
    const hasMin = Number.isFinite(parsedMin) && parsedMin >= 0;
    const hasMax = Number.isFinite(parsedMax) && parsedMax >= 0;

    // Hoist category descendant lookup outside the 14k+ filter loop
    const targetCategoryIds =
      categoryFilter !== '__ALL__' && categoryFilter !== ''
        ? expandCategoryIdsWithDescendants([categoryFilter], categories)
        : null;

    const list: Transaction[] = [];
    for (let i = 0; i < transactions.length; i += 1) {
      const tx = transactions[i];

      const txYm = tx.date.slice(0, 7);
      if (isValidYearMonth(startYm) && txYm < startYm) continue;
      if (isValidYearMonth(endYm) && txYm > endYm) continue;
      if (accountFilter !== 'all' && tx.account !== accountFilter) continue;
      if (hasMin || hasMax) {
        const absAmt = Math.abs(tx.amount);
        if (hasMin && absAmt < parsedMin) continue;
        if (hasMax && absAmt > parsedMax) continue;
      }

      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      if (flowFilter === 'uncategorized') {
        if (tx.categoryId !== null) continue;
      } else if (flowFilter === 'duplicates') {
        if (!duplicateIds.has(tx.id)) continue;
      } else if (flowFilter === 'income') {
        if (cat ? cat.type !== 'income' : tx.amount <= 0) continue;
      } else if (flowFilter === 'expense') {
        if (cat ? cat.type !== 'expense' : tx.amount >= 0) continue;
      } else if (flowFilter === 'excluded') {
        if (!cat || cat.type !== 'excluded') continue;
      }

      if (categoryFilter === '') {
        if (tx.categoryId !== null) continue;
      } else if (targetCategoryIds) {
        if (!tx.categoryId || !targetCategoryIds.has(tx.categoryId)) continue;
      }

      const txTagIds = getTransactionTagIds(tx);
      if (tagFilter === '__UNTAGGED__') {
        if (txTagIds.length > 0) continue;
      } else if (tagFilter === '__TAGGED__') {
        if (txTagIds.length === 0) continue;
      } else if (tagFilter !== '__ALL__') {
        if (!txTagIds.includes(tagFilter)) continue;
      }

      if (q) {
        const catName = tx.categoryId
          ? categoryDisplayNameMap.get(tx.categoryId) ?? 'Uncategorized'
          : 'Uncategorized';
        const matchDesc = tx.description.toLowerCase().includes(q);
        const matchAcct = tx.account.toLowerCase().includes(q);
        const matchNotes = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
        const matchCat = catName.toLowerCase().includes(q);
        const matchTag = txTagIds.some((tid) => {
          const tName = tagMap.get(tid)?.name;
          return tName ? tName.toLowerCase().includes(q) : false;
        });
        if (!matchDesc && !matchAcct && !matchNotes && !matchCat && !matchTag) continue;
      }

      list.push(tx);
    }

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = a.date.localeCompare(b.date);
        if (cmp === 0) {
          cmp = a.description.localeCompare(b.description) || a.amount - b.amount;
        }
      } else if (sortField === 'description') {
        cmp = a.description.localeCompare(b.description);
      } else if (sortField === 'account') {
        cmp = a.account.localeCompare(b.account);
      } else if (sortField === 'amount') {
        cmp = a.amount - b.amount;
      } else if (sortField === 'category') {
        const catA = a.categoryId
          ? categoryDisplayNameMap.get(a.categoryId) ?? 'Uncategorized'
          : 'Uncategorized';
        const catB = b.categoryId
          ? categoryDisplayNameMap.get(b.categoryId) ?? 'Uncategorized'
          : 'Uncategorized';
        cmp = compareCategoryNames(catA, catB);
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [
    transactions,
    search,
    startYm,
    endYm,
    accountFilter,
    minAmount,
    maxAmount,
    flowFilter,
    categoryFilter,
    tagFilter,
    sortField,
    sortAsc,
    categories,
    categoryMap,
    categoryDisplayNameMap,
    tagMap,
    duplicateIds,
  ]);

  const filteredRuleAnalysis = useMemo(() => {
    if (!rules) return null;
    return analyzeRulesOnTransactions(filteredTransactions, rules, categories);
  }, [filteredTransactions, rules, categories]);

  const filteredTotals = useMemo(() => {
    let credits = 0;
    let debits = 0;
    for (let i = 0; i < filteredTransactions.length; i += 1) {
      const amt = filteredTransactions[i].amount;
      if (amt >= 0) credits += amt;
      else debits += amt;
    }
    const net = credits + debits;
    return {
      credits: Math.abs(credits) < 0.005 ? 0 : credits,
      debits: Math.abs(debits) < 0.005 ? 0 : debits,
      net: Math.abs(net) < 0.005 ? 0 : net,
    };
  }, [filteredTransactions]);

  const selectedTotals = useMemo(() => {
    if (selectedIds.size === 0) {
      return { credits: 0, debits: 0, net: 0 };
    }
    let credits = 0;
    let debits = 0;
    for (let i = 0; i < transactions.length; i += 1) {
      const tx = transactions[i];
      if (!selectedIds.has(tx.id)) continue;
      if (tx.amount >= 0) credits += tx.amount;
      else debits += tx.amount;
    }
    const net = credits + debits;
    return {
      credits: Math.abs(credits) < 0.005 ? 0 : credits,
      debits: Math.abs(debits) < 0.005 ? 0 : debits,
      net: Math.abs(net) < 0.005 ? 0 : net,
    };
  }, [transactions, selectedIds]);

  const isDefaultDateRange =
    startYm === defaultRange.startYm && endYm === defaultRange.endYm;

  const isDateNarrowed = isValidYearMonth(startYm) || isValidYearMonth(endYm);

  const hasMinFilter = minAmount.trim() !== '';
  const hasMaxFilter = maxAmount.trim() !== '';

  const hasActiveFilters =
    search.trim() !== '' ||
    flowFilter !== 'all' ||
    categoryFilter !== '__ALL__' ||
    tagFilter !== '__ALL__' ||
    !isDefaultDateRange ||
    accountFilter !== 'all' ||
    hasMinFilter ||
    hasMaxFilter;

  const filterSummary = useMemo(() => {
    const parts: string[] = [formatTxDateRangeLabel(startYm, endYm)];
    if (search.trim()) parts.push(`"${search.trim()}"`);
    if (accountFilter !== 'all') parts.push(accountFilter);
    if (categoryFilter !== '__ALL__') {
      parts.push(
        categoryFilter === ''
          ? 'Uncategorized'
          : categoryDisplayNameMap.get(categoryFilter) ?? 'Category'
      );
    }
    if (tagFilter !== '__ALL__') {
      if (tagFilter === '__UNTAGGED__') parts.push('Untagged');
      else if (tagFilter === '__TAGGED__') parts.push('Has tag');
      else parts.push(`#${tagMap.get(tagFilter)?.name ?? 'Tag'}`);
    }
    if (flowFilter !== 'all') {
      const flowLabels: Record<string, string> = {
        expense: 'Expenses',
        income: 'Income',
        uncategorized: 'Uncategorized',
        duplicates: 'Duplicates',
        excluded: 'Excluded',
      };
      parts.push(flowLabels[flowFilter] ?? flowFilter);
    }
    const minStr = minAmount.trim();
    const maxStr = maxAmount.trim();
    if (minStr && maxStr) {
      parts.push(`${currencySymbol}${minStr}–${currencySymbol}${maxStr}`);
    } else if (minStr) {
      parts.push(`≥${currencySymbol}${minStr}`);
    } else if (maxStr) {
      parts.push(`≤${currencySymbol}${maxStr}`);
    }
    return parts.join(' · ');
  }, [
    startYm,
    endYm,
    search,
    accountFilter,
    categoryFilter,
    categoryDisplayNameMap,
    tagFilter,
    tagMap,
    flowFilter,
    minAmount,
    maxAmount,
    currencySymbol,
  ]);

  const handleResetFilters = () => {
    setSearch('');
    setFlowFilter('all');
    setCategoryFilter('__ALL__');
    setTagFilter('__ALL__');
    setStartYm(defaultRange.startYm);
    setEndYm(defaultRange.endYm);
    setAccountFilter('all');
    setMinAmount('');
    setMaxAmount('');
  };

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'description' || field === 'account' || field === 'category');
    }
  };

  const startParsed = parseYearMonth(startYm);
  const endParsed = parseYearMonth(endYm);
  const last12Range = useMemo(() => getPresetPeriod('last-12'), []);
  const ytdRange = useMemo(() => getPresetPeriod('ytd'), []);
  const lastYearRange = useMemo(() => getPresetPeriod('last-calendar-year'), []);

  const activeDatePreset = useMemo(() => {
    if (!startYm && !endYm) return 'all';
    if (startYm === last12Range.startYm && endYm === getPeriodEndYm(last12Range)) return 'last-12';
    if (startYm === ytdRange.startYm && endYm === getPeriodEndYm(ytdRange)) return 'ytd';
    if (startYm === lastYearRange.startYm && endYm === getPeriodEndYm(lastYearRange)) return 'last-calendar-year';
    return null;
  }, [startYm, endYm, last12Range, ytdRange, lastYearRange]);

  const effectivePageSize = normalizePageSize(pageSize ?? PAGE_SIZE_FALLBACK);
  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / effectivePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const displayedSlice = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return filteredTransactions.slice(start, start + effectivePageSize);
  }, [filteredTransactions, safePage, effectivePageSize]);

  const allPageSelected =
    displayedSlice.length > 0 && displayedSlice.every((t) => selectedIds.has(t.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const t of displayedSlice) next.delete(t.id);
      } else {
        for (const t of displayedSlice) next.add(t.id);
      }
      return next;
    });
  };

  const selectAllMatching = () => {
    setSelectedIds(new Set(filteredTransactions.map((t) => t.id)));
  };

  const exportTargetTransactions =
    exportScope === 'all' ? transactions : filteredTransactions;

  const handleExportFormat = (format: TransactionExportFormat) => {
    const target = exportScope === 'all' ? transactions : filteredTransactions;
    setExportMenuOpen(false);
    if (target.length === 0) return;
    exportTransactions(
      target,
      {
        categories,
        tags,
        currency,
        accountTypes,
        exportSettings,
      },
      format
    );
  };

  return (
    <div className="space-y-3">
      {/* Toolbar Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight shrink-0">
          Transactions
        </h1>

        <div
          role="group"
          aria-label="Transaction actions"
          className="flex flex-wrap lg:inline-flex lg:flex-nowrap items-center gap-1 lg:gap-0.5 w-full lg:w-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1"
        >
          <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            Actions
          </span>
          <span
            aria-hidden="true"
            className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
          />

          {(() => {
            const effectiveApplicable = filteredRuleAnalysis
              ? filteredRuleAnalysis.applicableCount
              : applicableRuleCount ?? uncategorizedCount;
            const effectiveUncategorizedMatches = filteredRuleAnalysis
              ? filteredRuleAnalysis.uncategorizedMatches.length
              : uncategorizedRuleMatchCount ?? effectiveApplicable;
            const canApply = effectiveApplicable > 0;
            const hasUncategorizedMatches = effectiveUncategorizedMatches > 0;
            return (
              <button
                type="button"
                disabled={!canApply}
                onClick={() =>
                  onRunAutoCategorize(
                    hasActiveFilters
                      ? {
                          transactionIds: filteredTransactions.map((t) => t.id),
                          label: filterSummary,
                        }
                      : null
                  )
                }
                aria-label={
                  hasUncategorizedMatches
                    ? `Auto-Categorize (${effectiveUncategorizedMatches})`
                    : 'Auto-Categorize'
                }
                title={
                  hasUncategorizedMatches
                    ? `Apply rules (${effectiveUncategorizedMatches.toLocaleString()} uncategorized match${
                        effectiveUncategorizedMatches === 1 ? '' : 'es'
                      }${hasActiveFilters ? ' in current filter' : ''})`
                    : canApply
                    ? `Review ${effectiveApplicable.toLocaleString()} differing assignment${
                        effectiveApplicable === 1 ? '' : 's'
                      }${hasActiveFilters ? ' in current filter' : ''} (no uncategorized matches)`
                    : hasActiveFilters
                    ? 'No rules can be applied to the currently filtered transactions'
                    : 'No rules can be applied to current transactions'
                }
                className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  !canApply
                    ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : hasUncategorizedMatches
                    ? 'text-blue-700 dark:text-blue-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs cursor-pointer'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs cursor-pointer'
                }`}
              >
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    canApply && !hasUncategorizedMatches
                      ? 'text-slate-500 dark:text-slate-400'
                      : ''
                  }`}
                />
                <span className="sm:hidden">
                  Auto{hasUncategorizedMatches ? ` (${effectiveUncategorizedMatches})` : ''}
                </span>
                <span className="hidden sm:inline">
                  Auto-Categorize
                  {hasUncategorizedMatches ? ` (${effectiveUncategorizedMatches})` : ''}
                </span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => setDuplicateModalOpen(true)}
            aria-label={
              duplicateGroups.length > 0
                ? `Duplicate Check (${duplicateGroups.length})`
                : 'Duplicate Check'
            }
            title={
              duplicateGroups.length > 0
                ? `Review ${duplicateGroups.length} possible duplicate group${
                    duplicateGroups.length === 1 ? '' : 's'
                  } (same date, amount, and account)`
                : 'Check for duplicate transactions (same date, amount, and account)'
            }
            className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              duplicateGroups.length > 0
                ? 'text-amber-700 dark:text-amber-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs'
            }`}
          >
            <CopyCheck
              className={`w-3.5 h-3.5 shrink-0 ${
                duplicateGroups.length > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span className="sm:hidden">
              Dupes{duplicateGroups.length > 0 ? ` (${duplicateGroups.length})` : ''}
            </span>
            <span className="hidden sm:inline">
              Duplicates{duplicateGroups.length > 0 ? ` (${duplicateGroups.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTransferModalOpen(true)}
            aria-label={
              transferPairs.length > 0
                ? `Transfer Check (${transferPairs.length})`
                : 'Transfer Check'
            }
            title={
              transferPairs.length > 0
                ? `Review ${transferPairs.length} possible transfer pair${
                    transferPairs.length === 1 ? '' : 's'
                  } (same date, amount, opposite sign, different accounts)`
                : 'Detect inter-account transfers to categorize as excluded'
            }
            className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              transferPairs.length > 0
                ? 'text-sky-700 dark:text-sky-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs'
            }`}
          >
            <ArrowLeftRight
              className={`w-3.5 h-3.5 shrink-0 ${
                transferPairs.length > 0
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span>
              Transfers{transferPairs.length > 0 ? ` (${transferPairs.length})` : ''}
            </span>
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={transactions.length === 0}
              onClick={() =>
                setExportMenuOpen((prev) => {
                  if (!prev) setExportScope('filtered');
                  return !prev;
                })
              }
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
            {exportMenuOpen && (
              <div
                role="menu"
                aria-label="Export transactions"
                className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-60 bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30"
              >
                <div className="px-2.5 pt-1 pb-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div
                    role="radiogroup"
                    aria-label="Transactions to export"
                    className="grid grid-cols-2 gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200/70 dark:border-slate-800"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={exportScope === 'filtered'}
                      onClick={() => setExportScope('filtered')}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        exportScope === 'filtered'
                          ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      Filtered ({filteredTransactions.length.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={exportScope === 'all'}
                      onClick={() => setExportScope('all')}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        exportScope === 'all'
                          ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      All ({transactions.length.toLocaleString()})
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
                    {exportTargetTransactions.length === 0
                      ? 'No filtered transactions — switch to All to export.'
                      : `Exporting ${exportTargetTransactions.length.toLocaleString()} ${
                          exportScope === 'all' ? 'total' : 'filtered'
                        } transaction${exportTargetTransactions.length === 1 ? '' : 's'}`}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  disabled={exportTargetTransactions.length === 0}
                  onClick={() => handleExportFormat('csv')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Export CSV (.csv)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={exportTargetTransactions.length === 0}
                  onClick={() => handleExportFormat('xlsx')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Export Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={exportTargetTransactions.length === 0}
                  onClick={() => handleExportFormat('ofx')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Export OFX (.ofx)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={exportTargetTransactions.length === 0}
                  onClick={() => handleExportFormat('qfx')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Export QFX (.qfx)</span>
                </button>
                {onOpenExportSettings && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportMenuOpen(false);
                        onOpenExportSettings();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                      <span>Export settings…</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenImport}
            aria-label="Import CSV / XLSX / OFX / QFX / XHB"
            title="Import CSV / XLSX / OFX / QFX / XHB"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <FileInput className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Import</span>
          </button>

          <button
            type="button"
            onClick={onAddTransaction}
            aria-label="Add Entry"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer sm:ml-0.5"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add Entry</span>
          </button>
        </div>
      </div>

      {/* Collapsible Filters matching Reports Filter style */}
      <div className="bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Collapsible Header Bar */}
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
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-md">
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

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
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

            <div className="flex items-baseline gap-1.5 font-mono tabular-nums text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {hasActiveFilters || isDateNarrowed
                  ? `${filteredTransactions.length.toLocaleString()} of ${transactions.length.toLocaleString()}`
                  : `${transactions.length.toLocaleString()} transaction${transactions.length === 1 ? '' : 's'}`}
              </span>
              {uncategorizedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFlowFilter('uncategorized');
                    setIsFilterExpanded(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer whitespace-nowrap"
                  title="Filter to uncategorized transactions"
                >
                  <TodoBadge label="Todo" compactOnMobile />
                  <span>({uncategorizedCount.toLocaleString()} uncategorized)</span>
                </button>
              ) : (
                <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  (0 uncategorized)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Expandable Filter Content */}
        {isFilterExpanded && (
          <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 bg-white dark:bg-[#161D22]">
            {/* Year-Month Date Range Row */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                {(
                  [
                    ['last-12', 'Last 12 months', 'Last 12m'],
                    ['ytd', 'Year to date', 'YTD'],
                    ['last-calendar-year', 'Last calendar year', 'Last year'],
                    ['all', 'All dates', 'All'],
                  ] as const
                ).map(([presetId, label, shortLabel]) => {
                  const isActive = activeDatePreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => {
                        if (presetId === 'all') {
                          setStartYm('');
                          setEndYm('');
                        } else {
                          const p =
                            presetId === 'last-12'
                              ? last12Range
                              : presetId === 'ytd'
                              ? ytdRange
                              : lastYearRange;
                          setStartYm(p.startYm);
                          setEndYm(getPeriodEndYm(p));
                        }
                      }}
                      aria-pressed={isActive}
                      className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="sm:hidden">{shortLabel}</span>
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Start Year-Month */}
                <div className="inline-flex items-center bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <span className="pl-2 pr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
                    From
                  </span>
                  <select
                    aria-label="Start month"
                    value={startParsed ? String(startParsed.monthIdx) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setStartYm('');
                      } else {
                        const y = startParsed?.year ?? selectableYears[0] ?? new Date().getFullYear();
                        const next = toYearMonth(y, Number(val));
                        setStartYm(next);
                        if (isValidYearMonth(endYm) && next > endYm) setEndYm(next);
                      }
                    }}
                    className="min-h-[32px] bg-transparent pl-0.5 pr-1 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-[#1B2329]">Any</option>
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={String(idx)} className="bg-white dark:bg-[#1B2329]">
                        {m}
                      </option>
                    ))}
                  </select>
                  <span className="w-px h-4 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <select
                    aria-label="Start year"
                    value={startParsed ? String(startParsed.year) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setStartYm('');
                      } else {
                        const m = startParsed?.monthIdx ?? 0;
                        const next = toYearMonth(Number(val), m);
                        setStartYm(next);
                        if (isValidYearMonth(endYm) && next > endYm) setEndYm(next);
                      }
                    }}
                    className="min-h-[32px] bg-transparent pl-1.5 pr-2 py-1 text-xs font-medium font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-[#1B2329]">Any</option>
                    {selectableYears.map((y) => (
                      <option key={y} value={String(y)} className="bg-white dark:bg-[#1B2329]">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-slate-400 text-xs" aria-hidden="true">→</span>

                {/* End Year-Month */}
                <div className="inline-flex items-center bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <span className="pl-2 pr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
                    To
                  </span>
                  <select
                    aria-label="End month"
                    value={endParsed ? String(endParsed.monthIdx) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setEndYm('');
                      } else {
                        const y = endParsed?.year ?? selectableYears[0] ?? new Date().getFullYear();
                        const next = toYearMonth(y, Number(val));
                        setEndYm(next);
                        if (isValidYearMonth(startYm) && next < startYm) setStartYm(next);
                      }
                    }}
                    className="min-h-[32px] bg-transparent pl-0.5 pr-1 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-[#1B2329]">Any</option>
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={String(idx)} className="bg-white dark:bg-[#1B2329]">
                        {m}
                      </option>
                    ))}
                  </select>
                  <span className="w-px h-4 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <select
                    aria-label="End year"
                    value={endParsed ? String(endParsed.year) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setEndYm('');
                      } else {
                        const m = endParsed?.monthIdx ?? 11;
                        const next = toYearMonth(Number(val), m);
                        setEndYm(next);
                        if (isValidYearMonth(startYm) && next < startYm) setStartYm(next);
                      }
                    }}
                    className="min-h-[32px] bg-transparent pl-1.5 pr-2 py-1 text-xs font-medium font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-[#1B2329]">Any</option>
                    {selectableYears.map((y) => (
                      <option key={y} value={String(y)} className="bg-white dark:bg-[#1B2329]">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <div className="md:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description, account, tag, or notes…"
                  className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="md:col-span-7 flex flex-wrap items-center gap-1.5">
                <select
                  aria-label="Filter by account"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[180px]"
                >
                  <option value="all">All accounts</option>
                  {availableAccounts.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>

                <CategorySelect
                  categories={categories}
                  value={categoryFilter}
                  onChange={(val) => setCategoryFilter(val === null ? '' : val)}
                  includeAllOption
                  allLabel="All categories"
                  className="min-h-[36px] text-xs py-1.5 bg-slate-50 dark:bg-[#1B2329] max-w-[200px]"
                  ariaLabel="Filter by category"
                />

                <select
                  aria-label="Filter by tag"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[160px]"
                >
                  <option value="__ALL__">All tags</option>
                  <option value="__TAGGED__">Any tag</option>
                  <option value="__UNTAGGED__">Untagged</option>
                  {sortedTags.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Type Dropdown + Amount Range + Mobile Sort */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by transaction type"
                  value={flowFilter}
                  onChange={(e) =>
                    setFlowFilter(
                      e.target.value as 'all' | FlowType | 'uncategorized' | 'duplicates'
                    )
                  }
                  className="min-h-[36px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="all">All types</option>
                  <option value="expense">Expenses</option>
                  <option value="income">Income</option>
                  <option value="uncategorized">Uncategorized</option>
                  <option value="duplicates">Duplicates</option>
                  <option value="excluded">Excluded</option>
                </select>

                <div className="flex items-center gap-1.5">
                  <div className="relative inline-flex items-center">
                    <span className="absolute left-2.5 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                      {currencySymbol}
                    </span>
                    <NumericInput
                      min={0}
                      step="any"
                      allowEmpty
                      ariaLabel="Minimum transaction amount"
                      placeholder="Min amt"
                      value={minAmount.trim() === '' ? null : Number(minAmount)}
                      onChange={(val) => setMinAmount(String(val))}
                      onEmpty={() => setMinAmount('')}
                      className="w-24 sm:w-28"
                      inputClassName="min-h-[36px] pl-6 pr-2 py-1.5 bg-slate-50 dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 rounded-xl text-xs placeholder-slate-400"
                    />
                  </div>
                  <span className="text-xs text-slate-400 select-none" aria-hidden="true">
                    –
                  </span>
                  <div className="relative inline-flex items-center">
                    <span className="absolute left-2.5 z-10 text-[11px] font-mono text-slate-400 pointer-events-none">
                      {currencySymbol}
                    </span>
                    <NumericInput
                      min={0}
                      step="any"
                      allowEmpty
                      ariaLabel="Maximum transaction amount"
                      placeholder="Max amt"
                      value={maxAmount.trim() === '' ? null : Number(maxAmount)}
                      onChange={(val) => setMaxAmount(String(val))}
                      onEmpty={() => setMaxAmount('')}
                      className="w-24 sm:w-28"
                      inputClassName="min-h-[36px] pl-6 pr-2 py-1.5 bg-slate-50 dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 rounded-xl text-xs placeholder-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Mobile sort selector */}
              <div className="flex lg:hidden items-center gap-1.5 text-xs">
                <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Sort transactions"
                  value={`${sortField}:${sortAsc ? 'asc' : 'desc'}`}
                  onChange={(e) => {
                    const [f, dir] = e.target.value.split(':') as [SortField, 'asc' | 'desc'];
                    setSortField(f);
                    setSortAsc(dir === 'asc');
                  }}
                  className="bg-transparent text-slate-700 dark:text-slate-300 font-medium py-1"
                >
                  <option value="date:desc">Newest first</option>
                  <option value="date:asc">Oldest first</option>
                  <option value="amount:asc">Amount (lowest)</option>
                  <option value="amount:desc">Amount (highest)</option>
                  <option value="description:asc">Description (A–Z)</option>
                  <option value="account:asc">Account (A–Z)</option>
                  <option value="account:desc">Account (Z–A)</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filtered Transactions Totals */}
      {transactions.length > 0 && filteredTransactions.length > 0 && (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Filtered ({filteredTransactions.length.toLocaleString()})
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Credits
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(filteredTotals.credits, currency, {
                  showPlus: filteredTotals.credits > 0,
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Debits
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                {formatCurrency(filteredTotals.debits, currency)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Net
              </span>
              <span
                className={`font-bold ${
                  filteredTotals.net >= 0
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(filteredTotals.net, currency, {
                  showPlus: filteredTotals.net > 0,
                })}
              </span>
            </span>
          </div>
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                {selectedIds.size.toLocaleString()} selected
              </span>
              {selectedIds.size < filteredTransactions.length && (
                <button
                  type="button"
                  onClick={selectAllMatching}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Select all {filteredTransactions.length.toLocaleString()} matching
                </button>
              )}
              <span className="hidden sm:inline text-blue-300 dark:text-blue-700">|</span>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                    Credits
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedTotals.credits, currency, {
                      showPlus: selectedTotals.credits > 0,
                    })}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                    Debits
                  </span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    {formatCurrency(selectedTotals.debits, currency)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="font-sans text-[11px] text-blue-900/70 dark:text-blue-200/70">
                    Net
                  </span>
                  <span
                    className={`font-bold ${
                      selectedTotals.net >= 0
                        ? 'text-blue-950 dark:text-blue-100'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrency(selectedTotals.net, currency, {
                      showPlus: selectedTotals.net > 0,
                    })}
                  </span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onBulkDelete(Array.from(selectedIds));
                  setSelectedIds(new Set());
                }}
                className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="min-h-[32px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline px-2"
              >
                Clear selection
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-2.5 border-t border-blue-200/70 dark:border-blue-800/70">
            {/* Bulk Category */}
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
                Category
              </span>
              <div className="flex items-center gap-1.5">
                <CategorySelect
                  categories={categories}
                  value={bulkCategoryId}
                  onChange={setBulkCategoryId}
                  className="text-xs py-1.5 min-h-[36px] flex-1 min-w-0"
                  ariaLabel="Bulk assign category"
                />
                <button
                  type="button"
                  onClick={() => onBulkCategorize(Array.from(selectedIds), bulkCategoryId)}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </div>
            </div>

            {/* Bulk Income / Expense */}
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
                Income or Expense
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Bulk assign income or expense"
                  value={bulkFlowDirection}
                  onChange={(e) =>
                    setBulkFlowDirection(e.target.value as 'expense' | 'income')
                  }
                  className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="expense">Expense (-)</option>
                  <option value="income">Income (+)</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onBulkSetFlow(Array.from(selectedIds), bulkFlowDirection)
                  }
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </div>
            </div>

            {/* Bulk Account */}
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
                Account
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Bulk assign account"
                  value={bulkAccountOption}
                  onChange={(e) => setBulkAccountOption(e.target.value)}
                  className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="">Select account…</option>
                  {(accounts.length > 0 ? accounts : availableAccounts).map((acct) => (
                    <option key={acct} value={acct}>
                      {acct}
                    </option>
                  ))}
                  <option value="__new__">+ Add account…</option>
                </select>
                <button
                  type="button"
                  disabled={
                    bulkAccountOption === '__new__'
                      ? bulkNewAccountName.trim().length === 0
                      : bulkAccountOption.trim().length === 0
                  }
                  onClick={() => {
                    const resolved =
                      bulkAccountOption === '__new__'
                        ? bulkNewAccountName.trim()
                        : bulkAccountOption.trim();
                    if (!resolved) return;
                    onBulkSetAccount(Array.from(selectedIds), resolved);
                  }}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </div>
              {bulkAccountOption === '__new__' && (
                <input
                  type="text"
                  value={bulkNewAccountName}
                  onChange={(e) => setBulkNewAccountName(e.target.value)}
                  placeholder="Enter new account name"
                  aria-label="New bulk account name"
                  className="w-full min-h-[34px] bg-white dark:bg-[#1B2329] border border-blue-400 dark:border-blue-600 rounded-xl px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              )}
            </div>

            {/* Bulk Note */}
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
                Note
              </span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onBulkSetNote(Array.from(selectedIds), bulkNote);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  placeholder="Note (blank clears)..."
                  aria-label="Bulk assign note"
                  className="flex-1 min-w-0 min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </form>
            </div>
          </div>

          {/* Bulk Tags */}
          {onBulkUpdateTags && (
            <div className="space-y-1 pt-2 border-t border-blue-200/60 dark:border-blue-800/60">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-900/70 dark:text-blue-200/70">
                  Tags
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-blue-100/70 dark:bg-blue-900/50 rounded-lg text-[11px]">
                  {(
                    [
                      ['add', 'Add'],
                      ['replace', 'Replace'],
                      ['remove', 'Remove'],
                    ] as const
                  ).map(([modeVal, modeLabel]) => (
                    <button
                      key={modeVal}
                      type="button"
                      onClick={() => setBulkTagMode(modeVal)}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        bulkTagMode === modeVal
                          ? 'bg-white dark:bg-[#1B2329] text-blue-700 dark:text-blue-300 shadow-2xs'
                          : 'text-blue-900/70 dark:text-blue-200/70 hover:text-blue-950 dark:hover:text-white'
                      }`}
                    >
                      {modeLabel}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0">
                  <TagPicker
                    tags={tags}
                    selectedTagIds={bulkTagIds}
                    onChange={setBulkTagIds}
                    onCreateTag={bulkTagMode === 'remove' ? undefined : onCreateTag}
                    compact
                    placeholder={
                      bulkTagMode === 'replace'
                        ? 'Select tags (empty clears all)…'
                        : bulkTagMode === 'remove'
                        ? 'Select tags to remove…'
                        : 'Select or create tags to add…'
                    }
                    ariaLabel="Bulk assign tags"
                  />
                </div>
                <button
                  type="button"
                  disabled={bulkTagMode !== 'replace' && bulkTagIds.length === 0}
                  onClick={() => {
                    onBulkUpdateTags(Array.from(selectedIds), bulkTagIds, bulkTagMode);
                    setBulkTagIds([]);
                  }}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {transactions.length === 0 ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
            No transactions yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Import CSV, Excel (.xlsx), bank OFX / QFX, or HomeBank (.xhb) files to organize your cashflow and populate your reports.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenImport}
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FileInput className="w-4 h-4" />
              Import Statement
            </button>
            <button
              type="button"
              onClick={onAddTransaction}
              className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Add Manually
            </button>
          </div>
        </div>
      ) : filteredTransactions.length === 0 ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No transactions match your current filters
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <TransactionsTable
            transactions={displayedSlice}
            categories={categories}
            tagMap={tagMap}
            categoryMap={categoryMap}
            categoryDisplayNameMap={categoryDisplayNameMap}
            accountTypes={accountTypes}
            currency={currency}
            sortField={sortField}
            sortAsc={sortAsc}
            onSortColumn={handleSortColumn}
            selectedIds={selectedIds}
            allPageSelected={allPageSelected}
            onToggleSelect={toggleSelect}
            onToggleSelectPage={toggleSelectPage}
            editingCategoryTxId={editingCategoryTxId}
            onStartEditCategory={setEditingCategoryTxId}
            onCancelEditCategory={() => setEditingCategoryTxId(null)}
            onQuickCategorize={onQuickCategorize}
            onEditTransaction={onEditTransaction}
            preparedRules={preparedRules}
            onOpenRuleModal={onOpenRuleModal}
            onApplyRuleForTransaction={onApplyRuleForTransaction}
          />

          {/* Mobile Transaction List */}
          <div className="lg:hidden bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* List Header: Select Page + Sort */}
            <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleSelectPage}
                aria-label="Select all transactions on this page"
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                {allPageSelected ? (
                  <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>{allPageSelected ? 'Deselect page' : 'Select page'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <ArrowDownUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <label
                  htmlFor="transactions-sort"
                  className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Sort:
                </label>
                <select
                  id="transactions-sort"
                  aria-label="Sort transactions"
                  value={`${sortField}:${sortAsc ? 'asc' : 'desc'}`}
                  onChange={(e) => {
                    const [f, dir] = e.target.value.split(':') as [SortField, 'asc' | 'desc'];
                    setSortField(f);
                    setSortAsc(dir === 'asc');
                  }}
                  className="text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="date:desc">Newest first</option>
                  <option value="date:asc">Oldest first</option>
                  <option value="amount:desc">Amount (highest)</option>
                  <option value="amount:asc">Amount (lowest)</option>
                  <option value="description:asc">Description (A–Z)</option>
                  <option value="description:desc">Description (Z–A)</option>
                  <option value="account:asc">Account (A–Z)</option>
                  <option value="account:desc">Account (Z–A)</option>
                  <option value="category:asc">Category (A–Z)</option>
                  <option value="category:desc">Category (Z–A)</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {displayedSlice.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const isExcluded = cat?.type === 'excluded';
                const catLabel = tx.categoryId
                  ? categoryDisplayNameMap.get(tx.categoryId) ?? 'Uncategorized'
                  : 'Uncategorized';
                const matchingRules =
                  preparedRules.length > 0
                    ? findAllMatchingRulesForTransaction(
                        tx.description,
                        tx.amount,
                        preparedRules
                      )
                    : [];
                const ruleMatchStatus = getTransactionRuleMatchStatus(tx, matchingRules);
                const primaryRule = matchingRules[0] ?? null;
                const applicableRuleCategoryLabel = primaryRule
                  ? categoryDisplayNameMap.get(primaryRule.categoryId) ?? 'Unknown Category'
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
                    onCancelEditCategory={() => setEditingCategoryTxId(null)}
                    onQuickCategorize={onQuickCategorize}
                    onEditTransaction={onEditTransaction}
                    matchingRules={matchingRules}
                    ruleMatchStatus={ruleMatchStatus}
                    applicableRuleCategoryLabel={applicableRuleCategoryLabel}
                    onOpenRuleModal={onOpenRuleModal}
                    onApplyRuleForTransaction={onApplyRuleForTransaction}
                    selectable
                    isSelected={selectedIds.has(tx.id)}
                    onToggleSelect={toggleSelect}
                    accountTypes={accountTypes}
                  />
                );
              })}
            </div>
          </div>

          {/* Pagination Footer */}
          <PaginationControls
            page={safePage}
            totalPages={totalPages}
            pageSize={effectivePageSize}
            totalItems={filteredTransactions.length}
            onPageChange={setPage}
          />
        </>
      )}

      <DuplicateCheckModal
        open={duplicateModalOpen}
        onClose={() => setDuplicateModalOpen(false)}
        groups={duplicateGroups}
        categories={categories}
        categoryDisplayNameMap={categoryDisplayNameMap}
        accountTypes={accountTypes}
        currency={currency}
        onMarkNotDuplicates={(pairKeys) => onMarkNotDuplicates?.(pairKeys)}
        onDeleteTransaction={(txId) => onDeleteTransaction?.(txId)}
        onUpdateTransactionNote={(txId, notes) => onUpdateTransactionNote?.(txId, notes)}
        onQuickCategorize={onQuickCategorize}
        onEditTransaction={onEditTransaction}
      />

      <TransferCheckModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        pairs={transferPairs}
        categories={categories}
        categoryDisplayNameMap={categoryDisplayNameMap}
        accountTypes={accountTypes}
        currency={currency}
        onCategorizeTransactions={(txIds, categoryId) => onBulkCategorize(txIds, categoryId)}
      />
    </div>
  );
}
