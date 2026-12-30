import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Ban,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Combine,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CategorizationRule,
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Transaction,
} from '../types/finance';
import { expandCategoryIdsWithDescendants } from '../utils/categories';
import {
  analyzeRulesOnTransactions,
  compileRule,
  consolidateRuleGroups,
  doesPreparedRuleMatch,
  getRuleKeywords,
  identifyConsolidatableRules,
  identifyRuleConflicts,
  matchTransactionAgainstPreparedRules,
  PreparedRule,
  prepareRules,
} from '../utils/categorizer';
import { buildCategoryDisplayNameMap, formatCurrency, generateId } from '../utils/defaults';
import { CategorySelect } from './CategorySelect';
import { TodoBadge } from './TodoMarker';

interface KeywordListInputProps {
  keywords: string[];
  onChange: (next: string[]) => void;
  matchCount: number;
  matchType: RuleMatchType;
  autoFocusFirst?: boolean;
  keywordMatchCounts?: number[];
  hideHeaderMatchCount?: boolean;
}

function KeywordListInput({
  keywords,
  onChange,
  matchCount,
  matchType,
  autoFocusFirst = false,
  keywordMatchCounts,
  hideHeaderMatchCount = false,
}: KeywordListInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const focusPendingIndex = useRef<number | null>(null);

  const hasAnyKeyword = keywords.some((k) => k.trim().length > 0);

  useEffect(() => {
    if (focusPendingIndex.current !== null) {
      const target = inputRefs.current[focusPendingIndex.current];
      focusPendingIndex.current = null;
      target?.focus();
    }
  }, [keywords.length]);

  const handleUpdateAt = (index: number, value: string) => {
    const next = [...keywords];
    next[index] = value;
    onChange(next);
  };

  const handleRemoveAt = (index: number) => {
    if (keywords.length <= 1) {
      onChange(['']);
      return;
    }
    onChange(keywords.filter((_, i) => i !== index));
  };

  const handleAddKeyword = () => {
    focusPendingIndex.current = keywords.length;
    onChange([...keywords, '']);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
          Keywords{' '}
          <span className="font-normal text-slate-400 dark:text-slate-500">
            (OR — matches any)
          </span>
        </label>
        {!hideHeaderMatchCount && hasAnyKeyword && (
          <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
            {matchCount.toLocaleString()} match{matchCount === 1 ? '' : 'es'}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {keywords.map((kw, index) => {
          const kwCount = keywordMatchCounts?.[index];
          const showKwCount = typeof kwCount === 'number' && kw.trim().length > 0;
          return (
            <div key={index} className="flex items-center gap-1.5">
              {keywords.length > 1 && index > 0 && (
                <span className="w-6 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0 select-none">
                  OR
                </span>
              )}
              <input
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                required={index === 0 && !hasAnyKeyword}
                autoFocus={autoFocusFirst && index === 0}
                value={kw}
                onChange={(e) => handleUpdateAt(index, e.target.value)}
                placeholder={
                  matchType === 'regex'
                    ? 'e.g., Direct Deposit.*Tax Refund'
                    : index === 0
                    ? 'e.g., COSTCO'
                    : 'e.g., LOBLAWS'
                }
                aria-label={`Keyword ${index + 1}`}
                className="flex-1 min-w-0 min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {showKwCount && (
                <span
                  title={`${kwCount.toLocaleString()} transaction${
                    kwCount === 1 ? '' : 's'
                  } match "${kw.trim()}"`}
                  className="text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap px-1"
                >
                  {kwCount.toLocaleString()} {kwCount === 1 ? 'match' : 'matches'}
                </span>
              )}
              {keywords.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveAt(index)}
                  aria-label={`Remove keyword ${index + 1}`}
                  title="Remove keyword"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleAddKeyword}
        className="mt-1.5 px-2 py-1 -ml-1 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Add keyword
      </button>
    </div>
  );
}

export interface RulesViewProps {
  rules: CategorizationRule[];
  categories: Category[];
  transactions: Transaction[];
  currency?: string;
  onAddRule: (rule: CategorizationRule) => void;
  onUpdateRule: (rule: CategorizationRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (ruleId: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMoveRuleBefore?: (ruleId: string, targetRuleId: string) => void;
  onApplyRules: (overwriteExisting: boolean) => number;
  onOpenAutoCategorize?: () => void;
  applicableRuleCount?: number;
  uncategorizedRuleMatchCount?: number;
  onConsolidateRules?: (
    nextRules: CategorizationRule[],
    summary?: { mergedFrom: number; mergedInto: number }
  ) => void;
  onRestoreDefaults?: () => void;
  embedded?: boolean;
  prefillCategoryId?: string | null;
  filterCategoryId?: string | null;
  onClearCategoryFilter?: () => void;
  showReviewTodo?: boolean;
  onMarkReviewed?: () => void;
}

const MATCHES_PAGE_SIZE = 75;

export function RulesView({
  rules,
  categories,
  transactions,
  currency = 'CAD',
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  onMoveRule,
  onMoveRuleBefore,
  onApplyRules,
  onOpenAutoCategorize,
  applicableRuleCount,
  uncategorizedRuleMatchCount,
  onConsolidateRules,
  onRestoreDefaults,
  embedded = false,
  prefillCategoryId = null,
  filterCategoryId = null,
  onClearCategoryFilter,
  showReviewTodo = false,
  onMarkReviewed,
}: RulesViewProps) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showRulesInfo, setShowRulesInfo] = useState(false);
  const [keywords, setKeywords] = useState<string[]>(['']);
  const [matchType, setMatchType] = useState<RuleMatchType>('contains');
  const [appliesTo, setAppliesTo] = useState<RuleAppliesTo>('all');
  const [categoryId, setCategoryId] = useState<string | null>(
    prefillCategoryId ?? categories.find((c) => c.type === 'expense')?.id ?? null
  );
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchModeFilter, setMatchModeFilter] = useState<'all' | RuleMatchType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(filterCategoryId ?? '__ALL__');
  const [applyFeedback, setApplyFeedback] = useState<string | null>(null);

  const [editingRule, setEditingRule] = useState<CategorizationRule | null>(null);
  const [editKeywords, setEditKeywords] = useState<string[]>(['']);
  const [editMatchType, setEditMatchType] = useState<RuleMatchType>('contains');
  const [editAppliesTo, setEditAppliesTo] = useState<RuleAppliesTo>('all');
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [editEnabled, setEditEnabled] = useState(true);
  const [isEditMatchesOpen, setIsEditMatchesOpen] = useState(false);
  const [matchesSearchQuery, setMatchesSearchQuery] = useState('');
  const [matchesStatusFilter, setMatchesStatusFilter] = useState<
    'all' | 'target' | 'uncategorized' | 'different'
  >('all');
  const [matchesPage, setMatchesPage] = useState(1);

  const [isConsolidateModalOpen, setIsConsolidateModalOpen] = useState(false);
  const [selectedConsolidationKeys, setSelectedConsolidationKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedCandidateKeys, setExpandedCandidateKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedRuleKeywordIds, setExpandedRuleKeywordIds] = useState<Set<string>>(
    () => new Set()
  );

  const [isConflictsModalOpen, setIsConflictsModalOpen] = useState(false);
  const [conflictScope, setConflictScope] = useState<'conflicts' | 'all'>('conflicts');
  const [conflictViewMode, setConflictViewMode] = useState<'groups' | 'transactions'>('groups');
  const [conflictSearchQuery, setConflictSearchQuery] = useState('');
  const [expandedConflictGroupKeys, setExpandedConflictGroupKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [conflictsPage, setConflictsPage] = useState(1);
  const [conflictFeedback, setConflictFeedback] = useState<string | null>(null);

  const toggleRuleKeywordsExpanded = (ruleId: string) => {
    setExpandedRuleKeywordIds((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) {
        next.delete(ruleId);
      } else {
        next.add(ruleId);
      }
      return next;
    });
  };

  useEffect(() => {
    if (prefillCategoryId && categories.some((c) => c.id === prefillCategoryId)) {
      setCategoryId(prefillCategoryId);
    }
  }, [prefillCategoryId, categories]);

  useEffect(() => {
    setCategoryFilter(filterCategoryId ?? '__ALL__');
  }, [filterCategoryId]);

  useEffect(() => {
    if (!categoryId || !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories.find((c) => c.type === 'expense')?.id ?? categories[0]?.id ?? null);
    }
  }, [categories, categoryId]);

  const closeAddModal = () => {
    setKeywords(['']);
    setIsAddModalOpen(false);
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setKeywords(['']);
        setIsAddModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen]);

  useEffect(() => {
    if (!editingRule) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditMatchesOpen) {
          setIsEditMatchesOpen(false);
        } else {
          setEditingRule(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingRule, isEditMatchesOpen]);

  useEffect(() => {
    if (!isConsolidateModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsConsolidateModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConsolidateModalOpen]);

  useEffect(() => {
    if (!isConflictsModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingRule || isEditMatchesOpen) return;
        setIsConflictsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConflictsModalOpen, editingRule, isEditMatchesOpen]);

  const sortedRules = useMemo(
    () => [...rules].sort((a, b) => a.priority - b.priority),
    [rules]
  );

  const consolidationCandidates = useMemo(
    () => identifyConsolidatableRules(sortedRules),
    [sortedRules]
  );

  const conflictAnalysis = useMemo(
    () => identifyRuleConflicts(transactions, sortedRules, categories),
    [transactions, sortedRules, categories]
  );

  const priorityIndexById = useMemo(
    () => new Map(sortedRules.map((r, i) => [r.id, i])),
    [sortedRules]
  );

  const categoryDisplayNameMap = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories]
  );

  const activeCategoryFilter = categoryFilter !== '__ALL__' ? categoryFilter : null;

  const filterCategoryScope = useMemo(
    () =>
      activeCategoryFilter
        ? expandCategoryIdsWithDescendants([activeCategoryFilter], categories)
        : null,
    [activeCategoryFilter, categories]
  );

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedRules.filter((rule) => {
      if (matchModeFilter !== 'all' && rule.matchType !== matchModeFilter) {
        return false;
      }
      if (filterCategoryScope && !filterCategoryScope.has(rule.categoryId)) {
        return false;
      }
      if (!q) return true;
      const catName = (categoryDisplayNameMap.get(rule.categoryId) ?? 'Uncategorized').toLowerCase();
      return (
        getRuleKeywords(rule).some((kw) => kw.toLowerCase().includes(q)) ||
        catName.includes(q)
      );
    });
  }, [sortedRules, searchQuery, matchModeFilter, filterCategoryScope, categoryDisplayNameMap]);

  // Pre-normalize transactions once for fast rule match counting
  const normalizedTxs = useMemo(
    () =>
      transactions.map((tx) => {
        const trimmed = tx.description.trim();
        return {
          trimmed,
          lower: trimmed.toLowerCase(),
          flow: (tx.amount >= 0 ? 'income' : 'expense') as 'income' | 'expense',
        };
      }),
    [transactions]
  );

  const countPreparedRuleMatches = useMemo(() => {
    return (prep: PreparedRule): number => {
      if (normalizedTxs.length === 0) return 0;
      if (prep.matchType === 'regex' && (!prep.regexes || prep.regexes.length === 0)) return 0;
      if (prep.matchType !== 'regex' && (!prep.terms || prep.terms.length === 0)) return 0;

      let count = 0;
      for (let i = 0; i < normalizedTxs.length; i += 1) {
        const tx = normalizedTxs[i];
        if (doesPreparedRuleMatch(prep, tx.trimmed, tx.lower, tx.flow)) {
          count += 1;
        }
      }
      return count;
    };
  }, [normalizedTxs]);

  const matchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (normalizedTxs.length === 0) return counts;

    for (const rule of sortedRules) {
      if (getRuleKeywords(rule).length === 0) {
        counts.set(rule.id, 0);
        continue;
      }
      counts.set(rule.id, countPreparedRuleMatches(compileRule(rule)));
    }
    return counts;
  }, [sortedRules, normalizedTxs.length, countPreparedRuleMatches]);

  const localRuleAnalysis = useMemo(() => {
    if (applicableRuleCount !== undefined && uncategorizedRuleMatchCount !== undefined) {
      return null;
    }
    return analyzeRulesOnTransactions(transactions, rules, categories);
  }, [applicableRuleCount, uncategorizedRuleMatchCount, transactions, rules, categories]);

  const effectiveApplicableCount =
    applicableRuleCount ?? localRuleAnalysis?.applicableCount ?? 0;
  const effectiveUncategorizedMatchCount =
    uncategorizedRuleMatchCount ?? localRuleAnalysis?.uncategorizedMatches.length ?? 0;
  const hasUncategorizedMatches = effectiveUncategorizedMatchCount > 0;

  const countDraftMatches = (
    draftKeywords: string[],
    ruleMatchType: RuleMatchType,
    ruleAppliesTo: RuleAppliesTo
  ): number => {
    const cleaned = draftKeywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) return 0;
    return countPreparedRuleMatches(
      compileRule({
        id: '',
        keyword: cleaned.join(', '),
        keywords: cleaned,
        matchType: ruleMatchType,
        appliesTo: ruleAppliesTo,
        categoryId: '',
        priority: 0,
        enabled: true,
      })
    );
  };

  const cleanedAddKeywords = useMemo(
    () => keywords.map((k) => k.trim()).filter(Boolean),
    [keywords]
  );

  const cleanedEditKeywords = useMemo(
    () => editKeywords.map((k) => k.trim()).filter(Boolean),
    [editKeywords]
  );

  const draftPreviewMatches = useMemo(() => {
    if (!categoryId || cleanedAddKeywords.length === 0) return 0;
    return countDraftMatches(cleanedAddKeywords, matchType, appliesTo);
  }, [cleanedAddKeywords, matchType, appliesTo, categoryId, countPreparedRuleMatches]);

  const editPreviewMatches = useMemo(() => {
    if (!editingRule || !editCategoryId || cleanedEditKeywords.length === 0) return 0;
    return countDraftMatches(cleanedEditKeywords, editMatchType, editAppliesTo);
  }, [
    editingRule,
    cleanedEditKeywords,
    editMatchType,
    editAppliesTo,
    editCategoryId,
    countPreparedRuleMatches,
  ]);

  const editBaselineMatches = useMemo(() => {
    if (!editingRule) return 0;
    return matchCounts.get(editingRule.id) ?? 0;
  }, [editingRule, matchCounts]);

  const editKeywordMatchCounts = useMemo(() => {
    if (!editingRule) return [];
    return editKeywords.map((kw) => {
      const trimmed = kw.trim();
      if (!trimmed) return 0;
      return countDraftMatches([trimmed], editMatchType, editAppliesTo);
    });
  }, [editingRule, editKeywords, editMatchType, editAppliesTo, countPreparedRuleMatches]);

  const editMatchedTransactions = useMemo(() => {
    if (!editingRule || !isEditMatchesOpen || cleanedEditKeywords.length === 0) return [];
    const prep = compileRule({
      id: editingRule.id,
      keyword: cleanedEditKeywords.join(', '),
      keywords: cleanedEditKeywords,
      matchType: editMatchType,
      appliesTo: editAppliesTo,
      categoryId: editCategoryId ?? editingRule.categoryId,
      priority: editingRule.priority,
      enabled: true,
    });
    const matched: Transaction[] = [];
    for (let i = 0; i < transactions.length; i += 1) {
      const norm = normalizedTxs[i];
      if (doesPreparedRuleMatch(prep, norm.trimmed, norm.lower, norm.flow)) {
        matched.push(transactions[i]);
      }
    }
    matched.sort(
      (a, b) => b.date.localeCompare(a.date) || Math.abs(b.amount) - Math.abs(a.amount)
    );
    return matched;
  }, [
    editingRule,
    isEditMatchesOpen,
    cleanedEditKeywords,
    editMatchType,
    editAppliesTo,
    editCategoryId,
    transactions,
    normalizedTxs,
  ]);

  const filteredEditMatches = useMemo(() => {
    const q = matchesSearchQuery.trim().toLowerCase();
    return editMatchedTransactions.filter((tx) => {
      if (matchesStatusFilter === 'target' && tx.categoryId !== editCategoryId) {
        return false;
      }
      if (matchesStatusFilter === 'uncategorized' && tx.categoryId !== null) {
        return false;
      }
      if (
        matchesStatusFilter === 'different' &&
        (tx.categoryId === null || tx.categoryId === editCategoryId)
      ) {
        return false;
      }
      if (!q) return true;
      const catName = tx.categoryId
        ? (categoryDisplayNameMap.get(tx.categoryId) ?? 'Uncategorized').toLowerCase()
        : 'uncategorized';
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.account.toLowerCase().includes(q) ||
        tx.date.includes(q) ||
        catName.includes(q)
      );
    });
  }, [
    editMatchedTransactions,
    matchesSearchQuery,
    matchesStatusFilter,
    editCategoryId,
    categoryDisplayNameMap,
  ]);

  const editMatchesNetTotal = useMemo(
    () => filteredEditMatches.reduce((sum, tx) => sum + tx.amount, 0),
    [filteredEditMatches]
  );

  const editMatchesTotalPages = Math.max(
    1,
    Math.ceil(filteredEditMatches.length / MATCHES_PAGE_SIZE)
  );
  const safeMatchesPage = Math.min(Math.max(1, matchesPage), editMatchesTotalPages);
  const displayedEditMatches = useMemo(() => {
    const start = (safeMatchesPage - 1) * MATCHES_PAGE_SIZE;
    return filteredEditMatches.slice(start, start + MATCHES_PAGE_SIZE);
  }, [filteredEditMatches, safeMatchesPage]);

  useEffect(() => {
    setMatchesPage(1);
  }, [matchesSearchQuery, matchesStatusFilter, isEditMatchesOpen]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanedAddKeywords.length === 0 || !categoryId) return;
    const maxPriority = sortedRules.reduce((max, r) => Math.max(max, r.priority), 0);
    onAddRule({
      id: generateId('rule'),
      keyword: cleanedAddKeywords.join(', '),
      keywords: cleanedAddKeywords,
      matchType,
      appliesTo,
      categoryId,
      priority: maxPriority + 1,
      enabled: true,
    });
    setKeywords(['']);
    setApplyFeedback(null);
    setIsAddModalOpen(false);
  };

  const handleRun = (overwrite: boolean) => {
    const count = onApplyRules(overwrite);
    setApplyFeedback(
      count > 0
        ? `Updated ${count} transaction(s) using your active automation rules.`
        : 'No additional transactions matched your active rules.'
    );
  };

  const startEditingRule = (rule: CategorizationRule) => {
    const parsed = getRuleKeywords(rule);
    setEditingRule(rule);
    setEditKeywords(parsed.length > 0 ? parsed : ['']);
    setEditMatchType(rule.matchType);
    setEditAppliesTo(rule.appliesTo);
    setEditCategoryId(rule.categoryId);
    setEditEnabled(rule.enabled);
    setIsEditMatchesOpen(false);
    setMatchesSearchQuery('');
    setMatchesStatusFilter('all');
    setMatchesPage(1);
  };

  const cancelEditingRule = () => {
    setIsEditMatchesOpen(false);
    setEditingRule(null);
  };

  const openEditMatchesModal = () => {
    setMatchesSearchQuery('');
    setMatchesStatusFilter('all');
    setMatchesPage(1);
    setIsEditMatchesOpen(true);
  };

  const saveEditingRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    if (cleanedEditKeywords.length === 0 || !editCategoryId) return;
    onUpdateRule({
      ...editingRule,
      keyword: cleanedEditKeywords.join(', '),
      keywords: cleanedEditKeywords,
      matchType: editMatchType,
      appliesTo: editAppliesTo,
      categoryId: editCategoryId,
      enabled: editEnabled,
    });
    setIsEditMatchesOpen(false);
    setEditingRule(null);
    setApplyFeedback(null);
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' || matchModeFilter !== 'all' || activeCategoryFilter !== null;

  const filterSummary = useMemo(() => {
    if (!hasActiveFilters) return 'All rules';
    const parts: string[] = [];
    if (searchQuery.trim()) parts.push(`"${searchQuery.trim()}"`);
    if (matchModeFilter !== 'all') {
      parts.push(
        matchModeFilter === 'contains'
          ? 'Contains'
          : matchModeFilter === 'startsWith'
          ? 'Starts with'
          : 'Regex'
      );
    }
    if (activeCategoryFilter) {
      parts.push(categoryDisplayNameMap.get(activeCategoryFilter) ?? 'Category');
    }
    return parts.join(' · ');
  }, [hasActiveFilters, searchQuery, matchModeFilter, activeCategoryFilter, categoryDisplayNameMap]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setMatchModeFilter('all');
    setCategoryFilter('__ALL__');
    if (filterCategoryId && onClearCategoryFilter) {
      onClearCategoryFilter();
    }
  };

  const priorityShiftImpacts = useMemo(() => {
    const impacts = new Map<string, number>();
    if (!isConsolidateModalOpen || transactions.length === 0 || consolidationCandidates.length === 0) {
      return impacts;
    }

    const baselinePrepared = prepareRules(sortedRules, categories);
    const baselineMatches = transactions.map((tx) =>
      matchTransactionAgainstPreparedRules(tx.description, tx.amount, baselinePrepared)
    );

    for (const candidate of consolidationCandidates) {
      if (!candidate.enabled) continue;
      const minP = candidate.sourceRules[0].priority;
      const maxP = candidate.sourceRules[candidate.sourceRules.length - 1].priority;

      const hasInterveningRule = sortedRules.some(
        (r) =>
          r.enabled &&
          r.priority > minP &&
          r.priority < maxP &&
          r.categoryId !== candidate.categoryId
      );
      if (!hasInterveningRule) continue;

      const movedUpRules = candidate.sourceRules.slice(1).map(compileRule);
      let affected = 0;

      for (let i = 0; i < transactions.length; i += 1) {
        const baseMatch = baselineMatches[i];
        if (
          !baseMatch ||
          baseMatch.categoryId === candidate.categoryId ||
          baseMatch.priority <= minP ||
          baseMatch.priority >= maxP
        ) {
          continue;
        }
        const tx = transactions[i];
        const descTrimmed = tx.description.trim();
        const descLower = descTrimmed.toLowerCase();
        const flow = tx.amount >= 0 ? 'income' : 'expense';
        for (const prep of movedUpRules) {
          if (prep.rule.priority > baseMatch.priority && doesPreparedRuleMatch(prep, descTrimmed, descLower, flow)) {
            affected += 1;
            break;
          }
        }
      }

      if (affected > 0) {
        impacts.set(candidate.groupKey, affected);
      }
    }

    return impacts;
  }, [isConsolidateModalOpen, transactions, consolidationCandidates, sortedRules, categories]);

  const openConsolidateModal = () => {
    setSelectedConsolidationKeys(new Set(consolidationCandidates.map((c) => c.groupKey)));
    setExpandedCandidateKeys(new Set());
    setIsConsolidateModalOpen(true);
  };

  const toggleConsolidationKey = (groupKey: string) => {
    setSelectedConsolidationKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  };

  const selectedConsolidationSummary = useMemo(() => {
    let mergedFrom = 0;
    let mergedInto = 0;
    for (const c of consolidationCandidates) {
      if (selectedConsolidationKeys.has(c.groupKey)) {
        mergedFrom += c.sourceRules.length;
        mergedInto += 1;
      }
    }
    const resultingRuleCount = sortedRules.length - mergedFrom + mergedInto;
    return { mergedFrom, mergedInto, resultingRuleCount };
  }, [consolidationCandidates, selectedConsolidationKeys, sortedRules.length]);

  const handleConfirmConsolidate = () => {
    const result = consolidateRuleGroups(
      sortedRules,
      consolidationCandidates,
      selectedConsolidationKeys
    );
    if (result.mergedInto === 0) {
      setIsConsolidateModalOpen(false);
      return;
    }

    if (onConsolidateRules) {
      onConsolidateRules(result.nextRules, {
        mergedFrom: result.mergedFrom,
        mergedInto: result.mergedInto,
      });
    } else {
      for (const candidate of consolidationCandidates) {
        if (!selectedConsolidationKeys.has(candidate.groupKey)) continue;
        const [, ...rest] = candidate.sourceRules;
        onUpdateRule(candidate.mergedRule);
        for (const r of rest) {
          onDeleteRule(r.id);
        }
      }
    }

    setIsConsolidateModalOpen(false);
    setApplyFeedback(
      `Consolidated ${result.mergedFrom} rules into ${result.mergedInto} multi-keyword rule${
        result.mergedInto === 1 ? '' : 's'
      }.`
    );
  };

  const openConflictsModal = () => {
    setConflictScope(
      conflictAnalysis.conflictTxCount === 0 && conflictAnalysis.multiMatches.length > 0
        ? 'all'
        : 'conflicts'
    );
    setConflictViewMode('groups');
    setConflictSearchQuery('');
    setExpandedConflictGroupKeys(new Set());
    setConflictsPage(1);
    setConflictFeedback(null);
    setIsConflictsModalOpen(true);
  };

  const toggleConflictGroupExpanded = (groupKey: string) => {
    setExpandedConflictGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  };

  const filteredConflictGroups = useMemo(() => {
    const q = conflictSearchQuery.trim().toLowerCase();
    return conflictAnalysis.groups.filter((group) => {
      if (conflictScope === 'conflicts' && !group.hasCategoryConflict) {
        return false;
      }
      if (!q) return true;
      const matchesRule = group.rules.some((r) => {
        const catName = (categoryDisplayNameMap.get(r.categoryId) ?? 'Uncategorized').toLowerCase();
        return (
          catName.includes(q) ||
          getRuleKeywords(r).some((kw) => kw.toLowerCase().includes(q))
        );
      });
      if (matchesRule) return true;
      return group.transactions.some((tx) => tx.description.toLowerCase().includes(q));
    });
  }, [conflictAnalysis.groups, conflictScope, conflictSearchQuery, categoryDisplayNameMap]);

  const filteredConflictMatches = useMemo(() => {
    const q = conflictSearchQuery.trim().toLowerCase();
    return conflictAnalysis.multiMatches.filter((m) => {
      if (conflictScope === 'conflicts' && !m.hasCategoryConflict) {
        return false;
      }
      if (!q) return true;
      if (
        m.transaction.description.toLowerCase().includes(q) ||
        m.transaction.account.toLowerCase().includes(q) ||
        m.transaction.date.includes(q)
      ) {
        return true;
      }
      return m.matchedRules.some((r) => {
        const catName = (categoryDisplayNameMap.get(r.categoryId) ?? 'Uncategorized').toLowerCase();
        return (
          catName.includes(q) ||
          getRuleKeywords(r).some((kw) => kw.toLowerCase().includes(q))
        );
      });
    });
  }, [conflictAnalysis.multiMatches, conflictScope, conflictSearchQuery, categoryDisplayNameMap]);

  const conflictsTotalPages = Math.max(
    1,
    Math.ceil(filteredConflictMatches.length / MATCHES_PAGE_SIZE)
  );
  const safeConflictsPage = Math.min(Math.max(1, conflictsPage), conflictsTotalPages);
  const displayedConflictMatches = useMemo(() => {
    const start = (safeConflictsPage - 1) * MATCHES_PAGE_SIZE;
    return filteredConflictMatches.slice(start, start + MATCHES_PAGE_SIZE);
  }, [filteredConflictMatches, safeConflictsPage]);

  useEffect(() => {
    setConflictsPage(1);
  }, [conflictScope, conflictViewMode, conflictSearchQuery, isConflictsModalOpen]);

  const handleMoveConflictRuleAbove = (rule: CategorizationRule, targetWinner: CategorizationRule) => {
    if (rule.id === targetWinner.id) return;
    if (onMoveRuleBefore) {
      onMoveRuleBefore(rule.id, targetWinner.id);
    } else {
      onMoveRule(rule.id, 'top');
    }
    const label = getRuleKeywords(rule).slice(0, 2).join(' OR ');
    setConflictFeedback(
      `Moved rule "${label}" directly above #${targetWinner.priority} so it takes priority.`
    );
  };

  const handleDisableConflictRule = (rule: CategorizationRule) => {
    onUpdateRule({ ...rule, enabled: false });
    const label = getRuleKeywords(rule).slice(0, 2).join(' OR ');
    setConflictFeedback(`Disabled rule "${label}".`);
  };

  const conflictToolbarCount =
    conflictAnalysis.conflictTxCount > 0
      ? conflictAnalysis.conflictTxCount
      : conflictAnalysis.multiMatches.length;

  return (
    <div className="space-y-3">
      {/* Header or Embedded Action Bar */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center gap-2 ${
          embedded ? 'sm:justify-end' : 'sm:justify-between'
        }`}
      >
        {!embedded && (
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
                Automation Rules
              </h1>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Match and categorize transactions automatically, top to bottom.{' '}
                <button
                  type="button"
                  onClick={() => setShowRulesInfo((prev) => !prev)}
                  aria-expanded={showRulesInfo}
                  className="inline-flex items-center gap-0.5 font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
                >
                  <span>How rules run</span>
                  {showRulesInfo ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </span>
            </div>
            {showRulesInfo && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 leading-relaxed max-w-2xl">
                Rules are evaluated in order from top to bottom. The first matching rule assigns its category—move specific merchants above broader keyword rules.
              </p>
            )}
          </div>
        )}

        <div
          role="group"
          aria-label="Automation rule actions"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0"
        >
          <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            Actions
          </span>
          <span
            aria-hidden="true"
            className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
          />

          {!embedded && onRestoreDefaults && (
            <button
              type="button"
              onClick={onRestoreDefaults}
              aria-label="Load Defaults"
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="sm:hidden">Defaults</span>
              <span className="hidden sm:inline">Load Defaults</span>
            </button>
          )}
          <button
            type="button"
            disabled={effectiveApplicableCount === 0}
            onClick={() => {
              if (onOpenAutoCategorize) {
                onOpenAutoCategorize();
              } else {
                handleRun(false);
              }
            }}
            aria-label={
              hasUncategorizedMatches
                ? `Apply Rules (${effectiveUncategorizedMatchCount})`
                : 'Apply Rules'
            }
            title={
              hasUncategorizedMatches
                ? `Apply rules (${effectiveUncategorizedMatchCount.toLocaleString()} uncategorized match${
                    effectiveUncategorizedMatchCount === 1 ? '' : 'es'
                  })`
                : effectiveApplicableCount > 0
                ? `Review ${effectiveApplicableCount.toLocaleString()} differing assignment${
                    effectiveApplicableCount === 1 ? '' : 's'
                  } (no uncategorized matches)`
                : 'No rules can be applied to current transactions'
            }
            className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
              effectiveApplicableCount === 0
                ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : hasUncategorizedMatches
                ? 'text-blue-700 dark:text-blue-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs cursor-pointer'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs cursor-pointer'
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 shrink-0 ${
                effectiveApplicableCount > 0 && !hasUncategorizedMatches
                  ? 'text-slate-500 dark:text-slate-400'
                  : ''
              }`}
            />
            <span className="sm:hidden">
              Apply{hasUncategorizedMatches ? ` (${effectiveUncategorizedMatchCount})` : ''}
            </span>
            <span className="hidden sm:inline">
              Apply Rules
              {hasUncategorizedMatches ? ` (${effectiveUncategorizedMatchCount})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={openConflictsModal}
            aria-label={
              conflictToolbarCount > 0
                ? `Rule conflicts (${conflictToolbarCount})`
                : 'Check rule conflicts'
            }
            title={
              conflictAnalysis.conflictTxCount > 0
                ? `${conflictAnalysis.conflictTxCount.toLocaleString()} transaction${
                    conflictAnalysis.conflictTxCount === 1 ? '' : 's'
                  } match multiple rules with conflicting categories`
                : conflictAnalysis.multiMatches.length > 0
                ? `${conflictAnalysis.multiMatches.length.toLocaleString()} transaction${
                    conflictAnalysis.multiMatches.length === 1 ? '' : 's'
                  } match multiple rules with the same category`
                : 'Check for transactions matching multiple rules'
            }
            className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              conflictAnalysis.conflictTxCount > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-50'
            }`}
          >
            <AlertTriangle
              className={`w-3.5 h-3.5 shrink-0 ${
                conflictAnalysis.conflictTxCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span>
              Conflicts{conflictToolbarCount > 0 ? ` (${conflictToolbarCount})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={openConsolidateModal}
            aria-label={`Consolidate rules (${consolidationCandidates.length})`}
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <Combine className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>
              Consolidate{consolidationCandidates.length > 0 ? ` (${consolidationCandidates.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            aria-label="Add Rule"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add Rule</span>
          </button>
        </div>
      </div>

      {showReviewTodo && onMarkReviewed && (
        <div className="bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <TodoBadge label="Todo" title="Review starter categorization rules" />
            <p className="text-xs text-slate-700 dark:text-slate-200">
              Review the starter merchant rules or add keywords for your recurring payees, then mark rules reviewed.
            </p>
          </div>
          <button
            type="button"
            onClick={onMarkReviewed}
            className="min-h-[30px] px-3 py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-amber-300/80 dark:border-amber-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Mark rules reviewed</span>
          </button>
        </div>
      )}

      {applyFeedback && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300">
          {applyFeedback}
        </div>
      )}

      {/* Collapsible Filters matching Transactions / Accounts style */}
      {sortedRules.length > 0 && (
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
                  ? `${filteredRules.length.toLocaleString()} of ${sortedRules.length.toLocaleString()}`
                  : `${sortedRules.length.toLocaleString()} rule${sortedRules.length === 1 ? '' : 's'}`}
              </span>
            </div>
          </div>

          {isFilterExpanded && (
            <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter rules by keyword or category…"
                  aria-label="Filter automation rules"
                  className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by match mode"
                  value={matchModeFilter}
                  onChange={(e) => setMatchModeFilter(e.target.value as 'all' | RuleMatchType)}
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                >
                  <option value="all">All modes</option>
                  <option value="contains">Contains</option>
                  <option value="startsWith">Starts with</option>
                  <option value="regex">Regex</option>
                </select>

                <CategorySelect
                  categories={categories}
                  value={categoryFilter}
                  onChange={(val) => {
                    const next = val ?? '__ALL__';
                    setCategoryFilter(next);
                    if (next === '__ALL__' && filterCategoryId && onClearCategoryFilter) {
                      onClearCategoryFilter();
                    }
                  }}
                  includeAllOption
                  allLabel="All categories"
                  includeUncategorized={false}
                  compact
                  className="min-h-[36px] py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] rounded-xl max-w-[200px] cursor-pointer"
                  ariaLabel="Filter rules by category"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Rules List */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredRules.length === 0 ? (
          sortedRules.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No automation rules created yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Create keyword or regex rules to automatically categorize transactions (for example, &quot;Groceries&quot;, &quot;Utilities&quot;, or &quot;Coffee&quot;). You can also create rules directly while editing transactions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Rule</span>
              </button>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              No automation rules match your current filter.
            </div>
          )
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredRules.map((rule) => {
              const priorityIndex = priorityIndexById.get(rule.id) ?? -1;
              const matchCount = matchCounts.get(rule.id) ?? 0;
              const ruleKeywords = getRuleKeywords(rule);
              const ruleKeywordsLabel = ruleKeywords.join(' OR ');
              const maxInlineKeywords = 3;
              const hasMoreKeywords = ruleKeywords.length > maxInlineKeywords;
              const isKeywordsExpanded = expandedRuleKeywordIds.has(rule.id);
              const visibleKeywords =
                hasMoreKeywords && !isKeywordsExpanded
                  ? ruleKeywords.slice(0, maxInlineKeywords)
                  : ruleKeywords;

              return (
                <div
                  key={rule.id}
                  className={`px-3.5 py-1.5 flex items-center justify-between gap-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
                    !rule.enabled ? 'opacity-55' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => onUpdateRule({ ...rule, enabled: e.target.checked })}
                      aria-label={`Enable rule ${ruleKeywordsLabel}`}
                      className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer shrink-0"
                    />
                    <div
                      onClick={() => startEditingRule(rule)}
                      className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-2.5 text-left group cursor-pointer"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0 max-w-full">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                          {rule.matchType === 'contains'
                            ? 'Contains'
                            : rule.matchType === 'startsWith'
                            ? 'Starts with'
                            : 'Regex'}
                        </span>
                        {visibleKeywords.map((kw, idx) => (
                          <React.Fragment key={`${rule.id}-kw-${idx}`}>
                            {idx > 0 && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0">
                                OR
                              </span>
                            )}
                            <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 max-w-full truncate">
                              {kw}
                            </span>
                          </React.Fragment>
                        ))}
                        {hasMoreKeywords && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleRuleKeywordsExpanded(rule.id);
                            }}
                            aria-expanded={isKeywordsExpanded}
                            className="ml-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer shrink-0"
                          >
                            {isKeywordsExpanded
                              ? 'Show fewer'
                              : `+${ruleKeywords.length - maxInlineKeywords} more`}
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 shrink-0">
                        {rule.appliesTo !== 'all' && (
                          <>
                            <span>
                              {rule.appliesTo === 'expense' ? 'Expenses only' : 'Income only'}
                            </span>
                            <span>·</span>
                          </>
                        )}
                        <span className="text-blue-600 dark:text-blue-400 font-medium">
                          → {categoryDisplayNameMap.get(rule.categoryId) ?? 'Uncategorized'}
                        </span>
                        <span className="font-mono tabular-nums">
                          ({matchCount.toLocaleString()} {matchCount === 1 ? 'match' : 'matches'})
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:flex sm:items-center sm:justify-end gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={priorityIndex <= 0}
                      onClick={() => onMoveRule(rule.id, 'top')}
                      title="Move rule to top"
                      aria-label="Move rule to top"
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-2"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={priorityIndex <= 0}
                      onClick={() => onMoveRule(rule.id, 'up')}
                      title="Move rule up"
                      aria-label="Move rule higher priority"
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-3"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditingRule(rule)}
                      title="Edit rule"
                      aria-label={`Edit rule ${ruleKeywordsLabel}`}
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer sm:order-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={priorityIndex === -1 || priorityIndex >= sortedRules.length - 1}
                      onClick={() => onMoveRule(rule.id, 'bottom')}
                      title="Move rule to bottom"
                      aria-label="Move rule to bottom"
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-5"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={priorityIndex === -1 || priorityIndex >= sortedRules.length - 1}
                      onClick={() => onMoveRule(rule.id, 'down')}
                      title="Move rule down"
                      aria-label="Move rule lower priority"
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer sm:order-4"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingRule?.id === rule.id) setEditingRule(null);
                        onDeleteRule(rule.id);
                      }}
                      title="Delete rule"
                      aria-label="Delete rule"
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer sm:order-6"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-rule-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="add-rule-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                Add Automation Rule
              </h2>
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
              onSubmit={handleCreate}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <KeywordListInput
                keywords={keywords}
                onChange={setKeywords}
                matchCount={draftPreviewMatches}
                matchType={matchType}
                autoFocusFirst
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Match Mode
                  </label>
                  <select
                    value={matchType}
                    onChange={(e) => setMatchType(e.target.value as RuleMatchType)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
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
                    value={appliesTo}
                    onChange={(e) => setAppliesTo(e.target.value as RuleAppliesTo)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="all">Any flow</option>
                    <option value="expense">Expenses only</option>
                    <option value="income">Income only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Assign Category
                </label>
                <CategorySelect
                  categories={categories}
                  value={categoryId}
                  onChange={setCategoryId}
                  includeUncategorized={false}
                  className="w-full min-h-[38px] px-2.5 py-1.5"
                  ariaLabel="Rule target category"
                />
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={closeAddModal}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cleanedAddKeywords.length === 0 || !categoryId}
                  className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  Add Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingRule && (
        <div
          className={`fixed inset-0 ${
            isConflictsModalOpen ? 'z-[60]' : 'z-50'
          } flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-rule-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) cancelEditingRule();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="edit-rule-title"
                    className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                  >
                    Edit Automation Rule
                  </h2>
                <div className="mt-0.5 text-[11px] font-mono tabular-nums">
                  {editPreviewMatches > 0 && cleanedEditKeywords.length > 0 ? (
                    <button
                      type="button"
                      onClick={openEditMatchesModal}
                      title={`View ${editPreviewMatches.toLocaleString()} matching transaction${
                        editPreviewMatches === 1 ? '' : 's'
                      }`}
                      className="inline-flex items-center gap-1.5 cursor-pointer text-left group"
                    >
                      <span className="text-blue-600 dark:text-blue-400 group-hover:underline">
                        {editPreviewMatches.toLocaleString()}{' '}
                        {editPreviewMatches === 1 ? 'match' : 'matches'}
                      </span>
                      <span
                        className={
                          editPreviewMatches - editBaselineMatches > 0
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : editPreviewMatches - editBaselineMatches < 0
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        (
                        {editPreviewMatches - editBaselineMatches > 0
                          ? `+${(editPreviewMatches - editBaselineMatches).toLocaleString()}`
                          : editPreviewMatches - editBaselineMatches < 0
                          ? `${(editPreviewMatches - editBaselineMatches).toLocaleString()}`
                          : '0'}{' '}
                        to previous)
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <span>0 matches</span>
                      <span
                        className={
                          editPreviewMatches - editBaselineMatches > 0
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : editPreviewMatches - editBaselineMatches < 0
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        (
                        {editPreviewMatches - editBaselineMatches > 0
                          ? `+${(editPreviewMatches - editBaselineMatches).toLocaleString()}`
                          : editPreviewMatches - editBaselineMatches < 0
                          ? `${(editPreviewMatches - editBaselineMatches).toLocaleString()}`
                          : '0'}{' '}
                        to previous)
                      </span>
                    </span>
                  )}
                </div>
              </div>
              </div>
              <button
                type="button"
                onClick={cancelEditingRule}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={saveEditingRule}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
              <KeywordListInput
                keywords={editKeywords}
                onChange={setEditKeywords}
                matchCount={editPreviewMatches}
                matchType={editMatchType}
                autoFocusFirst
                keywordMatchCounts={editKeywordMatchCounts}
                hideHeaderMatchCount
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Match Mode
                  </label>
                  <select
                    value={editMatchType}
                    onChange={(e) => setEditMatchType(e.target.value as RuleMatchType)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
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
                    value={editAppliesTo}
                    onChange={(e) => setEditAppliesTo(e.target.value as RuleAppliesTo)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="all">Any flow</option>
                    <option value="expense">Expenses only</option>
                    <option value="income">Income only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Assign Category
                </label>
                <CategorySelect
                  categories={categories}
                  value={editCategoryId}
                  onChange={setEditCategoryId}
                  includeUncategorized={false}
                  className="w-full min-h-[38px] px-2.5 py-1.5"
                  ariaLabel="Edit rule target category"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEditEnabled(true)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      editEnabled
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Enabled
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditEnabled(false)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      !editEnabled
                        ? 'bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Disabled
                  </button>
                </div>
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = editingRule.id;
                    setEditingRule(null);
                    onDeleteRule(targetId);
                  }}
                  aria-label="Delete rule"
                  title="Delete rule"
                  className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Delete</span>
                </button>

                <div className="flex items-center justify-end gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={cancelEditingRule}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={cleanedEditKeywords.length === 0 || !editCategoryId}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Save Rule
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingRule && isEditMatchesOpen && (
        <div
          className={`fixed inset-0 ${
            isConflictsModalOpen ? 'z-[70]' : 'z-[60]'
          } flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rule-matches-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditMatchesOpen(false);
          }}
        >
          <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="rule-matches-title"
                    className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                  >
                    Matching Transactions
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>
                    {editMatchType === 'contains'
                      ? 'Contains'
                      : editMatchType === 'startsWith'
                      ? 'Starts with'
                      : 'Regex'}
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                    {cleanedEditKeywords.join(' OR ')}
                  </span>
                  {editAppliesTo !== 'all' && (
                    <>
                      <span>·</span>
                      <span>{editAppliesTo === 'expense' ? 'Expenses only' : 'Income only'}</span>
                    </>
                  )}
                  {editCategoryId && (
                    <>
                      <span>·</span>
                      <span className="text-blue-600 dark:text-blue-400 font-medium">
                        → {categoryDisplayNameMap.get(editCategoryId) ?? 'Unknown Category'}
                      </span>
                    </>
                  )}
                </p>
              </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditMatchesOpen(false)}
                aria-label="Close matching transactions"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={matchesSearchQuery}
                  onChange={(e) => setMatchesSearchQuery(e.target.value)}
                  placeholder="Search matched transactions…"
                  aria-label="Search matched transactions"
                  className="w-full min-h-[34px] pl-8.5 pr-3 py-1 text-xs bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                <select
                  aria-label="Filter matches by assignment status"
                  value={matchesStatusFilter}
                  onChange={(e) =>
                    setMatchesStatusFilter(
                      e.target.value as 'all' | 'target' | 'uncategorized' | 'different'
                    )
                  }
                  className="min-h-[34px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                >
                  <option value="all">
                    All matches ({editMatchedTransactions.length.toLocaleString()})
                  </option>
                  <option value="target">Matches target category</option>
                  <option value="uncategorized">Uncategorized</option>
                  <option value="different">Different category</option>
                </select>

                <div className="flex items-center gap-2 text-xs font-mono tabular-nums whitespace-nowrap">
                  <span className="text-slate-500 dark:text-slate-400">
                    {filteredEditMatches.length.toLocaleString()} shown
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span
                    className={`font-semibold ${
                      editMatchesNetTotal > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatCurrency(editMatchesNetTotal, currency, { showPlus: true })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar">
              {filteredEditMatches.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {editMatchedTransactions.length === 0
                    ? 'No transactions match this rule.'
                    : 'No matched transactions fit your current filter.'}
                </div>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                    <tr>
                      <th className="py-2 pl-4 pr-2 text-left whitespace-nowrap">Date</th>
                      <th className="py-2 px-2 text-left min-w-[180px]">Description</th>
                      <th className="py-2 px-2 text-left whitespace-nowrap hidden sm:table-cell">
                        Account
                      </th>
                      <th className="py-2 px-2 text-left whitespace-nowrap">Current Category</th>
                      <th className="py-2 pl-2 pr-4 text-right whitespace-nowrap">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {displayedEditMatches.map((tx) => {
                      const currentCatName = tx.categoryId
                        ? categoryDisplayNameMap.get(tx.categoryId) ?? 'Unknown Category'
                        : 'Uncategorized';
                      const matchesTarget = tx.categoryId === editCategoryId;

                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-2 pl-4 pr-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {tx.date}
                          </td>
                          <td className="py-2 px-2 max-w-[260px]">
                            <p
                              className="font-medium text-slate-900 dark:text-slate-100 truncate"
                              title={tx.description}
                            >
                              {tx.description}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate sm:hidden">
                              {tx.account}
                            </p>
                          </td>
                          <td className="py-2 px-2 text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:table-cell">
                            {tx.account}
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            {tx.categoryId === null ? (
                              <span className="text-amber-600 dark:text-amber-400 italic font-medium">
                                Uncategorized
                              </span>
                            ) : matchesTarget ? (
                              <span className="text-blue-700 dark:text-blue-300 font-medium">
                                {currentCatName}
                              </span>
                            ) : (
                              <span className="text-slate-600 dark:text-slate-300">
                                {currentCatName}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2 pl-2 pr-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              tx.amount > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {formatCurrency(tx.amount, currency, { showPlus: true })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe">
              {editMatchesTotalPages > 1 ? (
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono">
                    Showing {((safeMatchesPage - 1) * MATCHES_PAGE_SIZE + 1).toLocaleString()}–
                    {Math.min(
                      safeMatchesPage * MATCHES_PAGE_SIZE,
                      filteredEditMatches.length
                    ).toLocaleString()}{' '}
                    of {filteredEditMatches.length.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeMatchesPage <= 1}
                      onClick={() => setMatchesPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 font-mono font-medium">
                      {safeMatchesPage} / {editMatchesTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeMatchesPage >= editMatchesTotalPages}
                      onClick={() =>
                        setMatchesPage((p) => Math.min(editMatchesTotalPages, p + 1))
                      }
                      aria-label="Next page"
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Matches reflect your current rule settings
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsEditMatchesOpen(false)}
                className="ml-auto min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer shrink-0"
              >
                Back to Rule
              </button>
            </div>
          </div>
        </div>
      )}

      {isConsolidateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="consolidate-rules-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsConsolidateModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Combine className="w-4 h-4" />
                </span>
                <h2
                  id="consolidate-rules-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  Consolidate Automation Rules
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsConsolidateModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {consolidationCandidates.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No rules to consolidate
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  All automation rules are already consolidated. Multiple rules can be combined into a single multi-keyword OR rule when they share the same category, match mode, flow scope, and status.
                </p>
              </div>
            ) : (
              <>
                <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Identified{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {consolidationCandidates.length}
                    </span>{' '}
                    group{consolidationCandidates.length === 1 ? '' : 's'} with matching category, mode, and flow.
                    {selectedConsolidationSummary.mergedInto > 0 && (
                      <span className="ml-1 font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        ({sortedRules.length} → {selectedConsolidationSummary.resultingRuleCount} rules)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedConsolidationKeys(
                          selectedConsolidationKeys.size === consolidationCandidates.length
                            ? new Set()
                            : new Set(consolidationCandidates.map((c) => c.groupKey))
                        )
                      }
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {selectedConsolidationKeys.size === consolidationCandidates.length
                        ? 'Deselect all'
                        : 'Select all'}
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 thin-scrollbar">
                  {consolidationCandidates.map((candidate) => {
                    const isSelected = selectedConsolidationKeys.has(candidate.groupKey);
                    const isExpanded = expandedCandidateKeys.has(candidate.groupKey);
                    const maxPreview = 10;
                    const hasMore = candidate.mergedKeywords.length > maxPreview;
                    const visibleKeywords =
                      hasMore && !isExpanded
                        ? candidate.mergedKeywords.slice(0, maxPreview)
                        : candidate.mergedKeywords;
                    const shiftImpact = priorityShiftImpacts.get(candidate.groupKey) ?? 0;

                    return (
                      <div
                        key={candidate.groupKey}
                        className={`rounded-xl border p-3 transition-colors ${
                          isSelected
                            ? 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/70'
                            : 'bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-800 opacity-70'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleConsolidationKey(candidate.groupKey)}
                            aria-label={`Select consolidation group for ${
                              categoryDisplayNameMap.get(candidate.categoryId) ?? 'Uncategorized'
                            }`}
                            className="mt-0.5 w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-blue-600 dark:text-blue-400">
                                  {categoryDisplayNameMap.get(candidate.categoryId) ?? 'Uncategorized'}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {candidate.matchType === 'contains'
                                    ? 'Contains'
                                    : candidate.matchType === 'startsWith'
                                    ? 'Starts with'
                                    : 'Regex'}
                                </span>
                                {candidate.appliesTo !== 'all' && (
                                  <>
                                    <span className="text-slate-400">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {candidate.appliesTo === 'expense'
                                        ? 'Expenses only'
                                        : 'Income only'}
                                    </span>
                                  </>
                                )}
                                {!candidate.enabled && (
                                  <>
                                    <span className="text-slate-400">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      Disabled
                                    </span>
                                  </>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                                {candidate.sourceRules.length} rules → 1
                              </span>
                            </div>

                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                              {visibleKeywords.map((kw, idx) => (
                                <React.Fragment key={`${candidate.groupKey}-kw-${idx}`}>
                                  {idx > 0 && (
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                      OR
                                    </span>
                                  )}
                                  <span className="font-mono text-slate-900 dark:text-slate-100">
                                    {kw}
                                  </span>
                                </React.Fragment>
                              ))}
                              {hasMore && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCandidateKeys((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(candidate.groupKey)) {
                                        next.delete(candidate.groupKey);
                                      } else {
                                        next.add(candidate.groupKey);
                                      }
                                      return next;
                                    })
                                  }
                                  className="ml-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {isExpanded
                                    ? 'Show fewer'
                                    : `+${candidate.mergedKeywords.length - maxPreview} more`}
                                </button>
                              )}
                            </div>

                            {shiftImpact > 0 && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Merging at rule #{candidate.sourceRules[0].priority} shifts priority ahead of another category for {shiftImpact} existing transaction{shiftImpact === 1 ? '' : 's'}.
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
              <button
                type="button"
                onClick={() => setIsConsolidateModalOpen(false)}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                {consolidationCandidates.length === 0 ? 'Close' : 'Cancel'}
              </button>
              {consolidationCandidates.length > 0 && (
                <button
                  type="button"
                  disabled={selectedConsolidationSummary.mergedInto === 0}
                  onClick={handleConfirmConsolidate}
                  className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  Consolidate {selectedConsolidationSummary.mergedInto} Group
                  {selectedConsolidationSummary.mergedInto === 1 ? '' : 's'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isConflictsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rule-conflicts-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsConflictsModalOpen(false);
          }}
        >
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                    conflictAnalysis.conflictTxCount > 0
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400'
                      : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="rule-conflicts-title"
                    className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                  >
                    Conflicting &amp; Overlapping Rules
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Transactions matching multiple active rules. Because rules are evaluated top to bottom, the first matching rule wins — reorder, edit, or disable rules below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConflictsModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {conflictFeedback && (
              <div className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-300 flex items-center justify-between gap-2 shrink-0">
                <span>{conflictFeedback}</span>
                <button
                  type="button"
                  onClick={() => setConflictFeedback(null)}
                  aria-label="Dismiss notice"
                  className="text-blue-500 hover:text-blue-700 dark:hover:text-blue-200 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {conflictAnalysis.multiMatches.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No multi-rule matches detected
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Every transaction currently matches at most one enabled automation rule, so there are no rule priority conflicts.
                </p>
              </div>
            ) : (
              <>
                <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setConflictScope('conflicts')}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          conflictScope === 'conflicts'
                            ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        Category Conflicts ({conflictAnalysis.conflictTxCount.toLocaleString()})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflictScope('all')}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          conflictScope === 'all'
                            ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        All Multi-Rule ({conflictAnalysis.multiMatches.length.toLocaleString()})
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setConflictViewMode('groups')}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          conflictViewMode === 'groups'
                            ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        By Rule Group ({filteredConflictGroups.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflictViewMode('transactions')}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          conflictViewMode === 'transactions'
                            ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        Transactions ({filteredConflictMatches.length.toLocaleString()})
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={conflictSearchQuery}
                      onChange={(e) => setConflictSearchQuery(e.target.value)}
                      placeholder="Filter conflicts by rule keyword, category, or transaction…"
                      aria-label="Filter rule conflicts"
                      className="w-full min-h-[34px] pl-8.5 pr-3 py-1 text-xs bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto thin-scrollbar">
                  {conflictViewMode === 'groups' ? (
                    filteredConflictGroups.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {conflictScope === 'conflicts' && conflictAnalysis.conflictTxCount === 0
                            ? 'No category conflicts found'
                            : 'No conflict groups match your current filter'}
                        </p>
                        {conflictScope === 'conflicts' &&
                          conflictAnalysis.sameCategoryOverlapTxCount > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                              {conflictAnalysis.sameCategoryOverlapTxCount.toLocaleString()}{' '}
                              transaction
                              {conflictAnalysis.sameCategoryOverlapTxCount === 1 ? '' : 's'} match
                              multiple rules that assign the same category. Switch to{' '}
                              <button
                                type="button"
                                onClick={() => setConflictScope('all')}
                                className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                              >
                                All Multi-Rule
                              </button>{' '}
                              to inspect them.
                            </p>
                          )}
                      </div>
                    ) : (
                      <div className="p-3 sm:p-4 space-y-3">
                        {filteredConflictGroups.map((group) => {
                          const winnerRule = group.rules[0];
                          const isTxExpanded = expandedConflictGroupKeys.has(group.groupKey);
                          const sampleTxs = group.transactions.slice(0, 2);

                          return (
                            <div
                              key={group.groupKey}
                              className={`rounded-xl border overflow-hidden ${
                                group.hasCategoryConflict
                                  ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50/20 dark:bg-amber-950/10'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2329]'
                              }`}
                            >
                              <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-slate-900/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span
                                      className={`font-semibold ${
                                        group.hasCategoryConflict
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : 'text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      {group.hasCategoryConflict
                                        ? 'Category conflict'
                                        : 'Same-category overlap'}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                                      {group.transactions.length.toLocaleString()} transaction
                                      {group.transactions.length === 1 ? '' : 's'}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {group.rules.length} matching rules
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    e.g.{' '}
                                    {sampleTxs
                                      .map((tx) => `${tx.description} (${tx.date})`)
                                      .join(' · ')}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => toggleConflictGroupExpanded(group.groupKey)}
                                  aria-expanded={isTxExpanded}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                                >
                                  <Eye className="w-3 h-3 shrink-0" />
                                  <span>
                                    {isTxExpanded
                                      ? 'Hide transactions'
                                      : `View transactions (${group.transactions.length})`}
                                  </span>
                                </button>
                              </div>

                              {isTxExpanded && (
                                <div className="max-h-56 overflow-y-auto border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] thin-scrollbar">
                                  <table className="w-full border-collapse text-[11px]">
                                    <thead className="sticky top-0 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                                      <tr>
                                        <th className="py-1.5 pl-3.5 pr-2 text-left whitespace-nowrap">
                                          Date
                                        </th>
                                        <th className="py-1.5 px-2 text-left">Description</th>
                                        <th className="py-1.5 px-2 text-left whitespace-nowrap hidden sm:table-cell">
                                          Current Category
                                        </th>
                                        <th className="py-1.5 pl-2 pr-3.5 text-right whitespace-nowrap">
                                          Amount
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                      {group.transactions.slice(0, 100).map((tx) => (
                                        <tr key={tx.id}>
                                          <td className="py-1.5 pl-3.5 pr-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                            {tx.date}
                                          </td>
                                          <td className="py-1.5 px-2 font-medium text-slate-900 dark:text-slate-100 max-w-[260px] truncate">
                                            {tx.description}
                                          </td>
                                          <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:table-cell">
                                            {tx.categoryId
                                              ? categoryDisplayNameMap.get(tx.categoryId) ??
                                                'Unknown Category'
                                              : 'Uncategorized'}
                                          </td>
                                          <td
                                            className={`py-1.5 pl-2 pr-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                              tx.amount > 0
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            {formatCurrency(tx.amount, currency, {
                                              showPlus: true,
                                            })}
                                          </td>
                                        </tr>
                                      ))}
                                      {group.transactions.length > 100 && (
                                        <tr>
                                          <td
                                            colSpan={4}
                                            className="py-1.5 px-3.5 text-center text-slate-400 dark:text-slate-500"
                                          >
                                            Showing first 100 of{' '}
                                            {group.transactions.length.toLocaleString()}{' '}
                                            transactions (use Transactions tab to browse all)
                                          </td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-[#161D22]">
                                {group.rules.map((rule, idx) => {
                                  const isWinner = idx === 0;
                                  const ruleKeywords = getRuleKeywords(rule);
                                  const visibleKws = ruleKeywords.slice(0, 4);
                                  const priorityIndex = priorityIndexById.get(rule.id) ?? -1;

                                  return (
                                    <div
                                      key={rule.id}
                                      className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                          <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                            #{rule.priority}
                                          </span>
                                          {isWinner && (
                                            <span className="px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                                              Wins
                                            </span>
                                          )}
                                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {rule.matchType === 'contains'
                                              ? 'Contains'
                                              : rule.matchType === 'startsWith'
                                              ? 'Starts with'
                                              : 'Regex'}
                                          </span>
                                          {visibleKws.map((kw, kwIdx) => (
                                            <React.Fragment key={`${rule.id}-c-${kwIdx}`}>
                                              {kwIdx > 0 && (
                                                <span className="text-[10px] font-semibold uppercase text-slate-400">
                                                  OR
                                                </span>
                                              )}
                                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                                {kw}
                                              </span>
                                            </React.Fragment>
                                          ))}
                                          {ruleKeywords.length > 4 && (
                                            <span className="text-[11px] text-slate-400">
                                              +{ruleKeywords.length - 4} more
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                          {rule.appliesTo !== 'all' && (
                                            <>
                                              <span>
                                                {rule.appliesTo === 'expense'
                                                  ? 'Expenses only'
                                                  : 'Income only'}
                                              </span>
                                              <span>·</span>
                                            </>
                                          )}
                                          <span
                                            className={`font-medium ${
                                              isWinner
                                                ? 'text-blue-600 dark:text-blue-400'
                                                : 'text-slate-700 dark:text-slate-300'
                                            }`}
                                          >
                                            →{' '}
                                            {categoryDisplayNameMap.get(rule.categoryId) ??
                                              'Uncategorized'}
                                          </span>
                                        </p>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                                        {!isWinner && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleMoveConflictRuleAbove(rule, winnerRule)
                                            }
                                            title={`Move rule #${rule.priority} directly above #${winnerRule.priority} so it matches first`}
                                            className="min-h-[28px] px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                                          >
                                            <ArrowUpToLine className="w-3 h-3 shrink-0" />
                                            <span>Move above #{winnerRule.priority}</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={priorityIndex <= 0}
                                          onClick={() => {
                                            onMoveRule(rule.id, 'up');
                                            setConflictFeedback(
                                              `Moved rule #${rule.priority} up in priority.`
                                            );
                                          }}
                                          title="Move rule up"
                                          aria-label={`Move rule #${rule.priority} up`}
                                          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            priorityIndex === -1 ||
                                            priorityIndex >= sortedRules.length - 1
                                          }
                                          onClick={() => {
                                            onMoveRule(rule.id, 'down');
                                            setConflictFeedback(
                                              `Moved rule #${rule.priority} down in priority.`
                                            );
                                          }}
                                          title="Move rule down"
                                          aria-label={`Move rule #${rule.priority} down`}
                                          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => startEditingRule(rule)}
                                          title="Edit rule"
                                          aria-label={`Edit rule #${rule.priority}`}
                                          className="min-h-[28px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3 shrink-0" />
                                          <span>Edit</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDisableConflictRule(rule)}
                                          title="Disable rule"
                                          aria-label={`Disable rule #${rule.priority}`}
                                          className="min-h-[28px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                        >
                                          <Ban className="w-3 h-3 shrink-0" />
                                          <span className="hidden md:inline">Disable</span>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : filteredConflictMatches.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {conflictScope === 'conflicts' && conflictAnalysis.conflictTxCount === 0
                          ? 'No conflicting transactions found'
                          : 'No transactions match your current filter'}
                      </p>
                      {conflictScope === 'conflicts' &&
                        conflictAnalysis.sameCategoryOverlapTxCount > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                            {conflictAnalysis.sameCategoryOverlapTxCount.toLocaleString()}{' '}
                            transaction
                            {conflictAnalysis.sameCategoryOverlapTxCount === 1 ? '' : 's'} match
                            multiple rules with the same category. Switch to{' '}
                            <button
                              type="button"
                              onClick={() => setConflictScope('all')}
                              className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                            >
                              All Multi-Rule
                            </button>{' '}
                            to view them.
                          </p>
                        )}
                    </div>
                  ) : (
                    <>
                      <table className="w-full border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                          <tr>
                            <th className="py-2 pl-4 pr-2 text-left whitespace-nowrap">Date</th>
                            <th className="py-2 px-2 text-left min-w-[160px]">Description</th>
                            <th className="py-2 px-2 text-left min-w-[170px]">Winning Rule</th>
                            <th className="py-2 px-2 text-left min-w-[200px]">
                              Other Matching Rules
                            </th>
                            <th className="py-2 pl-2 pr-4 text-right whitespace-nowrap">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {displayedConflictMatches.map((entry) => {
                            const winner = entry.matchedRules[0];
                            const competing = entry.matchedRules.slice(1);
                            return (
                              <tr
                                key={entry.transaction.id}
                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors align-top"
                              >
                                <td className="py-2 pl-4 pr-2 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {entry.transaction.date}
                                </td>
                                <td className="py-2 px-2 max-w-[220px]">
                                  <p
                                    className="font-medium text-slate-900 dark:text-slate-100 truncate"
                                    title={entry.transaction.description}
                                  >
                                    {entry.transaction.description}
                                  </p>
                                  <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                                    {entry.transaction.account}
                                  </p>
                                </td>
                                <td className="py-2 px-2">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <p className="font-mono text-[11px] text-slate-900 dark:text-slate-100 truncate max-w-[180px]">
                                        <span className="text-slate-400 mr-1">
                                          #{winner.priority}
                                        </span>
                                        {getRuleKeywords(winner).join(' OR ')}
                                      </p>
                                      <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                        →{' '}
                                        {categoryDisplayNameMap.get(winner.categoryId) ??
                                          'Uncategorized'}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => startEditingRule(winner)}
                                      title="Edit winning rule"
                                      aria-label={`Edit rule #${winner.priority}`}
                                      className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2 px-2 space-y-1">
                                  {competing.map((rule) => {
                                    const differs = rule.categoryId !== winner.categoryId;
                                    return (
                                      <div
                                        key={rule.id}
                                        className="flex items-center justify-between gap-1.5"
                                      >
                                        <div className="min-w-0">
                                          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate block max-w-[190px]">
                                            <span className="text-slate-400 mr-1">
                                              #{rule.priority}
                                            </span>
                                            {getRuleKeywords(rule).join(' OR ')}
                                          </span>
                                          <span
                                            className={`text-[11px] block ${
                                              differs
                                                ? 'text-amber-700 dark:text-amber-300 font-medium'
                                                : 'text-slate-500 dark:text-slate-400'
                                            }`}
                                          >
                                            →{' '}
                                            {categoryDisplayNameMap.get(rule.categoryId) ??
                                              'Uncategorized'}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-0.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleMoveConflictRuleAbove(rule, winner)
                                            }
                                            title={`Move rule #${rule.priority} above #${winner.priority}`}
                                            aria-label={`Move rule #${rule.priority} above #${winner.priority}`}
                                            className="p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                          >
                                            <ArrowUpToLine className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => startEditingRule(rule)}
                                            title={`Edit rule #${rule.priority}`}
                                            aria-label={`Edit rule #${rule.priority}`}
                                            className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </td>
                                <td
                                  className={`py-2 pl-2 pr-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                    entry.transaction.amount > 0
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {formatCurrency(entry.transaction.amount, currency, {
                                    showPlus: true,
                                  })}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      {conflictsTotalPages > 1 && (
                        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-mono">
                            Showing{' '}
                            {((safeConflictsPage - 1) * MATCHES_PAGE_SIZE + 1).toLocaleString()}–
                            {Math.min(
                              safeConflictsPage * MATCHES_PAGE_SIZE,
                              filteredConflictMatches.length
                            ).toLocaleString()}{' '}
                            of {filteredConflictMatches.length.toLocaleString()}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={safeConflictsPage <= 1}
                              onClick={() => setConflictsPage((p) => Math.max(1, p - 1))}
                              aria-label="Previous page"
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2 font-mono font-medium">
                              {safeConflictsPage} / {conflictsTotalPages}
                            </span>
                            <button
                              type="button"
                              disabled={safeConflictsPage >= conflictsTotalPages}
                              onClick={() =>
                                setConflictsPage((p) => Math.min(conflictsTotalPages, p + 1))
                              }
                              aria-label="Next page"
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </>
            )}

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Changes apply immediately with Undo support.
              </span>
              <button
                type="button"
                onClick={() => setIsConflictsModalOpen(false)}
                className="ml-auto min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
