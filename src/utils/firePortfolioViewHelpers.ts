import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioValuation,
  FireSecurity,
} from "../types/fire";
import { generateId } from "./defaults";
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "./fireDefaults";
import {
  buildSecurityByIdMap,
  buildValuationTimeline,
  computeSecurityHoldingValue,
  type EffectiveActiveStatus,
  formatShortActiveStatusLabel,
  getEffectiveAccountActiveStatus,
  getOwnerDisplayName,
  isAccountActiveOnDate,
  isAssetActiveOnDate,
  type PortfolioValuationPoint,
  resolveEffectiveAssetAllocations,
  sortValuationsAsc,
} from "./firePortfolio";

export interface AllocationBucketEntry {
  amount: number;
  pct: number;
}

export interface SelectedYearAssetRow {
  asset: FirePortfolioAsset;
  value: number;
  byClass: Record<string, AllocationBucketEntry>;
  unallocatedPct: number;
  unallocatedAmount: number;
  byGeo: Record<string, AllocationBucketEntry>;
  unspecifiedGeoPct: number;
  unspecifiedGeoAmount: number;
}

export interface SubtotalBucket {
  total: number;
  byClass: Record<string, AllocationBucketEntry>;
  unallocatedAmount: number;
  unallocatedPct: number;
  byGeo: Record<string, AllocationBucketEntry>;
  unspecifiedGeoAmount: number;
  unspecifiedGeoPct: number;
}

export interface AccountOwnerGroup extends SubtotalBucket {
  key: string;
  accountLabel: string;
  ownerId: string | null;
  jointOwnerIds?: string[];
  ownerLabel: string;
  rows: SelectedYearAssetRow[];
}

export interface InstitutionGroup extends SubtotalBucket {
  institution: string;
  subgroups: AccountOwnerGroup[];
}

export interface ValAssetRow {
  asset: FirePortfolioAsset;
  security: FireSecurity | null;
  snapshotUnits: number | null;
  snapshotUnitPrice: number | null;
  val: number;
  prevVal: number | null;
  diff: number | null;
  diffPct: number | null;
  sharePct: number;
  inactiveHint: string | null;
  isNotCurrent: boolean;
  staleLabel: string | null;
  isOutOfRangeRecorded: boolean;
  outOfRangeRecordedVal: number | null;
}

export interface ValAccountGroup {
  key: string;
  accountLabel: string;
  institution: string;
  typeLabel: string;
  ownerId: string | null;
  jointOwnerIds?: string[];
  ownerLabel: string;
  total: number;
  prevTotal: number | null;
  diff: number | null;
  diffPct: number | null;
  sharePct: number;
  inactiveHint: string | null;
  staleCount: number;
  outOfRangeCount: number;
  assets: ValAssetRow[];
}

export interface ValFiGroup {
  institution: string;
  total: number;
  prevTotal: number | null;
  diff: number | null;
  diffPct: number | null;
  sharePct: number;
  staleCount: number;
  outOfRangeCount: number;
  accounts: ValAccountGroup[];
}

export interface SnapshotListStat {
  assetCount: number;
  staleCount: number;
}

export interface PendingDeleteSnapshot {
  id: string;
  date: string;
  assetCount: number;
  totalBalance: number;
}

export interface ValFormAssetsInfo {
  refDate: string;
  assetsToShow: FirePortfolioAsset[];
  activeCount: number;
  hiddenCount: number;
}

export interface ValViewAssetsInfo {
  assetsToShow: FirePortfolioAsset[];
  hiddenCount: number;
  shownCount: number;
}

export interface ResolvedAssetOwner {
  ownerId: string | null;
  jointOwnerIds?: string[];
  ownerLabel: string;
}

export function resolveAssetOwnerInfo(
  asset: FirePortfolioAsset,
  linkedAcct: FireAccount | undefined | null,
  people: FirePerson[],
): ResolvedAssetOwner {
  const ownerId = linkedAcct?.ownerId ?? asset.ownerId ?? null;
  const jointOwnerIds =
    ownerId === null
      ? (linkedAcct?.jointOwnerIds ?? asset.jointOwnerIds)
      : undefined;
  const ownerLabel = getOwnerDisplayName(ownerId, people, jointOwnerIds);
  return { ownerId, jointOwnerIds, ownerLabel };
}

export function resolveInactiveHint(
  activeStatus: EffectiveActiveStatus | null,
): string | null {
  if (!activeStatus || activeStatus.isActive) return null;
  const prefix = activeStatus.source === "institution" ? "FI " : "";
  const label =
    formatShortActiveStatusLabel(
      activeStatus.status,
      activeStatus.activeFrom,
      activeStatus.activeTo,
    ) ?? "Inactive";
  return `${prefix}${label}`;
}

