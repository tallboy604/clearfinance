import type {
  FireAccount,
  FireActiveDateRange,
  FireAssetClass,
  FireAssetClassAllocation,
  FireGeographyAllocation,
  FireGeographyId,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FirePortfolioValuation,
  FireSecurity,
  FireStandardAssetClassId,
} from "../types/fire";
import { generateId } from "./defaults";
import {
  FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS,
  getPortfolioAssetTypeLabel,
  isRegisteredPortfolioAssetType,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from "./fireDefaults";

export const UNALLOCATED_ASSET_CLASS_ID = "__unallocated__";
export const UNSPECIFIED_GEOGRAPHY_ID = "__unspecified_geo__";

export interface PortfolioGroupTotal {
  key: string;
  label: string;
  total: number;
  pct: number;
  count: number;
  color?: string;
}

export interface PortfolioSummary {
  asOfDate: string;
  totalBalance: number;
  assetCount: number;
  registeredBalance: number;
  nonRegisteredBalance: number;
  hasGeographyAllocations: boolean;
  byType: PortfolioGroupTotal[];
  byOwner: PortfolioGroupTotal[];
  byInstitution: PortfolioGroupTotal[];
  byAssetClass: PortfolioGroupTotal[];
  byGeography: PortfolioGroupTotal[];
}

export interface AssetAllocationItem {
  assetClassId: FireStandardAssetClassId;
  name: string;
  shortName: string;
  color: string;
  percentage: number;
}

export interface AssetAllocationBreakdown {
  items: AssetAllocationItem[];
  allocatedPct: number;
  unallocatedPct: number;
}

export interface AssetGeographyItem {
  geographyId: FireGeographyId;
  name: string;
  shortName: string;
  color: string;
  percentage: number;
}

export interface AssetGeographyBreakdown {
  items: AssetGeographyItem[];
  allocatedPct: number;
  unspecifiedPct: number;
}

export interface PortfolioValuationPoint {
  id: string;
  date: string; // YYYY-MM-DD
  year: number;
  note?: string;
  totalBalance: number;
  assetValues: Record<string, number>;
  recordedAssetCount: number;
  byInstitution: Record<string, number>;
  byAssetClass: Record<string, { amount: number; pct: number }>;
  unallocatedAmount: number;
  unallocatedPct: number;
  byGeography: Record<string, { amount: number; pct: number }>;
  unspecifiedGeoAmount: number;
  unspecifiedGeoPct: number;
  deltaAmount: number | null;
  deltaPct: number | null;
}

export function buildSecurityByIdMap(
  securities?: ReadonlyArray<FireSecurity>,
): Map<string, FireSecurity> {
  return new Map((securities ?? []).map((sec) => [sec.id, sec]));
}

export function computeSecurityHoldingValue(
  units: number,
  unitPrice: number,
): number {
  const safeUnits = Number.isFinite(units) ? Math.max(0, units) : 0;
  const safePrice = Number.isFinite(unitPrice) ? Math.max(0, unitPrice) : 0;
  return Math.round(safeUnits * safePrice * 100) / 100;
}

export function formatSecurityUnits(units: number | undefined | null): string {
  if (units === undefined || units === null || !Number.isFinite(units)) {
    return "0";
  }
  const clean = Math.max(0, Math.round(units * 1e6) / 1e6);
  return clean.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export function resolveEffectiveAssetAllocations(
  asset: Pick<
    FirePortfolioAsset,
    | "securityId"
    | "overrideSecurityAllocations"
    | "allocations"
    | "geographyAllocations"
  >,
  securityById?: ReadonlyMap<string, FireSecurity>,
): {
  allocations?: FireAssetClassAllocation[];
  geographyAllocations?: FireGeographyAllocation[];
  isInheritedFromSecurity: boolean;
  security: FireSecurity | null;
} {
  const security = asset.securityId
    ? (securityById?.get(asset.securityId) ?? null)
    : null;
  if (security && !asset.overrideSecurityAllocations) {
    return {
      allocations: security.allocations,
      geographyAllocations: security.geographyAllocations,
      isInheritedFromSecurity: true,
      security,
    };
  }
  return {
    allocations: asset.allocations,
    geographyAllocations: asset.geographyAllocations,
    isInheritedFromSecurity: false,
    security,
  };
}

export function collectInstitutions(
  explicitInstitutions: string[] = [],
  accounts: FireAccount[] = [],
  assets: FirePortfolioAsset[] = [],
): string[] {
  const seen = new Map<string, string>();
  const add = (raw: string | undefined | null) => {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  };
  for (const inst of explicitInstitutions) add(inst);
  for (const acct of accounts) add(acct.institution);
  for (const asset of assets) add(asset.institution);
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export type ActiveDateStatus = "active" | "upcoming" | "inactive";

export interface EffectiveActiveStatus {
  isActive: boolean;
  status: ActiveDateStatus;
  source: "account" | "institution" | null;
  activeFrom: string | null;
  activeTo: string | null;
}

export function normalizeIsoDateOrNull(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export function getInstitutionKey(name: string): string {
  return name.trim().toLowerCase();
}

export function getInstitutionActiveRange(
  institutionName: string,
  ranges?: Record<string, FireActiveDateRange>,
): FireActiveDateRange | null {
  if (!ranges) return null;
  const key = getInstitutionKey(institutionName);
  const direct = ranges[key];
  const entry =
    direct ??
    Object.entries(ranges).find(([k]) => getInstitutionKey(k) === key)?.[1] ??
    null;
  if (!entry) return null;
  const activeFrom = normalizeIsoDateOrNull(entry.activeFrom);
  const activeTo = normalizeIsoDateOrNull(entry.activeTo);
  if (!activeFrom && !activeTo) return null;
  return {
    ...(activeFrom ? { activeFrom } : {}),
    ...(activeTo ? { activeTo } : {}),
  };
}

export function getActiveRangeStatus(
  targetDate: string,
  activeFrom?: string | null,
  activeTo?: string | null,
): ActiveDateStatus {
  const ref = normalizeIsoDateOrNull(targetDate);
  if (!ref) return "active";
  const from = normalizeIsoDateOrNull(activeFrom);
  const to = normalizeIsoDateOrNull(activeTo);
  if (from && ref < from) return "upcoming";
  if (to && ref > to) return "inactive";
  return "active";
}

export function isInstitutionActiveOnDate(
  institutionName: string,
  targetDate: string,
  ranges?: Record<string, FireActiveDateRange>,
): boolean {
  const range = getInstitutionActiveRange(institutionName, ranges);
  if (!range) return true;
  return (
    getActiveRangeStatus(targetDate, range.activeFrom, range.activeTo) ===
    "active"
  );
}

export function getEffectiveAccountActiveStatus(
  account: Pick<FireAccount, "institution" | "activeFrom" | "activeTo">,
  targetDate: string,
  institutionRanges?: Record<string, FireActiveDateRange>,
): EffectiveActiveStatus {
  const acctFrom = normalizeIsoDateOrNull(account.activeFrom);
  const acctTo = normalizeIsoDateOrNull(account.activeTo);
  const acctStatus = getActiveRangeStatus(targetDate, acctFrom, acctTo);

  const instRange = getInstitutionActiveRange(
    account.institution,
    institutionRanges,
  );
  const instFrom = normalizeIsoDateOrNull(instRange?.activeFrom);
  const instTo = normalizeIsoDateOrNull(instRange?.activeTo);
  const instStatus = getActiveRangeStatus(targetDate, instFrom, instTo);

  if (acctStatus !== "active") {
    return {
      isActive: false,
      status: acctStatus,
      source: "account",
      activeFrom: acctFrom,
      activeTo: acctTo,
    };
  }
  if (instStatus !== "active") {
    return {
      isActive: false,
      status: instStatus,
      source: "institution",
      activeFrom: instFrom,
      activeTo: instTo,
    };
  }
  return {
    isActive: true,
    status: "active",
    source:
      acctFrom || acctTo
        ? "account"
        : instFrom || instTo
          ? "institution"
          : null,
    activeFrom: acctFrom ?? instFrom,
    activeTo: acctTo ?? instTo,
  };
}

export function isAccountActiveOnDate(
  account: Pick<FireAccount, "institution" | "activeFrom" | "activeTo">,
  targetDate: string,
  institutionRanges?: Record<string, FireActiveDateRange>,
): boolean {
  return getEffectiveAccountActiveStatus(account, targetDate, institutionRanges)
    .isActive;
}

export function isAssetActiveOnDate(
  asset: Pick<FirePortfolioAsset, "accountId" | "institution">,
  targetDate: string,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>,
): boolean {
  if (asset.accountId) {
    const acct = accountById.get(asset.accountId);
    if (acct) {
      return isAccountActiveOnDate(acct, targetDate, institutionRanges);
    }
  }
  return isInstitutionActiveOnDate(
    asset.institution,
    targetDate,
    institutionRanges,
  );
}

export function formatActiveDateRange(
  activeFrom?: string | null,
  activeTo?: string | null,
): string | null {
  const from = normalizeIsoDateOrNull(activeFrom);
  const to = normalizeIsoDateOrNull(activeTo);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return null;
}

export function formatShortActiveStatusLabel(
  status: ActiveDateStatus,
  activeFrom?: string | null,
  activeTo?: string | null,
): string | null {
  const from = normalizeIsoDateOrNull(activeFrom);
  const to = normalizeIsoDateOrNull(activeTo);
  if (status === "upcoming" && from) return `Starts ${from}`;
  if (status === "inactive" && to) return `Ended ${to}`;
  return formatActiveDateRange(from, to);
}

export function normalizeJointOwnerIds(
  jointOwnerIds: ReadonlyArray<string> | undefined | null,
  people: ReadonlyArray<FirePerson>,
): string[] {
  if (!jointOwnerIds || jointOwnerIds.length === 0) return [];
  const validSet = new Set(jointOwnerIds);
  return people.filter((p) => validSet.has(p.id)).map((p) => p.id);
}

export function getOwnerGroupKey(
  ownerId: string | null,
  jointOwnerIds?: ReadonlyArray<string>,
  people: ReadonlyArray<FirePerson> = [],
): string {
  if (ownerId) return ownerId;
  const resolved =
    people.length > 0 ? normalizeJointOwnerIds(jointOwnerIds, people) : [];
  return resolved.length > 0 ? `__joint__:${resolved.join(",")}` : "__joint__";
}

function getPersonShortName(person: FirePerson): string {
  if (person.name.trim()) return person.name.trim();
  if (person.role === "primary") return "Primary Planner";
  if (person.role === "spouse") return "Spouse / Partner";
  return "Child";
}

export function getOwnerDisplayName(
  ownerId: string | null,
  people: FirePerson[],
  jointOwnerIds?: ReadonlyArray<string>,
): string {
  if (ownerId) {
    const person = people.find((p) => p.id === ownerId);
    if (person) return getPersonShortName(person);
  }
  const resolvedJoint = normalizeJointOwnerIds(jointOwnerIds, people);
  if (resolvedJoint.length > 0) {
    const names = resolvedJoint
      .map((id) => people.find((p) => p.id === id))
      .filter((p): p is FirePerson => Boolean(p))
      .map(getPersonShortName);
    if (names.length === 1) return `Joint (${names[0]})`;
    if (names.length === 2) return `Joint (${names[0]} & ${names[1]})`;
    return `Joint (${names.slice(0, -1).join(", ")} & ${names[names.length - 1]})`;
  }
  return "Joint";
}

export function sortValuationsAsc(
  valuations: FirePortfolioValuation[] | undefined,
): FirePortfolioValuation[] {
  if (!valuations || valuations.length === 0) return [];
  return [...valuations].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
}

function sanitizeSnapshotAssetDates(
  rawSorted: FirePortfolioValuation[],
): FirePortfolioValuation[] {
  return rawSorted.map((v, idx) => {
    if (!v.assetDates || idx === 0) return v;
    const prev = rawSorted[idx - 1];
    let hasChanges = false;
    const cleanDates: Record<string, string> = { ...v.assetDates };
    for (const [assetId, d] of Object.entries(cleanDates)) {
      if (
        d === v.date &&
        prev &&
        Object.hasOwn(prev.values, assetId) &&
        Object.hasOwn(v.values, assetId) &&
        Math.abs(v.values[assetId] - prev.values[assetId]) < 0.5
      ) {
        if (prev.assetDates?.[assetId]) {
          cleanDates[assetId] = prev.assetDates[assetId];
        } else {
          delete cleanDates[assetId];
        }
        hasChanges = true;
      }
    }
    if (!hasChanges) return v;
    return {
      ...v,
      assetDates: cleanDates,
    };
  });
}

function syncSecuritiesFromLatestValuation(
  securities: FireSecurity[] | undefined,
  latest: FirePortfolioValuation,
): FireSecurity[] {
  return (securities ?? []).map((sec) => {
    if (
      latest.securityPrices &&
      Object.hasOwn(latest.securityPrices, sec.id) &&
      Number.isFinite(latest.securityPrices[sec.id])
    ) {
      return {
        ...sec,
        unitPrice: Math.max(0, latest.securityPrices[sec.id]),
        priceAsOfDate: latest.date,
      };
    }
    return sec;
  });
}

function syncAssetFromLatestValuation(
  asset: FirePortfolioAsset,
  latest: FirePortfolioValuation,
  enforceActiveRanges: boolean,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>,
): FirePortfolioAsset {
  const recordedUnits = latest.assetUnits?.[asset.id];
  const nextUnits =
    recordedUnits !== undefined && Number.isFinite(recordedUnits)
      ? Math.max(0, recordedUnits)
      : asset.units;
  const unitsPatch =
    asset.securityId && nextUnits !== undefined ? { units: nextUnits } : {};
  if (
    enforceActiveRanges &&
    !isAssetActiveOnDate(asset, latest.date, accountById, institutionRanges)
  ) {
    return { ...asset, ...unitsPatch, value: 0 };
  }
  if (Object.hasOwn(latest.values, asset.id)) {
    const rawVal = latest.values[asset.id];
    const nextVal = Number.isFinite(rawVal) ? Math.max(0, rawVal) : 0;
    return { ...asset, ...unitsPatch, value: nextVal };
  }
  return nextUnits !== asset.units ? { ...asset, ...unitsPatch } : asset;
}

/**
 * Keeps portfolio.asOfDate and each asset's current value synchronized
 * with the latest chronological valuation snapshot.
 */
export function syncPortfolioWithValuations(
  portfolio: FirePortfolio,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>,
): FirePortfolio {
  const rawSorted = sortValuationsAsc(portfolio.valuations);
  if (rawSorted.length === 0) {
    return {
      ...portfolio,
      valuations: [],
    };
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionRanges);

  const sorted = sanitizeSnapshotAssetDates(rawSorted);
  const latest = sorted[sorted.length - 1];
  const nextSecurities = syncSecuritiesFromLatestValuation(
    portfolio.securities,
    latest,
  );
  const nextAssets = portfolio.assets.map((asset) =>
    syncAssetFromLatestValuation(
      asset,
      latest,
      enforceActiveRanges,
      accountById,
      institutionRanges,
    ),
  );
  return {
    ...portfolio,
    asOfDate: latest.date,
    ...(portfolio.securities ? { securities: nextSecurities } : {}),
    assets: nextAssets,
    valuations: sorted,
  };
}

export function upsertSecurityAndSyncPortfolio(params: {
  prev: FirePortfolio;
  security: FireSecurity;
  isNew: boolean;
  accounts?: FireAccount[];
  institutionRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolio {
  const { prev, security, isNew, accounts = [], institutionRanges } = params;
  const existingSecs = prev.securities ?? [];
  const nextSecurities = isNew
    ? [...existingSecs, security]
    : existingSecs.map((s) => (s.id === security.id ? security : s));

  const updatedAssets = prev.assets.map((asset) => {
    if (asset.securityId !== security.id) return asset;
    const units = clampNonNegativeFinite(asset.units ?? 0);
    return {
      ...asset,
      units,
      value: computeSecurityHoldingValue(units, security.unitPrice),
    };
  });

  const sortedVals = sortValuationsAsc(prev.valuations);
  if (sortedVals.length === 0) {
    return {
      ...prev,
      securities: nextSecurities,
      assets: updatedAssets,
    };
  }

  const latestIdx = sortedVals.length - 1;
  const latest = sortedVals[latestIdx];
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionRanges);
  const priceDate = security.priceAsOfDate || latest.date;
  const nextValues = { ...latest.values };
  const nextAssetDates = { ...(latest.assetDates ?? {}) };
  const nextAssetUnits = { ...(latest.assetUnits ?? {}) };
  const nextSecurityPrices = {
    ...(latest.securityPrices ?? {}),
    [security.id]: clampNonNegativeFinite(security.unitPrice),
  };

  for (const asset of updatedAssets) {
    if (asset.securityId !== security.id) continue;
    const active =
      !enforceActiveRanges ||
      isAssetActiveOnDate(asset, latest.date, accountById, institutionRanges);
    if (!active) continue;
    const units = clampNonNegativeFinite(asset.units ?? 0);
    nextAssetUnits[asset.id] = units;
    nextValues[asset.id] = computeSecurityHoldingValue(
      units,
      security.unitPrice,
    );
    nextAssetDates[asset.id] = priceDate;
  }

  const nextValuations = sortedVals.map((v, idx) =>
    idx === latestIdx
      ? {
          ...v,
          values: nextValues,
          assetDates: nextAssetDates,
          securityPrices: nextSecurityPrices,
          assetUnits: nextAssetUnits,
        }
      : v,
  );

  return syncPortfolioWithValuations(
    {
      ...prev,
      securities: nextSecurities,
      assets: updatedAssets,
      valuations: nextValuations,
    },
    accounts,
    institutionRanges,
  );
}

export function deleteSecurityFromPortfolio(params: {
  prev: FirePortfolio;
  securityId: string;
  accounts?: FireAccount[];
  institutionRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolio {
  const { prev, securityId, accounts = [], institutionRanges } = params;
  const target = (prev.securities ?? []).find((s) => s.id === securityId);
  const nextSecurities = (prev.securities ?? []).filter(
    (s) => s.id !== securityId,
  );
  const nextAssets = prev.assets.map((asset) => {
    if (asset.securityId !== securityId) return asset;
    const inheritedAllocations = !asset.overrideSecurityAllocations
      ? target?.allocations
      : asset.allocations;
    const inheritedGeoAllocations = !asset.overrideSecurityAllocations
      ? target?.geographyAllocations
      : asset.geographyAllocations;
    const unlinked: FirePortfolioAsset = {
      ...asset,
      securityId: null,
      ...(inheritedAllocations && inheritedAllocations.length > 0
        ? { allocations: inheritedAllocations }
        : {}),
      ...(inheritedGeoAllocations && inheritedGeoAllocations.length > 0
        ? { geographyAllocations: inheritedGeoAllocations }
        : {}),
    };
    delete unlinked.overrideSecurityAllocations;
    return unlinked;
  });
  const nextValuations = (prev.valuations ?? []).map((v) => {
    if (!v.securityPrices || !Object.hasOwn(v.securityPrices, securityId)) {
      return v;
    }
    const nextPrices = { ...v.securityPrices };
    delete nextPrices[securityId];
    return {
      ...v,
      securityPrices:
        Object.keys(nextPrices).length > 0 ? nextPrices : undefined,
    };
  });

  return syncPortfolioWithValuations(
    {
      ...prev,
      securities: nextSecurities,
      assets: nextAssets,
      valuations: nextValuations,
    },
    accounts,
    institutionRanges,
  );
}

function clampNonNegativeFinite(val: number): number {
  return Number.isFinite(val) ? Math.max(0, val) : 0;
}

function buildInitialValuationSnapshot(
  asOfDate: string,
  assets: FirePortfolioAsset[],
): FirePortfolioValuation {
  const values: Record<string, number> = {};
  for (const asset of assets) {
    values[asset.id] = clampNonNegativeFinite(asset.value);
  }
  return {
    id: generateId("val"),
    date: asOfDate,
    values,
    note: "Initial valuation",
  };
}

/**
 * Updates the latest valuation snapshot (or creates one if none exist)
 * with values from the given portfolio.assets list.
 */
export function upsertLatestValuationFromAssets(
  portfolio: FirePortfolio,
  assetIdsToSync?: string[],
): FirePortfolio {
  const sorted = sortValuationsAsc(portfolio.valuations);
  const assets = portfolio.assets;

  if (sorted.length === 0) {
    if (assets.length === 0) {
      return { ...portfolio, valuations: [] };
    }
    return {
      ...portfolio,
      valuations: [buildInitialValuationSnapshot(portfolio.asOfDate, assets)],
    };
  }

  const latestIdx = sorted.length - 1;
  const latest = sorted[latestIdx];
  const nextValues: Record<string, number> = { ...latest.values };
  const nextAssetDates: Record<string, string> = {
    ...(latest.assetDates ?? {}),
  };
  const targetIds = assetIdsToSync ? new Set(assetIdsToSync) : null;

  for (const asset of assets) {
    if (targetIds && !targetIds.has(asset.id)) continue;
    nextValues[asset.id] = clampNonNegativeFinite(asset.value);
    nextAssetDates[asset.id] = latest.date;
  }

  const updatedValuations = sorted.map((v, idx) =>
    idx === latestIdx
      ? {
          ...v,
          values: nextValues,
          ...(Object.keys(nextAssetDates).length > 0
            ? { assetDates: nextAssetDates }
            : {}),
        }
      : v,
  );

  return {
    ...portfolio,
    asOfDate: latest.date,
    valuations: updatedValuations,
  };
}

/**
 * Derives institution, ownerId, and type on every portfolio asset from its linked FireAccount.
 * If an asset's linked account was deleted, preserves its last fallback values and clears accountId.
 */
export function syncAssetsWithAccounts(
  assets: FirePortfolioAsset[],
  accounts: FireAccount[],
): FirePortfolioAsset[] {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  return assets.map((asset) => {
    if (!asset.accountId) return asset;
    const acct = accountById.get(asset.accountId);
    if (!acct) {
      return { ...asset, accountId: null };
    }
    const nextOwnerId = acct.ownerId ?? null;
    const nextJointOwnerIds =
      nextOwnerId === null &&
      acct.jointOwnerIds &&
      acct.jointOwnerIds.length > 0
        ? acct.jointOwnerIds
        : undefined;
    const next: FirePortfolioAsset = {
      ...asset,
      institution: acct.institution,
      ownerId: nextOwnerId,
      type: mapAccountToPortfolioAssetType(acct),
    };
    if (nextJointOwnerIds) {
      next.jointOwnerIds = nextJointOwnerIds;
    } else {
      delete next.jointOwnerIds;
    }
    return next;
  });
}

function seedValuationAssetEntry(
  asset: FirePortfolioAsset,
  targetAssetId: string,
  safeVal: number,
  date: string,
  seedSource: FirePortfolioValuation | null,
  fallbackAsOfDate: string | undefined,
  enforceActiveRanges: boolean,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>,
): { value: number; assetDate: string } | null {
  if (asset.id === targetAssetId) {
    return { value: safeVal, assetDate: date };
  }
  if (
    enforceActiveRanges &&
    !isAssetActiveOnDate(asset, date, accountById, institutionRanges)
  ) {
    return null;
  }
  if (seedSource && Object.hasOwn(seedSource.values, asset.id)) {
    return {
      value: Math.max(0, seedSource.values[asset.id]),
      assetDate: seedSource.assetDates?.[asset.id] ?? seedSource.date,
    };
  }
  return {
    value: clampNonNegativeFinite(asset.value),
    assetDate: seedSource?.date ?? fallbackAsOfDate ?? date,
  };
}

function buildNewValuationSnapshotForDate(params: {
  portfolio: FirePortfolio;
  sorted: FirePortfolioValuation[];
  date: string;
  assetId: string;
  safeVal: number;
  enforceActiveRanges: boolean;
  accountById: Map<string, FireAccount>;
  institutionRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolioValuation {
  const prior = params.sorted.filter((v) => v.date < params.date);
  const seedSource = prior.length > 0 ? prior[prior.length - 1] : null;
  const values: Record<string, number> = {};
  const assetDates: Record<string, string> = {};
  for (const asset of params.portfolio.assets) {
    const seeded = seedValuationAssetEntry(
      asset,
      params.assetId,
      params.safeVal,
      params.date,
      seedSource,
      params.portfolio.asOfDate,
      params.enforceActiveRanges,
      params.accountById,
      params.institutionRanges,
    );
    if (!seeded) continue;
    values[asset.id] = seeded.value;
    assetDates[asset.id] = seeded.assetDate;
  }
  return { id: generateId("val"), date: params.date, values, assetDates };
}

/**
 * Records or updates an asset's value on a specific valuation date (YYYY-MM-DD).
 * If no valuation exists on that date, creates one carrying forward the latest known
 * values for all other assets on or before that date.
 */
export function upsertValuationForDate(
  portfolio: FirePortfolio,
  date: string,
  assetId: string,
  value: number,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>,
): FirePortfolio {
  const safeVal = clampNonNegativeFinite(value);
  const sorted = sortValuationsAsc(portfolio.valuations);
  const existingIdx = sorted.findIndex((v) => v.date === date);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionRanges);

  let nextValuations: FirePortfolioValuation[];
  if (existingIdx >= 0) {
    nextValuations = sorted.map((v, idx) => {
      if (idx !== existingIdx) return v;
      return {
        ...v,
        values: { ...v.values, [assetId]: safeVal },
        assetDates: { ...(v.assetDates ?? {}), [assetId]: date },
      };
    });
  } else {
    nextValuations = [
      ...sorted,
      buildNewValuationSnapshotForDate({
        portfolio,
        sorted,
        date,
        assetId,
        safeVal,
        enforceActiveRanges,
        accountById,
        institutionRanges,
      }),
    ];
  }

  return syncPortfolioWithValuations(
    {
      ...portfolio,
      valuations: nextValuations,
    },
    accounts,
    institutionRanges,
  );
}

export function getAssetClassAllocationBreakdown(
  asset: FirePortfolioAsset,
  assetClasses: ReadonlyArray<FireAssetClass> = STANDARD_ASSET_CLASSES,
  securityById?: ReadonlyMap<string, FireSecurity>,
): AssetAllocationBreakdown {
  const effectiveClasses =
    assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const classMap = new Map(effectiveClasses.map((ac) => [ac.id, ac]));
  const items: AssetAllocationItem[] = [];
  let allocatedPct = 0;
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);

  for (const alloc of resolved.allocations ?? []) {
    const ac = classMap.get(alloc.assetClassId);
    if (!ac) continue;
    const pct = Number.isFinite(alloc.percentage)
      ? Math.max(0, Math.min(100, alloc.percentage))
      : 0;
    const usablePct = Math.min(pct, Math.max(0, 100 - allocatedPct));
    if (usablePct <= 0) continue;
    items.push({
      assetClassId: ac.id,
      name: ac.name,
      shortName: ac.shortName || ac.name,
      color: ac.color,
      percentage: usablePct,
    });
    allocatedPct += usablePct;
  }

  const clampedAllocated = Math.min(100, allocatedPct);
  const unallocatedPct = Math.max(0, 100 - clampedAllocated);

  return {
    items,
    allocatedPct,
    unallocatedPct,
  };
}

export function getGeographyAllocationBreakdown(
  asset: FirePortfolioAsset,
  securityById?: ReadonlyMap<string, FireSecurity>,
): AssetGeographyBreakdown {
  const geoMap = new Map(STANDARD_GEOGRAPHIES.map((g) => [g.id, g]));
  const items: AssetGeographyItem[] = [];
  let allocatedPct = 0;
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);

  for (const geo of resolved.geographyAllocations ?? []) {
    const def = geoMap.get(geo.geographyId);
    if (!def) continue;
    const pct = Number.isFinite(geo.percentage)
      ? Math.max(0, Math.min(100, geo.percentage))
      : 0;
    const usablePct = Math.min(pct, Math.max(0, 100 - allocatedPct));
    if (usablePct <= 0) continue;
    items.push({
      geographyId: def.id,
      name: def.name,
      shortName: def.shortName,
      color: def.color,
      percentage: usablePct,
    });
    allocatedPct += usablePct;
  }

  const clampedAllocated = Math.min(100, allocatedPct);
  const unspecifiedPct = Math.max(0, 100 - clampedAllocated);

  return {
    items,
    allocatedPct,
    unspecifiedPct,
  };
}

function clampPercent(raw: number): number {
  return Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
}

function accumulateSingleAssetClasses(
  asset: FirePortfolioAsset,
  val: number,
  validClassIds: Set<string>,
  map: Record<string, { amount: number; count: number }>,
  securityById?: ReadonlyMap<string, FireSecurity>,
): { unallocatedAmount: number; countedUnallocated: boolean } {
  let allocatedPct = 0;
  const seenForAsset = new Set<string>();
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);
  const allocations = resolved.allocations ?? [];

  for (const alloc of allocations) {
    if (!validClassIds.has(alloc.assetClassId)) continue;
    const pct = clampPercent(alloc.percentage);
    const effectivePct = Math.min(pct, Math.max(0, 100 - allocatedPct));
    if (effectivePct <= 0) continue;
    allocatedPct += effectivePct;
    map[alloc.assetClassId].amount += val * (effectivePct / 100);
    if (!seenForAsset.has(alloc.assetClassId)) {
      map[alloc.assetClassId].count += 1;
      seenForAsset.add(alloc.assetClassId);
    }
  }

  const remainingPct = Math.max(0, 100 - allocatedPct);
  if (remainingPct <= 0.001) {
    return { unallocatedAmount: 0, countedUnallocated: false };
  }
  return {
    unallocatedAmount: val * (remainingPct / 100),
    countedUnallocated: val > 0 || allocations.length === 0,
  };
}

function computeAssetClassTotals(
  assets: FirePortfolioAsset[],
  assetClasses: ReadonlyArray<FireAssetClass>,
  getValue: (asset: FirePortfolioAsset) => number,
  securityById?: ReadonlyMap<string, FireSecurity>,
): {
  map: Record<string, { amount: number; count: number }>;
  unallocatedAmount: number;
  unallocatedCount: number;
  totalBalance: number;
} {
  const effectiveClasses =
    assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const validClassIds = new Set<string>(effectiveClasses.map((ac) => ac.id));
  const map: Record<string, { amount: number; count: number }> = {};
  for (const ac of effectiveClasses) {
    map[ac.id] = { amount: 0, count: 0 };
  }

  let unallocatedAmount = 0;
  let unallocatedCount = 0;
  let totalBalance = 0;

  for (const asset of assets) {
    const val = Math.max(0, getValue(asset));
    totalBalance += val;
    const res = accumulateSingleAssetClasses(
      asset,
      val,
      validClassIds,
      map,
      securityById,
    );
    unallocatedAmount += res.unallocatedAmount;
    if (res.countedUnallocated) unallocatedCount += 1;
  }

  return { map, unallocatedAmount, unallocatedCount, totalBalance };
}

function accumulateSingleAssetGeography(
  asset: FirePortfolioAsset,
  val: number,
  validGeoIds: Set<string>,
  map: Record<string, { amount: number; count: number }>,
  securityById?: ReadonlyMap<string, FireSecurity>,
): {
  classifiedAmount: number;
  unspecifiedAmount: number;
  countedUnspecified: boolean;
  hasGeoConfig: boolean;
} {
  let allocatedPct = 0;
  let classifiedAmount = 0;
  let hasGeoConfig = false;
  const seenForAsset = new Set<string>();
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);
  const geographyAllocations = resolved.geographyAllocations ?? [];

  for (const geo of geographyAllocations) {
    if (!validGeoIds.has(geo.geographyId)) continue;
    const pct = clampPercent(geo.percentage);
    if (pct <= 0) continue;
    hasGeoConfig = true;
    const effectivePct = Math.min(pct, Math.max(0, 100 - allocatedPct));
    if (effectivePct <= 0) continue;
    allocatedPct += effectivePct;
    const amt = val * (effectivePct / 100);
    classifiedAmount += amt;
    map[geo.geographyId].amount += amt;
    if (!seenForAsset.has(geo.geographyId)) {
      map[geo.geographyId].count += 1;
      seenForAsset.add(geo.geographyId);
    }
  }

  const remainingPct = Math.max(0, 100 - allocatedPct);
  if (remainingPct <= 0.001) {
    return {
      classifiedAmount,
      unspecifiedAmount: 0,
      countedUnspecified: false,
      hasGeoConfig,
    };
  }
  return {
    classifiedAmount,
    unspecifiedAmount: val * (remainingPct / 100),
    countedUnspecified: val > 0 || geographyAllocations.length === 0,
    hasGeoConfig,
  };
}

function computeGeographyTotals(
  assets: FirePortfolioAsset[],
  getValue: (asset: FirePortfolioAsset) => number,
  securityById?: ReadonlyMap<string, FireSecurity>,
): {
  map: Record<string, { amount: number; count: number }>;
  classifiedAmount: number;
  unspecifiedAmount: number;
  unspecifiedCount: number;
  totalBalance: number;
  hasAnyGeoConfig: boolean;
} {
  const validGeoIds = new Set<string>(STANDARD_GEOGRAPHIES.map((g) => g.id));
  const map: Record<string, { amount: number; count: number }> = {};
  for (const g of STANDARD_GEOGRAPHIES) {
    map[g.id] = { amount: 0, count: 0 };
  }

  let classifiedAmount = 0;
  let unspecifiedAmount = 0;
  let unspecifiedCount = 0;
  let totalBalance = 0;
  let hasAnyGeoConfig = false;

  for (const asset of assets) {
    const val = Math.max(0, getValue(asset));
    totalBalance += val;
    const res = accumulateSingleAssetGeography(
      asset,
      val,
      validGeoIds,
      map,
      securityById,
    );
    classifiedAmount += res.classifiedAmount;
    unspecifiedAmount += res.unspecifiedAmount;
    if (res.countedUnspecified) unspecifiedCount += 1;
    if (res.hasGeoConfig) hasAnyGeoConfig = true;
  }

  return {
    map,
    classifiedAmount,
    unspecifiedAmount,
    unspecifiedCount,
    totalBalance,
    hasAnyGeoConfig,
  };
}

export function getPortfolioAssetClassSummary(
  assets: FirePortfolioAsset[],
  assetClasses: ReadonlyArray<FireAssetClass> = STANDARD_ASSET_CLASSES,
  securityById?: ReadonlyMap<string, FireSecurity>,
): PortfolioGroupTotal[] {
  const effectiveClasses =
    assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const { map, unallocatedAmount, unallocatedCount, totalBalance } =
    computeAssetClassTotals(
      assets,
      effectiveClasses,
      (asset) => (Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0),
      securityById,
    );

  const pctOf = (amount: number) =>
    totalBalance > 0 ? (amount / totalBalance) * 100 : 0;

  const rows: PortfolioGroupTotal[] = effectiveClasses.map((ac) => {
    const entry = map[ac.id] ?? { amount: 0, count: 0 };
    return {
      key: ac.id,
      label: ac.name,
      total: entry.amount,
      pct: pctOf(entry.amount),
      count: entry.count,
      color: ac.color,
    };
  });

  if (unallocatedAmount > 0.5) {
    rows.push({
      key: UNALLOCATED_ASSET_CLASS_ID,
      label: "Unallocated",
      total: unallocatedAmount,
      pct: pctOf(unallocatedAmount),
      count: unallocatedCount,
      color: UNALLOCATED_ASSET_CLASS_COLOR,
    });
  }

  return rows;
}

export function getPortfolioGeographySummary(
  assets: FirePortfolioAsset[],
  securityById?: ReadonlyMap<string, FireSecurity>,
): {
  rows: PortfolioGroupTotal[];
  hasAnyGeoConfig: boolean;
} {
  const {
    map,
    unspecifiedAmount,
    unspecifiedCount,
    totalBalance,
    hasAnyGeoConfig,
  } = computeGeographyTotals(
    assets,
    (asset) => (Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0),
    securityById,
  );

  if (!hasAnyGeoConfig) {
    return { rows: [], hasAnyGeoConfig: false };
  }

  const pctOf = (amount: number) =>
    totalBalance > 0 ? (amount / totalBalance) * 100 : 0;

  const rows: PortfolioGroupTotal[] = STANDARD_GEOGRAPHIES.map((g) => {
    const entry = map[g.id] ?? { amount: 0, count: 0 };
    return {
      key: g.id,
      label: g.name,
      total: entry.amount,
      pct: pctOf(entry.amount),
      count: entry.count,
      color: g.color,
    };
  });

  if (unspecifiedAmount > 0.5) {
    rows.push({
      key: UNSPECIFIED_GEOGRAPHY_ID,
      label: "Unspecified",
      total: unspecifiedAmount,
      pct: pctOf(unspecifiedAmount),
      count: unspecifiedCount,
      color: UNSPECIFIED_GEOGRAPHY_COLOR,
    });
  }

  return { rows, hasAnyGeoConfig: true };
}

function resolveAssetOwnerIdentity(
  asset: FirePortfolioAsset,
  accountById: Map<string, FireAccount>,
): {
  ownerId: string | null;
  jointOwnerIds: ReadonlyArray<string> | undefined;
} {
  const linkedAcct = asset.accountId
    ? accountById.get(asset.accountId)
    : undefined;
  const ownerId = linkedAcct
    ? (linkedAcct.ownerId ?? null)
    : (asset.ownerId ?? null);
  const jointOwnerIds =
    ownerId === null
      ? linkedAcct
        ? linkedAcct.jointOwnerIds
        : asset.jointOwnerIds
      : undefined;
  return { ownerId, jointOwnerIds };
}

function addToLabeledGroupMap(
  map: Map<string, { label: string; total: number; count: number }>,
  key: string,
  label: string,
  val: number,
  preserveExistingLabel: boolean,
): void {
  const prev = map.get(key) ?? { label, total: 0, count: 0 };
  map.set(key, {
    label: preserveExistingLabel ? prev.label : label,
    total: prev.total + val,
    count: prev.count + 1,
  });
}

function sortGroupTotalsFromMap(
  map: Map<string, { label: string; total: number; count: number }>,
  pctOf: (amount: number) => number,
): PortfolioGroupTotal[] {
  return Array.from(map.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      total: item.total,
      pct: pctOf(item.total),
      count: item.count,
    }))
    .sort((a, b) => b.total - a.total);
}

export function summarizePortfolio(
  portfolio: FirePortfolio | undefined,
  people: FirePerson[] = [],
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>,
): PortfolioSummary {
  const rawAssets = portfolio?.assets ?? [];
  const asOfDate = portfolio?.asOfDate ?? new Date().toISOString().slice(0, 10);

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionRanges);

  const assets = rawAssets.map((asset) => {
    const isActive =
      !enforceActiveRanges ||
      isAssetActiveOnDate(asset, asOfDate, accountById, institutionRanges);
    const val = isActive ? clampNonNegativeFinite(asset.value) : 0;
    return val === asset.value ? asset : { ...asset, value: val };
  });

  let totalBalance = 0;
  let registeredBalance = 0;
  let nonRegisteredBalance = 0;

  const typeMap = new Map<
    FirePortfolioAssetType,
    { total: number; count: number }
  >();
  const ownerMap = new Map<
    string,
    { label: string; total: number; count: number }
  >();
  const instMap = new Map<
    string,
    { label: string; total: number; count: number }
  >();

  for (const asset of assets) {
    const val = clampNonNegativeFinite(asset.value);
    totalBalance += val;
    if (isRegisteredPortfolioAssetType(asset.type)) registeredBalance += val;
    else nonRegisteredBalance += val;

    const prevType = typeMap.get(asset.type) ?? { total: 0, count: 0 };
    typeMap.set(asset.type, {
      total: prevType.total + val,
      count: prevType.count + 1,
    });

    const { ownerId, jointOwnerIds } = resolveAssetOwnerIdentity(
      asset,
      accountById,
    );
    addToLabeledGroupMap(
      ownerMap,
      getOwnerGroupKey(ownerId, jointOwnerIds, people),
      getOwnerDisplayName(ownerId, people, jointOwnerIds),
      val,
      false,
    );

    const instLabel = asset.institution.trim() || "Unspecified";
    addToLabeledGroupMap(
      instMap,
      instLabel.toLowerCase(),
      instLabel,
      val,
      true,
    );
  }

  const pctOf = (amount: number) =>
    totalBalance > 0 ? (amount / totalBalance) * 100 : 0;

  const byType: PortfolioGroupTotal[] = FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.map(
    (opt) => {
      const entry = typeMap.get(opt.value);
      const total = entry?.total ?? 0;
      return {
        key: opt.value,
        label: getPortfolioAssetTypeLabel(opt.value),
        total,
        pct: pctOf(total),
        count: entry?.count ?? 0,
      };
    },
  ).filter((row) => row.count > 0 || row.total > 0);

  const securityById = buildSecurityByIdMap(portfolio?.securities);
  const byAssetClass = getPortfolioAssetClassSummary(
    assets,
    STANDARD_ASSET_CLASSES,
    securityById,
  );
  const { rows: byGeography, hasAnyGeoConfig } = getPortfolioGeographySummary(
    assets,
    securityById,
  );

  return {
    asOfDate,
    totalBalance,
    assetCount: assets.length,
    registeredBalance,
    nonRegisteredBalance,
    hasGeographyAllocations: hasAnyGeoConfig,
    byType,
    byOwner: sortGroupTotalsFromMap(ownerMap, pctOf),
    byInstitution: sortGroupTotalsFromMap(instMap, pctOf),
    byAssetClass,
    byGeography,
  };
}

function collectValuationAssetBreakdown(
  val: FirePortfolioValuation,
  assets: FirePortfolioAsset[],
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>,
) {
  const assetValues: Record<string, number> = {};
  const byInstitution: Record<string, number> = {};
  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionRanges);
  let recordedAssetCount = 0;

  for (const asset of assets) {
    const hasEntry = Object.hasOwn(val.values, asset.id);
    const isActive =
      !enforceActiveRanges ||
      isAssetActiveOnDate(asset, val.date, accountById, institutionRanges);
    const amount =
      hasEntry && isActive ? clampNonNegativeFinite(val.values[asset.id]) : 0;
    assetValues[asset.id] = amount;
    if (hasEntry && isActive) recordedAssetCount += 1;

    const inst = asset.institution.trim() || "Unspecified";
    byInstitution[inst] = (byInstitution[inst] ?? 0) + amount;
  }

  return { assetValues, byInstitution, recordedAssetCount };
}

