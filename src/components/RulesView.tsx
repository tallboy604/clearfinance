import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  CategorizationRule,
  Category,
  RuleAppliesTo,
  RuleMatchType,
  Tag,
  Transaction,
} from "../types/finance";
import { expandCategoryIdsWithDescendants } from "../utils/categories";
import {
  analyzeRulesOnTransactions,
  compileRule,
  consolidateRuleGroups,
  getRuleKeywords,
  identifyConsolidatableRules,
  identifyRuleConflicts,
} from "../utils/categorizer";
import { buildCategoryDisplayNameMap, generateId } from "../utils/defaults";
import {
  buildRuleFilterSummary,
  type ConflictScope,
  type ConflictViewMode,
  computeMatchedTransactionsForRule,
  computePriorityShiftImpacts,
  countPreparedMatches,
  type EditMatchStatusFilter,
  getNextRulePriority,
  MATCHES_PAGE_SIZE,
  matchesConflictGroupFilter,
  matchesConflictTxFilter,
  matchesEditTxFilter,
  matchesRuleFilter,
  normalizeTransactions,
  resolveConsolidationSummary,
  resolveDefaultRuleCategoryId,
  toggleStringInSet,
} from "../utils/rulesViewHelpers";
import { RulesConflictsModal } from "./RulesViewConflictsModal";
import {
  AddRuleModal,
  ConsolidateRulesModal,
  EditRuleMatchesModal,
  EditRuleModal,
} from "./RulesViewModals";
import {
  RuleRow,
  RulesEmptyState,
  RulesFilterBar,
  RulesHeaderToolbar,
  RulesReviewBanner,
} from "./RulesViewSections";