export function toggleSetItem(prev: Set<string>, key: string): Set<string> {
  const next = new Set(prev);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

function createZeroAllocationMap(
  keys: ReadonlyArray<{ id: string }>,
): Record<string, AllocationBucketEntry> {
  const out: Record<string, AllocationBucketEntry> = {};
  for (const item of keys) {
    out[item.id] = { amount: 0, pct: 0 };
  }
  return out;
}

function computeAllocationSplit(
  defs: ReadonlyArray<{ id: string }>,
  entries: ReadonlyArray<{ id: string; percentage: number }>,
  value: number,
): {
  byKey: Record<string, AllocationBucketEntry>;
  remainderPct: number;
  remainderAmount: number;
} {
  const validIds = new Set<string>(defs.map((d) => d.id));
  const byKey = createZeroAllocationMap(defs);
  let allocatedPct = 0;

  for (const entry of entries) {
    if (!validIds.has(entry.id)) continue;
    const rawPct = Number.isFinite(entry.percentage)
      ? Math.max(0, Math.min(100, entry.percentage))
      : 0;
    const effectivePct = Math.min(rawPct, Math.max(0, 100 - allocatedPct));
    if (effectivePct <= 0) continue;
    allocatedPct += effectivePct;
    byKey[entry.id].pct += effectivePct;
    byKey[entry.id].amount += value * (effectivePct / 100);
  }

  const remainderPct = Math.max(0, 100 - allocatedPct);
  return {
    byKey,
    remainderPct,
    remainderAmount: value * (remainderPct / 100),
  };
}

export function buildSelectedYearAssetRows(
  assets: FirePortfolioAsset[],
  selectedAnnualPoint: PortfolioValuationPoint | null,
  securities?: FireSecurity[],
): SelectedYearAssetRow[] {
  if (!selectedAnnualPoint) return [];
  const securityById = buildSecurityByIdMap(securities);

  return assets.map((asset) => {
    const val = Math.max(0, selectedAnnualPoint.assetValues[asset.id] ?? 0);
    const resolved = resolveEffectiveAssetAllocations(asset, securityById);
    const classSplit = computeAllocationSplit(
      STANDARD_ASSET_CLASSES,
      (resolved.allocations ?? []).map((a) => ({
        id: a.assetClassId,
        percentage: a.percentage,
      })),
      val,
    );
    const geoSplit = computeAllocationSplit(
      STANDARD_GEOGRAPHIES,
      (resolved.geographyAllocations ?? []).map((g) => ({
        id: g.geographyId,
        percentage: g.percentage,
      })),
      val,
    );

    return {
      asset,
      value: val,
      byClass: classSplit.byKey,
      unallocatedPct: classSplit.remainderPct,
      unallocatedAmount: classSplit.remainderAmount,
      byGeo: geoSplit.byKey,
      unspecifiedGeoPct: geoSplit.remainderPct,
      unspecifiedGeoAmount: geoSplit.remainderAmount,
    };
  });
}

function createEmptyBucket(): SubtotalBucket {
  return {
    total: 0,
    byClass: createZeroAllocationMap(STANDARD_ASSET_CLASSES),
    unallocatedAmount: 0,
    unallocatedPct: 0,
    byGeo: createZeroAllocationMap(STANDARD_GEOGRAPHIES),
    unspecifiedGeoAmount: 0,
    unspecifiedGeoPct: 0,
  };
}

function addRowToBucket(
  bucket: SubtotalBucket,
  item: SelectedYearAssetRow,
): void {
  bucket.total += item.value;
  for (const ac of STANDARD_ASSET_CLASSES) {
    bucket.byClass[ac.id].amount += item.byClass[ac.id]?.amount ?? 0;
  }
  bucket.unallocatedAmount += item.unallocatedAmount;
  for (const g of STANDARD_GEOGRAPHIES) {
    bucket.byGeo[g.id].amount += item.byGeo[g.id]?.amount ?? 0;
  }
  bucket.unspecifiedGeoAmount += item.unspecifiedGeoAmount;
}

function finalizeBucketPcts(bucket: SubtotalBucket): void {
  if (bucket.total <= 0) return;
  for (const ac of STANDARD_ASSET_CLASSES) {
    bucket.byClass[ac.id].pct =
      (bucket.byClass[ac.id].amount / bucket.total) * 100;
  }
  bucket.unallocatedPct = (bucket.unallocatedAmount / bucket.total) * 100;
  for (const g of STANDARD_GEOGRAPHIES) {
    bucket.byGeo[g.id].pct = (bucket.byGeo[g.id].amount / bucket.total) * 100;
  }
  bucket.unspecifiedGeoPct = (bucket.unspecifiedGeoAmount / bucket.total) * 100;
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

export function buildGroupedSelectedYearAssetRows(
  rows: SelectedYearAssetRow[],
  accountById: Map<string, FireAccount>,
  people: FirePerson[],
): InstitutionGroup[] {
  const fiMap = new Map<
    string,
    { group: InstitutionGroup; subMap: Map<string, AccountOwnerGroup> }
  >();

  for (const item of rows) {
    const linkedAcct = item.asset.accountId
      ? (accountById.get(item.asset.accountId) ?? null)
      : null;
    const institution = (
      linkedAcct?.institution ||
      item.asset.institution ||
      "Unassigned Institution"
    ).trim();
    const { ownerId, jointOwnerIds, ownerLabel } = resolveAssetOwnerInfo(
      item.asset,
      linkedAcct,
      people,
    );
    const accountLabel =
      linkedAcct?.name?.trim() || getPortfolioAssetTypeLabel(item.asset.type);
    const subKey = linkedAcct
      ? `acct:${linkedAcct.id}`
      : `type:${item.asset.type}|owner:${ownerLabel}`;

    let fiEntry = fiMap.get(institution);
    if (!fiEntry) {
      fiEntry = {
        group: { institution, ...createEmptyBucket(), subgroups: [] },
        subMap: new Map(),
      };
      fiMap.set(institution, fiEntry);
    }

    let sub = fiEntry.subMap.get(subKey);
    if (!sub) {
      sub = {
        key: subKey,
        accountLabel,
        ownerId,
        jointOwnerIds,
        ownerLabel,
        ...createEmptyBucket(),
        rows: [],
      };
      fiEntry.subMap.set(subKey, sub);
      fiEntry.group.subgroups.push(sub);
    }

    sub.rows.push(item);
    addRowToBucket(sub, item);
    addRowToBucket(fiEntry.group, item);
  }

  return Array.from(fiMap.values())
    .map(({ group }) => {
      finalizeBucketPcts(group);
      group.subgroups.sort(
        (a, b) =>
          compareText(a.accountLabel, b.accountLabel) ||
          compareText(a.ownerLabel, b.ownerLabel),
      );
      for (const sub of group.subgroups) {
        finalizeBucketPcts(sub);
        sub.rows.sort((a, b) => compareText(a.asset.name, b.asset.name));
      }
      return group;
    })
    .sort((a, b) => compareText(a.institution, b.institution));
}

export function computeDraftAssetResolvedValue(
  asset: FirePortfolioAsset,
  draftValAmounts: Record<string, string>,
  draftSecurityPrices: Record<string, string>,
  draftAssetUnits: Record<string, string>,
  securityById: ReadonlyMap<string, FireSecurity>,
): number {
  const security = asset.securityId
    ? (securityById.get(asset.securityId) ?? null)
    : null;
  if (security) {
    const rawUnits = Number(draftAssetUnits[asset.id]);
    const rawPrice = Number(draftSecurityPrices[security.id]);
    const units = Number.isFinite(rawUnits) ? Math.max(0, rawUnits) : 0;
    const price = Number.isFinite(rawPrice)
      ? Math.max(0, rawPrice)
      : Math.max(0, security.unitPrice);
    return computeSecurityHoldingValue(units, price);
  }
  const raw = Number(draftValAmounts[asset.id]);
  return Number.isFinite(raw) ? Math.max(0, raw) : 0;
}

export function computeDraftValuationTotal(
  assets: FirePortfolioAsset[],
  draftValAmounts: Record<string, string>,
  draftValDate: string,
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
  showInactive: boolean,
  draftSecurityPrices: Record<string, string> = {},
  draftAssetUnits: Record<string, string> = {},
  securityById: ReadonlyMap<string, FireSecurity> = new Map(),
): number {
  const refDate = draftValDate || getTodayIsoDate();
  let sum = 0;
  for (const asset of assets) {
    if (!showInactive) {
      const linkedAcct = asset.accountId
        ? accountById.get(asset.accountId)
        : undefined;
      if (
        linkedAcct &&
        !isAccountActiveOnDate(linkedAcct, refDate, institutionActiveRanges)
      ) {
        continue;
      }
    }
    const val = computeDraftAssetResolvedValue(
      asset,
      draftValAmounts,
      draftSecurityPrices,
      draftAssetUnits,
      securityById,
    );
    if (val > 0) sum += val;
  }
  return sum;
}

export function buildValFormAssetsInfo(
  sortedAssets: FirePortfolioAsset[],
  draftValDate: string,
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
  showInactive: boolean,
): ValFormAssetsInfo {
  const refDate = draftValDate || getTodayIsoDate();
  const activeAssets: FirePortfolioAsset[] = [];
  let hiddenCount = 0;
  for (const asset of sortedAssets) {
    const linkedAcct = asset.accountId
      ? accountById.get(asset.accountId)
      : undefined;
    const isActive = linkedAcct
      ? isAccountActiveOnDate(linkedAcct, refDate, institutionActiveRanges)
      : true;
    if (isActive) activeAssets.push(asset);
    else hiddenCount += 1;
  }
  return {
    refDate,
    assetsToShow: showInactive ? sortedAssets : activeAssets,
    activeCount: activeAssets.length,
    hiddenCount,
  };
}

function classifyAssetForValView(
  asset: FirePortfolioAsset,
  selectedValuationPoint: PortfolioValuationPoint,
  compareValuationPoint: PortfolioValuationPoint | null,
  selectedValuationRaw: FirePortfolioValuation | null,
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
): "skip" | "visible" | "hidden" {
  const hasRawEntry = Boolean(
    selectedValuationRaw &&
      Object.hasOwn(selectedValuationRaw.values, asset.id),
  );
  const linkedAcct = asset.accountId
    ? accountById.get(asset.accountId)
    : undefined;
  const activeStatus = linkedAcct
    ? getEffectiveAccountActiveStatus(
        linkedAcct,
        selectedValuationPoint.date,
        institutionActiveRanges,
      )
    : null;
  if (activeStatus?.status === "inactive" && !hasRawEntry) return "skip";

  const val = selectedValuationPoint.assetValues[asset.id] ?? 0;
  const compareVal = compareValuationPoint?.assetValues[asset.id] ?? 0;
  const isOutOfRange = Boolean(
    hasRawEntry && activeStatus && !activeStatus.isActive,
  );
  const isActive = activeStatus ? activeStatus.isActive : true;
  if (val > 0 || compareVal > 0 || isActive || isOutOfRange) return "visible";
  return "hidden";
}

export function buildValViewAssetsInfo(
  sortedAssets: FirePortfolioAsset[],
  selectedValuationPoint: PortfolioValuationPoint | null,
  compareValuationPoint: PortfolioValuationPoint | null,
  selectedValuationRaw: FirePortfolioValuation | null,
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
  showInactive: boolean,
): ValViewAssetsInfo {
  if (!selectedValuationPoint) {
    return { assetsToShow: [], hiddenCount: 0, shownCount: 0 };
  }
  const nonClosed: FirePortfolioAsset[] = [];
  const visible: FirePortfolioAsset[] = [];
  let hiddenCount = 0;

  for (const asset of sortedAssets) {
    const status = classifyAssetForValView(
      asset,
      selectedValuationPoint,
      compareValuationPoint,
      selectedValuationRaw,
      accountById,
      institutionActiveRanges,
    );
    if (status === "skip") continue;
    nonClosed.push(asset);
    if (status === "visible") visible.push(asset);
    else hiddenCount += 1;
  }

  return {
    assetsToShow: showInactive ? nonClosed : visible,
    hiddenCount,
    shownCount: visible.length,
  };
}

function findEarliestMatchingDate(
  fullTimeline: PortfolioValuationPoint[],
  selectedIndex: number,
  assetId: string,
  val: number,
  fallbackDate: string,
): string {
  let earliestDate = fallbackDate;
  for (let i = selectedIndex - 1; i >= 0; i -= 1) {
    const pt = fullTimeline[i];
    const ptVal = Math.max(0, pt.assetValues[assetId] ?? 0);
    if (Math.abs(ptVal - val) < 0.5) earliestDate = pt.date;
    else break;
  }
  return earliestDate;
}

interface FreshnessFlags {
  isNotCurrent: boolean;
  staleLabel: string | null;
  isOutOfRangeRecorded: boolean;
  outOfRangeRecordedVal: number | null;
}

function evaluateAssetFreshness(params: {
  asset: FirePortfolioAsset;
  val: number;
  prevVal: number | null;
  inactiveHint: string | null;
  selectedValuationRaw: FirePortfolioValuation | null;
  selectedValuationPoint: PortfolioValuationPoint;
  prevValuationPoint: PortfolioValuationPoint | null;
  selectedValuationIndex: number;
  fullTimeline: PortfolioValuationPoint[];
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
}): FreshnessFlags {
  const {
    asset,
    val,
    prevVal,
    inactiveHint,
    selectedValuationRaw,
    selectedValuationPoint,
    prevValuationPoint,
    selectedValuationIndex,
    fullTimeline,
    accountById,
    institutionActiveRanges,
  } = params;

  const clean: FreshnessFlags = {
    isNotCurrent: false,
    staleLabel: null,
    isOutOfRangeRecorded: false,
    outOfRangeRecordedVal: null,
  };
  if (!selectedValuationRaw) return clean;

  const hasEntry = Object.hasOwn(selectedValuationRaw.values, asset.id);
  const isActiveOnDate = isAssetActiveOnDate(
    asset,
    selectedValuationPoint.date,
    accountById,
    institutionActiveRanges,
  );
  if (hasEntry && !isActiveOnDate) {
    const rawStored = selectedValuationRaw.values[asset.id];
    return {
      ...clean,
      isOutOfRangeRecorded: true,
      outOfRangeRecordedVal: Number.isFinite(rawStored)
        ? Math.max(0, rawStored)
        : 0,
    };
  }
  if (!hasEntry && isActiveOnDate) {
    return { ...clean, isNotCurrent: true, staleLabel: "Not recorded" };
  }
  if (!hasEntry || !isActiveOnDate) return clean;

  const explicitDate = selectedValuationRaw.assetDates?.[asset.id];
  if (
    explicitDate &&
    explicitDate !== selectedValuationPoint.date &&
    (val > 0 || !inactiveHint)
  ) {
    return { ...clean, isNotCurrent: true, staleLabel: `From ${explicitDate}` };
  }
  if (
    prevValuationPoint !== null &&
    val > 0 &&
    prevVal !== null &&
    Math.abs(val - prevVal) < 0.5
  ) {
    const earliestDate = findEarliestMatchingDate(
      fullTimeline,
      selectedValuationIndex,
      asset.id,
      val,
      prevValuationPoint.date,
    );
    return { ...clean, isNotCurrent: true, staleLabel: `From ${earliestDate}` };
  }
  return clean;
}

interface ValAssetGroupBuildContext {
  selectedValuationPoint: PortfolioValuationPoint;
  prevValuationPoint: PortfolioValuationPoint | null;
  compareValuationPoint: PortfolioValuationPoint | null;
  selectedValuationRaw: FirePortfolioValuation | null;
  selectedValuationIndex: number;
  fullTimeline: PortfolioValuationPoint[];
  accountById: Map<string, FireAccount>;
  securityById: ReadonlyMap<string, FireSecurity>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
  people: FirePerson[];
}

function getAssetPointValue(
  point: PortfolioValuationPoint | null,
  assetId: string,
): number | null {
  return point ? Math.max(0, point.assetValues[assetId] ?? 0) : null;
}

function buildAssetGroupMeta(
  asset: FirePortfolioAsset,
  ctx: ValAssetGroupBuildContext,
) {
  const linkedAcct = asset.accountId
    ? ctx.accountById.get(asset.accountId)
    : undefined;
  const activeStatus = linkedAcct
    ? getEffectiveAccountActiveStatus(
        linkedAcct,
        ctx.selectedValuationPoint.date,
        ctx.institutionActiveRanges,
      )
    : null;
  const inactiveHint = resolveInactiveHint(activeStatus);
  const institution = (
    linkedAcct?.institution ||
    asset.institution ||
    "Unassigned Institution"
  ).trim();
  const owner = resolveAssetOwnerInfo(asset, linkedAcct, ctx.people);
  const typeLabel = getPortfolioAssetTypeLabel(
    linkedAcct ? mapAccountToPortfolioAssetType(linkedAcct) : asset.type,
  );
  const accountLabel = linkedAcct?.name?.trim() || typeLabel;
  const key = linkedAcct
    ? `acct:${linkedAcct.id}`
    : `inst:${institution}|type:${asset.type}|owner:${owner.ownerLabel}`;
  return { key, accountLabel, institution, typeLabel, owner, inactiveHint };
}

function createValAccountGroup(
  meta: ReturnType<typeof buildAssetGroupMeta>,
  hasCompare: boolean,
): ValAccountGroup {
  return {
    key: meta.key,
    accountLabel: meta.accountLabel,
    institution: meta.institution,
    typeLabel: meta.typeLabel,
    ownerId: meta.owner.ownerId,
    jointOwnerIds: meta.owner.jointOwnerIds,
    ownerLabel: meta.owner.ownerLabel,
    total: 0,
    prevTotal: hasCompare ? 0 : null,
    diff: null,
    diffPct: null,
    sharePct: 0,
    inactiveHint: meta.inactiveHint,
    staleCount: 0,
    outOfRangeCount: 0,
    assets: [],
  };
}

function computeDiffStats(
  val: number,
  compareVal: number | null,
): { diff: number | null; diffPct: number | null } {
  if (compareVal === null) return { diff: null, diffPct: null };
  const diff = val - compareVal;
  return { diff, diffPct: compareVal > 0 ? (diff / compareVal) * 100 : null };
}

function resolveSnapshotSecurityFields(
  asset: FirePortfolioAsset,
  ctx: ValAssetGroupBuildContext,
): {
  security: FireSecurity | null;
  snapshotUnits: number | null;
  snapshotUnitPrice: number | null;
} {
  const security = asset.securityId
    ? (ctx.securityById.get(asset.securityId) ?? null)
    : null;
  if (!security) {
    return { security: null, snapshotUnits: null, snapshotUnitPrice: null };
  }
  const rawSnapUnits = ctx.selectedValuationRaw?.assetUnits?.[asset.id];
  const snapshotUnits =
    rawSnapUnits !== undefined && Number.isFinite(rawSnapUnits)
      ? Math.max(0, rawSnapUnits)
      : Number.isFinite(asset.units)
        ? Math.max(0, asset.units ?? 0)
        : null;
  const rawSnapPrice = ctx.selectedValuationRaw?.securityPrices?.[security.id];
  const snapshotUnitPrice =
    rawSnapPrice !== undefined && Number.isFinite(rawSnapPrice)
      ? Math.max(0, rawSnapPrice)
      : Math.max(0, security.unitPrice);
  return { security, snapshotUnits, snapshotUnitPrice };
}

function addAssetToValGroupMap(
  groupMap: Map<string, ValAccountGroup>,
  asset: FirePortfolioAsset,
  ctx: ValAssetGroupBuildContext,
): void {
  const val = Math.max(
    0,
    ctx.selectedValuationPoint.assetValues[asset.id] ?? 0,
  );
  const prevVal = getAssetPointValue(ctx.prevValuationPoint, asset.id);
  const compareVal = getAssetPointValue(ctx.compareValuationPoint, asset.id);
  const { diff, diffPct } = computeDiffStats(val, compareVal);
  const sharePct =
    ctx.selectedValuationPoint.totalBalance > 0
      ? (val / ctx.selectedValuationPoint.totalBalance) * 100
      : 0;
  const meta = buildAssetGroupMeta(asset, ctx);
  const freshness = evaluateAssetFreshness({
    asset,
    val,
    prevVal,
    inactiveHint: meta.inactiveHint,
    selectedValuationRaw: ctx.selectedValuationRaw,
    selectedValuationPoint: ctx.selectedValuationPoint,
    prevValuationPoint: ctx.prevValuationPoint,
    selectedValuationIndex: ctx.selectedValuationIndex,
    fullTimeline: ctx.fullTimeline,
    accountById: ctx.accountById,
    institutionActiveRanges: ctx.institutionActiveRanges,
  });

  let group = groupMap.get(meta.key);
  if (!group) {
    group = createValAccountGroup(meta, Boolean(ctx.compareValuationPoint));
    groupMap.set(meta.key, group);
  }
  group.total += val;
  if (group.prevTotal !== null && compareVal !== null) {
    group.prevTotal += compareVal;
  }
  if (freshness.isNotCurrent) group.staleCount += 1;
  if (freshness.isOutOfRangeRecorded) group.outOfRangeCount += 1;

  group.assets.push({
    asset,
    ...resolveSnapshotSecurityFields(asset, ctx),
    val,
    prevVal,
    diff,
    diffPct,
    sharePct,
    inactiveHint: meta.inactiveHint,
    ...freshness,
  });
}

function finalizeValAccountGroup(
  group: ValAccountGroup,
  totalBalance: number,
): ValAccountGroup {
  group.assets.sort((a, b) => compareText(a.asset.name, b.asset.name));
  group.sharePct = totalBalance > 0 ? (group.total / totalBalance) * 100 : 0;
  const { diff, diffPct } = computeDiffStats(group.total, group.prevTotal);
  group.diff = diff;
  group.diffPct = diffPct;
  return group;
}

export function buildValViewAccountGroups(params: {
  assetsToShow: FirePortfolioAsset[];
  selectedValuationPoint: PortfolioValuationPoint | null;
  prevValuationPoint: PortfolioValuationPoint | null;
  compareValuationPoint: PortfolioValuationPoint | null;
  selectedValuationRaw: FirePortfolioValuation | null;
  selectedValuationIndex: number;
  fullTimeline: PortfolioValuationPoint[];
  accountById: Map<string, FireAccount>;
  securityById: ReadonlyMap<string, FireSecurity>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
  people: FirePerson[];
}): ValAccountGroup[] {
  const { assetsToShow, selectedValuationPoint, ...rest } = params;
  if (!selectedValuationPoint) return [];
  const ctx: ValAssetGroupBuildContext = { selectedValuationPoint, ...rest };
  const groupMap = new Map<string, ValAccountGroup>();

  for (const asset of assetsToShow) {
    addAssetToValGroupMap(groupMap, asset, ctx);
  }

  return Array.from(groupMap.values())
    .map((g) => finalizeValAccountGroup(g, selectedValuationPoint.totalBalance))
    .sort(
      (a, b) =>
        compareText(a.institution, b.institution) ||
        compareText(a.accountLabel, b.accountLabel) ||
        compareText(a.ownerLabel, b.ownerLabel),
    );
}

export function buildValViewFiGroups(
  accountGroups: ValAccountGroup[],
  selectedValuationPoint: PortfolioValuationPoint | null,
  compareValuationPoint: PortfolioValuationPoint | null,
): ValFiGroup[] {
  if (!selectedValuationPoint) return [];
  const fiMap = new Map<string, ValFiGroup>();

  for (const acct of accountGroups) {
    let fi = fiMap.get(acct.institution);
    if (!fi) {
      fi = {
        institution: acct.institution,
        total: 0,
        prevTotal: compareValuationPoint ? 0 : null,
        diff: null,
        diffPct: null,
        sharePct: 0,
        staleCount: 0,
        outOfRangeCount: 0,
        accounts: [],
      };
      fiMap.set(acct.institution, fi);
    }
    fi.total += acct.total;
    if (fi.prevTotal !== null && acct.prevTotal !== null) {
      fi.prevTotal += acct.prevTotal;
    }
    fi.staleCount += acct.staleCount;
    fi.outOfRangeCount += acct.outOfRangeCount;
    fi.accounts.push(acct);
  }

  return Array.from(fiMap.values())
    .map((fi) => {
      fi.sharePct =
        selectedValuationPoint.totalBalance > 0
          ? (fi.total / selectedValuationPoint.totalBalance) * 100
          : 0;
      if (fi.prevTotal !== null) {
        fi.diff = fi.total - fi.prevTotal;
        fi.diffPct = fi.prevTotal > 0 ? (fi.diff / fi.prevTotal) * 100 : null;
      }
      return fi;
    })
    .sort((a, b) => compareText(a.institution, b.institution));
}

function isSnapshotAssetStale(
  assetId: string,
  val: number,
  prevVal: number | null,
  rawVal: FirePortfolioValuation,
  date: string,
): boolean {
  if (!Object.hasOwn(rawVal.values, assetId)) return true;
  const explicitDate = rawVal.assetDates?.[assetId];
  if (explicitDate && explicitDate !== date) return true;
  return prevVal !== null && val > 0 && Math.abs(val - prevVal) < 0.5;
}

function countStaleAssetsInSnapshot(
  pt: PortfolioValuationPoint,
  prevPt: PortfolioValuationPoint | null,
  rawVal: FirePortfolioValuation | null,
  sortedAssets: FirePortfolioAsset[],
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
): number {
  if (!rawVal) return 0;
  let staleCount = 0;
  for (const asset of sortedAssets) {
    if (
      !isAssetActiveOnDate(asset, pt.date, accountById, institutionActiveRanges)
    ) {
      continue;
    }
    const val = Math.max(0, pt.assetValues[asset.id] ?? 0);
    const prevVal = getAssetPointValue(prevPt, asset.id);
    if (isSnapshotAssetStale(asset.id, val, prevVal, rawVal, pt.date)) {
      staleCount += 1;
    }
  }
  return staleCount;
}

export function buildSnapshotListStatsById(
  valuations: FirePortfolioValuation[],
  fullTimeline: PortfolioValuationPoint[],
  sortedAssets: FirePortfolioAsset[],
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
): Map<string, SnapshotListStat> {
  const valById = new Map(valuations.map((v) => [v.id, v]));
  const stats = new Map<string, SnapshotListStat>();

  for (let idx = 0; idx < fullTimeline.length; idx += 1) {
    const pt = fullTimeline[idx];
    const prevPt = idx > 0 ? fullTimeline[idx - 1] : null;
    const staleCount = countStaleAssetsInSnapshot(
      pt,
      prevPt,
      valById.get(pt.id) ?? null,
      sortedAssets,
      accountById,
      institutionActiveRanges,
    );
    stats.set(pt.id, { assetCount: pt.recordedAssetCount, staleCount });
  }

  return stats;
}

export interface PortfolioValuationIssuesSummary {
  staleCount: number;
  outOfRangeCount: number;
  hasIssues: boolean;
  tone: "amber" | "rose" | null;
  label: string | null;
}

function countOutOfRangeAssetsInSnapshot(
  pt: PortfolioValuationPoint,
  rawVal: FirePortfolioValuation | null,
  assets: FirePortfolioAsset[],
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
): number {
  if (!rawVal) return 0;
  let outOfRangeCount = 0;
  for (const asset of assets) {
    if (!Object.hasOwn(rawVal.values, asset.id)) continue;
    const isActive = isAssetActiveOnDate(
      asset,
      pt.date,
      accountById,
      institutionActiveRanges,
    );
    if (!isActive) outOfRangeCount += 1;
  }
  return outOfRangeCount;
}

function formatValuationIssuesLabel(
  staleCount: number,
  outOfRangeCount: number,
): string | null {
  if (staleCount > 0 && outOfRangeCount > 0) {
    return `${staleCount} out of date, ${outOfRangeCount} out of range`;
  }
  if (outOfRangeCount > 0) {
    const word = outOfRangeCount === 1 ? "valuation" : "valuations";
    return `${outOfRangeCount} out-of-range ${word}`;
  }
  if (staleCount > 0) {
    const word = staleCount === 1 ? "valuation" : "valuations";
    return `${staleCount} out-of-date ${word}`;
  }
  return null;
}

export function buildPortfolioValuationIssues(params: {
  valuations: FirePortfolioValuation[];
  fullTimeline: PortfolioValuationPoint[];
  assets: FirePortfolioAsset[];
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined;
}): PortfolioValuationIssuesSummary {
  const {
    valuations,
    fullTimeline,
    assets,
    accountById,
    institutionActiveRanges,
  } = params;
  if (valuations.length === 0 || assets.length === 0) {
    return {
      staleCount: 0,
      outOfRangeCount: 0,
      hasIssues: false,
      tone: null,
      label: null,
    };
  }
  const valById = new Map(valuations.map((v) => [v.id, v]));
  let staleCount = 0;
  let outOfRangeCount = 0;

  for (let idx = 0; idx < fullTimeline.length; idx += 1) {
    const pt = fullTimeline[idx];
    const prevPt = idx > 0 ? fullTimeline[idx - 1] : null;
    const rawVal = valById.get(pt.id) ?? null;
    staleCount += countStaleAssetsInSnapshot(
      pt,
      prevPt,
      rawVal,
      assets,
      accountById,
      institutionActiveRanges,
    );
    outOfRangeCount += countOutOfRangeAssetsInSnapshot(
      pt,
      rawVal,
      assets,
      accountById,
      institutionActiveRanges,
    );
  }

  const hasIssues = staleCount > 0 || outOfRangeCount > 0;
  const tone = outOfRangeCount > 0 ? "rose" : staleCount > 0 ? "amber" : null;
  return {
    staleCount,
    outOfRangeCount,
    hasIssues,
    tone,
    label: formatValuationIssuesLabel(staleCount, outOfRangeCount),
  };
}

export function summarizePortfolioValuationIssues(
  portfolio: FirePortfolio,
  accounts: FireAccount[],
  institutionActiveRanges?: Record<string, FireActiveDateRange>,
): PortfolioValuationIssuesSummary {
  const valuations = sortValuationsAsc(portfolio.valuations);
  if (valuations.length === 0 || portfolio.assets.length === 0) {
    return {
      staleCount: 0,
      outOfRangeCount: 0,
      hasIssues: false,
      tone: null,
      label: null,
    };
  }
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const fullTimeline = buildValuationTimeline(
    portfolio,
    accounts,
    institutionActiveRanges,
  );
  return buildPortfolioValuationIssues({
    valuations,
    fullTimeline,
    assets: portfolio.assets,
    accountById,
    institutionActiveRanges,
  });
}

function resolveAssetSnapshotDate(
  seedSource: FirePortfolioValuation | null,
  assetId: string,
  nextAmt: number,
  draftValDate: string,
): string | null {
  const unchanged =
    seedSource &&
    Object.hasOwn(seedSource.values, assetId) &&
    Math.abs(nextAmt - seedSource.values[assetId]) < 0.5;
  if (!unchanged) return draftValDate;
  const priorDt = seedSource.assetDates?.[assetId] ?? seedSource.date;
  return priorDt !== draftValDate ? priorDt : null;
}

function buildDraftSecurityPricesRecord(
  securities: FireSecurity[] | undefined,
  draftSecurityPrices: Record<string, string>,
): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const sec of securities ?? []) {
    const rawPrice = Number(draftSecurityPrices[sec.id]);
    prices[sec.id] = Number.isFinite(rawPrice)
      ? Math.max(0, Math.round(rawPrice * 1e6) / 1e6)
      : Math.max(0, sec.unitPrice);
  }
  return prices;
}