function toAmountPctMap(
  ids: ReadonlyArray<string>,
  map: Record<string, { amount: number; count: number }>,
  totalBalance: number,
): Record<string, { amount: number; pct: number }> {
  const result: Record<string, { amount: number; pct: number }> = {};
  for (const id of ids) {
    const amt = map[id]?.amount ?? 0;
    result[id] = {
      amount: amt,
      pct: totalBalance > 0 ? (amt / totalBalance) * 100 : 0,
    };
  }
  return result;
}

function buildPointFromValuation(
  val: FirePortfolioValuation,
  assets: FirePortfolioAsset[],
  assetClasses: ReadonlyArray<FireAssetClass>,
  prevTotal: number | null,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>,
  securityById?: ReadonlyMap<string, FireSecurity>,
): PortfolioValuationPoint {
  const effectiveClasses =
    assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const year = Number(val.date.slice(0, 4)) || new Date().getFullYear();

  const { assetValues, byInstitution, recordedAssetCount } =
    collectValuationAssetBreakdown(val, assets, accountById, institutionRanges);

  const { map, unallocatedAmount, totalBalance } = computeAssetClassTotals(
    assets,
    effectiveClasses,
    (asset) => assetValues[asset.id] ?? 0,
    securityById,
  );
  const byAssetClass = toAmountPctMap(
    effectiveClasses.map((ac) => ac.id),
    map,
    totalBalance,
  );

  const geoTotals = computeGeographyTotals(
    assets,
    (asset) => assetValues[asset.id] ?? 0,
    securityById,
  );
  const byGeography = toAmountPctMap(
    STANDARD_GEOGRAPHIES.map((g) => g.id),
    geoTotals.map,
    totalBalance,
  );

  const unallocatedPct =
    totalBalance > 0 ? (unallocatedAmount / totalBalance) * 100 : 0;
  const unspecifiedGeoPct =
    totalBalance > 0 ? (geoTotals.unspecifiedAmount / totalBalance) * 100 : 0;
  const deltaAmount = prevTotal !== null ? totalBalance - prevTotal : null;
  const deltaPct =
    prevTotal !== null && prevTotal > 0
      ? ((totalBalance - prevTotal) / prevTotal) * 100
      : null;

  return {
    id: val.id,
    date: val.date,
    year,
    note: val.note,
    totalBalance,
    assetValues,
    recordedAssetCount,
    byInstitution,
    byAssetClass,
    unallocatedAmount,
    unallocatedPct,
    byGeography,
    unspecifiedGeoAmount: geoTotals.unspecifiedAmount,
    unspecifiedGeoPct,
    deltaAmount,
    deltaPct,
  };
}