export interface RulesViewProps {
  rules: CategorizationRule[];
  categories: Category[];
  tags?: Tag[];
  transactions: Transaction[];
  currency?: string;
  onCreateTag?: (name: string) => Tag;
  onAddRule: (rule: CategorizationRule) => void;
  onUpdateRule: (rule: CategorizationRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (
    ruleId: string,
    direction: "up" | "down" | "top" | "bottom",
  ) => void;
  onMoveRuleBefore?: (ruleId: string, targetRuleId: string) => void;
  onApplyRules: (overwriteExisting: boolean) => number;
  onOpenAutoCategorize?: () => void;
  applicableRuleCount?: number;
  uncategorizedRuleMatchCount?: number;
  onConsolidateRules?: (
    nextRules: CategorizationRule[],
    summary?: { mergedFrom: number; mergedInto: number },
  ) => void;
  onRestoreDefaults?: () => void;
  embedded?: boolean;
  prefillCategoryId?: string | null;
  filterCategoryId?: string | null;
  onClearCategoryFilter?: () => void;
  showReviewTodo?: boolean;
  onMarkReviewed?: () => void;
}

function useRuleModalEscapeHandlers(params: {
  isAddModalOpen: boolean;
  editingRule: CategorizationRule | null;
  isEditMatchesOpen: boolean;
  isConsolidateModalOpen: boolean;
  isConflictsModalOpen: boolean;
  onCloseAdd: () => void;
  onCloseEditMatches: () => void;
  onCloseEdit: () => void;
  onCloseConsolidate: () => void;
  onCloseConflicts: () => void;
}) {
  const {
    isAddModalOpen,
    editingRule,
    isEditMatchesOpen,
    isConsolidateModalOpen,
    isConflictsModalOpen,
    onCloseAdd,
    onCloseEditMatches,
    onCloseEdit,
    onCloseConsolidate,
    onCloseConflicts,
  } = params;

  useEffect(() => {
    const anyOpen =
      isAddModalOpen ||
      Boolean(editingRule) ||
      isConsolidateModalOpen ||
      isConflictsModalOpen;
    if (!anyOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isEditMatchesOpen) onCloseEditMatches();
      else if (editingRule) onCloseEdit();
      else if (isAddModalOpen) onCloseAdd();
      else if (isConsolidateModalOpen) onCloseConsolidate();
      else if (isConflictsModalOpen) onCloseConflicts();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    editingRule,
    isAddModalOpen,
    isConflictsModalOpen,
    isConsolidateModalOpen,
    isEditMatchesOpen,
    onCloseAdd,
    onCloseConflicts,
    onCloseConsolidate,
    onCloseEdit,
    onCloseEditMatches,
  ]);
}

export function RulesView({
  rules,
  categories,
  tags = [],
  transactions,
  currency = "CAD",
  onCreateTag,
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
  const [keywords, setKeywords] = useState<string[]>([""]);
  const [appliesTo, setAppliesTo] = useState<RuleAppliesTo>("all");
  const [matchType, setMatchType] = useState<RuleMatchType>("contains");
  const [categoryId, setCategoryId] = useState<string | null>(() =>
    resolveDefaultRuleCategoryId(prefillCategoryId, categories),
  );
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [matchModeFilter, setMatchModeFilter] = useState<"all" | RuleMatchType>(
    "all",
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(
    filterCategoryId ?? "__ALL__",
  );
  const [applyFeedback, setApplyFeedback] = useState<string | null>(null);

  const [editingRule, setEditingRule] = useState<CategorizationRule | null>(
    null,
  );
  const [editKeywords, setEditKeywords] = useState<string[]>([""]);
  const [editAppliesTo, setEditAppliesTo] = useState<RuleAppliesTo>("all");
  const [editMatchType, setEditMatchType] = useState<RuleMatchType>("contains");
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [editTagIds, setEditTagIds] = useState<string[]>([]);
  const [editEnabled, setEditEnabled] = useState(true);
  const [isEditMatchesOpen, setIsEditMatchesOpen] = useState(false);
  const [matchesSearchQuery, setMatchesSearchQuery] = useState("");
  const [matchesStatusFilter, setMatchesStatusFilter] =
    useState<EditMatchStatusFilter>("all");
  const [matchesPage, setMatchesPage] = useState(1);

  const [isConsolidateModalOpen, setIsConsolidateModalOpen] = useState(false);
  const [selectedConsolidationKeys, setSelectedConsolidationKeys] = useState<
    Set<string>
  >(() => new Set());
  const [expandedCandidateKeys, setExpandedCandidateKeys] = useState<
    Set<string>
  >(() => new Set());
  const [expandedRuleKeywordIds, setExpandedRuleKeywordIds] = useState<
    Set<string>
  >(() => new Set());

  const [isConflictsModalOpen, setIsConflictsModalOpen] = useState(false);
  const [conflictScope, setConflictScope] =
    useState<ConflictScope>("conflicts");
  const [conflictViewMode, setConflictViewMode] =
    useState<ConflictViewMode>("groups");
  const [conflictSearchQuery, setConflictSearchQuery] = useState("");
  const [expandedConflictGroupKeys, setExpandedConflictGroupKeys] = useState<
    Set<string>
  >(() => new Set());
  const [conflictsPage, setConflictsPage] = useState(1);
  const [conflictFeedback, setConflictFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (
      prefillCategoryId &&
      categories.some((c) => c.id === prefillCategoryId)
    ) {
      setCategoryId(prefillCategoryId);
    }
  }, [prefillCategoryId, categories]);

  useEffect(() => {
    setCategoryFilter(filterCategoryId ?? "__ALL__");
  }, [filterCategoryId]);

  useEffect(() => {
    if (!categoryId || !categories.some((c) => c.id === categoryId)) {
      setCategoryId(
        resolveDefaultRuleCategoryId(null, categories) ??
          categories[0]?.id ??
          null,
      );
    }
  }, [categories, categoryId]);

  const closeAddModal = useCallback(() => {
    setKeywords([""]);
    setAppliesTo("all");
    setMatchType("contains");
    setTagIds([]);
    setIsAddModalOpen(false);
  }, []);
  const closeEditMatches = useCallback(() => setIsEditMatchesOpen(false), []);
  const cancelEditingRule = useCallback(() => {
    setIsEditMatchesOpen(false);
    setEditingRule(null);
  }, []);
  const closeConsolidate = useCallback(
    () => setIsConsolidateModalOpen(false),
    [],
  );
  const closeConflicts = useCallback(() => setIsConflictsModalOpen(false), []);

  useRuleModalEscapeHandlers({
    isAddModalOpen,
    editingRule,
    isEditMatchesOpen,
    isConsolidateModalOpen,
    isConflictsModalOpen,
    onCloseAdd: closeAddModal,
    onCloseEditMatches: closeEditMatches,
    onCloseEdit: cancelEditingRule,
    onCloseConsolidate: closeConsolidate,
    onCloseConflicts: closeConflicts,
  });

  const sortedRules = useMemo(
    () => [...rules].sort((a, b) => a.priority - b.priority),
    [rules],
  );
  const consolidationCandidates = useMemo(
    () => identifyConsolidatableRules(sortedRules),
    [sortedRules],
  );
  const conflictAnalysis = useMemo(
    () => identifyRuleConflicts(transactions, sortedRules, categories),
    [transactions, sortedRules, categories],
  );
  const priorityIndexById = useMemo(
    () => new Map(sortedRules.map((r, i) => [r.id, i])),
    [sortedRules],
  );
  const categoryDisplayNameMap = useMemo(
    () => buildCategoryDisplayNameMap(categories),
    [categories],
  );
  const tagMap = useMemo(
    () => new Map(tags.map((t, i) => [t.id, { tag: t, index: i }])),
    [tags],
  );
  const activeCategoryFilter =
    categoryFilter !== "__ALL__" ? categoryFilter : null;
  const filterCategoryScope = useMemo(
    () =>
      activeCategoryFilter
        ? expandCategoryIdsWithDescendants([activeCategoryFilter], categories)
        : null,
    [activeCategoryFilter, categories],
  );
  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedRules.filter((rule) =>
      matchesRuleFilter(
        rule,
        matchModeFilter,
        filterCategoryScope,
        q,
        categoryDisplayNameMap,
      ),
    );
  }, [
    sortedRules,
    searchQuery,
    matchModeFilter,
    filterCategoryScope,
    categoryDisplayNameMap,
  ]);

