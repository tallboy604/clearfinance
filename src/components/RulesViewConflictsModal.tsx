import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  Ban,
  Eye,
  Pencil,
  Search,
  X,
} from "lucide-react";
import type { CategorizationRule } from "../types/finance";
import {
  getRuleKeywords,
  type MultiRuleTransactionMatch,
  type RuleConflictAnalysis,
  type RuleConflictGroup,
} from "../utils/categorizer";
import { formatCurrency } from "../utils/defaults";
import {
  type ConflictScope,
  type ConflictViewMode,
  formatAppliesToLabel,
  formatMatchTypeLabel,
} from "../utils/rulesViewHelpers";
import { ModalPaginationFooter } from "./RulesViewModals";
import { RuleKeywordChips } from "./RulesViewSections";

function ConflictGroupRuleRow({
  rule,
  winnerRule,
  isWinner,
  priorityIndex,
  totalRules,
  categoryName,
  onMoveAbove,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDisable,
}: {
  rule: CategorizationRule;
  winnerRule: CategorizationRule;
  isWinner: boolean;
  priorityIndex: number;
  totalRules: number;
  categoryName: string;
  onMoveAbove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onDisable: () => void;
}) {
  const ruleKeywords = getRuleKeywords(rule);
  const visibleKws = ruleKeywords.slice(0, 4);
  const disableDown = priorityIndex === -1 || priorityIndex >= totalRules - 1;

  return (
    <div className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
            {formatMatchTypeLabel(rule.matchType)}
          </span>
          <RuleKeywordChips
            prefix={`${rule.id}-c`}
            keywords={visibleKws}
            className="font-mono font-medium text-slate-900 dark:text-slate-100"
            orClassName="text-[10px] font-semibold uppercase text-slate-400"
          />
          {ruleKeywords.length > 4 && (
            <span className="text-[11px] text-slate-400">
              +{ruleKeywords.length - 4} more
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
          {rule.appliesTo !== "all" && (
            <>
              <span>{formatAppliesToLabel(rule.appliesTo)}</span>
              <span>·</span>
            </>
          )}
          <span
            className={`font-medium ${
              isWinner
                ? "text-blue-600 dark:text-blue-400"
                : "text-slate-700 dark:text-slate-300"
            }`}
          >
            → {categoryName}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 shrink-0">
        {!isWinner && (
          <button
            type="button"
            onClick={onMoveAbove}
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
          onClick={onMoveUp}
          title="Move rule up"
          aria-label={`Move rule #${rule.priority} up`}
          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disableDown}
          onClick={onMoveDown}
          title="Move rule down"
          aria-label={`Move rule #${rule.priority} down`}
          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onEdit}
          title="Edit rule"
          aria-label={`Edit rule #${rule.priority}`}
          className="min-h-[28px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          <Pencil className="w-3 h-3 shrink-0" />
          <span>Edit</span>
        </button>
        <button
          type="button"
          onClick={onDisable}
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
}

function ConflictGroupCard({
  group,
  isTxExpanded,
  priorityIndexById,
  totalRules,
  categoryDisplayNameMap,
  currency,
  onToggleExpand,
  onMoveAbove,
  onMoveDirection,
  onEditRule,
  onDisableRule,
}: {
  group: RuleConflictGroup;
  isTxExpanded: boolean;
  priorityIndexById: Map<string, number>;
  totalRules: number;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
  onToggleExpand: () => void;
  onMoveAbove: (rule: CategorizationRule, winner: CategorizationRule) => void;
  onMoveDirection: (rule: CategorizationRule, direction: "up" | "down") => void;
  onEditRule: (rule: CategorizationRule) => void;
  onDisableRule: (rule: CategorizationRule) => void;
}) {
  const winnerRule = group.rules[0];
  const sampleText = group.transactions
    .slice(0, 2)
    .map((tx) => `${tx.description} (${tx.date})`)
    .join(" · ");

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        group.hasCategoryConflict
          ? "border-amber-200 dark:border-amber-900/70 bg-amber-50/20 dark:bg-amber-950/10"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2329]"
      }`}
    >
      <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-slate-900/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className={`font-semibold ${
                group.hasCategoryConflict
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-slate-700 dark:text-slate-300"
              }`}
            >
              {group.hasCategoryConflict
                ? "Category conflict"
                : "Same-category overlap"}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {group.transactions.length.toLocaleString()} transaction
              {group.transactions.length === 1 ? "" : "s"}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              {group.rules.length} matching rules
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            e.g. {sampleText}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isTxExpanded}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          <Eye className="w-3 h-3 shrink-0" />
          <span>
            {isTxExpanded
              ? "Hide transactions"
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
                      ? (categoryDisplayNameMap.get(tx.categoryId) ??
                        "Unknown Category")
                      : "Uncategorized"}
                  </td>
                  <td
                    className={`py-1.5 pl-2 pr-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.amount > 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {formatCurrency(tx.amount, currency, { showPlus: true })}
                  </td>
                </tr>
              ))}
              {group.transactions.length > 100 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-1.5 px-3.5 text-center text-slate-400 dark:text-slate-500"
                  >
                    Showing first 100 of{" "}
                    {group.transactions.length.toLocaleString()} transactions
                    (use Transactions tab to browse all)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-[#161D22]">
        {group.rules.map((rule, idx) => (
          <ConflictGroupRuleRow
            key={rule.id}
            rule={rule}
            winnerRule={winnerRule}
            isWinner={idx === 0}
            priorityIndex={priorityIndexById.get(rule.id) ?? -1}
            totalRules={totalRules}
            categoryName={
              categoryDisplayNameMap.get(rule.categoryId) ?? "Uncategorized"
            }
            onMoveAbove={() => onMoveAbove(rule, winnerRule)}
            onMoveUp={() => onMoveDirection(rule, "up")}
            onMoveDown={() => onMoveDirection(rule, "down")}
            onEdit={() => onEditRule(rule)}
            onDisable={() => onDisableRule(rule)}
          />
        ))}
      </div>
    </div>
  );
}

