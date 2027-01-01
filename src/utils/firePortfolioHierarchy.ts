import type {
  FireAccount,
  FireAccountCategory,
  FireAccountTaxType,
  FireActiveDateRange,
  FirePerson,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FireSecurity,
} from "../types/fire";
import { generateId, maskAccountNumber } from "./defaults";
import {
  FIRE_ACCOUNT_CATEGORY_OPTIONS,
  FIRE_ACCOUNT_TAX_OPTIONS,
  getPortfolioAssetTypeLabel,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "./fireDefaults";
import {
  buildSecurityByIdMap,
  getActiveRangeStatus,
  getEffectiveAccountActiveStatus,
  getInstitutionActiveRange,
  getInstitutionKey,
  getOwnerDisplayName,
  resolveEffectiveAssetAllocations,
} from "./firePortfolio";

export type HierarchyStatusFilter = "active" | "all" | "inactive";

export function getAccountCategoryLabel(category: FireAccountCategory): string {
  return (
    FIRE_ACCOUNT_CATEGORY_OPTIONS.find((opt) => opt.value === category)
      ?.label ?? category
  );
}

export function getAccountTaxLabel(taxType: FireAccountTaxType): string {
  return (
    FIRE_ACCOUNT_TAX_OPTIONS.find((opt) => opt.value === taxType)?.label ??
    taxType
  );
}

export function getAccountSurfaceClasses(isActive: boolean): {
  container: string;
  header: string;
  iconBadge: string;
} {
  if (!isActive) {
    return {
      container:
        "rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/25 opacity-75",
      header:
        "border-b border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30",
      iconBadge: "bg-slate-200/70 dark:bg-slate-800",
    };
  }
  return {
    container:
      "rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] shadow-xs",
    header:
      "border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/35",
    iconBadge: "bg-slate-100 dark:bg-slate-800",
  };
}

export function getStatusDateToneClass(
  status: "active" | "inactive" | "upcoming",
): string {
  if (status === "upcoming") return "text-amber-600 dark:text-amber-400";
  if (status === "inactive") return "text-rose-600 dark:text-rose-400";
  return "text-slate-400 dark:text-slate-500";
}

function matchesOwnerFilter(
  ownerId: string | null | undefined,
  jointOwnerIds: string[] | undefined,
  filterOwner: string,
): boolean {
  if (filterOwner === "__ALL__") return true;
  const normalized = ownerId ?? null;
  if (filterOwner === "__JOINT__") return normalized === null;
  if (normalized === filterOwner) return true;
  return normalized === null && Boolean(jointOwnerIds?.includes(filterOwner));
}

function matchesClassOrGeoQuery(
  asset: FirePortfolioAsset,
  q: string,
  securityById: ReadonlyMap<string, FireSecurity>,
): boolean {
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);
  const classMatch = (resolved.allocations ?? []).some((al) => {
    const ac = STANDARD_ASSET_CLASSES.find((c) => c.id === al.assetClassId);
    return (
      ac?.name.toLowerCase().includes(q) ||
      ac?.shortName.toLowerCase().includes(q)
    );
  });
  if (classMatch) return true;
  return (resolved.geographyAllocations ?? []).some((geo) => {
    const def = STANDARD_GEOGRAPHIES.find((g) => g.id === geo.geographyId);
    return (
      def?.name.toLowerCase().includes(q) ||
      def?.shortName.toLowerCase().includes(q)
    );
  });
}

function assetMatchesFilters(
  asset: FirePortfolioAsset,
  params: {
    filterOwner: string;
    filterType: "__ALL__" | FirePortfolioAssetType;
    q: string;
    people: FirePerson[];
    securityById: ReadonlyMap<string, FireSecurity>;
  },
): boolean {
  if (
    !matchesOwnerFilter(asset.ownerId, asset.jointOwnerIds, params.filterOwner)
  ) {
    return false;
  }
  if (params.filterType !== "__ALL__" && asset.type !== params.filterType) {
    return false;
  }
  if (!params.q) return true;
  const ownerName = getOwnerDisplayName(
    asset.ownerId,
    params.people,
    asset.ownerId === null ? asset.jointOwnerIds : undefined,
  ).toLowerCase();
  const typeLabel = getPortfolioAssetTypeLabel(asset.type).toLowerCase();
  const sec = asset.securityId
    ? params.securityById.get(asset.securityId)
    : undefined;
  return (
    asset.name.toLowerCase().includes(params.q) ||
    asset.institution.toLowerCase().includes(params.q) ||
    ownerName.includes(params.q) ||
    typeLabel.includes(params.q) ||
    Boolean(sec?.symbol.toLowerCase().includes(params.q)) ||
    Boolean(sec?.name.toLowerCase().includes(params.q)) ||
    matchesClassOrGeoQuery(asset, params.q, params.securityById)
  );
}

