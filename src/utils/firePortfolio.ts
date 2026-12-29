import {
  FireAccount,
  FireActiveDateRange,
  FireAssetClass,
  FireGeographyId,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FirePortfolioValuation,
  FireStandardAssetClassId,
} from '../types/fire';
import { generateId } from './defaults';
import {
  FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS,
  getPortfolioAssetTypeLabel,
  isRegisteredPortfolioAssetType,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from './fireDefaults';

export const UNALLOCATED_ASSET_CLASS_ID = '__unallocated__';
export const UNSPECIFIED_GEOGRAPHY_ID = '__unspecified_geo__';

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

export function collectInstitutions(
  explicitInstitutions: string[] = [],
  accounts: FireAccount[] = [],
  assets: FirePortfolioAsset[] = []
): string[] {
  const seen = new Map<string, string>();
  const add = (raw: string | undefined | null) => {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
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

export type ActiveDateStatus = 'active' | 'upcoming' | 'inactive';

export interface EffectiveActiveStatus {
  isActive: boolean;
  status: ActiveDateStatus;
  source: 'account' | 'institution' | null;
  activeFrom: string | null;
  activeTo: string | null;
}

export function normalizeIsoDateOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export function getInstitutionKey(name: string): string {
  return name.trim().toLowerCase();
}

export function getInstitutionActiveRange(
  institutionName: string,
  ranges?: Record<string, FireActiveDateRange>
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
  activeTo?: string | null
): ActiveDateStatus {
  const ref = normalizeIsoDateOrNull(targetDate);
  if (!ref) return 'active';
  const from = normalizeIsoDateOrNull(activeFrom);
  const to = normalizeIsoDateOrNull(activeTo);
  if (from && ref < from) return 'upcoming';
  if (to && ref > to) return 'inactive';
  return 'active';
}

export function isInstitutionActiveOnDate(
  institutionName: string,
  targetDate: string,
  ranges?: Record<string, FireActiveDateRange>
): boolean {
  const range = getInstitutionActiveRange(institutionName, ranges);
  if (!range) return true;
  return getActiveRangeStatus(targetDate, range.activeFrom, range.activeTo) === 'active';
}

export function getEffectiveAccountActiveStatus(
  account: Pick<FireAccount, 'institution' | 'activeFrom' | 'activeTo'>,
  targetDate: string,
  institutionRanges?: Record<string, FireActiveDateRange>
): EffectiveActiveStatus {
  const acctFrom = normalizeIsoDateOrNull(account.activeFrom);
  const acctTo = normalizeIsoDateOrNull(account.activeTo);
  const acctStatus = getActiveRangeStatus(targetDate, acctFrom, acctTo);

  const instRange = getInstitutionActiveRange(account.institution, institutionRanges);
  const instFrom = normalizeIsoDateOrNull(instRange?.activeFrom);
  const instTo = normalizeIsoDateOrNull(instRange?.activeTo);
  const instStatus = getActiveRangeStatus(targetDate, instFrom, instTo);

  if (acctStatus !== 'active') {
    return {
      isActive: false,
      status: acctStatus,
      source: 'account',
      activeFrom: acctFrom,
      activeTo: acctTo,
    };
  }
  if (instStatus !== 'active') {
    return {
      isActive: false,
      status: instStatus,
      source: 'institution',
      activeFrom: instFrom,
      activeTo: instTo,
    };
  }
  return {
    isActive: true,
    status: 'active',
    source: acctFrom || acctTo ? 'account' : instFrom || instTo ? 'institution' : null,
    activeFrom: acctFrom ?? instFrom,
    activeTo: acctTo ?? instTo,
  };
}

export function isAccountActiveOnDate(
  account: Pick<FireAccount, 'institution' | 'activeFrom' | 'activeTo'>,
  targetDate: string,
  institutionRanges?: Record<string, FireActiveDateRange>
): boolean {
  return getEffectiveAccountActiveStatus(account, targetDate, institutionRanges).isActive;
}

export function isAssetActiveOnDate(
  asset: Pick<FirePortfolioAsset, 'accountId' | 'institution'>,
  targetDate: string,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>
): boolean {
  if (asset.accountId) {
    const acct = accountById.get(asset.accountId);
    if (acct) {
      return isAccountActiveOnDate(acct, targetDate, institutionRanges);
    }
  }
  return isInstitutionActiveOnDate(asset.institution, targetDate, institutionRanges);
}

export function formatActiveDateRange(
  activeFrom?: string | null,
  activeTo?: string | null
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
  activeTo?: string | null
): string | null {
  const from = normalizeIsoDateOrNull(activeFrom);
  const to = normalizeIsoDateOrNull(activeTo);
  if (status === 'upcoming' && from) return `Starts ${from}`;
  if (status === 'inactive' && to) return `Ended ${to}`;
  return formatActiveDateRange(from, to);
}

export function normalizeJointOwnerIds(
  jointOwnerIds: ReadonlyArray<string> | undefined | null,
  people: ReadonlyArray<FirePerson>
): string[] {
  if (!jointOwnerIds || jointOwnerIds.length === 0) return [];
  const validSet = new Set(jointOwnerIds);
  return people.filter((p) => validSet.has(p.id)).map((p) => p.id);
}

export function getOwnerGroupKey(
  ownerId: string | null,
  jointOwnerIds?: ReadonlyArray<string>,
  people: ReadonlyArray<FirePerson> = []
): string {
  if (ownerId) return ownerId;
  const resolved = people.length > 0 ? normalizeJointOwnerIds(jointOwnerIds, people) : [];
  return resolved.length > 0 ? `__joint__:${resolved.join(',')}` : '__joint__';
}

function getPersonShortName(person: FirePerson): string {
  if (person.name.trim()) return person.name.trim();
  if (person.role === 'primary') return 'Primary Planner';
  if (person.role === 'spouse') return 'Spouse / Partner';
  return 'Child';
}

export function getOwnerDisplayName(
  ownerId: string | null,
  people: FirePerson[],
  jointOwnerIds?: ReadonlyArray<string>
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
    return `Joint (${names.slice(0, -1).join(', ')} & ${names[names.length - 1]})`;
  }
  return 'Joint';
}

export function sortValuationsAsc(
  valuations: FirePortfolioValuation[] | undefined
): FirePortfolioValuation[] {
  if (!valuations || valuations.length === 0) return [];
  return [...valuations].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
  );
}

/**
 * Keeps portfolio.asOfDate and each asset's current value synchronized
 * with the latest chronological valuation snapshot.
 */
export function syncPortfolioWithValuations(
  portfolio: FirePortfolio,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>
): FirePortfolio {
  const rawSorted = sortValuationsAsc(portfolio.valuations);
  if (rawSorted.length === 0) {
    return {
      ...portfolio,
      valuations: [],
    };
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges = accountById.size > 0 || Boolean(institutionRanges);

  // Clean up any spurious assetDates where an unchanged balance was mistakenly stamped with v.date
  const sorted = rawSorted.map((v, idx) => {
    if (!v.assetDates || idx === 0) return v;
    const prev = rawSorted[idx - 1];
    let hasChanges = false;
    const cleanDates: Record<string, string> = { ...v.assetDates };
    for (const [assetId, d] of Object.entries(cleanDates)) {
      if (
        d === v.date &&
        prev &&
        Object.prototype.hasOwnProperty.call(prev.values, assetId) &&
        Object.prototype.hasOwnProperty.call(v.values, assetId) &&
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

  const latest = sorted[sorted.length - 1];
  const nextAssets = portfolio.assets.map((asset) => {
    if (enforceActiveRanges && !isAssetActiveOnDate(asset, latest.date, accountById, institutionRanges)) {
      return asset.value !== 0 ? { ...asset, value: 0 } : asset;
    }
    if (Object.prototype.hasOwnProperty.call(latest.values, asset.id)) {
      const nextVal = Number.isFinite(latest.values[asset.id])
        ? Math.max(0, latest.values[asset.id])
        : 0;
      return { ...asset, value: nextVal };
    }
    return asset;
  });
  return {
    ...portfolio,
    asOfDate: latest.date,
    assets: nextAssets,
    valuations: sorted,
  };
}

/**
 * Updates the latest valuation snapshot (or creates one if none exist)
 * with values from the given portfolio.assets list.
 */
export function upsertLatestValuationFromAssets(
  portfolio: FirePortfolio,
  assetIdsToSync?: string[]
): FirePortfolio {
  const sorted = sortValuationsAsc(portfolio.valuations);
  const assets = portfolio.assets;

  if (sorted.length === 0) {
    if (assets.length === 0) {
      return { ...portfolio, valuations: [] };
    }
    const values: Record<string, number> = {};
    for (const asset of assets) {
      values[asset.id] = Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
    }
    return {
      ...portfolio,
      valuations: [
        {
          id: generateId('val'),
          date: portfolio.asOfDate,
          values,
          note: 'Initial valuation',
        },
      ],
    };
  }

  const latestIdx = sorted.length - 1;
  const latest = sorted[latestIdx];
  const nextValues: Record<string, number> = { ...latest.values };
  const nextAssetDates: Record<string, string> = { ...(latest.assetDates ?? {}) };
  const targetIds = assetIdsToSync ? new Set(assetIdsToSync) : null;

  for (const asset of assets) {
    if (!targetIds || targetIds.has(asset.id)) {
      nextValues[asset.id] = Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
      nextAssetDates[asset.id] = latest.date;
    }
  }

  const updatedValuations = sorted.map((v, idx) =>
    idx === latestIdx
      ? {
          ...v,
          values: nextValues,
          ...(Object.keys(nextAssetDates).length > 0 ? { assetDates: nextAssetDates } : {}),
        }
      : v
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
  accounts: FireAccount[]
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
      nextOwnerId === null && acct.jointOwnerIds && acct.jointOwnerIds.length > 0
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
  institutionRanges?: Record<string, FireActiveDateRange>
): FirePortfolio {
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;
  const sorted = sortValuationsAsc(portfolio.valuations);
  const existingIdx = sorted.findIndex((v) => v.date === date);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const enforceActiveRanges = accountById.size > 0 || Boolean(institutionRanges);

  let nextValuations: FirePortfolioValuation[];
  if (existingIdx >= 0) {
    nextValuations = sorted.map((v, idx) => {
      if (idx !== existingIdx) return v;
      const nextAssetDates: Record<string, string> = { ...(v.assetDates ?? {}) };
      nextAssetDates[assetId] = date;
      return {
        ...v,
        values: {
          ...v.values,
          [assetId]: safeVal,
        },
        assetDates: nextAssetDates,
      };
    });
  } else {
    // Carry forward prior snapshot balances on or before the target date, or current asset values
    const prior = sorted.filter((v) => v.date < date);
    const seedSource = prior.length > 0 ? prior[prior.length - 1] : null;
    const values: Record<string, number> = {};
    const assetDates: Record<string, string> = {};
    for (const asset of portfolio.assets) {
      if (asset.id === assetId) {
        values[asset.id] = safeVal;
        assetDates[asset.id] = date;
      } else if (
        enforceActiveRanges &&
        !isAssetActiveOnDate(asset, date, accountById, institutionRanges)
      ) {
        // Do not carry forward balances onto snapshot dates outside the account's active range
        continue;
      } else if (seedSource && Object.prototype.hasOwnProperty.call(seedSource.values, asset.id)) {
        values[asset.id] = Math.max(0, seedSource.values[asset.id]);
        assetDates[asset.id] = seedSource.assetDates?.[asset.id] ?? seedSource.date;
      } else {
        values[asset.id] = Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
        assetDates[asset.id] = seedSource?.date ?? portfolio.asOfDate ?? date;
      }
    }
    nextValuations = [
      ...sorted,
      {
        id: generateId('val'),
        date,
        values,
        assetDates,
      },
    ];
  }

  return syncPortfolioWithValuations(
    {
      ...portfolio,
      valuations: nextValuations,
    },
    accounts,
    institutionRanges
  );
}

export function getAssetClassAllocationBreakdown(
  asset: FirePortfolioAsset,
  assetClasses: ReadonlyArray<FireAssetClass> = STANDARD_ASSET_CLASSES
): AssetAllocationBreakdown {
  const effectiveClasses = assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const classMap = new Map(effectiveClasses.map((ac) => [ac.id, ac]));
  const items: AssetAllocationItem[] = [];
  let allocatedPct = 0;

  for (const alloc of asset.allocations ?? []) {
    const ac = classMap.get(alloc.assetClassId);
    if (!ac) continue;
    const pct = Number.isFinite(alloc.percentage) ? Math.max(0, Math.min(100, alloc.percentage)) : 0;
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
  asset: FirePortfolioAsset
): AssetGeographyBreakdown {
  const geoMap = new Map(STANDARD_GEOGRAPHIES.map((g) => [g.id, g]));
  const items: AssetGeographyItem[] = [];
  let allocatedPct = 0;

  for (const geo of asset.geographyAllocations ?? []) {
    const def = geoMap.get(geo.geographyId);
    if (!def) continue;
    const pct = Number.isFinite(geo.percentage) ? Math.max(0, Math.min(100, geo.percentage)) : 0;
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

function computeAssetClassTotals(
  assets: FirePortfolioAsset[],
  assetClasses: ReadonlyArray<FireAssetClass>,
  getValue: (asset: FirePortfolioAsset) => number
): {
  map: Record<string, { amount: number; count: number }>;
  unallocatedAmount: number;
  unallocatedCount: number;
  totalBalance: number;
} {
  const effectiveClasses = assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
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

    let allocatedPct = 0;
    const seenForAsset = new Set<string>();

    for (const alloc of asset.allocations ?? []) {
      if (!validClassIds.has(alloc.assetClassId)) continue;
      const pct = Number.isFinite(alloc.percentage)
        ? Math.max(0, Math.min(100, alloc.percentage))
        : 0;
      if (pct <= 0) continue;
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
    if (remainingPct > 0.001) {
      unallocatedAmount += val * (remainingPct / 100);
      if (val > 0 || (asset.allocations ?? []).length === 0) {
        unallocatedCount += 1;
      }
    }
  }

  return { map, unallocatedAmount, unallocatedCount, totalBalance };
}

function computeGeographyTotals(
  assets: FirePortfolioAsset[],
  getValue: (asset: FirePortfolioAsset) => number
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

    let allocatedPct = 0;
    const seenForAsset = new Set<string>();

    for (const geo of asset.geographyAllocations ?? []) {
      if (!validGeoIds.has(geo.geographyId)) continue;
      const pct = Number.isFinite(geo.percentage)
        ? Math.max(0, Math.min(100, geo.percentage))
        : 0;
      if (pct <= 0) continue;
      hasAnyGeoConfig = true;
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
    if (remainingPct > 0.001) {
      unspecifiedAmount += val * (remainingPct / 100);
      if (val > 0 || (asset.geographyAllocations ?? []).length === 0) {
        unspecifiedCount += 1;
      }
    }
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
  assetClasses: ReadonlyArray<FireAssetClass> = STANDARD_ASSET_CLASSES
): PortfolioGroupTotal[] {
  const effectiveClasses = assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const { map, unallocatedAmount, unallocatedCount, totalBalance } = computeAssetClassTotals(
    assets,
    effectiveClasses,
    (asset) => (Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0)
  );

  const pctOf = (amount: number) => (totalBalance > 0 ? (amount / totalBalance) * 100 : 0);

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
      label: 'Unallocated',
      total: unallocatedAmount,
      pct: pctOf(unallocatedAmount),
      count: unallocatedCount,
      color: UNALLOCATED_ASSET_CLASS_COLOR,
    });
  }

  return rows;
}

export function getPortfolioGeographySummary(
  assets: FirePortfolioAsset[]
): { rows: PortfolioGroupTotal[]; hasAnyGeoConfig: boolean } {
  const {
    map,
    unspecifiedAmount,
    unspecifiedCount,
    totalBalance,
    hasAnyGeoConfig,
  } = computeGeographyTotals(assets, (asset) =>
    Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0
  );

  if (!hasAnyGeoConfig) {
    return { rows: [], hasAnyGeoConfig: false };
  }

  const pctOf = (amount: number) => (totalBalance > 0 ? (amount / totalBalance) * 100 : 0);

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
      label: 'Unspecified',
      total: unspecifiedAmount,
      pct: pctOf(unspecifiedAmount),
      count: unspecifiedCount,
      color: UNSPECIFIED_GEOGRAPHY_COLOR,
    });
  }

  return { rows, hasAnyGeoConfig: true };
}

export function summarizePortfolio(
  portfolio: FirePortfolio | undefined,
  people: FirePerson[] = [],
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>
): PortfolioSummary {
  const rawAssets = portfolio?.assets ?? [];
  const asOfDate = portfolio?.asOfDate ?? new Date().toISOString().slice(0, 10);

  const accountById = new Map<string, FireAccount>();
  for (const acct of accounts) {
    accountById.set(acct.id, acct);
  }
  const enforceActiveRanges = accountById.size > 0 || Boolean(institutionRanges);

  const assets = rawAssets.map((asset) => {
    const isActive = !enforceActiveRanges || isAssetActiveOnDate(asset, asOfDate, accountById, institutionRanges);
    const val = isActive && Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
    return val === asset.value ? asset : { ...asset, value: val };
  });

  let totalBalance = 0;
  let registeredBalance = 0;
  let nonRegisteredBalance = 0;

  const typeMap = new Map<FirePortfolioAssetType, { total: number; count: number }>();
  const ownerMap = new Map<string, { label: string; total: number; count: number }>();
  const instMap = new Map<string, { label: string; total: number; count: number }>();

  for (const asset of assets) {
    const val = Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
    totalBalance += val;
    if (isRegisteredPortfolioAssetType(asset.type)) {
      registeredBalance += val;
    } else {
      nonRegisteredBalance += val;
    }

    const prevType = typeMap.get(asset.type) ?? { total: 0, count: 0 };
    typeMap.set(asset.type, { total: prevType.total + val, count: prevType.count + 1 });

    const linkedAcct = asset.accountId ? accountById.get(asset.accountId) : undefined;
    const resolvedOwnerId = linkedAcct ? linkedAcct.ownerId ?? null : asset.ownerId ?? null;
    const resolvedJointOwnerIds =
      resolvedOwnerId === null
        ? linkedAcct
          ? linkedAcct.jointOwnerIds
          : asset.jointOwnerIds
        : undefined;
    const ownerKey = getOwnerGroupKey(resolvedOwnerId, resolvedJointOwnerIds, people);
    const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people, resolvedJointOwnerIds);
    const prevOwner = ownerMap.get(ownerKey) ?? { label: ownerLabel, total: 0, count: 0 };
    ownerMap.set(ownerKey, {
      label: ownerLabel,
      total: prevOwner.total + val,
      count: prevOwner.count + 1,
    });

    const instLabel = asset.institution.trim() || 'Unspecified';
    const instKey = instLabel.toLowerCase();
    const prevInst = instMap.get(instKey) ?? { label: instLabel, total: 0, count: 0 };
    instMap.set(instKey, {
      label: prevInst.label,
      total: prevInst.total + val,
      count: prevInst.count + 1,
    });
  }

  const pctOf = (amount: number) => (totalBalance > 0 ? (amount / totalBalance) * 100 : 0);

  const byType: PortfolioGroupTotal[] = FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.map((opt) => {
    const entry = typeMap.get(opt.value);
    const total = entry?.total ?? 0;
    return {
      key: opt.value,
      label: getPortfolioAssetTypeLabel(opt.value),
      total,
      pct: pctOf(total),
      count: entry?.count ?? 0,
    };
  }).filter((row) => row.count > 0 || row.total > 0);

  const byOwner: PortfolioGroupTotal[] = Array.from(ownerMap.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      total: item.total,
      pct: pctOf(item.total),
      count: item.count,
    }))
    .sort((a, b) => b.total - a.total);

  const byInstitution: PortfolioGroupTotal[] = Array.from(instMap.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      total: item.total,
      pct: pctOf(item.total),
      count: item.count,
    }))
    .sort((a, b) => b.total - a.total);

  const byAssetClass = getPortfolioAssetClassSummary(assets, STANDARD_ASSET_CLASSES);
  const { rows: byGeography, hasAnyGeoConfig } = getPortfolioGeographySummary(assets);

  return {
    asOfDate,
    totalBalance,
    assetCount: assets.length,
    registeredBalance,
    nonRegisteredBalance,
    hasGeographyAllocations: hasAnyGeoConfig,
    byType,
    byOwner,
    byInstitution,
    byAssetClass,
    byGeography,
  };
}