function ConflictTransactionsTable({
  displayedMatches,
  filteredCount,
  safePage,
  totalPages,
  categoryDisplayNameMap,
  currency,
  onMoveAbove,
  onEditRule,
  onPrevPage,
  onNextPage,
}: {
  displayedMatches: MultiRuleTransactionMatch[];
  filteredCount: number;
  safePage: number;
  totalPages: number;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
  onMoveAbove: (rule: CategorizationRule, winner: CategorizationRule) => void;
  onEditRule: (rule: CategorizationRule) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}) {
  return (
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
            <th className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
              Amount
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {displayedMatches.map((entry) => {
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
                        {getRuleKeywords(winner).join(" OR ")}
                      </p>
                      <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                        →{" "}
                        {categoryDisplayNameMap.get(winner.categoryId) ??
                          "Uncategorized"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditRule(winner)}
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
                            {getRuleKeywords(rule).join(" OR ")}
                          </span>
                          <span
                            className={`text-[11px] block ${
                              differs
                                ? "text-amber-700 dark:text-amber-300 font-medium"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            →{" "}
                            {categoryDisplayNameMap.get(rule.categoryId) ??
                              "Uncategorized"}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMoveAbove(rule, winner)}
                            title={`Move rule #${rule.priority} above #${winner.priority}`}
                            aria-label={`Move rule #${rule.priority} above #${winner.priority}`}
                            className="p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <ArrowUpToLine className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditRule(rule)}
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
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-slate-900 dark:text-slate-100"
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

      {totalPages > 1 && (
        <ModalPaginationFooter
          safePage={safePage}
          totalPages={totalPages}
          totalItems={filteredCount}
          onPrev={onPrevPage}
          onNext={onNextPage}
        />
      )}
    </>
  );
}

function ConflictEmptyFilteredState({
  title,
  showSameCategorySwitch,
  sameCategoryOverlapTxCount,
  onSwitchToAll,
}: {
  title: string;
  showSameCategorySwitch: boolean;
  sameCategoryOverlapTxCount: number;
  onSwitchToAll: () => void;
}) {
  return (
    <div className="p-8 text-center space-y-2">
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
        {title}
      </p>
      {showSameCategorySwitch && (
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {sameCategoryOverlapTxCount.toLocaleString()} transaction
          {sameCategoryOverlapTxCount === 1 ? "" : "s"} match multiple rules
          that assign the same category. Switch to{" "}
          <button
            type="button"
            onClick={onSwitchToAll}
            className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
          >
            All Multi-Rule
          </button>{" "}
          to inspect them.
        </p>
      )}
    </div>
  );
}

function ConflictsModalControls({
  conflictAnalysis,
  conflictScope,
  onChangeScope,
  conflictViewMode,
  onChangeViewMode,
  conflictSearchQuery,
  onChangeSearch,
  filteredGroupsCount,
  filteredMatchesCount,
}: {
  conflictAnalysis: RuleConflictAnalysis;
  conflictScope: ConflictScope;
  onChangeScope: (s: ConflictScope) => void;
  conflictViewMode: ConflictViewMode;
  onChangeViewMode: (m: ConflictViewMode) => void;
  conflictSearchQuery: string;
  onChangeSearch: (q: string) => void;
  filteredGroupsCount: number;
  filteredMatchesCount: number;
}) {
  const activeTabClass =
    "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-xs";
  const idleTabClass =
    "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100";

  return (
    <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeScope("conflicts")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              conflictScope === "conflicts" ? activeTabClass : idleTabClass
            }`}
          >
            Category Conflicts (
            {conflictAnalysis.conflictTxCount.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => onChangeScope("all")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              conflictScope === "all" ? activeTabClass : idleTabClass
            }`}
          >
            All Multi-Rule (
            {conflictAnalysis.multiMatches.length.toLocaleString()})
          </button>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeViewMode("groups")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              conflictViewMode === "groups" ? activeTabClass : idleTabClass
            }`}
          >
            By Rule Group ({filteredGroupsCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode("transactions")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              conflictViewMode === "transactions"
                ? activeTabClass
                : idleTabClass
            }`}
          >
            Transactions ({filteredMatchesCount.toLocaleString()})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={conflictSearchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
          placeholder="Filter conflicts by rule keyword, category, or transaction…"
          aria-label="Filter rule conflicts"
          className="w-full min-h-[34px] pl-8.5 pr-3 py-1 text-xs bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
      </div>
    </div>
  );
}

function ConflictsModalBody({
  conflictAnalysis,
  conflictScope,
  conflictViewMode,
  filteredGroups,
  filteredMatchesCount,
  displayedMatches,
  expandedGroupKeys,
  priorityIndexById,
  totalRules,
  categoryDisplayNameMap,
  currency,
  safePage,
  totalPages,
  onChangeScope,
  onToggleGroupExpanded,
  onPrevPage,
  onNextPage,
  onMoveAbove,
  onMoveDirection,
  onEditRule,
  onDisableRule,
}: {
  conflictAnalysis: RuleConflictAnalysis;
  conflictScope: ConflictScope;
  conflictViewMode: ConflictViewMode;
  filteredGroups: RuleConflictGroup[];
  filteredMatchesCount: number;
  displayedMatches: MultiRuleTransactionMatch[];
  expandedGroupKeys: Set<string>;
  priorityIndexById: Map<string, number>;
  totalRules: number;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
  safePage: number;
  totalPages: number;
  onChangeScope: (s: ConflictScope) => void;
  onToggleGroupExpanded: (key: string) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onMoveAbove: (rule: CategorizationRule, winner: CategorizationRule) => void;
  onMoveDirection: (rule: CategorizationRule, direction: "up" | "down") => void;
  onEditRule: (rule: CategorizationRule) => void;
  onDisableRule: (rule: CategorizationRule) => void;
}) {
  const showSameCategorySwitch =
    conflictScope === "conflicts" &&
    conflictAnalysis.sameCategoryOverlapTxCount > 0;
  const noConflicts =
    conflictScope === "conflicts" && conflictAnalysis.conflictTxCount === 0;

  if (conflictViewMode === "groups") {
    if (filteredGroups.length === 0) {
      return (
        <ConflictEmptyFilteredState
          title={
            noConflicts
              ? "No category conflicts found"
              : "No conflict groups match your current filter"
          }
          showSameCategorySwitch={showSameCategorySwitch}
          sameCategoryOverlapTxCount={
            conflictAnalysis.sameCategoryOverlapTxCount
          }
          onSwitchToAll={() => onChangeScope("all")}
        />
      );
    }
    return (
      <div className="p-3 sm:p-4 space-y-3">
        {filteredGroups.map((group) => (
          <ConflictGroupCard
            key={group.groupKey}
            group={group}
            isTxExpanded={expandedGroupKeys.has(group.groupKey)}
            priorityIndexById={priorityIndexById}
            totalRules={totalRules}
            categoryDisplayNameMap={categoryDisplayNameMap}
            currency={currency}
            onToggleExpand={() => onToggleGroupExpanded(group.groupKey)}
            onMoveAbove={onMoveAbove}
            onMoveDirection={onMoveDirection}
            onEditRule={onEditRule}
            onDisableRule={onDisableRule}
          />
        ))}
      </div>
    );
  }

  if (filteredMatchesCount === 0) {
    return (
      <ConflictEmptyFilteredState
        title={
          noConflicts
            ? "No conflicting transactions found"
            : "No transactions match your current filter"
        }
        showSameCategorySwitch={showSameCategorySwitch}
        sameCategoryOverlapTxCount={conflictAnalysis.sameCategoryOverlapTxCount}
        onSwitchToAll={() => onChangeScope("all")}
      />
    );
  }

  return (
    <ConflictTransactionsTable
      displayedMatches={displayedMatches}
      filteredCount={filteredMatchesCount}
      safePage={safePage}
      totalPages={totalPages}
      categoryDisplayNameMap={categoryDisplayNameMap}
      currency={currency}
      onMoveAbove={onMoveAbove}
      onEditRule={onEditRule}
      onPrevPage={onPrevPage}
      onNextPage={onNextPage}
    />
  );
}

export function RulesConflictsModal({
  conflictAnalysis,
  conflictScope,
  onChangeScope,
  conflictViewMode,
  onChangeViewMode,
  conflictSearchQuery,
  onChangeSearch,
  conflictFeedback,
  onDismissFeedback,
  filteredGroups,
  filteredMatchesCount,
  displayedMatches,
  expandedGroupKeys,
  onToggleGroupExpanded,
  priorityIndexById,
  totalRules,
  categoryDisplayNameMap,
  currency,
  safePage,
  totalPages,
  onPrevPage,
  onNextPage,
  onMoveAbove,
  onMoveDirection,
  onEditRule,
  onDisableRule,
  onClose,
}: {
  conflictAnalysis: RuleConflictAnalysis;
  conflictScope: ConflictScope;
  onChangeScope: (s: ConflictScope) => void;
  conflictViewMode: ConflictViewMode;
  onChangeViewMode: (m: ConflictViewMode) => void;
  conflictSearchQuery: string;
  onChangeSearch: (q: string) => void;
  conflictFeedback: string | null;
  onDismissFeedback: () => void;
  filteredGroups: RuleConflictGroup[];
  filteredMatchesCount: number;
  displayedMatches: MultiRuleTransactionMatch[];
  expandedGroupKeys: Set<string>;
  onToggleGroupExpanded: (key: string) => void;
  priorityIndexById: Map<string, number>;
  totalRules: number;
  categoryDisplayNameMap: Map<string, string>;
  currency: string;
  safePage: number;
  totalPages: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onMoveAbove: (rule: CategorizationRule, winner: CategorizationRule) => void;
  onMoveDirection: (rule: CategorizationRule, direction: "up" | "down") => void;
  onEditRule: (rule: CategorizationRule) => void;
  onDisableRule: (rule: CategorizationRule) => void;
  onClose: () => void;
}) {
  const iconToneClass =
    conflictAnalysis.conflictTxCount > 0
      ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900/60 text-amber-700 dark:text-amber-400"
      : "bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rule-conflicts-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconToneClass}`}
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
                Transactions matching multiple active rules. Because rules are
                evaluated top to bottom, the first matching rule wins — reorder,
                edit, or disable rules below.
              </p>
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

        {conflictFeedback && (
          <div className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-300 flex items-center justify-between gap-2 shrink-0">
            <span>{conflictFeedback}</span>
            <button
              type="button"
              onClick={onDismissFeedback}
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
              Every transaction currently matches at most one enabled automation
              rule, so there are no rule priority conflicts.
            </p>
          </div>
        ) : (
          <>
            <ConflictsModalControls
              conflictAnalysis={conflictAnalysis}
              conflictScope={conflictScope}
              onChangeScope={onChangeScope}
              conflictViewMode={conflictViewMode}
              onChangeViewMode={onChangeViewMode}
              conflictSearchQuery={conflictSearchQuery}
              onChangeSearch={onChangeSearch}
              filteredGroupsCount={filteredGroups.length}
              filteredMatchesCount={filteredMatchesCount}
            />
            <div className="flex-1 overflow-y-auto thin-scrollbar">
              <ConflictsModalBody
                conflictAnalysis={conflictAnalysis}
                conflictScope={conflictScope}
                conflictViewMode={conflictViewMode}
                filteredGroups={filteredGroups}
                filteredMatchesCount={filteredMatchesCount}
                displayedMatches={displayedMatches}
                expandedGroupKeys={expandedGroupKeys}
                priorityIndexById={priorityIndexById}
                totalRules={totalRules}
                categoryDisplayNameMap={categoryDisplayNameMap}
                currency={currency}
                safePage={safePage}
                totalPages={totalPages}
                onChangeScope={onChangeScope}
                onToggleGroupExpanded={onToggleGroupExpanded}
                onPrevPage={onPrevPage}
                onNextPage={onNextPage}
                onMoveAbove={onMoveAbove}
                onMoveDirection={onMoveDirection}
                onEditRule={onEditRule}
                onDisableRule={onDisableRule}
              />
            </div>
          </>
        )}

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Changes apply immediately with Undo support.
          </span>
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