function accountMatchesFilters(
  acct: FireAccount,
  params: {
    filterOwner: string;
    filterType: "__ALL__" | FirePortfolioAssetType;
    q: string;
    people: FirePerson[];
  },
): boolean {
  if (
    !matchesOwnerFilter(acct.ownerId, acct.jointOwnerIds, params.filterOwner)
  ) {
    return false;
  }
  if (params.filterType !== "__ALL__") return false;
  if (!params.q) return true;
  const ownerName = getOwnerDisplayName(
    acct.ownerId ?? null,
    params.people,
    acct.ownerId ? undefined : acct.jointOwnerIds,
  ).toLowerCase();
  const taxLabel = getAccountTaxLabel(acct.taxType).toLowerCase();
  const maskedLast4 = acct.accountNumber
    ? maskAccountNumber(acct.accountNumber).toLowerCase()
    : "";
  return (
    acct.name.toLowerCase().includes(params.q) ||
    acct.institution.toLowerCase().includes(params.q) ||
    ownerName.includes(params.q) ||
    taxLabel.includes(params.q) ||
    maskedLast4.includes(params.q)
  );
}

export function computeInactiveStats(
  allInstitutions: string[],
  accounts: FireAccount[],
  activeReferenceDate: string,
  institutionActiveRanges?: Record<string, FireActiveDateRange>,
) {
  let inactiveInstCount = 0;
  for (const instName of allInstitutions) {
    const range = getInstitutionActiveRange(instName, institutionActiveRanges);
    if (
      range &&
      getActiveRangeStatus(
        activeReferenceDate,
        range.activeFrom,
        range.activeTo,
      ) !== "active"
    ) {
      inactiveInstCount += 1;
    }
  }
  let inactiveAccountCount = 0;
  for (const acct of accounts) {
    const eff = getEffectiveAccountActiveStatus(
      acct,
      activeReferenceDate,
      institutionActiveRanges,
    );
    if (!eff.isActive) inactiveAccountCount += 1;
  }
  return {
    inactiveInstCount,
    inactiveAccountCount,
    totalInactiveCount: inactiveInstCount + inactiveAccountCount,
  };
}

export function buildHierarchyFilterSummary(params: {
  statusFilter: HierarchyStatusFilter;
  activeReferenceDate: string;
  todayIso: string;
  searchQuery: string;
  filterOwner: string;
  filterType: "__ALL__" | FirePortfolioAssetType;
  people: FirePerson[];
}): string {
  const parts: string[] = [];
  const dateTag =
    params.activeReferenceDate === params.todayIso
      ? "today"
      : `on ${params.activeReferenceDate}`;
  if (params.statusFilter === "active") parts.push(`Active ${dateTag}`);
  else if (params.statusFilter === "inactive")
    parts.push(`Inactive ${dateTag}`);
  else parts.push("All statuses");
  if (params.searchQuery.trim()) parts.push(`"${params.searchQuery.trim()}"`);
  if (params.filterOwner === "__JOINT__") parts.push("Joint");
  else if (params.filterOwner !== "__ALL__") {
    parts.push(getOwnerDisplayName(params.filterOwner, params.people));
  }
  if (params.filterType !== "__ALL__") {
    parts.push(getPortfolioAssetTypeLabel(params.filterType));
  }
  return parts.join(" · ");
}