function buildPointFromValuation(
  val: FirePortfolioValuation,
  assets: FirePortfolioAsset[],
  assetClasses: ReadonlyArray<FireAssetClass>,
  prevTotal: number | null,
  accountById: Map<string, FireAccount>,
  institutionRanges?: Record<string, FireActiveDateRange>
): PortfolioValuationPoint {
  const effectiveClasses = assetClasses.length > 0 ? assetClasses : STANDARD_ASSET_CLASSES;
  const year = Number(val.date.slice(0, 4)) || new Date().getFullYear();
  const assetValues: Record<string, number> = {};
  const byInstitution: Record<string, number> = {};
  const enforceActiveRanges = accountById.size > 0 || Boolean(institutionRanges);
  let recordedAssetCount = 0;

  for (const asset of assets) {
    const hasEntry = Object.prototype.hasOwnProperty.call(val.values, asset.id);
    const isActive =
      !enforceActiveRanges || isAssetActiveOnDate(asset, val.date, accountById, institutionRanges);
    const amount =
      hasEntry && isActive && Number.isFinite(val.values[asset.id])
        ? Math.max(0, val.values[asset.id])
        : 0;
    assetValues[asset.id] = amount;
    if (hasEntry && isActive) recordedAssetCount += 1;

    const inst = asset.institution.trim() || 'Unspecified';
    byInstitution[inst] = (byInstitution[inst] ?? 0) + amount;
  }

  const { map, unallocatedAmount, totalBalance } = computeAssetClassTotals(
    assets,
    effectiveClasses,
    (asset) => assetValues[asset.id] ?? 0
  );

  const byAssetClass: Record<string, { amount: number; pct: number }> = {};
  for (const ac of effectiveClasses) {
    const amt = map[ac.id]?.amount ?? 0;
    byAssetClass[ac.id] = {
      amount: amt,
      pct: totalBalance > 0 ? (amt / totalBalance) * 100 : 0,
    };
  }

  const geoTotals = computeGeographyTotals(assets, (asset) => assetValues[asset.id] ?? 0);
  const byGeography: Record<string, { amount: number; pct: number }> = {};
  for (const g of STANDARD_GEOGRAPHIES) {
    const amt = geoTotals.map[g.id]?.amount ?? 0;
    byGeography[g.id] = {
      amount: amt,
      pct: totalBalance > 0 ? (amt / totalBalance) * 100 : 0,
    };
  }

  const unallocatedPct = totalBalance > 0 ? (unallocatedAmount / totalBalance) * 100 : 0;
  const unspecifiedGeoPct =
    totalBalance > 0 ? (geoTotals.unspecifiedAmount / totalBalance) * 100 : 0;
  const deltaAmount = prevTotal !== null ? totalBalance - prevTotal : null;
  const deltaPct =
    prevTotal !== null && prevTotal > 0 ? ((totalBalance - prevTotal) / prevTotal) * 100 : null;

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
  institutionRanges?: Record<string, FireActiveDateRange>
): PortfolioValuationPoint[] {
  if (!portfolio) return [];
  const assets = portfolio.assets ?? [];
  const sorted = sortValuationsAsc(portfolio.valuations);
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  // Fallback synthetic point if assets exist without valuations yet
  if (sorted.length === 0) {
    if (assets.length === 0) return [];
    const values: Record<string, number> = {};
    for (const a of assets) values[a.id] = Math.max(0, a.value);
    return [
      buildPointFromValuation(
        { id: '__current__', date: portfolio.asOfDate, values },
        assets,
        STANDARD_ASSET_CLASSES,
        null,
        accountById,
        institutionRanges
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
      institutionRanges
    );
    points.push(point);
    prevTotal = point.totalBalance;
  }
  return points;
}

export function buildAnnualPortfolioSeries(
  portfolio: FirePortfolio | undefined,
  accounts: FireAccount[] = [],
  institutionRanges?: Record<string, FireActiveDateRange>
): PortfolioValuationPoint[] {
  const timeline = buildValuationTimeline(portfolio, accounts, institutionRanges);
  if (timeline.length === 0) return [];

  // Keep the latest valuation for each calendar year
  const byYear = new Map<number, PortfolioValuationPoint>();
  for (const pt of timeline) {
    byYear.set(pt.year, pt);
  }

  const orderedYears = Array.from(byYear.keys()).sort((a, b) => a - b);
  let prevTotal: number | null = null;

  return orderedYears.map((yr) => {
    const pt = byYear.get(yr)!;
    const deltaAmount = prevTotal !== null ? pt.totalBalance - prevTotal : null;
    const deltaPct =
      prevTotal !== null && prevTotal > 0 ? ((pt.totalBalance - prevTotal) / prevTotal) * 100 : null;
    prevTotal = pt.totalBalance;
    return {
      ...pt,
      deltaAmount,
      deltaPct,
    };
  });
}