export function buildValuationTimeline(
  portfolio: FirePortfolio | undefined,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>,
): PortfolioValuationPoint[] {
  if (!portfolio) return [];
  const assets = portfolio.assets ?? [];
  const sorted = sortValuationsAsc(portfolio.valuations);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const securityById = buildSecurityByIdMap(portfolio.securities);

  // Fallback synthetic point if assets exist without valuations yet
  if (sorted.length === 0) {
    if (assets.length === 0) return [];
    const values: Record<string, number> = {};
    for (const a of assets) values[a.id] = Math.max(0, a.value);
    return [
      buildPointFromValuation(
        { id: "__current__", date: portfolio.asOfDate, values },
        assets,
        STANDARD_ASSET_CLASSES,
        null,
        accountById,
        institutionRanges,
        securityById,
      ),
    ];
  }

  const points: PortfolioValuationPoint[] = [];
  let prevTotal: number | null = null;
  for (const val of sorted) {
    const point = buildPointFromValuation(
      val,
      assets,
      STANDARD_ASSET_CLASSES,
      prevTotal,
      accountById,
      institutionRanges,
      securityById,
    );
    points.push(point);
    prevTotal = point.totalBalance;
  }
  return points;
}

export function buildAnnualPortfolioSeries(
  portfolio: FirePortfolio | undefined,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>,
): PortfolioValuationPoint[] {
  const timeline = buildValuationTimeline(
    portfolio,
    accounts,
    institutionRanges,
  );
  if (timeline.length === 0) return [];

  // Keep the latest valuation for each calendar year
  const byYear = new Map<number, PortfolioValuationPoint>();
  for (const pt of timeline) {
    byYear.set(pt.year, pt);
  }

  const orderedYears = Array.from(byYear.keys()).sort((a, b) => a - b);
  let prevTotal: number | null = null;

  return orderedYears.flatMap((yr) => {
    const pt = byYear.get(yr);
    if (!pt) return [];
    const deltaAmount = prevTotal !== null ? pt.totalBalance - prevTotal : null;
    const deltaPct =
      prevTotal !== null && prevTotal > 0
        ? ((pt.totalBalance - prevTotal) / prevTotal) * 100
        : null;
    prevTotal = pt.totalBalance;
    return [
      {
        ...pt,
        deltaAmount,
        deltaPct,
      },
    ];
  });
}