function buildAccountNode(
  acct: FireAccount,
  acctAssets: FirePortfolioAsset[],
  params: {
    statusFilter: HierarchyStatusFilter;
    activeReferenceDate: string;
    institutionActiveRanges?: Record<string, FireActiveDateRange>;
    isFiltered: boolean;
    filterOwner: string;
    filterType: "__ALL__" | FirePortfolioAssetType;
    q: string;
    people: FirePerson[];
    securityById: ReadonlyMap<string, FireSecurity>;
  },
) {
  const activeStatus = getEffectiveAccountActiveStatus(
    acct,
    params.activeReferenceDate,
    params.institutionActiveRanges,
  );
  if (params.statusFilter === "active" && !activeStatus.isActive) return null;
  if (params.statusFilter === "inactive" && activeStatus.isActive) return null;

  const sortedAssets = [...acctAssets].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
  const matchingAssets = params.isFiltered
    ? sortedAssets.filter((asset) => assetMatchesFilters(asset, params))
    : sortedAssets;
  const showAccount =
    !params.isFiltered ||
    matchingAssets.length > 0 ||
    accountMatchesFilters(acct, params);
  if (!showAccount) return null;

  const totalValue = sortedAssets.reduce(
    (sum, a) => sum + Math.max(0, a.value),
    0,
  );
  return {
    account: acct,
    assets: matchingAssets,
    totalAssetCount: sortedAssets.length,
    totalValue,
    activeStatus,
  };
}

export type HierarchyAccountNode = NonNullable<
  ReturnType<typeof buildAccountNode>
>;

function buildInstitutionNode(
  instName: string,
  accounts: FireAccount[],
  assetsByAccountId: Map<string, FirePortfolioAsset[]>,
  params: {
    statusFilter: HierarchyStatusFilter;
    activeReferenceDate: string;
    institutionActiveRanges?: Record<string, FireActiveDateRange>;
    isFiltered: boolean;
    filterOwner: string;
    filterType: "__ALL__" | FirePortfolioAssetType;
    q: string;
    people: FirePerson[];
    securityById: ReadonlyMap<string, FireSecurity>;
  },
) {
  const instKey = getInstitutionKey(instName);
  const instRange = getInstitutionActiveRange(
    instName,
    params.institutionActiveRanges,
  );
  const instStatus = getActiveRangeStatus(
    params.activeReferenceDate,
    instRange?.activeFrom,
    instRange?.activeTo,
  );
  const instIsActive = instStatus === "active";
  const instAccounts = accounts
    .filter((a) => getInstitutionKey(a.institution) === instKey)
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  const accountNodes = instAccounts
    .map((acct) =>
      buildAccountNode(acct, assetsByAccountId.get(acct.id) ?? [], params),
    )
    .filter((n): n is HierarchyAccountNode => n !== null)
    .sort(
      (a, b) =>
        (a.activeStatus.status === "inactive" ? 1 : 0) -
          (b.activeStatus.status === "inactive" ? 1 : 0) ||
        a.account.name.localeCompare(b.account.name, undefined, {
          sensitivity: "base",
        }),
    );

  if (params.statusFilter === "active" && !instIsActive) return null;
  if (
    params.statusFilter === "inactive" &&
    instIsActive &&
    accountNodes.length === 0
  ) {
    return null;
  }

  const instMatchesFilter =
    !params.isFiltered ||
    (params.filterOwner === "__ALL__" &&
      params.filterType === "__ALL__" &&
      params.q !== "" &&
      instName.toLowerCase().includes(params.q));
  if (accountNodes.length === 0 && !instMatchesFilter) return null;

  let fullInstTotal = 0;
  let fullInstAssetCount = 0;
  for (const acct of instAccounts) {
    const list = assetsByAccountId.get(acct.id) ?? [];
    fullInstAssetCount += list.length;
    for (const a of list) fullInstTotal += Math.max(0, a.value);
  }

  return {
    institution: instName,
    instRange,
    instStatus,
    accountNodes,
    totalAccountCount: instAccounts.length,
    totalAssetCount: fullInstAssetCount,
    totalValue: fullInstTotal,
  };
}

export type HierarchyInstitutionNode = NonNullable<
  ReturnType<typeof buildInstitutionNode>
>;