  const normalizedTxs = useMemo(
    () => normalizeTransactions(transactions),
    [transactions],
  );
  const matchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (normalizedTxs.length === 0) return counts;
    for (const rule of sortedRules) {
      counts.set(
        rule.id,
        getRuleKeywords(rule).length === 0
          ? 0
          : countPreparedMatches(compileRule(rule), normalizedTxs),
      );
    }
    return counts;
  }, [sortedRules, normalizedTxs]);

  const localRuleAnalysis = useMemo(() => {
    if (
      applicableRuleCount !== undefined &&
      uncategorizedRuleMatchCount !== undefined
    ) {
      return null;
    }
    return analyzeRulesOnTransactions(transactions, rules, categories);
  }, [
    applicableRuleCount,
    uncategorizedRuleMatchCount,
    transactions,
    rules,
    categories,
  ]);

  const effectiveApplicableCount =
    applicableRuleCount ?? localRuleAnalysis?.applicableCount ?? 0;
  const effectiveUncategorizedMatchCount =
    uncategorizedRuleMatchCount ??
    localRuleAnalysis?.uncategorizedMatches.length ??
    0;

  const countDraftMatches = useCallback(
    (
      draftKeywords: string[],
      ruleAppliesTo: RuleAppliesTo,
      ruleMatchType: RuleMatchType,
    ): number => {
      const cleaned = draftKeywords.map((k) => k.trim()).filter(Boolean);
      if (cleaned.length === 0) return 0;
      return countPreparedMatches(
        compileRule({
          id: "",
          keyword: cleaned.join(", "),
          keywords: cleaned,
          appliesTo: ruleAppliesTo,
          matchType: ruleMatchType,
          categoryId: "",
          priority: 0,
          enabled: true,
        }),
        normalizedTxs,
      );
    },
    [normalizedTxs],
  );

  const cleanedAddKeywords = useMemo(
    () => keywords.map((k) => k.trim()).filter(Boolean),
    [keywords],
  );
  const cleanedEditKeywords = useMemo(
    () => editKeywords.map((k) => k.trim()).filter(Boolean),
    [editKeywords],
  );
  const draftPreviewMatches = useMemo(
    () =>
      categoryId && cleanedAddKeywords.length > 0
        ? countDraftMatches(cleanedAddKeywords, appliesTo, matchType)
        : 0,
    [cleanedAddKeywords, appliesTo, matchType, categoryId, countDraftMatches],
  );
  const editPreviewMatches = useMemo(
    () =>
      editingRule && editCategoryId && cleanedEditKeywords.length > 0
        ? countDraftMatches(cleanedEditKeywords, editAppliesTo, editMatchType)
        : 0,
    [
      editingRule,
      cleanedEditKeywords,
      editAppliesTo,
      editMatchType,
      editCategoryId,
      countDraftMatches,
    ],
  );
  const editBaselineMatches = editingRule
    ? (matchCounts.get(editingRule.id) ?? 0)
    : 0;
  const editKeywordMatchCounts = useMemo(
    () =>
      editingRule
        ? editKeywords.map((kw) =>
            kw.trim()
              ? countDraftMatches([kw.trim()], editAppliesTo, editMatchType)
              : 0,
          )
        : [],
    [
      editingRule,
      editKeywords,
      editAppliesTo,
      editMatchType,
      countDraftMatches,
    ],
  );

  const editMatchedTransactions = useMemo(
    () =>
      editingRule && isEditMatchesOpen
        ? computeMatchedTransactionsForRule(
            editingRule,
            cleanedEditKeywords,
            editAppliesTo,
            editMatchType,
            editCategoryId,
            transactions,
            normalizedTxs,
          )
        : [],
    [
      editingRule,
      isEditMatchesOpen,
      cleanedEditKeywords,
      editAppliesTo,
      editMatchType,
      editCategoryId,
      transactions,
      normalizedTxs,
    ],
  );

  const filteredEditMatches = useMemo(() => {
    const q = matchesSearchQuery.trim().toLowerCase();
    return editMatchedTransactions.filter((tx) =>
      matchesEditTxFilter(
        tx,
        matchesStatusFilter,
        editCategoryId,
        q,
        categoryDisplayNameMap,
      ),
    );
  }, [
    editMatchedTransactions,
    matchesSearchQuery,
    matchesStatusFilter,
    editCategoryId,
    categoryDisplayNameMap,
  ]);
  const editMatchesNetTotal = useMemo(
    () => filteredEditMatches.reduce((sum, tx) => sum + tx.amount, 0),
    [filteredEditMatches],
  );
  const editMatchesTotalPages = Math.max(
    1,
    Math.ceil(filteredEditMatches.length / MATCHES_PAGE_SIZE),
  );
  const safeMatchesPage = Math.min(
    Math.max(1, matchesPage),
    editMatchesTotalPages,
  );
  const displayedEditMatches = useMemo(
    () =>
      filteredEditMatches.slice(
        (safeMatchesPage - 1) * MATCHES_PAGE_SIZE,
        safeMatchesPage * MATCHES_PAGE_SIZE,
      ),
    [filteredEditMatches, safeMatchesPage],
  );

  useEffect(() => {
    void matchesSearchQuery;
    void matchesStatusFilter;
    void isEditMatchesOpen;
    setMatchesPage(1);
  }, [matchesSearchQuery, matchesStatusFilter, isEditMatchesOpen]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanedAddKeywords.length === 0 || !categoryId) return;
    const cleanTags = Array.from(
      new Set(tagIds.map((id) => id.trim()).filter(Boolean)),
    );
    onAddRule({
      id: generateId("rule"),
      keyword: cleanedAddKeywords.join(", "),
      keywords: cleanedAddKeywords,
      appliesTo,
      matchType,
      categoryId,
      ...(cleanTags.length > 0 ? { tagIds: cleanTags } : {}),
      priority: getNextRulePriority(sortedRules),
      enabled: true,
    });
    setKeywords([""]);
    setAppliesTo("all");
    setMatchType("contains");
    setTagIds([]);
    setApplyFeedback(null);
    setIsAddModalOpen(false);
  };

  const handleApplyClick = () => {
    if (onOpenAutoCategorize) {
      onOpenAutoCategorize();
      return;
    }
    const count = onApplyRules(false);
    setApplyFeedback(
      count > 0
        ? `Updated ${count} transaction(s) using your active automation rules.`
        : "No additional transactions matched your active rules.",
    );
  };

  const startEditingRule = (rule: CategorizationRule) => {
    const parsed = getRuleKeywords(rule);
    setEditingRule(rule);
    setEditKeywords(parsed.length > 0 ? parsed : [""]);
    setEditAppliesTo(rule.appliesTo ?? "all");
    setEditMatchType(rule.matchType);
    setEditCategoryId(rule.categoryId);
    setEditTagIds(rule.tagIds ?? []);
    setEditEnabled(rule.enabled);
    setIsEditMatchesOpen(false);
    setMatchesSearchQuery("");
    setMatchesStatusFilter("all");
    setMatchesPage(1);
  };

  const saveEditingRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule || cleanedEditKeywords.length === 0 || !editCategoryId) {
      return;
    }
    const cleanTags = Array.from(
      new Set(editTagIds.map((id) => id.trim()).filter(Boolean)),
    );
    const baseUpdated: CategorizationRule = {
      ...editingRule,
      keyword: cleanedEditKeywords.join(", "),
      keywords: cleanedEditKeywords,
      appliesTo: editAppliesTo,
      matchType: editMatchType,
      categoryId: editCategoryId,
      enabled: editEnabled,
    };
    if (cleanTags.length > 0) {
      baseUpdated.tagIds = cleanTags;
    } else {
      delete baseUpdated.tagIds;
    }
    onUpdateRule(baseUpdated);
    setIsEditMatchesOpen(false);
    setEditingRule(null);
    setApplyFeedback(null);
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    matchModeFilter !== "all" ||
    activeCategoryFilter !== null;
  const filterSummary = useMemo(
    () =>
      buildRuleFilterSummary({
        hasActiveFilters,
        searchQuery,
        matchModeFilter,
        activeCategoryFilter,
        categoryDisplayNameMap,
      }),
    [
      hasActiveFilters,
      searchQuery,
      matchModeFilter,
      activeCategoryFilter,
      categoryDisplayNameMap,
    ],
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setMatchModeFilter("all");
    setCategoryFilter("__ALL__");
    if (filterCategoryId && onClearCategoryFilter) onClearCategoryFilter();
  };

  const priorityShiftImpacts = useMemo(
    () =>
      isConsolidateModalOpen
        ? computePriorityShiftImpacts(
            transactions,
            normalizedTxs,
            consolidationCandidates,
            sortedRules,
            categories,
          )
        : new Map<string, number>(),
    [
      isConsolidateModalOpen,
      transactions,
      normalizedTxs,
      consolidationCandidates,
      sortedRules,
      categories,
    ],
  );
  const selectedConsolidationSummary = useMemo(
    () =>
      resolveConsolidationSummary(
        consolidationCandidates,
        selectedConsolidationKeys,
        sortedRules.length,
      ),
    [consolidationCandidates, selectedConsolidationKeys, sortedRules.length],
  );

  const handleConfirmConsolidate = () => {
    const result = consolidateRuleGroups(
      sortedRules,
      consolidationCandidates,
      selectedConsolidationKeys,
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
        for (const r of rest) onDeleteRule(r.id);
      }
    }
    setIsConsolidateModalOpen(false);
    setApplyFeedback(
      `Consolidated ${result.mergedFrom} rules into ${result.mergedInto} multi-keyword rule${
        result.mergedInto === 1 ? "" : "s"
      }.`,
    );
  };

  const filteredConflictGroups = useMemo(() => {
    const q = conflictSearchQuery.trim().toLowerCase();
    return conflictAnalysis.groups.filter((g) =>
      matchesConflictGroupFilter(g, conflictScope, q, categoryDisplayNameMap),
    );
  }, [
    conflictAnalysis.groups,
    conflictScope,
    conflictSearchQuery,
    categoryDisplayNameMap,
  ]);
  const filteredConflictMatches = useMemo(() => {
    const q = conflictSearchQuery.trim().toLowerCase();
    return conflictAnalysis.multiMatches.filter((m) =>
      matchesConflictTxFilter(m, conflictScope, q, categoryDisplayNameMap),
    );
  }, [
    conflictAnalysis.multiMatches,
    conflictScope,
    conflictSearchQuery,
    categoryDisplayNameMap,
  ]);
  const conflictsTotalPages = Math.max(
    1,
    Math.ceil(filteredConflictMatches.length / MATCHES_PAGE_SIZE),
  );
  const safeConflictsPage = Math.min(
    Math.max(1, conflictsPage),
    conflictsTotalPages,
  );
  const displayedConflictMatches = useMemo(
    () =>
      filteredConflictMatches.slice(
        (safeConflictsPage - 1) * MATCHES_PAGE_SIZE,
        safeConflictsPage * MATCHES_PAGE_SIZE,
      ),
    [filteredConflictMatches, safeConflictsPage],
  );

  useEffect(() => {
    void conflictScope;
    void conflictViewMode;
    void conflictSearchQuery;
    void isConflictsModalOpen;
    setConflictsPage(1);
  }, [
    conflictScope,
    conflictViewMode,
    conflictSearchQuery,
    isConflictsModalOpen,
  ]);

  const handleMoveConflictRuleAbove = (
    rule: CategorizationRule,
    targetWinner: CategorizationRule,
  ) => {
    if (rule.id === targetWinner.id) return;
    if (onMoveRuleBefore) onMoveRuleBefore(rule.id, targetWinner.id);
    else onMoveRule(rule.id, "top");
    const label = getRuleKeywords(rule).slice(0, 2).join(" OR ");
    setConflictFeedback(
      `Moved rule "${label}" directly above #${targetWinner.priority} so it takes priority.`,
    );
  };

  const conflictToolbarCount =
    conflictAnalysis.conflictTxCount > 0
      ? conflictAnalysis.conflictTxCount
      : conflictAnalysis.multiMatches.length;

  return (
    <div className="space-y-3">
      <RulesHeaderToolbar
        embedded={embedded}
        showRulesInfo={showRulesInfo}
        onToggleInfo={() => setShowRulesInfo((prev) => !prev)}
        onRestoreDefaults={onRestoreDefaults}
        effectiveApplicableCount={effectiveApplicableCount}
        effectiveUncategorizedMatchCount={effectiveUncategorizedMatchCount}
        onApply={handleApplyClick}
        conflictTxCount={conflictAnalysis.conflictTxCount}
        multiMatchCount={conflictAnalysis.multiMatches.length}
        conflictToolbarCount={conflictToolbarCount}
        onOpenConflicts={() => {
          setConflictScope(
            conflictAnalysis.conflictTxCount === 0 &&
              conflictAnalysis.multiMatches.length > 0
              ? "all"
              : "conflicts",
          );
          setConflictViewMode("groups");
          setConflictSearchQuery("");
          setExpandedConflictGroupKeys(new Set());
          setConflictsPage(1);
          setConflictFeedback(null);
          setIsConflictsModalOpen(true);
        }}
        consolidationCount={consolidationCandidates.length}
        onOpenConsolidate={() => {
          setSelectedConsolidationKeys(
            new Set(consolidationCandidates.map((c) => c.groupKey)),
          );
          setExpandedCandidateKeys(new Set());
          setIsConsolidateModalOpen(true);
        }}
        onOpenAdd={() => setIsAddModalOpen(true)}
      />

      {showReviewTodo && onMarkReviewed && (
        <RulesReviewBanner onMarkReviewed={onMarkReviewed} />
      )}

      {applyFeedback && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300">
          {applyFeedback}
        </div>
      )}

      {sortedRules.length > 0 && (
        <RulesFilterBar
          isFilterExpanded={isFilterExpanded}
          onToggleExpanded={() => setIsFilterExpanded((prev) => !prev)}
          filterSummary={filterSummary}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
          filteredCount={filteredRules.length}
          totalCount={sortedRules.length}
          searchQuery={searchQuery}
          onChangeSearch={setSearchQuery}
          matchModeFilter={matchModeFilter}
          onChangeMatchMode={setMatchModeFilter}
          categories={categories}
          categoryFilter={categoryFilter}
          onChangeCategoryFilter={(next) => {
            setCategoryFilter(next);
            if (next === "__ALL__" && filterCategoryId && onClearCategoryFilter)
              onClearCategoryFilter();
          }}
        />
      )}

      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredRules.length === 0 ? (
          <RulesEmptyState
            hasAnyRules={sortedRules.length > 0}
            onOpenAdd={() => setIsAddModalOpen(true)}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredRules.map((rule) => (
              <RuleRow
                key={rule.id}
                rule={rule}
                priorityIndex={priorityIndexById.get(rule.id) ?? -1}
                totalRules={sortedRules.length}
                matchCount={matchCounts.get(rule.id) ?? 0}
                categoryName={
                  categoryDisplayNameMap.get(rule.categoryId) ?? "Uncategorized"
                }
                tagMap={tagMap}
                isKeywordsExpanded={expandedRuleKeywordIds.has(rule.id)}
                onToggleKeywordsExpanded={(id) =>
                  setExpandedRuleKeywordIds((prev) =>
                    toggleStringInSet(prev, id),
                  )
                }
                onUpdateRule={onUpdateRule}
                onEditRule={startEditingRule}
                onMoveRule={onMoveRule}
                onDeleteRule={(id) => {
                  if (editingRule?.id === id) setEditingRule(null);
                  onDeleteRule(id);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {isAddModalOpen && (
        <AddRuleModal
          keywords={keywords}
          onChangeKeywords={setKeywords}
          appliesTo={appliesTo}
          onChangeAppliesTo={setAppliesTo}
          matchType={matchType}
          onChangeMatchType={setMatchType}
          categoryId={categoryId}
          onChangeCategoryId={setCategoryId}
          tagIds={tagIds}
          onChangeTagIds={setTagIds}
          categories={categories}
          tags={tags}
          onCreateTag={onCreateTag}
          previewMatches={draftPreviewMatches}
          canSubmit={cleanedAddKeywords.length > 0 && Boolean(categoryId)}
          onClose={closeAddModal}
          onSubmit={handleCreate}
        />
      )}

      {editingRule && (
        <EditRuleModal
          aboveConflicts={isConflictsModalOpen}
          keywords={editKeywords}
          onChangeKeywords={setEditKeywords}
          keywordMatchCounts={editKeywordMatchCounts}
          appliesTo={editAppliesTo}
          onChangeAppliesTo={setEditAppliesTo}
          matchType={editMatchType}
          onChangeMatchType={setEditMatchType}
          categoryId={editCategoryId}
          onChangeCategoryId={setEditCategoryId}
          tagIds={editTagIds}
          onChangeTagIds={setEditTagIds}
          enabled={editEnabled}
          onChangeEnabled={setEditEnabled}
          categories={categories}
          tags={tags}
          onCreateTag={onCreateTag}
          previewMatches={editPreviewMatches}
          baselineMatches={editBaselineMatches}
          hasKeywords={cleanedEditKeywords.length > 0}
          onOpenMatches={() => {
            setMatchesSearchQuery("");
            setMatchesStatusFilter("all");
            setMatchesPage(1);
            setIsEditMatchesOpen(true);
          }}
          onDelete={() => {
            const targetId = editingRule.id;
            setEditingRule(null);
            onDeleteRule(targetId);
          }}
          onClose={cancelEditingRule}
          onSubmit={saveEditingRule}
        />
      )}

      {editingRule && isEditMatchesOpen && (
        <EditRuleMatchesModal
          aboveConflicts={isConflictsModalOpen}
          appliesTo={editAppliesTo}
          matchType={editMatchType}
          cleanedKeywords={cleanedEditKeywords}
          categoryId={editCategoryId}
          categoryDisplayNameMap={categoryDisplayNameMap}
          currency={currency}
          searchQuery={matchesSearchQuery}
          onChangeSearch={setMatchesSearchQuery}
          statusFilter={matchesStatusFilter}
          onChangeStatus={setMatchesStatusFilter}
          allMatchesCount={editMatchedTransactions.length}
          filteredMatchesCount={filteredEditMatches.length}
          displayedMatches={displayedEditMatches}
          netTotal={editMatchesNetTotal}
          safePage={safeMatchesPage}
          totalPages={editMatchesTotalPages}
          onPrevPage={() => setMatchesPage((p) => Math.max(1, p - 1))}
          onNextPage={() =>
            setMatchesPage((p) => Math.min(editMatchesTotalPages, p + 1))
          }
          onClose={closeEditMatches}
        />
      )}

      {isConsolidateModalOpen && (
        <ConsolidateRulesModal
          candidates={consolidationCandidates}
          totalRulesCount={sortedRules.length}
          selectedKeys={selectedConsolidationKeys}
          expandedKeys={expandedCandidateKeys}
          priorityShiftImpacts={priorityShiftImpacts}
          summary={selectedConsolidationSummary}
          categoryDisplayNameMap={categoryDisplayNameMap}
          tagMap={tagMap}
          onToggleSelectAll={() =>
            setSelectedConsolidationKeys((prev) =>
              prev.size === consolidationCandidates.length
                ? new Set()
                : new Set(consolidationCandidates.map((c) => c.groupKey)),
            )
          }
          onToggleKey={(key) =>
            setSelectedConsolidationKeys((prev) => toggleStringInSet(prev, key))
          }
          onToggleExpand={(key) =>
            setExpandedCandidateKeys((prev) => toggleStringInSet(prev, key))
          }
          onConfirm={handleConfirmConsolidate}
          onClose={closeConsolidate}
        />
      )}

      {isConflictsModalOpen && (
        <RulesConflictsModal
          conflictAnalysis={conflictAnalysis}
          conflictScope={conflictScope}
          onChangeScope={setConflictScope}
          conflictViewMode={conflictViewMode}
          onChangeViewMode={setConflictViewMode}
          conflictSearchQuery={conflictSearchQuery}
          onChangeSearch={setConflictSearchQuery}
          conflictFeedback={conflictFeedback}
          onDismissFeedback={() => setConflictFeedback(null)}
          filteredGroups={filteredConflictGroups}
          filteredMatchesCount={filteredConflictMatches.length}
          displayedMatches={displayedConflictMatches}
          expandedGroupKeys={expandedConflictGroupKeys}
          onToggleGroupExpanded={(key) =>
            setExpandedConflictGroupKeys((prev) => toggleStringInSet(prev, key))
          }
          priorityIndexById={priorityIndexById}
          totalRules={sortedRules.length}
          categoryDisplayNameMap={categoryDisplayNameMap}
          currency={currency}
          safePage={safeConflictsPage}
          totalPages={conflictsTotalPages}
          onPrevPage={() => setConflictsPage((p) => Math.max(1, p - 1))}
          onNextPage={() =>
            setConflictsPage((p) => Math.min(conflictsTotalPages, p + 1))
          }
          onMoveAbove={handleMoveConflictRuleAbove}
          onMoveDirection={(rule, direction) => {
            onMoveRule(rule.id, direction);
            setConflictFeedback(
              `Moved rule #${rule.priority} ${direction} in priority.`,
            );
          }}
          onEditRule={startEditingRule}
          onDisableRule={(rule) => {
            onUpdateRule({ ...rule, enabled: false });
            const label = getRuleKeywords(rule).slice(0, 2).join(" OR ");
            setConflictFeedback(`Disabled rule "${label}".`);
          }}
          onClose={closeConflicts}
        />
      )}
    </div>
  );
}
