import type React from "react";
import { useEffect, useId, useMemo, useState } from "react";
import type {
  FireAccount,
  FireAccountCategory,
  FireAccountTaxType,
  FireActiveDateRange,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FireSecurity,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import { getTodayIsoDate } from "../utils/fireDefaults";
import {
  buildSecurityByIdMap,
  collectInstitutions,
  formatActiveDateRange,
  getInstitutionActiveRange,
  getInstitutionKey,
  normalizeJointOwnerIds,
} from "../utils/firePortfolio";
import {
  buildHierarchyFilterSummary,
  buildHierarchyTree,
  buildNextAccountsOnSave,
  computeInactiveStats,
  type HierarchyInstitutionNode,
  type HierarchyStatusFilter,
} from "../utils/firePortfolioHierarchy";
import { FireHierarchyBySecurityView } from "./FireHierarchyBySecurityView";
import {
  HierarchyEmptyState,
  HierarchyFilteredEmptyState,
  HierarchyHeaderBar,
  InstitutionDeleteNotice,
  UnassignedAssetsPanel,
} from "./FirePortfolioHierarchyChrome";
import {
  AccountModal,
  DeleteAccountConfirmModal,
  InstitutionModal,
} from "./FirePortfolioHierarchyModals";
import {
  ActiveInstitutionPanel,
  DesktopInstitutionSidebar,
  HierarchyFilterBar,
  MobileInstitutionSwitcher,
  UNASSIGNED_KEY,
} from "./FirePortfolioHierarchySections";

interface FirePortfolioHierarchyViewProps {
  currency: string;
  portfolio: FirePortfolio;
  accounts: FireAccount[];
  institutions: string[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  people: FirePerson[];
  totalBalance: number;
  onUpdateAccounts: (accounts: FireAccount[], label?: string) => void;
  onAddInstitution: (name: string) => void;
  onRenameInstitution: (previousName: string, nextName: string) => void;
  onUpdateInstitutionRange: (
    institutionName: string,
    range: FireActiveDateRange | null,
  ) => void;
  onDeleteInstitution: (name: string) => void;
  onOpenAddAsset: (preset?: {
    institution?: string;
    accountId?: string;
    securityId?: string;
  }) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  onGoToPeople: () => void;
}

function toggleSetMember(prev: Set<string>, id: string): Set<string> {
  const next = new Set(prev);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function isRangeInvalid(from: string, to: string): boolean {
  return Boolean(from && to && to < from);
}

function resolveActiveInstitutionIndex(
  showingUnassigned: boolean,
  hierarchyNodes: HierarchyInstitutionNode[],
  selectedInstKey: string | null,
): number {
  if (showingUnassigned || hierarchyNodes.length === 0) return -1;
  if (!selectedInstKey) return 0;
  const idx = hierarchyNodes.findIndex(
    (n) => getInstitutionKey(n.institution) === selectedInstKey,
  );
  return Math.max(0, idx);
}

function resolveAccountInstitutionName(
  draft: string,
  customDraft: string,
  allInstitutions: string[],
): string {
  if (draft === "__CUSTOM__") return customDraft.trim() || "Other Institution";
  return draft.trim() || allInstitutions[0] || "Other Institution";
}

function normalizeOptionalRange(
  from: string,
  to: string,
): FireActiveDateRange | null {
  const activeFrom = from.trim() || null;
  const activeTo = to.trim() || null;
  return activeFrom || activeTo ? { activeFrom, activeTo } : null;
}

function HierarchyWorkspaceContent({
  hasAnyItems,
  viewMode,
  securities,
  securityById,
  accounts,
  currency,
  hierarchyNodes,
  unassignedAssets,
  visibleAssets,
  showingUnassigned,
  activeNode,
  activeInstIndex,
  isFiltered,
  statusFilter,
  totalInactiveCount,
  activeReferenceDate,
  hasCustomFilterOrDate,
  people,
  totalBalance,
  collapsedAccounts,
  revealedAccountNumbers,
  fmt,
  onSelectInstKey,
  onToggleAccount,
  onToggleRevealAccountNumber,
  onOpenAddInstitution,
  onOpenAddAccount,
  onOpenEditInstitution,
  onAttemptDeleteInstitution,
  onOpenAddAsset,
  onOpenEditAccount,
  onAttemptDeleteAccount,
  onOpenEditAsset,
  onDeleteAsset,
  onShowInactive,
  onResetFilters,
}: {
  hasAnyItems: boolean;
  viewMode: "account" | "security";
  securities: FireSecurity[];
  securityById: ReadonlyMap<string, FireSecurity>;
  accounts: FireAccount[];
  currency: string;
  hierarchyNodes: HierarchyInstitutionNode[];
  unassignedAssets: FirePortfolioAsset[];
  visibleAssets: FirePortfolioAsset[];
  showingUnassigned: boolean;
  activeNode: HierarchyInstitutionNode | null;
  activeInstIndex: number;
  isFiltered: boolean;
  statusFilter: HierarchyStatusFilter;
  totalInactiveCount: number;
  activeReferenceDate: string;
  hasCustomFilterOrDate: boolean;
  people: FirePerson[];
  totalBalance: number;
  collapsedAccounts: Set<string>;
  revealedAccountNumbers: Set<string>;
  fmt: (n: number) => string;
  onSelectInstKey: (key: string) => void;
  onToggleAccount: (id: string) => void;
  onToggleRevealAccountNumber: (id: string) => void;
  onOpenAddInstitution: () => void;
  onOpenAddAccount: (presetInstitution?: string) => void;
  onOpenEditInstitution: (inst: string) => void;
  onAttemptDeleteInstitution: (inst: string) => void;
  onOpenAddAsset: (preset?: {
    institution?: string;
    accountId?: string;
    securityId?: string;
  }) => void;
  onOpenEditAccount: (account: FireAccount) => void;
  onAttemptDeleteAccount: (id: string) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  onShowInactive: () => void;
  onResetFilters: () => void;
}) {
  if (!hasAnyItems && securities.length === 0) {
    return (
      <HierarchyEmptyState
        onOpenAddInstitution={onOpenAddInstitution}
        onOpenAddAccount={() => onOpenAddAccount()}
      />
    );
  }

  if (viewMode === "security") {
    if (securities.length === 0 && visibleAssets.length === 0 && isFiltered) {
      return (
        <HierarchyFilteredEmptyState
          onlyHiddenByActiveFilter={false}
          inactiveCount={totalInactiveCount}
          activeReferenceDate={activeReferenceDate}
          hasCustomFilterOrDate={hasCustomFilterOrDate}
          onShowInactive={onShowInactive}
          onReset={onResetFilters}
        />
      );
    }
    return (
      <FireHierarchyBySecurityView
        securities={securities}
        securityById={securityById}
        visibleAssets={visibleAssets}
        accounts={accounts}
        people={people}
        currency={currency}
        totalBalance={totalBalance}
        isFiltered={isFiltered}
        onOpenAddAsset={onOpenAddAsset}
        onOpenEditAsset={onOpenEditAsset}
        onDeleteAsset={onDeleteAsset}
      />
    );
  }

  if (hierarchyNodes.length === 0 && unassignedAssets.length === 0) {
    const onlyHiddenByActiveFilter =
      !isFiltered && statusFilter === "active" && totalInactiveCount > 0;
    return (
      <HierarchyFilteredEmptyState
        onlyHiddenByActiveFilter={onlyHiddenByActiveFilter}
        inactiveCount={totalInactiveCount}
        activeReferenceDate={activeReferenceDate}
        hasCustomFilterOrDate={hasCustomFilterOrDate}
        onShowInactive={onShowInactive}
        onReset={onResetFilters}
      />
    );
  }

  return (
    <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-4 lg:items-start">
      <MobileInstitutionSwitcher
        hierarchyNodes={hierarchyNodes}
        unassignedCount={unassignedAssets.length}
        showingUnassigned={showingUnassigned}
        activeInstitution={activeNode?.institution ?? null}
        totalBalance={totalBalance}
        fmt={fmt}
        onSelectKey={onSelectInstKey}
        onOpenAddInstitution={onOpenAddInstitution}
      />
      <DesktopInstitutionSidebar
        hierarchyNodes={hierarchyNodes}
        unassignedCount={unassignedAssets.length}
        showingUnassigned={showingUnassigned}
        activeInstitution={activeNode?.institution ?? null}
        totalBalance={totalBalance}
        fmt={fmt}
        onSelectKey={onSelectInstKey}
        onOpenAddInstitution={onOpenAddInstitution}
      />
      {showingUnassigned ? (
        <UnassignedAssetsPanel
          assets={unassignedAssets}
          securityById={securityById}
          totalBalance={totalBalance}
          fmt={fmt}
          onOpenEditAsset={onOpenEditAsset}
          onDeleteAsset={onDeleteAsset}
        />
      ) : (
        activeNode && (
          <ActiveInstitutionPanel
            activeNode={activeNode}
            hierarchyNodes={hierarchyNodes}
            activeInstIndex={activeInstIndex}
            people={people}
            securityById={securityById}
            totalBalance={totalBalance}
            collapsedAccounts={collapsedAccounts}
            revealedAccountNumbers={revealedAccountNumbers}
            fmt={fmt}
            onSelectInstKey={onSelectInstKey}
            onToggleAccount={onToggleAccount}
            onToggleRevealAccountNumber={onToggleRevealAccountNumber}
            onOpenAddAccount={onOpenAddAccount}
            onOpenEditInstitution={onOpenEditInstitution}
            onAttemptDeleteInstitution={onAttemptDeleteInstitution}
            onOpenAddAsset={onOpenAddAsset}
            onOpenEditAccount={onOpenEditAccount}
            onAttemptDeleteAccount={onAttemptDeleteAccount}
            onOpenEditAsset={onOpenEditAsset}
            onDeleteAsset={onDeleteAsset}
          />
        )
      )}
    </div>
  );
}

export function FirePortfolioHierarchyView({
  currency,
  portfolio,
  accounts,
  institutions,
  institutionActiveRanges,
  people,
  totalBalance,
  onUpdateAccounts,
  onAddInstitution,
  onRenameInstitution,
  onUpdateInstitutionRange,
  onDeleteInstitution,
  onOpenAddAsset,
  onOpenEditAsset,
  onDeleteAsset,
  onGoToPeople,
}: FirePortfolioHierarchyViewProps) {
  const instNameId = useId();
  const acctInstId = useId();
  const acctNameId = useId();
  const acctOwnerId = useId();
  const acctCatId = useId();
  const acctTaxId = useId();
  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const primaryPersonId = people.find((p) => p.role === "primary")?.id ?? null;

  const allInstitutions = useMemo(
    () => collectInstitutions(institutions, accounts, portfolio.assets),
    [accounts, institutions, portfolio.assets],
  );
  const [hierarchyViewMode, setHierarchyViewMode] = useState<
    "account" | "security"
  >("account");
  const [todayIso] = useState(() => getTodayIsoDate());
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOwner, setFilterOwner] = useState("__ALL__");
  const [filterType, setFilterType] = useState<
    "__ALL__" | FirePortfolioAssetType
  >("__ALL__");
  const [statusFilter, setStatusFilter] =
    useState<HierarchyStatusFilter>("all");
  const [asOfDateFilter, setAsOfDateFilter] = useState<string>(() =>
    getTodayIsoDate(),
  );
  const [selectedInstKey, setSelectedInstKey] = useState<string | null>(null);
  const [collapsedAccounts, setCollapsedAccounts] = useState<Set<string>>(
    () => new Set(),
  );
  const [revealedAccountNumbers, setRevealedAccountNumbers] = useState<
    Set<string>
  >(() => new Set());

  const [institutionModalMode, setInstitutionModalMode] = useState<
    "add" | "edit" | null
  >(null);
  const [editingInstitutionOriginal, setEditingInstitutionOriginal] = useState<
    string | null
  >(null);
  const [institutionNameDraft, setInstitutionNameDraft] = useState("");
  const [instActiveFromDraft, setInstActiveFromDraft] = useState("");
  const [instActiveToDraft, setInstActiveToDraft] = useState("");
  const [instDeleteBlockedNotice, setInstDeleteBlockedNotice] = useState<{
    name: string;
    accountCount: number;
    assetCount: number;
  } | null>(null);

  const [accountModalMode, setAccountModalMode] = useState<
    "add" | "edit" | null
  >(null);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [acctInstitutionDraft, setAcctInstitutionDraft] = useState("");
  const [acctCustomInstDraft, setAcctCustomInstDraft] = useState("");
  const [acctNameDraft, setAcctNameDraft] = useState("");
  const [acctNumberDraft, setAcctNumberDraft] = useState("");
  const [showAcctNumberDraft, setShowAcctNumberDraft] = useState(false);
  const [acctOwnerIdDraft, setAcctOwnerIdDraft] = useState("");
  const [acctJointOwnerIdsDraft, setAcctJointOwnerIdsDraft] = useState<
    string[]
  >([]);
  const [acctCategoryDraft, setAcctCategoryDraft] =
    useState<FireAccountCategory>("investment");
  const [acctTaxDraft, setAcctTaxDraft] = useState<FireAccountTaxType>("tfsa");
  const [acctActiveFromDraft, setAcctActiveFromDraft] = useState("");
  const [acctActiveToDraft, setAcctActiveToDraft] = useState("");
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(
    null,
  );

  const editingAccount =
    accounts.find((a) => a.id === editingAccountId) ?? null;
  const deletingAccount =
    accounts.find((a) => a.id === deletingAccountId) ?? null;
  const deletingAccountAssetCount = deletingAccountId
    ? portfolio.assets.filter((a) => a.accountId === deletingAccountId).length
    : 0;

  useEffect(() => {
    if (!institutionModalMode && !accountModalMode && !deletingAccountId) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setInstitutionModalMode(null);
      setEditingInstitutionOriginal(null);
      setAccountModalMode(null);
      setEditingAccountId(null);
      setDeletingAccountId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [accountModalMode, deletingAccountId, institutionModalMode]);

  const activeReferenceDate = /^\d{4}-\d{2}-\d{2}$/.test(asOfDateFilter)
    ? asOfDateFilter
    : todayIso;
  const isFiltered =
    searchQuery.trim() !== "" ||
    filterOwner !== "__ALL__" ||
    filterType !== "__ALL__";
  const hasCustomFilterOrDate =
    isFiltered || statusFilter !== "all" || activeReferenceDate !== todayIso;

  const inactiveStats = useMemo(
    () =>
      computeInactiveStats(
        allInstitutions,
        accounts,
        activeReferenceDate,
        institutionActiveRanges,
      ),
    [accounts, activeReferenceDate, allInstitutions, institutionActiveRanges],
  );
  const filterSummary = useMemo(
    () =>
      buildHierarchyFilterSummary({
        statusFilter,
        activeReferenceDate,
        todayIso,
        searchQuery,
        filterOwner,
        filterType,
        people,
      }),
    [
      activeReferenceDate,
      filterOwner,
      filterType,
      people,
      searchQuery,
      statusFilter,
      todayIso,
    ],
  );
  const securityById = useMemo(
    () => buildSecurityByIdMap(portfolio.securities),
    [portfolio.securities],
  );
  const {
    hierarchyNodes,
    unassignedAssets,
    visibleAssetCount,
    visibleAccountCount,
  } = useMemo(
    () =>
      buildHierarchyTree({
        allInstitutions,
        accounts,
        assets: portfolio.assets,
        securities: portfolio.securities,
        people,
        searchQuery,
        filterOwner,
        filterType,
        statusFilter,
        activeReferenceDate,
        institutionActiveRanges,
      }),
    [
      accounts,
      activeReferenceDate,
      allInstitutions,
      filterOwner,
      filterType,
      institutionActiveRanges,
      people,
      portfolio.assets,
      portfolio.securities,
      searchQuery,
      statusFilter,
    ],
  );
  const visibleAssets = useMemo(
    () => [
      ...hierarchyNodes.flatMap((instNode) =>
        instNode.accountNodes.flatMap((acctNode) => acctNode.assets),
      ),
      ...unassignedAssets,
    ],
    [hierarchyNodes, unassignedAssets],
  );

  const showingUnassigned =
    selectedInstKey === UNASSIGNED_KEY && unassignedAssets.length > 0;
  const activeInstIndex = resolveActiveInstitutionIndex(
    showingUnassigned,
    hierarchyNodes,
    selectedInstKey,
  );
  const activeNode =
    activeInstIndex >= 0 ? hierarchyNodes[activeInstIndex] : null;
  const activeAccountIds = activeNode
    ? activeNode.accountNodes.map((n) => n.account.id)
    : [];
  const allActiveAccountsExpanded =
    activeAccountIds.length > 0 &&
    activeAccountIds.every((id) => !collapsedAccounts.has(id));

  const instChoicesForAccountModal = useMemo(() => {
    const set = new Set(allInstitutions);
    if (editingAccount?.institution) set.add(editingAccount.institution);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allInstitutions, editingAccount?.institution]);

  const instDateRangeInvalid = isRangeInvalid(
    instActiveFromDraft,
    instActiveToDraft,
  );
  const acctDateRangeInvalid = isRangeInvalid(
    acctActiveFromDraft,
    acctActiveToDraft,
  );

  const selectedParentInstRange = useMemo(() => {
    const targetName =
      acctInstitutionDraft === "__CUSTOM__"
        ? acctCustomInstDraft.trim()
        : acctInstitutionDraft.trim();
    const range = targetName
      ? getInstitutionActiveRange(targetName, institutionActiveRanges)
      : null;
    if (!range) return null;
    const label = formatActiveDateRange(range.activeFrom, range.activeTo);
    if (!label) return null;
    return {
      name: targetName,
      label,
    };
  }, [acctCustomInstDraft, acctInstitutionDraft, institutionActiveRanges]);

  const getInstitutionUsage = (inst: string) => {
    const key = getInstitutionKey(inst);
    return {
      accountCount: accounts.filter(
        (a) => getInstitutionKey(a.institution) === key,
      ).length,
      assetCount: portfolio.assets.filter(
        (a) => getInstitutionKey(a.institution) === key,
      ).length,
    };
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setFilterOwner("__ALL__");
    setFilterType("__ALL__");
    setStatusFilter("all");
    setAsOfDateFilter(todayIso);
  };

  const handleToggleExpandAccounts = () => {
    if (activeAccountIds.length === 0) return;
    setCollapsedAccounts((prev) => {
      const next = new Set(prev);
      for (const id of activeAccountIds) {
        if (allActiveAccountsExpanded) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const openAddInstitutionModal = () => {
    setEditingInstitutionOriginal(null);
    setInstitutionNameDraft("");
    setInstActiveFromDraft("");
    setInstActiveToDraft("");
    setInstitutionModalMode("add");
  };

  const openEditInstitutionModal = (instName: string) => {
    const range = getInstitutionActiveRange(instName, institutionActiveRanges);
    setEditingInstitutionOriginal(instName);
    setInstitutionNameDraft(instName);
    setInstActiveFromDraft(range?.activeFrom ?? "");
    setInstActiveToDraft(range?.activeTo ?? "");
    setInstitutionModalMode("edit");
  };

  const closeInstitutionModal = () => {
    setInstitutionModalMode(null);
    setEditingInstitutionOriginal(null);
    setInstitutionNameDraft("");
    setInstActiveFromDraft("");
    setInstActiveToDraft("");
  };

  const handleSaveInstitutionModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = institutionNameDraft.trim();
    if (!trimmed || instDateRangeInvalid) return;
    const nextRange = normalizeOptionalRange(
      instActiveFromDraft,
      instActiveToDraft,
    );
    if (institutionModalMode === "add") {
      onAddInstitution(trimmed);
      if (nextRange) onUpdateInstitutionRange(trimmed, nextRange);
    } else if (institutionModalMode === "edit" && editingInstitutionOriginal) {
      if (trimmed !== editingInstitutionOriginal) {
        onRenameInstitution(editingInstitutionOriginal, trimmed);
      }
      onUpdateInstitutionRange(trimmed, nextRange);
    }
    setSelectedInstKey(getInstitutionKey(trimmed));
    closeInstitutionModal();
  };

  const handleAttemptDeleteInstitution = (inst: string) => {
    const { accountCount, assetCount } = getInstitutionUsage(inst);
    if (accountCount > 0 || assetCount > 0) {
      setInstDeleteBlockedNotice({ name: inst, accountCount, assetCount });
      return;
    }
    setInstDeleteBlockedNotice(null);
    if (selectedInstKey === getInstitutionKey(inst)) setSelectedInstKey(null);
    onDeleteInstitution(inst);
  };

  const openAddAccountModal = (presetInstitution?: string) => {
    setEditingAccountId(null);
    setAcctInstitutionDraft(
      presetInstitution ?? allInstitutions[0] ?? "__CUSTOM__",
    );
    setAcctCustomInstDraft("");
    setAcctNameDraft("");
    setAcctNumberDraft("");
    setShowAcctNumberDraft(false);
    setAcctOwnerIdDraft(primaryPersonId ?? "");
    setAcctJointOwnerIdsDraft([]);
    setAcctCategoryDraft("investment");
    setAcctTaxDraft("tfsa");
    setAcctActiveFromDraft("");
    setAcctActiveToDraft("");
    setAccountModalMode("add");
  };

  const openEditAccountModal = (acct: FireAccount) => {
    const instExists = allInstitutions.some(
      (i) => getInstitutionKey(i) === getInstitutionKey(acct.institution),
    );
    setEditingAccountId(acct.id);
    setAcctInstitutionDraft(
      instExists ? acct.institution : acct.institution || "__CUSTOM__",
    );
    setAcctCustomInstDraft("");
    setAcctNameDraft(acct.name);
    setAcctNumberDraft(acct.accountNumber ?? "");
    setShowAcctNumberDraft(false);
    setAcctOwnerIdDraft(acct.ownerId ?? "");
    setAcctJointOwnerIdsDraft(
      acct.ownerId ? [] : normalizeJointOwnerIds(acct.jointOwnerIds, people),
    );
    setAcctCategoryDraft(acct.category);
    setAcctTaxDraft(acct.taxType);
    setAcctActiveFromDraft(acct.activeFrom ?? "");
    setAcctActiveToDraft(acct.activeTo ?? "");
    setAccountModalMode("edit");
  };

  const closeAccountModal = () => {
    setAccountModalMode(null);
    setEditingAccountId(null);
    setShowAcctNumberDraft(false);
  };

  const handleSaveAccountModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = acctNameDraft.trim();
    if (!trimmedName || acctDateRangeInvalid || !accountModalMode) return;
    const resolvedInst = resolveAccountInstitutionName(
      acctInstitutionDraft,
      acctCustomInstDraft,
      allInstitutions,
    );
    const isKnownInst = allInstitutions.some(
      (i) => getInstitutionKey(i) === getInstitutionKey(resolvedInst),
    );
    if (resolvedInst !== "Other Institution" && !isKnownInst) {
      onAddInstitution(resolvedInst);
    }
    const resolvedOwnerId = acctOwnerIdDraft || null;
    const nextAccounts = buildNextAccountsOnSave(
      accounts,
      accountModalMode,
      editingAccountId,
      {
        name: trimmedName,
        institution: resolvedInst,
        ownerId: resolvedOwnerId,
        jointOwnerIds:
          resolvedOwnerId === null
            ? normalizeJointOwnerIds(acctJointOwnerIdsDraft, people)
            : [],
        category: acctCategoryDraft,
        taxType: acctTaxDraft,
        accountNumber: acctNumberDraft.trim() || null,
        activeFrom: acctActiveFromDraft.trim() || null,
        activeTo: acctActiveToDraft.trim() || null,
      },
    );
    onUpdateAccounts(
      nextAccounts,
      `${accountModalMode === "add" ? "Add" : "Update"} account "${trimmedName}"`,
    );
    if (accountModalMode === "add") {
      setSelectedInstKey(getInstitutionKey(resolvedInst));
    }
    closeAccountModal();
  };

  const handleAttemptDeleteAccount = (id: string) => {
    if (portfolio.assets.some((a) => a.accountId === id)) {
      setDeletingAccountId(id);
      return;
    }
    const target = accounts.find((a) => a.id === id);
    onUpdateAccounts(
      accounts.filter((a) => a.id !== id),
      `Remove account "${target?.name ?? ""}"`,
    );
  };

  const confirmDeleteAccount = () => {
    if (!deletingAccountId) return;
    const target = accounts.find((a) => a.id === deletingAccountId);
    onUpdateAccounts(
      accounts.filter((a) => a.id !== deletingAccountId),
      `Remove account "${target?.name ?? ""}"`,
    );
    setDeletingAccountId(null);
  };

  const hasAnyItems =
    allInstitutions.length > 0 ||
    accounts.length > 0 ||
    portfolio.assets.length > 0;
  const editingInstUsage = editingInstitutionOriginal
    ? getInstitutionUsage(editingInstitutionOriginal)
    : { accountCount: 0, assetCount: 0 };

  return (
    <div className="space-y-3.5">
      <HierarchyHeaderBar
        hasActiveNode={activeNode !== null}
        viewMode={hierarchyViewMode}
        onChangeViewMode={setHierarchyViewMode}
        onGoToPeople={onGoToPeople}
        onOpenAddInstitution={openAddInstitutionModal}
        onOpenAddAccount={() => openAddAccountModal(activeNode?.institution)}
        onOpenAddAsset={() =>
          onOpenAddAsset(
            activeNode ? { institution: activeNode.institution } : undefined,
          )
        }
      />

      {instDeleteBlockedNotice && (
        <InstitutionDeleteNotice
          notice={instDeleteBlockedNotice}
          onDismiss={() => setInstDeleteBlockedNotice(null)}
        />
      )}

      {hasAnyItems && (
        <HierarchyFilterBar
          isFilterExpanded={isFilterExpanded}
          filterSummary={filterSummary}
          statusFilter={statusFilter}
          activeReferenceDate={activeReferenceDate}
          todayIso={todayIso}
          searchQuery={searchQuery}
          filterOwner={filterOwner}
          filterType={filterType}
          people={people}
          totalInactiveCount={inactiveStats.totalInactiveCount}
          hasCustomFilterOrDate={hasCustomFilterOrDate}
          activeAccountCount={
            hierarchyViewMode === "account" ? activeAccountIds.length : 0
          }
          allActiveAccountsExpanded={allActiveAccountsExpanded}
          instCount={hierarchyNodes.length}
          visibleAccountCount={visibleAccountCount}
          visibleAssetCount={visibleAssetCount}
          onToggleExpanded={() => setIsFilterExpanded((prev) => !prev)}
          onChangeStatus={setStatusFilter}
          onChangeAsOfDate={setAsOfDateFilter}
          onChangeSearch={setSearchQuery}
          onChangeOwner={setFilterOwner}
          onChangeType={setFilterType}
          onReset={resetAllFilters}
          onToggleExpandAccounts={handleToggleExpandAccounts}
        />
      )}

      <HierarchyWorkspaceContent
        hasAnyItems={hasAnyItems}
        viewMode={hierarchyViewMode}
        securities={portfolio.securities ?? []}
        securityById={securityById}
        accounts={accounts}
        currency={currency}
        hierarchyNodes={hierarchyNodes}
        unassignedAssets={unassignedAssets}
        visibleAssets={visibleAssets}
        showingUnassigned={showingUnassigned}
        activeNode={activeNode}
        activeInstIndex={activeInstIndex}
        isFiltered={isFiltered}
        statusFilter={statusFilter}
        totalInactiveCount={inactiveStats.totalInactiveCount}
        activeReferenceDate={activeReferenceDate}
        hasCustomFilterOrDate={hasCustomFilterOrDate}
        people={people}
        totalBalance={totalBalance}
        collapsedAccounts={collapsedAccounts}
        revealedAccountNumbers={revealedAccountNumbers}
        fmt={fmt}
        onSelectInstKey={setSelectedInstKey}
        onToggleAccount={(id) =>
          setCollapsedAccounts((prev) => toggleSetMember(prev, id))
        }
        onToggleRevealAccountNumber={(id) =>
          setRevealedAccountNumbers((prev) => toggleSetMember(prev, id))
        }
        onOpenAddInstitution={openAddInstitutionModal}
        onOpenAddAccount={openAddAccountModal}
        onOpenEditInstitution={openEditInstitutionModal}
        onAttemptDeleteInstitution={handleAttemptDeleteInstitution}
        onOpenAddAsset={onOpenAddAsset}
        onOpenEditAccount={openEditAccountModal}
        onAttemptDeleteAccount={handleAttemptDeleteAccount}
        onOpenEditAsset={onOpenEditAsset}
        onDeleteAsset={onDeleteAsset}
        onShowInactive={() => setStatusFilter("all")}
        onResetFilters={resetAllFilters}
      />

      {institutionModalMode && (
        <InstitutionModal
          mode={institutionModalMode}
          instNameId={instNameId}
          nameDraft={institutionNameDraft}
          activeFromDraft={instActiveFromDraft}
          activeToDraft={instActiveToDraft}
          dateRangeInvalid={instDateRangeInvalid}
          editingOriginal={editingInstitutionOriginal}
          usage={editingInstUsage}
          onChangeName={setInstitutionNameDraft}
          onChangeActiveFrom={setInstActiveFromDraft}
          onChangeActiveTo={setInstActiveToDraft}
          onClose={closeInstitutionModal}
          onSave={handleSaveInstitutionModal}
          onDelete={onDeleteInstitution}
        />
      )}

      {accountModalMode && (
        <AccountModal
          mode={accountModalMode}
          editingAccount={editingAccount}
          ids={{
            instId: acctInstId,
            nameId: acctNameId,
            ownerId: acctOwnerId,
            catId: acctCatId,
            taxId: acctTaxId,
          }}
          instChoices={instChoicesForAccountModal}
          people={people}
          institutionDraft={acctInstitutionDraft}
          customInstDraft={acctCustomInstDraft}
          nameDraft={acctNameDraft}
          numberDraft={acctNumberDraft}
          showNumberDraft={showAcctNumberDraft}
          ownerIdDraft={acctOwnerIdDraft}
          jointOwnerIdsDraft={acctJointOwnerIdsDraft}
          categoryDraft={acctCategoryDraft}
          taxDraft={acctTaxDraft}
          activeFromDraft={acctActiveFromDraft}
          activeToDraft={acctActiveToDraft}
          dateRangeInvalid={acctDateRangeInvalid}
          selectedParentInstRange={selectedParentInstRange}
          onChangeInstitution={setAcctInstitutionDraft}
          onChangeCustomInst={setAcctCustomInstDraft}
          onChangeName={setAcctNameDraft}
          onChangeNumber={setAcctNumberDraft}
          onToggleShowNumber={() => setShowAcctNumberDraft((v) => !v)}
          onChangeOwnerId={setAcctOwnerIdDraft}
          onChangeJointOwnerIds={setAcctJointOwnerIdsDraft}
          onChangeCategory={setAcctCategoryDraft}
          onChangeTax={setAcctTaxDraft}
          onChangeActiveFrom={setAcctActiveFromDraft}
          onChangeActiveTo={setAcctActiveToDraft}
          onClose={closeAccountModal}
          onSave={handleSaveAccountModal}
          onDelete={handleAttemptDeleteAccount}
        />
      )}

      {deletingAccount && (
        <DeleteAccountConfirmModal
          account={deletingAccount}
          assetCount={deletingAccountAssetCount}
          onClose={() => setDeletingAccountId(null)}
          onConfirm={confirmDeleteAccount}
        />
      )}
    </div>
  );
}