export function buildHierarchyTree(params: {
  allInstitutions: string[];
  accounts: FireAccount[];
  assets: FirePortfolioAsset[];
  securities?: FireSecurity[];
  people: FirePerson[];
  searchQuery: string;
  filterOwner: string;
  filterType: "__ALL__" | FirePortfolioAssetType;
  statusFilter: HierarchyStatusFilter;
  activeReferenceDate: string;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}) {
  const q = params.searchQuery.trim().toLowerCase();
  const isFiltered =
    q !== "" ||
    params.filterOwner !== "__ALL__" ||
    params.filterType !== "__ALL__";
  const accountIdSet = new Set(params.accounts.map((a) => a.id));
  const securityById = buildSecurityByIdMap(params.securities);
  const assetsByAccountId = new Map<string, FirePortfolioAsset[]>();
  const unlinked: FirePortfolioAsset[] = [];

  for (const asset of params.assets) {
    if (asset.accountId && accountIdSet.has(asset.accountId)) {
      const list = assetsByAccountId.get(asset.accountId) ?? [];
      list.push(asset);
      assetsByAccountId.set(asset.accountId, list);
    } else {
      unlinked.push(asset);
    }
  }

  const filterParams = {
    statusFilter: params.statusFilter,
    activeReferenceDate: params.activeReferenceDate,
    institutionActiveRanges: params.institutionActiveRanges,
    isFiltered,
    filterOwner: params.filterOwner,
    filterType: params.filterType,
    q,
    people: params.people,
    securityById,
  };

  const hierarchyNodes = params.allInstitutions
    .map((instName) =>
      buildInstitutionNode(
        instName,
        params.accounts,
        assetsByAccountId,
        filterParams,
      ),
    )
    .filter((n): n is HierarchyInstitutionNode => n !== null);

  let visibleAccountCount = 0;
  let visibleAssetCount = 0;
  for (const node of hierarchyNodes) {
    visibleAccountCount += node.accountNodes.length;
    for (const acctNode of node.accountNodes) {
      visibleAssetCount += acctNode.assets.length;
    }
  }

  const unassignedAssets =
    params.statusFilter === "inactive"
      ? []
      : isFiltered
        ? unlinked.filter((a) => assetMatchesFilters(a, filterParams))
        : unlinked;
  visibleAssetCount += unassignedAssets.length;

  return {
    hierarchyNodes,
    unassignedAssets,
    visibleAssetCount,
    visibleAccountCount,
  };
}

export function buildNextAccountsOnSave(
  accounts: FireAccount[],
  mode: "add" | "edit",
  editingAccountId: string | null,
  draft: {
    name: string;
    institution: string;
    ownerId: string | null;
    jointOwnerIds: string[];
    category: FireAccountCategory;
    taxType: FireAccountTaxType;
    accountNumber: string | null;
    activeFrom: string | null;
    activeTo: string | null;
  },
): FireAccount[] {
  const includeInFirePortfolio =
    draft.category === "investment" || draft.category === "cash";
  if (mode === "add") {
    const created: FireAccount = {
      id: generateId("fa"),
      name: draft.name,
      institution: draft.institution,
      ownerId: draft.ownerId,
      ...(draft.jointOwnerIds.length > 0
        ? { jointOwnerIds: draft.jointOwnerIds }
        : {}),
      category: draft.category,
      taxType: draft.taxType,
      includeInFirePortfolio,
      ...(draft.accountNumber ? { accountNumber: draft.accountNumber } : {}),
      ...(draft.activeFrom ? { activeFrom: draft.activeFrom } : {}),
      ...(draft.activeTo ? { activeTo: draft.activeTo } : {}),
    };
    return [...accounts, created];
  }
  if (!editingAccountId) return accounts;
  return accounts.map((a) => {
    if (a.id !== editingAccountId) return a;
    const next: FireAccount = {
      ...a,
      name: draft.name,
      institution: draft.institution,
      ownerId: draft.ownerId,
      category: draft.category,
      taxType: draft.taxType,
      includeInFirePortfolio,
      accountNumber: draft.accountNumber,
      activeFrom: draft.activeFrom,
      activeTo: draft.activeTo,
    };
    if (draft.jointOwnerIds.length > 0) {
      next.jointOwnerIds = draft.jointOwnerIds;
    } else {
      delete next.jointOwnerIds;
    }
    if (!draft.accountNumber) {
      delete next.accountNumber;
    }
    return next;
  });
}