function resolveDraftSnapshotEntry(
  asset: FirePortfolioAsset,
  securityById: ReadonlyMap<string, FireSecurity>,
  securityPrices: Record<string, number>,
  draftAssetUnits: Record<string, string>,
  draftValAmounts: Record<string, string>,
): { amount: number; units?: number } {
  const sec = asset.securityId
    ? (securityById.get(asset.securityId) ?? null)
    : null;
  if (sec) {
    const rawUnits = Number(draftAssetUnits[asset.id]);
    const units = Number.isFinite(rawUnits)
      ? Math.max(0, Math.round(rawUnits * 1e6) / 1e6)
      : 0;
    const price = securityPrices[sec.id] ?? sec.unitPrice;
    return { amount: computeSecurityHoldingValue(units, price), units };
  }
  const raw = Number(draftValAmounts[asset.id]);
  return { amount: Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0 };
}

export function buildNewValuationSnapshot(params: {
  portfolio: FirePortfolio;
  shownAssetIds: Set<string>;
  draftValDate: string;
  draftValNote: string;
  draftValAmounts: Record<string, string>;
  draftSecurityPrices?: Record<string, string>;
  draftAssetUnits?: Record<string, string>;
}): FirePortfolioValuation {
  const {
    portfolio,
    shownAssetIds,
    draftValDate,
    draftValNote,
    draftValAmounts,
    draftSecurityPrices = {},
    draftAssetUnits = {},
  } = params;
  const values: Record<string, number> = {};
  const assetDates: Record<string, string> = {};
  const assetUnits: Record<string, number> = {};
  const securityById = buildSecurityByIdMap(portfolio.securities);
  const securityPrices = buildDraftSecurityPricesRecord(
    portfolio.securities,
    draftSecurityPrices,
  );
  const seedSource =
    sortValuationsAsc(portfolio.valuations)
      .filter((v) => v.date < draftValDate)
      .at(-1) ?? null;

  for (const asset of portfolio.assets) {
    if (!shownAssetIds.has(asset.id)) continue;
    const entry = resolveDraftSnapshotEntry(
      asset,
      securityById,
      securityPrices,
      draftAssetUnits,
      draftValAmounts,
    );
    values[asset.id] = entry.amount;
    if (entry.units !== undefined) {
      assetUnits[asset.id] = entry.units;
    }
    const resolvedDate = resolveAssetSnapshotDate(
      seedSource,
      asset.id,
      entry.amount,
      draftValDate,
    );
    if (resolvedDate) assetDates[asset.id] = resolvedDate;
  }

  const trimmedNote = draftValNote.trim();
  return {
    id: generateId("val"),
    date: draftValDate,
    values,
    ...(Object.keys(assetDates).length > 0 ? { assetDates } : {}),
    ...(Object.keys(securityPrices).length > 0 ? { securityPrices } : {}),
    ...(Object.keys(assetUnits).length > 0 ? { assetUnits } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
}

export function updateValuationAssetBalance(
  valuation: FirePortfolioValuation,
  assetId: string,
  nextVal: number,
  targetSnapshotDate: string,
  nextUnits?: number,
): FirePortfolioValuation {
  const nextAssetDates: Record<string, string> = {
    ...(valuation.assetDates ?? {}),
    [assetId]: targetSnapshotDate,
  };
  const nextAssetUnits =
    nextUnits !== undefined
      ? {
          ...(valuation.assetUnits ?? {}),
          [assetId]: Math.max(0, Math.round(nextUnits * 1e6) / 1e6),
        }
      : valuation.assetUnits;
  return {
    ...valuation,
    values: { ...valuation.values, [assetId]: nextVal },
    assetDates: nextAssetDates,
    ...(nextAssetUnits ? { assetUnits: nextAssetUnits } : {}),
  };
}

export function updateValuationSecurityPriceInSnapshot(params: {
  valuation: FirePortfolioValuation;
  security: FireSecurity;
  nextPrice: number;
  assets: FirePortfolioAsset[];
  accountById: Map<string, FireAccount>;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolioValuation {
  const {
    valuation,
    security,
    nextPrice,
    assets,
    accountById,
    institutionActiveRanges,
  } = params;
  const safePrice = Math.max(0, Math.round(nextPrice * 1e6) / 1e6);
  const nextPrices: Record<string, number> = {
    ...(valuation.securityPrices ?? {}),
    [security.id]: safePrice,
  };
  const nextValues = { ...valuation.values };
  const nextAssetDates = { ...(valuation.assetDates ?? {}) };
  const nextAssetUnits = { ...(valuation.assetUnits ?? {}) };

  const enforceActiveRanges =
    accountById.size > 0 || Boolean(institutionActiveRanges);
  for (const asset of assets) {
    if (asset.securityId !== security.id) continue;
    const isActive =
      !enforceActiveRanges ||
      isAssetActiveOnDate(
        asset,
        valuation.date,
        accountById,
        institutionActiveRanges,
      );
    if (!isActive) continue;
    const units =
      nextAssetUnits[asset.id] ??
      (Number.isFinite(asset.units) ? Math.max(0, asset.units ?? 0) : 0);
    nextAssetUnits[asset.id] = units;
    nextValues[asset.id] = computeSecurityHoldingValue(units, safePrice);
    nextAssetDates[asset.id] = valuation.date;
  }

  return {
    ...valuation,
    securityPrices: nextPrices,
    values: nextValues,
    assetDates: nextAssetDates,
    assetUnits: nextAssetUnits,
  };
}

function omitRecordKey<T>(
  record: Record<string, T> | undefined,
  key: string,
): { next: Record<string, T> | undefined; removed: boolean } {
  if (!record || !Object.hasOwn(record, key)) {
    return { next: record, removed: false };
  }
  const next = { ...record };
  delete next[key];
  return {
    next: Object.keys(next).length > 0 ? next : undefined,
    removed: true,
  };
}

export function removeAssetFromValuation(
  valuation: FirePortfolioValuation,
  assetId: string,
): FirePortfolioValuation {
  const hasValue = Object.hasOwn(valuation.values, assetId);
  const datesResult = omitRecordKey(valuation.assetDates, assetId);
  const unitsResult = omitRecordKey(valuation.assetUnits, assetId);
  if (!hasValue && !datesResult.removed && !unitsResult.removed) {
    return valuation;
  }

  const nextValues = hasValue ? { ...valuation.values } : valuation.values;
  if (hasValue) {
    delete nextValues[assetId];
  }

  return {
    id: valuation.id,
    date: valuation.date,
    values: nextValues,
    ...(datesResult.next ? { assetDates: datesResult.next } : {}),
    ...(valuation.securityPrices
      ? { securityPrices: valuation.securityPrices }
      : {}),
    ...(unitsResult.next ? { assetUnits: unitsResult.next } : {}),
    ...(valuation.note !== undefined ? { note: valuation.note } : {}),
  };
}

export function computePortfolioGrowthStats<T extends { totalBalance: number }>(
  fullTimeline: ReadonlyArray<T>,
): {
  firstPoint: T | null;
  totalGrowthAmount: number | null;
  totalGrowthPct: number | null;
} {
  const latestPoint =
    fullTimeline.length > 0 ? fullTimeline[fullTimeline.length - 1] : null;
  const firstPoint = fullTimeline.length > 0 ? fullTimeline[0] : null;
  const totalGrowthAmount =
    firstPoint && latestPoint && fullTimeline.length > 1
      ? latestPoint.totalBalance - firstPoint.totalBalance
      : null;
  const totalGrowthPct =
    totalGrowthAmount !== null && firstPoint && firstPoint.totalBalance > 0
      ? (totalGrowthAmount / firstPoint.totalBalance) * 100
      : null;
  return { firstPoint, totalGrowthAmount, totalGrowthPct };
}

export function computePortfolioCompareDelta(
  selected: { totalBalance: number } | null,
  compare: { id: string; totalBalance: number } | null,
  prev: { id: string } | null,
) {
  const isComparingToPrior =
    Boolean(compare) && Boolean(prev) && compare?.id === prev?.id;
  const amount =
    selected && compare ? selected.totalBalance - compare.totalBalance : null;
  const pct =
    compare && compare.totalBalance > 0 && amount !== null
      ? (amount / compare.totalBalance) * 100
      : null;
  return {
    isComparingToPrior,
    selectedCompareDeltaAmount: amount,
    selectedCompareDeltaPct: pct,
    compareSelectValue: compare ? compare.id : "__none__",
  };
}

export function resolveInlineBalanceEdit(params: {
  rawValue: number;
  linkedSecurity: FireSecurity | null;
  valuation: FirePortfolioValuation;
}): { nextVal: number; nextUnits: number | undefined } {
  const { rawValue, linkedSecurity, valuation } = params;
  if (linkedSecurity) {
    const units = Number.isFinite(rawValue)
      ? Math.max(0, Math.round(rawValue * 1e6) / 1e6)
      : 0;
    const snapPrice =
      valuation.securityPrices?.[linkedSecurity.id] ?? linkedSecurity.unitPrice;
    return {
      nextUnits: units,
      nextVal: computeSecurityHoldingValue(units, snapPrice),
    };
  }
  return {
    nextUnits: undefined,
    nextVal: Number.isFinite(rawValue) ? Math.max(0, Math.round(rawValue)) : 0,
  };
}
