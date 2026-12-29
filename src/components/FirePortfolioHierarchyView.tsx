import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  FireAccount,
  FireAccountCategory,
  FireAccountTaxType,
  FireActiveDateRange,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
} from '../types/fire';
import { formatCurrency, generateId, maskAccountNumber } from '../utils/defaults';
import {
  FIRE_ACCOUNT_CATEGORY_OPTIONS,
  FIRE_ACCOUNT_TAX_OPTIONS,
  FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS,
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from '../utils/fireDefaults';
import {
  collectInstitutions,
  formatActiveDateRange,
  formatShortActiveStatusLabel,
  getActiveRangeStatus,
  getAssetClassAllocationBreakdown,
  getEffectiveAccountActiveStatus,
  getGeographyAllocationBreakdown,
  getInstitutionActiveRange,
  getInstitutionKey,
  getOwnerDisplayName,
  normalizeJointOwnerIds,
} from '../utils/firePortfolio';
import { PersonBadge, PersonIcon } from './PersonBadge';

function getAccountCategoryLabel(category: FireAccountCategory): string {
  return FIRE_ACCOUNT_CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ?? category;
}

function getAccountTaxLabel(taxType: FireAccountTaxType): string {
  return FIRE_ACCOUNT_TAX_OPTIONS.find((opt) => opt.value === taxType)?.label ?? taxType;
}

function renderAccountIcon(category: FireAccountCategory) {
  if (category === 'investment') {
    return <Landmark className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
  }
  if (category === 'cash') {
    return <PiggyBank className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
  }
  return <Wallet className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
}

function getAccountSurfaceClasses(isActive: boolean): {
  container: string;
  header: string;
  iconBadge: string;
} {
  if (!isActive) {
    return {
      container:
        'rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/25 opacity-75',
      header: 'border-b border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30',
      iconBadge: 'bg-slate-200/70 dark:bg-slate-800',
    };
  }
  return {
    container:
      'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] shadow-xs',
    header: 'border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/35',
    iconBadge: 'bg-slate-100 dark:bg-slate-800',
  };
}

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
  onUpdateInstitutionRange: (institutionName: string, range: FireActiveDateRange | null) => void;
  onDeleteInstitution: (name: string) => void;
  onOpenAddAsset: (preset?: { institution?: string; accountId?: string }) => void;
  onOpenEditAsset: (asset: FirePortfolioAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  onGoToPeople: () => void;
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
  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });
  const primaryPersonId = people.find((p) => p.role === 'primary')?.id ?? null;

  const allInstitutions = useMemo(
    () => collectInstitutions(institutions, accounts, portfolio.assets),
    [accounts, institutions, portfolio.assets]
  );

  // Filters
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOwner, setFilterOwner] = useState('__ALL__');
  const [filterType, setFilterType] = useState<'__ALL__' | FirePortfolioAssetType>('__ALL__');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'inactive'>('all');
  const [asOfDateFilter, setAsOfDateFilter] = useState<string>(() => getTodayIsoDate());

  // Selected FI switcher state (single-FI view)
  const [selectedInstKey, setSelectedInstKey] = useState<string | null>(null);
  const [collapsedAccounts, setCollapsedAccounts] = useState<Set<string>>(() => new Set());

  // Institution modal state
  const [institutionModalMode, setInstitutionModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingInstitutionOriginal, setEditingInstitutionOriginal] = useState<string | null>(null);
  const [institutionNameDraft, setInstitutionNameDraft] = useState('');
  const [instActiveFromDraft, setInstActiveFromDraft] = useState('');
  const [instActiveToDraft, setInstActiveToDraft] = useState('');
  const [instDeleteBlockedNotice, setInstDeleteBlockedNotice] = useState<{
    name: string;
    accountCount: number;
    assetCount: number;
  } | null>(null);

  // Account modal state
  const [accountModalMode, setAccountModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [acctInstitutionDraft, setAcctInstitutionDraft] = useState('');
  const [acctCustomInstDraft, setAcctCustomInstDraft] = useState('');
  const [acctNameDraft, setAcctNameDraft] = useState('');
  const [acctNumberDraft, setAcctNumberDraft] = useState('');
  const [showAcctNumberDraft, setShowAcctNumberDraft] = useState(false);
  const [acctOwnerIdDraft, setAcctOwnerIdDraft] = useState('');
  const [acctJointOwnerIdsDraft, setAcctJointOwnerIdsDraft] = useState<string[]>([]);
  const [acctCategoryDraft, setAcctCategoryDraft] = useState<FireAccountCategory>('investment');
  const [acctTaxDraft, setAcctTaxDraft] = useState<FireAccountTaxType>('tfsa');
  const [acctActiveFromDraft, setAcctActiveFromDraft] = useState('');
  const [acctActiveToDraft, setAcctActiveToDraft] = useState('');

  // Revealed account numbers (default all masked to last 4 digits)
  const [revealedAccountNumbers, setRevealedAccountNumbers] = useState<Set<string>>(() => new Set());
  const toggleRevealAccountNumber = (accountId: string) => {
    setRevealedAccountNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  };

  // Account delete confirm modal (when assets reference it)
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null);

  const editingAccount = useMemo(
    () => (editingAccountId ? accounts.find((a) => a.id === editingAccountId) ?? null : null),
    [accounts, editingAccountId]
  );

  const deletingAccount = useMemo(
    () => (deletingAccountId ? accounts.find((a) => a.id === deletingAccountId) ?? null : null),
    [accounts, deletingAccountId]
  );

  const deletingAccountAssetCount = useMemo(
    () =>
      deletingAccountId
        ? portfolio.assets.filter((a) => a.accountId === deletingAccountId).length
        : 0,
    [deletingAccountId, portfolio.assets]
  );

  // Escape dismissal for local modals
  useEffect(() => {
    if (!institutionModalMode && !accountModalMode && !deletingAccountId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInstitutionModalMode(null);
        setEditingInstitutionOriginal(null);
        setAccountModalMode(null);
        setEditingAccountId(null);
        setDeletingAccountId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [accountModalMode, deletingAccountId, institutionModalMode]);

  const activeReferenceDate = /^\d{4}-\d{2}-\d{2}$/.test(asOfDateFilter) ? asOfDateFilter : todayIso;

  const isFiltered =
    searchQuery.trim() !== '' ||
    filterOwner !== '__ALL__' ||
    filterType !== '__ALL__';

  const hasCustomFilterOrDate =
    isFiltered || statusFilter !== 'all' || activeReferenceDate !== todayIso;

  const inactiveStats = useMemo(() => {
    let inactiveInstCount = 0;
    for (const instName of allInstitutions) {
      const range = getInstitutionActiveRange(instName, institutionActiveRanges);
      if (range && getActiveRangeStatus(activeReferenceDate, range.activeFrom, range.activeTo) !== 'active') {
        inactiveInstCount += 1;
      }
    }
    let inactiveAccountCount = 0;
    for (const acct of accounts) {
      const eff = getEffectiveAccountActiveStatus(acct, activeReferenceDate, institutionActiveRanges);
      if (!eff.isActive) {
        inactiveAccountCount += 1;
      }
    }
    return {
      inactiveInstCount,
      inactiveAccountCount,
      totalInactiveCount: inactiveInstCount + inactiveAccountCount,
    };
  }, [accounts, activeReferenceDate, allInstitutions, institutionActiveRanges]);

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (statusFilter === 'active') {
      parts.push(
        activeReferenceDate === todayIso ? 'Active today' : `Active on ${activeReferenceDate}`
      );
    } else if (statusFilter === 'inactive') {
      parts.push(
        activeReferenceDate === todayIso ? 'Inactive today' : `Inactive on ${activeReferenceDate}`
      );
    } else {
      parts.push('All statuses');
    }
    if (searchQuery.trim()) parts.push(`"${searchQuery.trim()}"`);
    if (filterOwner === '__JOINT__') parts.push('Joint');
    else if (filterOwner !== '__ALL__') parts.push(getOwnerDisplayName(filterOwner, people));
    if (filterType !== '__ALL__') parts.push(getPortfolioAssetTypeLabel(filterType));
    return parts.join(' · ');
  }, [activeReferenceDate, filterOwner, filterType, people, searchQuery, statusFilter, todayIso]);

  // Build hierarchical tree: FI -> Accounts -> Assets (+ unlinked assets)
  const { hierarchyNodes, unassignedAssets, visibleAssetCount, visibleAccountCount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const accountIdSet = new Set(accounts.map((a) => a.id));

    const assetsByAccountId = new Map<string, FirePortfolioAsset[]>();
    const unlinked: FirePortfolioAsset[] = [];

    for (const asset of portfolio.assets) {
      if (asset.accountId && accountIdSet.has(asset.accountId)) {
        const list = assetsByAccountId.get(asset.accountId) ?? [];
        list.push(asset);
        assetsByAccountId.set(asset.accountId, list);
      } else {
        unlinked.push(asset);
      }
    }

    const assetMatchesFilters = (asset: FirePortfolioAsset): boolean => {
      if (filterOwner === '__JOINT__' && asset.ownerId !== null) return false;
      if (filterOwner !== '__ALL__' && filterOwner !== '__JOINT__') {
        const matchesSingle = asset.ownerId === filterOwner;
        const matchesJoint =
          asset.ownerId === null && Boolean(asset.jointOwnerIds?.includes(filterOwner));
        if (!matchesSingle && !matchesJoint) {
          return false;
        }
      }
      if (filterType !== '__ALL__' && asset.type !== filterType) return false;
      if (q) {
        const ownerName = getOwnerDisplayName(
          asset.ownerId,
          people,
          asset.ownerId === null ? asset.jointOwnerIds : undefined
        ).toLowerCase();
        const typeLabel = getPortfolioAssetTypeLabel(asset.type).toLowerCase();
        const classMatch = (asset.allocations ?? []).some((al) => {
          const ac = STANDARD_ASSET_CLASSES.find((c) => c.id === al.assetClassId);
          return (
            ac?.name.toLowerCase().includes(q) || ac?.shortName.toLowerCase().includes(q)
          );
        });
        const geoMatch = (asset.geographyAllocations ?? []).some((geo) => {
          const def = STANDARD_GEOGRAPHIES.find((g) => g.id === geo.geographyId);
          return (
            def?.name.toLowerCase().includes(q) || def?.shortName.toLowerCase().includes(q)
          );
        });
        return (
          asset.name.toLowerCase().includes(q) ||
          asset.institution.toLowerCase().includes(q) ||
          ownerName.includes(q) ||
          typeLabel.includes(q) ||
          classMatch ||
          geoMatch
        );
      }
      return true;
    };

    const accountMatchesSearch = (acct: FireAccount): boolean => {
      if (filterOwner === '__JOINT__' && acct.ownerId !== null && acct.ownerId !== undefined) {
        return false;
      }
      if (filterOwner !== '__ALL__' && filterOwner !== '__JOINT__') {
        const matchesSingle = (acct.ownerId ?? null) === filterOwner;
        const matchesJoint =
          (acct.ownerId ?? null) === null && Boolean(acct.jointOwnerIds?.includes(filterOwner));
        if (!matchesSingle && !matchesJoint) {
          return false;
        }
      }
      if (filterType !== '__ALL__') return false;
      if (!q) return true;
      const ownerName = getOwnerDisplayName(
        acct.ownerId ?? null,
        people,
        acct.ownerId ? undefined : acct.jointOwnerIds
      ).toLowerCase();
      const taxLabel = getAccountTaxLabel(acct.taxType).toLowerCase();
      const maskedLast4 = acct.accountNumber ? maskAccountNumber(acct.accountNumber).toLowerCase() : '';
      return (
        acct.name.toLowerCase().includes(q) ||
        acct.institution.toLowerCase().includes(q) ||
        ownerName.includes(q) ||
        taxLabel.includes(q) ||
        Boolean(maskedLast4 && maskedLast4.includes(q))
      );
    };

    let totalVisAssets = 0;
    let totalVisAccounts = 0;

    const nodes = allInstitutions
      .map((instName) => {
        const instKey = getInstitutionKey(instName);
        const instRange = getInstitutionActiveRange(instName, institutionActiveRanges);
        const instStatus = getActiveRangeStatus(
          activeReferenceDate,
          instRange?.activeFrom,
          instRange?.activeTo
        );
        const instIsActive = instStatus === 'active';

        const instAccounts = accounts
          .filter((a) => getInstitutionKey(a.institution) === instKey)
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

        const accountNodes = instAccounts
          .map((acct) => {
            const activeStatus = getEffectiveAccountActiveStatus(
              acct,
              activeReferenceDate,
              institutionActiveRanges
            );
            if (statusFilter === 'active' && !activeStatus.isActive) return null;
            if (statusFilter === 'inactive' && activeStatus.isActive) return null;

            const acctAssets = (assetsByAccountId.get(acct.id) ?? []).sort((a, b) =>
              a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
            );
            const matchingAssets = isFiltered ? acctAssets.filter(assetMatchesFilters) : acctAssets;
            const showAccount = !isFiltered || matchingAssets.length > 0 || accountMatchesSearch(acct);
            if (!showAccount) return null;

            const accountTotal = acctAssets.reduce((sum, a) => sum + Math.max(0, a.value), 0);
            totalVisAccounts += 1;
            totalVisAssets += matchingAssets.length;

            return {
              account: acct,
              assets: matchingAssets,
              totalAssetCount: acctAssets.length,
              totalValue: accountTotal,
              activeStatus,
            };
          })
          .filter((n): n is NonNullable<typeof n> => n !== null)
          .sort(
            (a, b) =>
              (a.activeStatus.status === 'inactive' ? 1 : 0) -
                (b.activeStatus.status === 'inactive' ? 1 : 0) ||
              a.account.name.localeCompare(b.account.name, undefined, { sensitivity: 'base' })
          );

        if (statusFilter === 'active' && !instIsActive) {
          return null;
        }
        if (statusFilter === 'inactive' && instIsActive && accountNodes.length === 0) {
          return null;
        }

        const instMatchesFilter =
          !isFiltered ||
          (filterOwner === '__ALL__' &&
            filterType === '__ALL__' &&
            q !== '' &&
            instName.toLowerCase().includes(q));

        if (accountNodes.length === 0 && !instMatchesFilter) {
          return null;
        }

        const fullInstTotal = instAccounts.reduce((sum, acct) => {
          const list = assetsByAccountId.get(acct.id) ?? [];
          return sum + list.reduce((s, a) => s + Math.max(0, a.value), 0);
        }, 0);
        const fullInstAssetCount = instAccounts.reduce(
          (sum, acct) => sum + (assetsByAccountId.get(acct.id)?.length ?? 0),
          0
        );

        return {
          institution: instName,
          instRange,
          instStatus,
          accountNodes,
          totalAccountCount: instAccounts.length,
          totalAssetCount: fullInstAssetCount,
          totalValue: fullInstTotal,
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    const visibleUnassigned =
      statusFilter === 'inactive'
        ? []
        : isFiltered
        ? unlinked.filter(assetMatchesFilters)
        : unlinked;
    totalVisAssets += visibleUnassigned.length;

    return {
      hierarchyNodes: nodes,
      unassignedAssets: visibleUnassigned,
      visibleAssetCount: totalVisAssets,
      visibleAccountCount: totalVisAccounts,
    };
  }, [
    accounts,
    activeReferenceDate,
    allInstitutions,
    filterOwner,
    filterType,
    institutionActiveRanges,
    isFiltered,
    people,
    portfolio.assets,
    searchQuery,
    statusFilter,
  ]);

  // Resolve currently active FI (or unassigned sentinel)
  const UNASSIGNED_KEY = '__UNASSIGNED__';
  const showingUnassigned = selectedInstKey === UNASSIGNED_KEY && unassignedAssets.length > 0;

  const activeInstIndex = useMemo(() => {
    if (showingUnassigned || hierarchyNodes.length === 0) return -1;
    if (selectedInstKey) {
      const idx = hierarchyNodes.findIndex(
        (node) => getInstitutionKey(node.institution) === selectedInstKey
      );
      if (idx !== -1) return idx;
    }
    return 0;
  }, [hierarchyNodes, selectedInstKey, showingUnassigned]);

  const activeNode = activeInstIndex >= 0 ? hierarchyNodes[activeInstIndex] : null;

  const toggleAccount = (accountId: string) => {
    setCollapsedAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  };

  const activeAccountIds = useMemo(
    () => (activeNode ? activeNode.accountNodes.map((n) => n.account.id) : []),
    [activeNode]
  );

  const allActiveAccountsExpanded = useMemo(
    () =>
      activeAccountIds.length > 0 &&
      activeAccountIds.every((id) => !collapsedAccounts.has(id)),
    [activeAccountIds, collapsedAccounts]
  );

  const handleToggleExpandAccounts = () => {
    if (activeAccountIds.length === 0) return;
    setCollapsedAccounts((prev) => {
      const next = new Set(prev);
      if (allActiveAccountsExpanded) {
        for (const id of activeAccountIds) next.add(id);
      } else {
        for (const id of activeAccountIds) next.delete(id);
      }
      return next;
    });
  };

  // --- Institution Modal Handlers ---
  const openAddInstitutionModal = () => {
    setEditingInstitutionOriginal(null);
    setInstitutionNameDraft('');
    setInstActiveFromDraft('');
    setInstActiveToDraft('');
    setInstitutionModalMode('add');
  };

  const openEditInstitutionModal = (instName: string) => {
    const existingRange = getInstitutionActiveRange(instName, institutionActiveRanges);
    setEditingInstitutionOriginal(instName);
    setInstitutionNameDraft(instName);
    setInstActiveFromDraft(existingRange?.activeFrom ?? '');
    setInstActiveToDraft(existingRange?.activeTo ?? '');
    setInstitutionModalMode('edit');
  };

  const closeInstitutionModal = () => {
    setInstitutionModalMode(null);
    setEditingInstitutionOriginal(null);
    setInstitutionNameDraft('');
    setInstActiveFromDraft('');
    setInstActiveToDraft('');
  };

  const instDateRangeInvalid = Boolean(
    instActiveFromDraft && instActiveToDraft && instActiveToDraft < instActiveFromDraft
  );

  const getInstitutionUsage = (inst: string) => {
    const key = getInstitutionKey(inst);
    const accountCount = accounts.filter((a) => getInstitutionKey(a.institution) === key).length;
    const assetCount = portfolio.assets.filter(
      (a) => getInstitutionKey(a.institution) === key
    ).length;
    return { accountCount, assetCount };
  };

  const handleSaveInstitutionModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = institutionNameDraft.trim();
    if (!trimmed || instDateRangeInvalid) return;
    const activeFrom = instActiveFromDraft.trim() || null;
    const activeTo = instActiveToDraft.trim() || null;
    const nextRange = activeFrom || activeTo ? { activeFrom, activeTo } : null;

    if (institutionModalMode === 'add') {
      onAddInstitution(trimmed);
      if (nextRange) {
        onUpdateInstitutionRange(trimmed, nextRange);
      }
      setSelectedInstKey(getInstitutionKey(trimmed));
    } else if (institutionModalMode === 'edit' && editingInstitutionOriginal) {
      if (trimmed !== editingInstitutionOriginal) {
        onRenameInstitution(editingInstitutionOriginal, trimmed);
      }
      onUpdateInstitutionRange(trimmed, nextRange);
      setSelectedInstKey(getInstitutionKey(trimmed));
    }
    closeInstitutionModal();
  };

  const handleAttemptDeleteInstitution = (inst: string) => {
    const { accountCount, assetCount } = getInstitutionUsage(inst);
    if (accountCount > 0 || assetCount > 0) {
      setInstDeleteBlockedNotice({ name: inst, accountCount, assetCount });
      return;
    }
    setInstDeleteBlockedNotice(null);
    if (selectedInstKey === getInstitutionKey(inst)) {
      setSelectedInstKey(null);
    }
    onDeleteInstitution(inst);
  };

  // --- Account Modal Handlers ---
  const openAddAccountModal = (presetInstitution?: string) => {
    setEditingAccountId(null);
    setAcctInstitutionDraft(presetInstitution ?? allInstitutions[0] ?? '__CUSTOM__');
    setAcctCustomInstDraft('');
    setAcctNameDraft('');
    setAcctNumberDraft('');
    setShowAcctNumberDraft(false);
    setAcctOwnerIdDraft(primaryPersonId ?? '');
    setAcctJointOwnerIdsDraft([]);
    setAcctCategoryDraft('investment');
    setAcctTaxDraft('tfsa');
    setAcctActiveFromDraft('');
    setAcctActiveToDraft('');
    setAccountModalMode('add');
  };

  const openEditAccountModal = (acct: FireAccount) => {
    const instExists = allInstitutions.some(
      (i) => getInstitutionKey(i) === getInstitutionKey(acct.institution)
    );
    setEditingAccountId(acct.id);
    setAcctInstitutionDraft(instExists ? acct.institution : acct.institution || '__CUSTOM__');
    setAcctCustomInstDraft('');
    setAcctNameDraft(acct.name);
    setAcctNumberDraft(acct.accountNumber ?? '');
    setShowAcctNumberDraft(false);
    setAcctOwnerIdDraft(acct.ownerId ?? '');
    setAcctJointOwnerIdsDraft(
      acct.ownerId ? [] : normalizeJointOwnerIds(acct.jointOwnerIds, people)
    );
    setAcctCategoryDraft(acct.category);
    setAcctTaxDraft(acct.taxType);
    setAcctActiveFromDraft(acct.activeFrom ?? '');
    setAcctActiveToDraft(acct.activeTo ?? '');
    setAccountModalMode('edit');
  };

  const closeAccountModal = () => {
    setAccountModalMode(null);
    setEditingAccountId(null);
    setShowAcctNumberDraft(false);
  };

  const acctDateRangeInvalid = Boolean(
    acctActiveFromDraft && acctActiveToDraft && acctActiveToDraft < acctActiveFromDraft
  );

  const selectedParentInstRange = useMemo(() => {
    const targetName =
      acctInstitutionDraft === '__CUSTOM__' ? acctCustomInstDraft.trim() : acctInstitutionDraft.trim();
    if (!targetName) return null;
    const range = getInstitutionActiveRange(targetName, institutionActiveRanges);
    if (!range) return null;
    return {
      name: targetName,
      label: formatActiveDateRange(range.activeFrom, range.activeTo),
    };
  }, [acctCustomInstDraft, acctInstitutionDraft, institutionActiveRanges]);

  const handleSaveAccountModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = acctNameDraft.trim();
    if (!trimmedName || acctDateRangeInvalid) return;

    const resolvedInst =
      acctInstitutionDraft === '__CUSTOM__'
        ? acctCustomInstDraft.trim() || 'Other Institution'
        : acctInstitutionDraft.trim() || allInstitutions[0] || 'Other Institution';

    if (
      resolvedInst !== 'Other Institution' &&
      !allInstitutions.some((i) => getInstitutionKey(i) === getInstitutionKey(resolvedInst))
    ) {
      onAddInstitution(resolvedInst);
    }

    const trimmedAccountNumber = acctNumberDraft.trim() || null;
    const activeFrom = acctActiveFromDraft.trim() || null;
    const activeTo = acctActiveToDraft.trim() || null;

    const resolvedOwnerId = acctOwnerIdDraft || null;
    const resolvedJointOwnerIds =
      resolvedOwnerId === null ? normalizeJointOwnerIds(acctJointOwnerIdsDraft, people) : [];

    if (accountModalMode === 'add') {
      const created: FireAccount = {
        id: generateId('fa'),
        name: trimmedName,
        institution: resolvedInst,
        ownerId: resolvedOwnerId,
        ...(resolvedJointOwnerIds.length > 0 ? { jointOwnerIds: resolvedJointOwnerIds } : {}),
        category: acctCategoryDraft,
        taxType: acctTaxDraft,
        includeInFirePortfolio: acctCategoryDraft === 'investment' || acctCategoryDraft === 'cash',
        ...(trimmedAccountNumber ? { accountNumber: trimmedAccountNumber } : {}),
        ...(activeFrom ? { activeFrom } : {}),
        ...(activeTo ? { activeTo } : {}),
      };
      onUpdateAccounts([...accounts, created], `Add account "${trimmedName}"`);
      // Focus the target institution so user sees their new account immediately
      setSelectedInstKey(getInstitutionKey(resolvedInst));
    } else if (accountModalMode === 'edit' && editingAccountId) {
      onUpdateAccounts(
        accounts.map((a) => {
          if (a.id !== editingAccountId) return a;
          const next: FireAccount = {
            ...a,
            name: trimmedName,
            institution: resolvedInst,
            ownerId: resolvedOwnerId,
            category: acctCategoryDraft,
            taxType: acctTaxDraft,
            includeInFirePortfolio:
              acctCategoryDraft === 'investment' || acctCategoryDraft === 'cash',
            accountNumber: trimmedAccountNumber,
            activeFrom,
            activeTo,
          };
          if (resolvedJointOwnerIds.length > 0) {
            next.jointOwnerIds = resolvedJointOwnerIds;
          } else {
            delete next.jointOwnerIds;
          }
          if (!trimmedAccountNumber) {
            delete next.accountNumber;
          }
          return next;
        }),
        `Update account "${trimmedName}"`
      );
    }

    closeAccountModal();
  };

  const handleAttemptDeleteAccount = (id: string) => {
    const linkedCount = portfolio.assets.filter((a) => a.accountId === id).length;
    if (linkedCount > 0) {
      setDeletingAccountId(id);
      return;
    }
    const target = accounts.find((a) => a.id === id);
    onUpdateAccounts(
      accounts.filter((a) => a.id !== id),
      `Remove account "${target?.name ?? ''}"`
    );
  };

  const confirmDeleteAccount = () => {
    if (!deletingAccountId) return;
    const target = accounts.find((a) => a.id === deletingAccountId);
    onUpdateAccounts(
      accounts.filter((a) => a.id !== deletingAccountId),
      `Remove account "${target?.name ?? ''}"`
    );
    setDeletingAccountId(null);
  };

  const instChoicesForAccountModal = useMemo(() => {
    const set = new Set(allInstitutions);
    if (editingAccount?.institution) set.add(editingAccount.institution);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allInstitutions, editingAccount?.institution]);

  const editingInstUsage = editingInstitutionOriginal
    ? getInstitutionUsage(editingInstitutionOriginal)
    : { accountCount: 0, assetCount: 0 };

  const renderAssetCard = (asset: FirePortfolioAsset) => {
    const sharePct =
      totalBalance > 0 ? (Math.max(0, asset.value) / totalBalance) * 100 : 0;
    const allocBreakdown = getAssetClassAllocationBreakdown(asset, STANDARD_ASSET_CLASSES);
    const geoBreakdown = getGeographyAllocationBreakdown(asset);

    return (
      <div
        key={asset.id}
        onClick={() => onOpenEditAsset(asset)}
        className="group relative flex flex-col justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-[#161D22] border border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-600/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-xs transition-all cursor-pointer min-w-0"
      >
        {/* Top Row: Asset Name & Actions */}
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <p
            title={asset.name}
            className="font-semibold text-xs text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 min-h-[2rem] min-w-0 flex-1"
          >
            {asset.name}
          </p>

          <div className="flex items-center gap-0.5 -mr-1 -mt-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenEditAsset(asset);
              }}
              aria-label={`Edit ${asset.name}`}
              title={`Edit ${asset.name}`}
              className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteAsset(asset.id);
              }}
              aria-label={`Delete ${asset.name}`}
              title={`Delete ${asset.name}`}
              className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Bottom: Balance + Portfolio Share + Compact Asset Class & Geography Bars */}
        <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80 min-w-0">
          <div className="flex items-baseline justify-between gap-1.5">
            <p className="font-mono tabular-nums font-bold text-xs sm:text-[13px] text-slate-900 dark:text-slate-50 truncate leading-tight">
              {fmt(asset.value)}
            </p>
            <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0 leading-tight">
              {sharePct.toFixed(1)}%
            </p>
          </div>

          <div className="space-y-1">
            {allocBreakdown.items.length === 0 ? (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-tight truncate">
                Unclassified (click to assign)
              </p>
            ) : (
              <>
                {/* Thin proportional asset class bar */}
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
                  {allocBreakdown.items.map((item) => (
                    <div
                      key={item.assetClassId}
                      title={`${item.name}: ${item.percentage}%`}
                      style={{
                        width: `${Math.min(100, Math.max(0, item.percentage))}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  ))}
                </div>
                {/* Compact class breakdown */}
                <div className="flex flex-col gap-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                  {allocBreakdown.items.map((item) => (
                    <div
                      key={item.assetClassId}
                      className="flex items-center justify-between gap-1 min-w-0"
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {item.shortName}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        {item.percentage}%
                      </span>
                    </div>
                  ))}
                  {allocBreakdown.unallocatedPct > 0.01 && (
                    <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums truncate">
                      {allocBreakdown.unallocatedPct.toFixed(0)}% unallocated
                    </span>
                  )}
                </div>
              </>
            )}

            {geoBreakdown.items.length > 0 && (
              <div className="pt-1 mt-1 border-t border-slate-100/90 dark:border-slate-800/70 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                  {geoBreakdown.items.map((g, idx) => (
                    <span
                      key={g.geographyId}
                      className="inline-flex items-center gap-0.5 whitespace-nowrap"
                    >
                      {idx > 0 && <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 mr-0.5">·</span>}
                      <span>{g.shortName}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {g.percentage}%
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Header & Unified Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            Assets
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a financial institution to view and manage its accounts and assets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start lg:self-auto">
          <button
            type="button"
            onClick={onGoToPeople}
            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>People</span>
          </button>

          <button
            type="button"
            onClick={openAddInstitutionModal}
            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Add FI</span>
          </button>

          <button
            type="button"
            onClick={() => openAddAccountModal(activeNode?.institution)}
            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Add Account</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenAddAsset(activeNode ? { institution: activeNode.institution } : undefined)
            }
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Asset</span>
          </button>
        </div>
      </div>

      {instDeleteBlockedNotice && (
        <div
          role="status"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{instDeleteBlockedNotice.name}</strong> cannot be removed because it contains{' '}
              {instDeleteBlockedNotice.accountCount} account(s) and{' '}
              {instDeleteBlockedNotice.assetCount} asset(s). Move or remove them first.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setInstDeleteBlockedNotice(null)}
            aria-label="Dismiss notice"
            className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filters + Expand/Collapse Bar */}
      {(allInstitutions.length > 0 || accounts.length > 0 || portfolio.assets.length > 0) && (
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
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[180px] sm:max-w-md">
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
              {inactiveStats.totalInactiveCount > 0 && statusFilter !== 'inactive' && (
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))
                  }
                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  {statusFilter === 'active' ? (
                    <>
                      <Eye className="w-3 h-3 text-slate-500" />
                      <span>Show inactive ({inactiveStats.totalInactiveCount})</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3 text-slate-500" />
                      <span>Hide inactive ({inactiveStats.totalInactiveCount})</span>
                    </>
                  )}
                </button>
              )}
              {hasCustomFilterOrDate && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterOwner('__ALL__');
                    setFilterType('__ALL__');
                    setStatusFilter('all');
                    setAsOfDateFilter(todayIso);
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
              {activeAccountIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleExpandAccounts}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap cursor-pointer"
                >
                  {allActiveAccountsExpanded ? 'Collapse accounts' : 'Expand accounts'}
                </button>
              )}
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
              <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {hierarchyNodes.length} FI · {visibleAccountCount} acct · {visibleAssetCount} asset
              </span>
            </div>
          </div>

          {isFilterExpanded && (
            <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search FIs, accounts, assets…"
                    aria-label="Filter institutions, accounts, and assets"
                    className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>

                <select
                  aria-label="Filter by owner"
                  value={filterOwner}
                  onChange={(e) => setFilterOwner(e.target.value)}
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="__ALL__">All owners</option>
                  <option value="__JOINT__">Joint</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || (p.role === 'primary' ? 'Primary Planner' : p.role)}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by asset type"
                  value={filterType}
                  onChange={(e) =>
                    setFilterType(e.target.value as '__ALL__' | FirePortfolioAssetType)
                  }
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  <option value="__ALL__">All asset types</option>
                  {FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 items-end">
                <div>
                  <label
                    htmlFor="hierarchy-status-filter"
                    className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Active Status
                  </label>
                  <select
                    id="hierarchy-status-filter"
                    aria-label="Filter by active status"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'active' | 'all' | 'inactive')
                    }
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs font-medium bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="active">Active on date</option>
                    <option value="all">All (incl. inactive)</option>
                    <option value="inactive">Inactive / upcoming only</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="hierarchy-as-of-date"
                      className="text-[10px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Check Active As Of
                    </label>
                    {activeReferenceDate !== todayIso && (
                      <button
                        type="button"
                        onClick={() => setAsOfDateFilter(todayIso)}
                        className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Today
                      </button>
                    )}
                  </div>
                  <input
                    id="hierarchy-as-of-date"
                    type="date"
                    value={activeReferenceDate}
                    onChange={(e) => setAsOfDateFilter(e.target.value || todayIso)}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {allInstitutions.length === 0 && accounts.length === 0 && portfolio.assets.length === 0 ? (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Start with your first Financial Institution
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add a bank or brokerage (like Wealthsimple, Questrade, or TD Bank), then nest your accounts and holdings underneath it.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openAddInstitutionModal}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Institution
            </button>
            <button
              type="button"
              onClick={() => openAddAccountModal()}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              Add Account
            </button>
          </div>
        </section>
      ) : hierarchyNodes.length === 0 && unassignedAssets.length === 0 ? (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {!isFiltered && statusFilter === 'active' && inactiveStats.totalInactiveCount > 0
              ? `All ${inactiveStats.totalInactiveCount} item${inactiveStats.totalInactiveCount === 1 ? ' is' : 's are'} inactive on ${activeReferenceDate}.`
              : 'No institutions, accounts, or assets match your current filters.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isFiltered && statusFilter === 'active' && inactiveStats.totalInactiveCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Show inactive items
              </button>
            )}
            {hasCustomFilterOrDate && (
              <button
                type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterOwner('__ALL__');
                    setFilterType('__ALL__');
                    setStatusFilter('all');
                    setAsOfDateFilter(todayIso);
                  }}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          </section>
      ) : (
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-4 lg:items-start">
          {/* Mobile Horizontal FI Switcher */}
          <div className="lg:hidden space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Institutions ({hierarchyNodes.length})
              </span>
              <button
                type="button"
                onClick={openAddInstitutionModal}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add FI
              </button>
            </div>
            <div
              role="tablist"
              aria-label="Choose financial institution"
              className="flex items-stretch gap-2 overflow-x-auto pb-1 thin-scrollbar"
            >
              {hierarchyNodes.map((node) => {
                const instKey = getInstitutionKey(node.institution);
                const isSelected = !showingUnassigned && activeNode?.institution === node.institution;
                const instSharePct =
                  totalBalance > 0 ? (node.totalValue / totalBalance) * 100 : 0;
                const isInstInactive = node.instStatus !== 'active';

                return (
                  <button
                    key={node.institution}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedInstKey(instKey)}
                    className={`shrink-0 min-w-[152px] max-w-[200px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 shadow-xs'
                        : isInstInactive
                        ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-[#161D22] opacity-75'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <p
                        className={`text-xs font-semibold truncate ${
                          isSelected
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {node.institution}
                      </p>
                      {node.instStatus === 'inactive' && (
                        <span className="text-[9.5px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1 py-0.5 leading-none shrink-0">
                          Closed
                        </span>
                      )}
                    </div>
                    <p className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                      {fmt(node.totalValue)}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {node.accountNodes.length} acct · {node.totalAssetCount} asset
                      {totalBalance > 0 ? ` · ${instSharePct.toFixed(0)}%` : ''}
                    </p>
                  </button>
                );
              })}

              {unassignedAssets.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={showingUnassigned}
                  onClick={() => setSelectedInstKey(UNASSIGNED_KEY)}
                  className={`shrink-0 min-w-[140px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                    showingUnassigned
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 shadow-xs'
                      : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-[#161D22]'
                  }`}
                >
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">
                    Unassigned
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                    {unassignedAssets.length} asset{unassignedAssets.length === 1 ? '' : 's'}
                  </p>
                </button>
              )}
            </div>
          </div>

          {/* Desktop Sidebar FI Switcher */}
          <aside
            aria-label="Financial institutions"
            className="hidden lg:flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs lg:sticky lg:top-4 max-h-[calc(100vh-8rem)]"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Institutions ({hierarchyNodes.length})
              </h3>
              <button
                type="button"
                onClick={openAddInstitutionModal}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            </div>

            <div
              role="tablist"
              aria-orientation="vertical"
              aria-label="Select financial institution"
              className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar"
            >
              {hierarchyNodes.map((node) => {
                const instKey = getInstitutionKey(node.institution);
                const isSelected = !showingUnassigned && activeNode?.institution === node.institution;
                const instSharePct =
                  totalBalance > 0 ? (node.totalValue / totalBalance) * 100 : 0;
                const isInstInactive = node.instStatus !== 'active';
                const instDateLabel = node.instRange
                  ? formatShortActiveStatusLabel(
                      node.instStatus,
                      node.instRange.activeFrom,
                      node.instRange.activeTo
                    )
                  : null;

                return (
                  <button
                    key={node.institution}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedInstKey(instKey)}
                    className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/35 border-l-blue-600'
                        : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    } ${isInstInactive && !isSelected ? 'opacity-70' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isSelected
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {node.institution}
                      </span>
                      {instDateLabel && (
                        <span
                          className={`text-[10px] font-mono tabular-nums shrink-0 ${
                            node.instStatus === 'upcoming'
                              ? 'text-amber-600 dark:text-amber-400'
                              : node.instStatus === 'inactive'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {node.instStatus === 'inactive'
                            ? 'Closed'
                            : node.instStatus === 'upcoming'
                            ? 'Soon'
                            : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-2 mt-0.5">
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50">
                        {fmt(node.totalValue)}
                      </span>
                      {totalBalance > 0 && (
                        <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                          {instSharePct.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {node.accountNodes.length} acct · {node.totalAssetCount} asset
                    </p>
                  </button>
                );
              })}

              {unassignedAssets.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={showingUnassigned}
                  onClick={() => setSelectedInstKey(UNASSIGNED_KEY)}
                  className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
                    showingUnassigned
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-l-amber-500'
                      : 'border-l-transparent bg-amber-50/30 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/30'
                  }`}
                >
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Unassigned Assets
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                    {unassignedAssets.length} asset{unassignedAssets.length === 1 ? '' : 's'} need account
                  </p>
                </button>
              )}
            </div>
          </aside>

          {/* Active FI Panel (or Unassigned Assets Panel) */}
          {showingUnassigned ? (
            <section
              role="tabpanel"
              aria-label="Unassigned assets"
              className="bg-white dark:bg-[#161D22] border border-amber-200 dark:border-amber-900/70 rounded-xl overflow-hidden shadow-xs"
            >
              <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/25 border-b border-amber-200/80 dark:border-amber-900/60">
                <h3 className="font-display font-semibold text-sm text-amber-900 dark:text-amber-200">
                  Unassigned Assets ({unassignedAssets.length})
                </h3>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  Click any asset below to assign it to an account.
                </p>
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
                {unassignedAssets.map((asset) => renderAssetCard(asset))}
              </div>
            </section>
          ) : activeNode ? (
            (() => {
              const instSharePct =
                totalBalance > 0 ? (activeNode.totalValue / totalBalance) * 100 : 0;
              const canDeleteInst =
                activeNode.totalAccountCount === 0 && activeNode.totalAssetCount === 0;
              const instDateLabel = activeNode.instRange
                ? formatShortActiveStatusLabel(
                    activeNode.instStatus,
                    activeNode.instRange.activeFrom,
                    activeNode.instRange.activeTo
                  )
                : null;

              return (
                <div
                  key={activeNode.institution}
                  role="tabpanel"
                  aria-label={`${activeNode.institution} accounts and assets`}
                  className="space-y-3"
                >
                  {/* Open FI Header (no outer container) */}
                  <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="min-w-0 flex items-center gap-2.5">
                      {hierarchyNodes.length > 1 && (
                        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] shrink-0">
                          <button
                            type="button"
                            disabled={activeInstIndex <= 0}
                            onClick={() => {
                              if (activeInstIndex > 0) {
                                setSelectedInstKey(
                                  getInstitutionKey(hierarchyNodes[activeInstIndex - 1].institution)
                                );
                              }
                            }}
                            aria-label="Previous financial institution"
                            className="w-7 h-7 flex items-center justify-center rounded-l-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={activeInstIndex >= hierarchyNodes.length - 1}
                            onClick={() => {
                              if (activeInstIndex < hierarchyNodes.length - 1) {
                                setSelectedInstKey(
                                  getInstitutionKey(hierarchyNodes[activeInstIndex + 1].institution)
                                );
                              }
                            }}
                            aria-label="Next financial institution"
                            className="w-7 h-7 flex items-center justify-center rounded-r-lg border-l border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <span className="w-8 h-8 rounded-lg bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
                          <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                            {activeNode.institution}
                          </h3>
                          {activeNode.instStatus === 'inactive' && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1.5 py-0.5 leading-none shrink-0">
                              Closed
                            </span>
                          )}
                          {instDateLabel && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${
                                activeNode.instStatus === 'upcoming'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : activeNode.instStatus === 'inactive'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <Calendar className="w-2.5 h-2.5 shrink-0" />
                              {instDateLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                          {activeNode.totalAccountCount} account
                          {activeNode.totalAccountCount === 1 ? '' : 's'}
                          {' · '}
                          {activeNode.totalAssetCount} asset
                          {activeNode.totalAssetCount === 1 ? '' : 's'}
                          <span className="sm:hidden">
                            {' · '}
                            {fmt(activeNode.totalValue)}
                            {totalBalance > 0 ? ` (${instSharePct.toFixed(1)}%)` : ''}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-right hidden sm:block mr-1">
                        <p className="font-mono tabular-nums font-bold text-base text-slate-900 dark:text-slate-50 leading-tight">
                          {fmt(activeNode.totalValue)}
                        </p>
                        {totalBalance > 0 && (
                          <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                            {instSharePct.toFixed(1)}% of portfolio
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAddAccountModal(activeNode.institution)}
                          title={`Add account at ${activeNode.institution}`}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3 h-3 shrink-0" />
                          <span>Account</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditInstitutionModal(activeNode.institution)}
                          aria-label={`Edit ${activeNode.institution}`}
                          title={`Edit ${activeNode.institution}`}
                          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          aria-disabled={!canDeleteInst}
                          onClick={() => handleAttemptDeleteInstitution(activeNode.institution)}
                          aria-label={`Delete ${activeNode.institution}`}
                          title={
                            canDeleteInst
                              ? `Delete ${activeNode.institution}`
                              : 'Move or remove linked accounts and assets before deleting'
                          }
                          className={`min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg transition-colors ${
                            canDeleteInst
                              ? 'text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                              : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Accounts & Asset Cards for selected FI */}
                  <div className="space-y-3">
                    {activeNode.accountNodes.length === 0 ? (
                      <div className="py-6 px-3 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          No accounts under {activeNode.institution} yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => openAddAccountModal(activeNode.institution)}
                          className="min-h-[32px] px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Account
                        </button>
                      </div>
                    ) : (
                      activeNode.accountNodes.map(
                        ({ account, assets, totalAssetCount, totalValue, activeStatus }) => {
                          const isAcctCollapsed = collapsedAccounts.has(account.id);
                          const ownerName = getOwnerDisplayName(
                            account.ownerId ?? null,
                            people,
                            account.ownerId ? undefined : account.jointOwnerIds
                          );
                          const taxLabel = getAccountTaxLabel(account.taxType);
                          const categoryLabel = getAccountCategoryLabel(account.category);
                          const acctSharePct =
                            totalBalance > 0 ? (totalValue / totalBalance) * 100 : 0;
                          const ownDateLabel = formatActiveDateRange(
                            account.activeFrom,
                            account.activeTo
                          );
                          const acctDateLabel = !activeStatus.isActive
                            ? `${activeStatus.source === 'institution' ? 'FI ' : ''}${
                                formatShortActiveStatusLabel(
                                  activeStatus.status,
                                  activeStatus.activeFrom,
                                  activeStatus.activeTo
                                ) ?? ''
                              }`
                            : ownDateLabel;

                          const surface = getAccountSurfaceClasses(activeStatus.isActive);

                          return (
                            <div
                              key={account.id}
                              className={`${surface.container} overflow-hidden transition-opacity`}
                            >
                              {/* Account Header Row */}
                              <div
                                className={`px-3 py-2 flex items-center justify-between gap-2 ${surface.header}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleAccount(account.id)}
                                  aria-expanded={!isAcctCollapsed}
                                  className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer group"
                                >
                                  <span className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0">
                                    {isAcctCollapsed ? (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                  <span
                                    className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${surface.iconBadge}`}
                                  >
                                    {renderAccountIcon(account.category)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
                                      <span
                                        className={`font-semibold text-xs sm:text-[13px] truncate ${
                                          activeStatus.status === 'inactive'
                                            ? 'text-slate-600 dark:text-slate-300'
                                            : 'text-slate-900 dark:text-slate-100'
                                        }`}
                                      >
                                        {account.name}
                                      </span>
                                      {activeStatus.status === 'inactive' && (
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded px-1.5 py-0.5 leading-none shrink-0">
                                          Closed
                                        </span>
                                      )}
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                                        {taxLabel}
                                      </span>
                                      {acctDateLabel && (
                                        <span
                                          className={`inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${
                                            activeStatus.status === 'upcoming'
                                              ? 'text-amber-600 dark:text-amber-400'
                                              : activeStatus.status === 'inactive'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-slate-400 dark:text-slate-500'
                                          }`}
                                        >
                                          <Calendar className="w-2.5 h-2.5 shrink-0" />
                                          {acctDateLabel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                                      <PersonBadge
                                        personId={account.ownerId ?? null}
                                        people={people}
                                        jointOwnerIds={account.ownerId ? undefined : account.jointOwnerIds}
                                        iconClassName="w-3 h-3 shrink-0"
                                        className="text-[10.5px] font-medium px-1.5 py-0.5 rounded"
                                        showJointIcon
                                      >
                                        {ownerName}
                                      </PersonBadge>
                                      <span aria-hidden="true">·</span>
                                      <span>{categoryLabel}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {totalAssetCount} asset{totalAssetCount === 1 ? '' : 's'}
                                      </span>
                                      {account.accountNumber && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                                            <span>
                                              {revealedAccountNumbers.has(account.id)
                                                ? account.accountNumber
                                                : maskAccountNumber(account.accountNumber)}
                                            </span>
                                            <span
                                              role="button"
                                              tabIndex={0}
                                              aria-label={
                                                revealedAccountNumbers.has(account.id)
                                                  ? `Hide account number for ${account.name}`
                                                  : `Show account number for ${account.name}`
                                              }
                                              title={
                                                revealedAccountNumbers.has(account.id)
                                                  ? 'Mask account number'
                                                  : 'Show full account number'
                                              }
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleRevealAccountNumber(account.id);
                                              }}
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  toggleRevealAccountNumber(account.id);
                                                }
                                              }}
                                              className="inline-flex items-center justify-center p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                            >
                                              {revealedAccountNumbers.has(account.id) ? (
                                                <EyeOff className="w-3 h-3" />
                                              ) : (
                                                <Eye className="w-3 h-3" />
                                              )}
                                            </span>
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <div className="text-right mr-1">
                                    <p className="font-mono tabular-nums font-semibold text-xs text-slate-900 dark:text-slate-100 leading-tight">
                                      {fmt(totalValue)}
                                    </p>
                                    {totalBalance > 0 && (
                                      <p className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                                        {acctSharePct.toFixed(1)}%
                                      </p>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenAddAsset({
                                        institution: account.institution,
                                        accountId: account.id,
                                      })
                                    }
                                    title={`Add asset to ${account.name}`}
                                    className="min-h-[26px] px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 shrink-0" />
                                    <span className="hidden md:inline">Asset</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openEditAccountModal(account)}
                                    aria-label={`Edit ${account.name}`}
                                    title={`Edit ${account.name}`}
                                    className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleAttemptDeleteAccount(account.id)}
                                    aria-label={`Delete ${account.name}`}
                                    title={`Delete ${account.name}`}
                                    className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Assets inside this account (narrow cards grid) */}
                              {!isAcctCollapsed && (
                                <div className="p-2.5">
                                  {assets.length === 0 ? (
                                    <div className="px-2 py-2 border border-dashed border-slate-300/70 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span>No assets recorded in this account yet.</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenAddAsset({
                                            institution: account.institution,
                                            accountId: account.id,
                                          })
                                        }
                                        className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap cursor-pointer"
                                      >
                                        + Add Asset
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
                                      {assets.map((asset) => renderAssetCard(asset))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        }
                      )
                    )}
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>
      )}

      {/* ================= ADD / EDIT INSTITUTION MODAL ================= */}
      {institutionModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hierarchy-inst-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeInstitutionModal();
          }}
        >
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="hierarchy-inst-modal-title"
                className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
              >
                {institutionModalMode === 'add'
                  ? 'Add Financial Institution'
                  : 'Edit Financial Institution'}
              </h2>
              <button
                type="button"
                onClick={closeInstitutionModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveInstitutionModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Institution Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={institutionNameDraft}
                  onChange={(e) => setInstitutionNameDraft(e.target.value)}
                  placeholder="e.g., Wealthsimple, Questrade, TD Bank"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {institutionModalMode === 'edit' && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Renaming updates all linked accounts and assets underneath it.
                  </p>
                )}
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Active Date Range <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  {(instActiveFromDraft || instActiveToDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        setInstActiveFromDraft('');
                        setInstActiveToDraft('');
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Clear dates
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="inst-active-from"
                      className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Active From
                    </label>
                    <input
                      id="inst-active-from"
                      type="date"
                      value={instActiveFromDraft}
                      onChange={(e) => setInstActiveFromDraft(e.target.value)}
                      className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inst-active-to"
                      className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Active To
                    </label>
                    <input
                      id="inst-active-to"
                      type="date"
                      value={instActiveToDraft}
                      min={instActiveFromDraft || undefined}
                      onChange={(e) => setInstActiveToDraft(e.target.value)}
                      className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>
                {instDateRangeInvalid ? (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">
                    Active To date must be on or after Active From date.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Leave blank if always active. Accounts under this FI inherit these dates.
                  </p>
                )}
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {institutionModalMode === 'edit' && editingInstitutionOriginal && (
                    <button
                      type="button"
                      aria-disabled={
                        editingInstUsage.accountCount > 0 || editingInstUsage.assetCount > 0
                      }
                      onClick={() => {
                        if (
                          editingInstUsage.accountCount > 0 ||
                          editingInstUsage.assetCount > 0
                        ) {
                          return;
                        }
                        const target = editingInstitutionOriginal;
                        closeInstitutionModal();
                        onDeleteInstitution(target);
                      }}
                      className={`min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        editingInstUsage.accountCount > 0 || editingInstUsage.assetCount > 0
                          ? 'text-red-600/35 dark:text-red-400/35 cursor-not-allowed'
                          : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={closeInstitutionModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!institutionNameDraft.trim() || instDateRangeInvalid}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors cursor-pointer shrink-0"
                  >
                    {institutionModalMode === 'add' ? 'Add Institution' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT ACCOUNT MODAL ================= */}
      {accountModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hierarchy-acct-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAccountModal();
          }}
        >
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="hierarchy-acct-modal-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  {accountModalMode === 'add' ? 'Add Account' : 'Edit Account'}
                </h2>
                {accountModalMode === 'edit' && editingAccount && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Updating this account automatically updates all assets inside it.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAccountModal}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Financial Institution
                </label>
                {acctInstitutionDraft === '__CUSTOM__' ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={acctCustomInstDraft}
                      onChange={(e) => setAcctCustomInstDraft(e.target.value)}
                      placeholder="Enter institution name"
                      className="flex-1 min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                    {instChoicesForAccountModal.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAcctInstitutionDraft(instChoicesForAccountModal[0]);
                          setAcctCustomInstDraft('');
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        List
                      </button>
                    )}
                  </div>
                ) : (
                  <select
                    aria-label="Account financial institution"
                    value={acctInstitutionDraft}
                    onChange={(e) => setAcctInstitutionDraft(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    {instChoicesForAccountModal.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Add New Institution…</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={acctNameDraft}
                  onChange={(e) => setAcctNameDraft(e.target.value)}
                  placeholder="e.g., Wealthsimple TFSA, TD HISA"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </div>

              <div>
                <label
                  htmlFor="hierarchy-acct-number"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Account Number <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="hierarchy-acct-number"
                    type={showAcctNumberDraft ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={acctNumberDraft}
                    onChange={(e) => setAcctNumberDraft(e.target.value)}
                    placeholder="e.g., 1234-5678-9012"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {acctNumberDraft && (
                    <button
                      type="button"
                      onClick={() => setShowAcctNumberDraft((v) => !v)}
                      aria-label={
                        showAcctNumberDraft ? 'Mask account number' : 'Show account number'
                      }
                      title={showAcctNumberDraft ? 'Mask account number' : 'Show account number'}
                      className="absolute right-1.5 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {showAcctNumberDraft ? (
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

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Owner
                  </label>
                  <select
                    aria-label="Account owner"
                    value={acctOwnerIdDraft}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setAcctOwnerIdDraft(nextVal);
                      if (nextVal) {
                        setAcctJointOwnerIdsDraft([]);
                      }
                    }}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="">Joint</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name ||
                          (p.role === 'primary'
                            ? 'Primary Planner'
                            : p.role === 'spouse'
                            ? 'Spouse / Partner'
                            : 'Child')}
                      </option>
                    ))}
                  </select>
                </div>

                {acctOwnerIdDraft === '' && people.length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#141A1F] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Specific People (optional)
                      </span>
                      {acctJointOwnerIdsDraft.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAcctJointOwnerIdsDraft([])}
                          className="text-[10.5px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {people.map((p) => {
                        const isSelected = acctJointOwnerIdsDraft.includes(p.id);
                        const label =
                          p.name.trim() ||
                          (p.role === 'primary'
                            ? 'Primary Planner'
                            : p.role === 'spouse'
                            ? 'Spouse / Partner'
                            : 'Child');
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              setAcctJointOwnerIdsDraft((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id]
                              );
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/45 border-blue-400 dark:border-blue-600 text-slate-900 dark:text-slate-100'
                                : 'bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <PersonIcon person={p} people={people} className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[140px]">{label}</span>
                            {isSelected && (
                              <Check className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500">
                      Leave unselected for a general joint account, or pick who shares it.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    aria-label="Account category"
                    value={acctCategoryDraft}
                    onChange={(e) => setAcctCategoryDraft(e.target.value as FireAccountCategory)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    {FIRE_ACCOUNT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tax Treatment
                  </label>
                  <select
                    aria-label="Account tax treatment"
                    value={acctTaxDraft}
                    onChange={(e) => setAcctTaxDraft(e.target.value as FireAccountTaxType)}
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    {FIRE_ACCOUNT_TAX_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Active Date Range <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  {(acctActiveFromDraft || acctActiveToDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAcctActiveFromDraft('');
                        setAcctActiveToDraft('');
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Clear dates
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="acct-active-from"
                      className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Active From
                    </label>
                    <input
                      id="acct-active-from"
                      type="date"
                      value={acctActiveFromDraft}
                      onChange={(e) => setAcctActiveFromDraft(e.target.value)}
                      className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="acct-active-to"
                      className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Active To
                    </label>
                    <input
                      id="acct-active-to"
                      type="date"
                      value={acctActiveToDraft}
                      min={acctActiveFromDraft || undefined}
                      onChange={(e) => setAcctActiveToDraft(e.target.value)}
                      className="w-full min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  </div>
                </div>
                {acctDateRangeInvalid ? (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">
                    Active To date must be on or after Active From date.
                  </p>
                ) : selectedParentInstRange?.label ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Parent FI ({selectedParentInstRange.name}) is active{' '}
                    <span className="font-mono tabular-nums">{selectedParentInstRange.label}</span>.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Leave blank if this account is always active.
                  </p>
                )}
              </div>

              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <div>
                  {accountModalMode === 'edit' && editingAccount && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = editingAccount.id;
                        closeAccountModal();
                        handleAttemptDeleteAccount(targetId);
                      }}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={closeAccountModal}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!acctNameDraft.trim() || acctDateRangeInvalid}
                    className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors cursor-pointer shrink-0"
                  >
                    {accountModalMode === 'add' ? 'Add Account' : 'Save Account'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE ACCOUNT CONFIRM MODAL ================= */}
      {deletingAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingAccountId(null);
          }}
        >
          <div className="w-full max-w-sm max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                  Delete &ldquo;{deletingAccount.name}&rdquo;?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingAccountId(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A]">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {deletingAccountAssetCount} portfolio asset
                {deletingAccountAssetCount === 1 ? ' belongs' : 's belong'} to this account.
                Deleting it will move {deletingAccountAssetCount === 1 ? 'that asset' : 'those assets'} to{' '}
                <strong>Unassigned Assets</strong> so you can reassign them without losing balances.
              </p>
            </div>
            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
              <button
                type="button"
                onClick={() => setDeletingAccountId(null)}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAccount}
                className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
