import type {
  FireAccount,
  FireActiveDateRange,
  FireAssetClassAllocation,
  FireGeographyAllocation,
  FireGeographyId,
  FirePortfolio,
  FirePortfolioAsset,
  FireStandardAssetClassId,
} from "../types/fire";
import { generateId } from "./defaults";
import {
  getTodayIsoDate,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "./fireDefaults";
import {
  formatShortActiveStatusLabel,
  getEffectiveAccountActiveStatus,
  isAccountActiveOnDate,
  sortValuationsAsc,
  syncPortfolioWithValuations,
  upsertValuationForDate,
} from "./firePortfolio";
import { evaluateBasicArithmetic } from "./mathEval";

export const ASSET_CLASS_ALLOCATION_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  values: Partial<Record<FireStandardAssetClassId, number>>;
}> = [
  { id: "100_equities", label: "100% Equities", values: { equities: 100 } },
  {
    id: "80_20_growth",
    label: "80/20 Growth",
    values: { equities: 80, bonds: 20 },
  },
  {
    id: "60_40_balanced",
    label: "60/40 Balanced",
    values: { equities: 60, bonds: 40 },
  },
  { id: "100_cash", label: "100% Cash", values: { cash: 100 } },
];

export interface DraftAssetValuationEntry {
  key: string;
  valuationId: string | null;
  date: string;
  amount: string;
  initialAmount: string;
  isRecorded: boolean;
  staleSourceDate: string | null;
  isNew: boolean;
  isDeleted?: boolean;
}

export type ValuationSnapshotItem = NonNullable<
  FirePortfolio["valuations"]
>[number];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  return ISO_DATE_RE.test(value);
}

export function normalizeInstitution(institution: string): string {
  return institution.trim() || "Unspecified";
}

export function formatInactiveAccountStatusLabel(
  account: FireAccount,
  refDate: string,
  institutionActiveRanges?: Record<string, FireActiveDateRange>,
): string | null {
  const st = getEffectiveAccountActiveStatus(
    account,
    refDate,
    institutionActiveRanges,
  );
  if (st.isActive) return null;
  const prefix = st.source === "institution" ? "FI " : "";
  const label =
    formatShortActiveStatusLabel(st.status, st.activeFrom, st.activeTo) ??
    "Inactive";
  return `${prefix}${label}`;
}

export function sumPositiveRecordValues(
  values: Record<string, string>,
  items: ReadonlyArray<{ id: string }>,
): number {
  let sum = 0;
  for (const item of items) {
    const raw = Number(values[item.id]);
    if (Number.isFinite(raw) && raw > 0) {
      sum += raw;
    }
  }
  return sum;
}

export function findActiveAllocationPresetId(
  draftAllocations: Record<string, string>,
): string | null {
  for (const preset of ASSET_CLASS_ALLOCATION_PRESETS) {
    const matches = STANDARD_ASSET_CLASSES.every((ac) => {
      const raw = Number(draftAllocations[ac.id]);
      const actual = Number.isFinite(raw) && raw > 0 ? raw : 0;
      const expected = preset.values[ac.id as FireStandardAssetClassId] ?? 0;
      return Math.abs(actual - expected) < 0.01;
    });
    if (matches) return preset.id;
  }
  return null;
}

function isEligiblePortfolioAccount(account: FireAccount): boolean {
  return account.includeInFirePortfolio && account.category !== "debt";
}

export function resolveAddModeDefaults(
  preset: { institution?: string; accountId?: string } | undefined,
  defaultDate: string,
  sortedAccounts: FireAccount[],
  accountById: Map<string, FireAccount>,
  institutionActiveRanges?: Record<string, FireActiveDateRange>,
) {
  const presetAcct = preset?.accountId
    ? (accountById.get(preset.accountId) ?? null)
    : null;
  const presetFi = presetAcct
    ? normalizeInstitution(presetAcct.institution)
    : preset?.institution?.trim() || "__ALL__";
  const fiMatches =
    presetFi === "__ALL__"
      ? sortedAccounts
      : sortedAccounts.filter(
          (a) =>
            normalizeInstitution(a.institution).toLowerCase() ===
            presetFi.toLowerCase(),
        );
  const activeFiMatches = fiMatches.filter((a) =>
    isAccountActiveOnDate(a, defaultDate, institutionActiveRanges),
  );
  const activeAll = sortedAccounts.filter((a) =>
    isAccountActiveOnDate(a, defaultDate, institutionActiveRanges),
  );
  const defaultAcct =
    presetAcct ??
    activeFiMatches.find(isEligiblePortfolioAccount) ??
    activeFiMatches[0] ??
    activeAll.find(isEligiblePortfolioAccount) ??
    activeAll[0] ??
    fiMatches[0] ??
    sortedAccounts[0] ??
    null;
  const showInactive = Boolean(
    defaultAcct &&
      !isAccountActiveOnDate(defaultAcct, defaultDate, institutionActiveRanges),
  );
  return { presetFi, defaultAcct, showInactive };
}

export function findMatchedAccountForAsset(
  asset: FirePortfolioAsset,
  sortedAccounts: FireAccount[],
  accountById: Map<string, FireAccount>,
): FireAccount | undefined {
  const byId = asset.accountId ? accountById.get(asset.accountId) : undefined;
  if (byId) return byId;
  const instLower = asset.institution.trim().toLowerCase();
  const ownerId = asset.ownerId ?? null;
  return sortedAccounts.find(
    (a) =>
      a.institution.trim().toLowerCase() === instLower &&
      (a.ownerId ?? null) === ownerId &&
      mapAccountToPortfolioAssetType(a) === asset.type,
  );
}

function findEarliestMatchingValuationDate(
  sortedVals: ValuationSnapshotItem[],
  startIdx: number,
  assetId: string,
  targetVal: number,
): string {
  let earliestDate = sortedVals[startIdx].date;
  for (let i = startIdx; i >= 0; i -= 1) {
    const ptVal = sortedVals[i].values[assetId];
    if (Number.isFinite(ptVal) && Math.abs(ptVal - targetVal) < 0.5) {
      earliestDate = sortedVals[i].date;
    } else {
      break;
    }
  }
  return earliestDate;
}

function computeStaleSourceDate(
  sortedVals: ValuationSnapshotItem[],
  origIdx: number,
  assetId: string,
  hasEntry: boolean,
): string | null {
  if (!hasEntry) return null;
  const current = sortedVals[origIdx];
  const explicitDate = current.assetDates?.[assetId];
  if (explicitDate && explicitDate !== current.date) {
    return explicitDate;
  }
  const prevValuation = origIdx > 0 ? sortedVals[origIdx - 1] : null;
  const rawVal = current.values[assetId];
  if (!prevValuation || !Number.isFinite(rawVal) || rawVal <= 0) {
    return null;
  }
  const rawPrevVal = prevValuation.values[assetId];
  if (!Number.isFinite(rawPrevVal)) return null;
  const val = Math.max(0, rawVal);
  const prevVal = Math.max(0, rawPrevVal);
  if (Math.abs(val - prevVal) >= 0.5) return null;
  return findEarliestMatchingValuationDate(
    sortedVals,
    origIdx - 1,
    assetId,
    val,
  );
}

export function buildDraftValuationRows(
  valuations: ValuationSnapshotItem[],
  asset: FirePortfolioAsset,
  fallbackDate: string,
): DraftAssetValuationEntry[] {
  const sortedVals = sortValuationsAsc(valuations);
  const draftRows: DraftAssetValuationEntry[] = [];
  for (let origIdx = sortedVals.length - 1; origIdx >= 0; origIdx -= 1) {
    const v = sortedVals[origIdx];
    const hasEntry = Object.hasOwn(v.values, asset.id);
    const amtStr = hasEntry
      ? String(Math.round(Math.max(0, v.values[asset.id])))
      : "";
    draftRows.push({
      key: v.id,
      valuationId: v.id,
      date: v.date,
      amount: amtStr,
      initialAmount: amtStr,
      isRecorded: hasEntry,
      staleSourceDate: computeStaleSourceDate(
        sortedVals,
        origIdx,
        asset.id,
        hasEntry,
      ),
      isNew: false,
      isDeleted: false,
    });
  }
  if (draftRows.length === 0) {
    draftRows.push({
      key: generateId("valrow"),
      valuationId: null,
      date: fallbackDate,
      amount: String(Math.round(Math.max(0, asset.value))),
      initialAmount: "",
      isRecorded: false,
      staleSourceDate: null,
      isNew: true,
    });
  }
  return draftRows;
}

export function buildAllocationDraftMap(
  entries: ReadonlyArray<{ percentage: number }> | undefined,
  getKey: (entry: never) => string,
): Record<string, string> {
  const draft: Record<string, string> = {};
  for (const entry of entries ?? []) {
    draft[getKey(entry as never)] = String(entry.percentage);
  }
  return draft;
}

export function buildAssetClassAllocations(
  draftAllocations: Record<string, string>,
): FireAssetClassAllocation[] {
  const result: FireAssetClassAllocation[] = [];
  for (const ac of STANDARD_ASSET_CLASSES) {
    const raw = Number(draftAllocations[ac.id]);
    if (Number.isFinite(raw) && raw > 0) {
      result.push({
        assetClassId: ac.id as FireStandardAssetClassId,
        percentage: Math.min(100, Math.round(raw * 100) / 100),
      });
    }
  }
  return result;
}

export function buildGeographyAllocations(
  draftGeoAllocations: Record<string, string>,
): FireGeographyAllocation[] {
  const result: FireGeographyAllocation[] = [];
  for (const geo of STANDARD_GEOGRAPHIES) {
    const raw = Number(draftGeoAllocations[geo.id]);
    if (Number.isFinite(raw) && raw > 0) {
      result.push({
        geographyId: geo.id as FireGeographyId,
        percentage: Math.min(100, Math.round(raw * 100) / 100),
      });
    }
  }
  return result;
}

export function parseRoundedNonNegAmount(rawInput: string): number {
  const evaluated = evaluateBasicArithmetic(rawInput);
  const parsed = evaluated.value ?? Number(rawInput);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

export function hasInvalidNewValuationDates(
  rows: DraftAssetValuationEntry[],
): boolean {
  return rows.some(
    (r) => r.isNew && r.amount.trim() !== "" && !isValidIsoDate(r.date),
  );
}

function deriveJointOwnerIds(account: FireAccount): string[] | undefined {
  if ((account.ownerId ?? null) !== null) return undefined;
  if (!account.jointOwnerIds || account.jointOwnerIds.length === 0) {
    return undefined;
  }
  return account.jointOwnerIds;
}

export function buildNewAssetFromDraft(
  account: FireAccount,
  name: string,
  safeValue: number,
  allocations: FireAssetClassAllocation[],
  geographyAllocations: FireGeographyAllocation[],
): FirePortfolioAsset {
  const jointOwnerIds = deriveJointOwnerIds(account);
  return {
    id: generateId("asset"),
    accountId: account.id,
    institution: account.institution,
    ownerId: account.ownerId ?? null,
    ...(jointOwnerIds ? { jointOwnerIds } : {}),
    name,
    type: mapAccountToPortfolioAssetType(account),
    value: safeValue,
    ...(allocations.length > 0 ? { allocations } : {}),
    ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
  };
}

function updateAssetRecord(
  asset: FirePortfolioAsset,
  account: FireAccount,
  name: string,
  allocations: FireAssetClassAllocation[],
  geographyAllocations: FireGeographyAllocation[],
): FirePortfolioAsset {
  return {
    ...asset,
    accountId: account.id,
    institution: account.institution,
    ownerId: account.ownerId ?? null,
    jointOwnerIds: deriveJointOwnerIds(account),
    name,
    type: mapAccountToPortfolioAssetType(account),
    allocations: allocations.length > 0 ? allocations : undefined,
    geographyAllocations:
      geographyAllocations.length > 0 ? geographyAllocations : undefined,
  };
}

function applyDraftRowToSnapshot(
  snapshot: ValuationSnapshotItem,
  draftRow: DraftAssetValuationEntry,
  assetId: string,
): ValuationSnapshotItem {
  if (draftRow.isDeleted) {
    const nextValues = { ...snapshot.values };
    delete nextValues[assetId];
    const nextAssetDates = snapshot.assetDates
      ? { ...snapshot.assetDates }
      : undefined;
    if (nextAssetDates) {
      delete nextAssetDates[assetId];
    }
    return {
      ...snapshot,
      values: nextValues,
      assetDates:
        nextAssetDates && Object.keys(nextAssetDates).length > 0
          ? nextAssetDates
          : undefined,
    };
  }
  const trimmedAmt = draftRow.amount.trim();
  if (!draftRow.isRecorded && trimmedAmt === "") return snapshot;
  if (draftRow.isRecorded && trimmedAmt === draftRow.initialAmount) {
    return snapshot;
  }
  return {
    ...snapshot,
    values: {
      ...snapshot.values,
      [assetId]: parseRoundedNonNegAmount(trimmedAmt),
    },
    assetDates: {
      ...(snapshot.assetDates ?? {}),
      [assetId]: snapshot.date,
    },
  };
}

export function applyAssetEditToPortfolio(params: {
  prev: FirePortfolio;
  editingAssetId: string;
  selectedAccount: FireAccount;
  trimmedName: string;
  allocations: FireAssetClassAllocation[];
  geographyAllocations: FireGeographyAllocation[];
  draftAssetValuations: DraftAssetValuationEntry[];
  accounts: FireAccount[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolio {
  const {
    prev,
    editingAssetId,
    selectedAccount,
    trimmedName,
    allocations,
    geographyAllocations,
    draftAssetValuations,
    accounts,
    institutionActiveRanges,
  } = params;

  let workingPortfolio: FirePortfolio = {
    ...prev,
    assets: prev.assets.map((asset) =>
      asset.id === editingAssetId
        ? updateAssetRecord(
            asset,
            selectedAccount,
            trimmedName,
            allocations,
            geographyAllocations,
          )
        : asset,
    ),
  };

  const existingRowMap = new Map(
    draftAssetValuations
      .filter((r) => !r.isNew && r.valuationId)
      .map((r) => [r.valuationId as string, r]),
  );

  if (existingRowMap.size > 0) {
    workingPortfolio = {
      ...workingPortfolio,
      valuations: (workingPortfolio.valuations ?? []).map((v) => {
        const draftRow = existingRowMap.get(v.id);
        return draftRow
          ? applyDraftRowToSnapshot(v, draftRow, editingAssetId)
          : v;
      }),
    };
  }

  const newRows = draftAssetValuations
    .filter((r) => r.isNew && isValidIsoDate(r.date) && r.amount.trim() !== "")
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const newRow of newRows) {
    workingPortfolio = upsertValuationForDate(
      workingPortfolio,
      newRow.date,
      editingAssetId,
      parseRoundedNonNegAmount(newRow.amount),
      accounts,
      institutionActiveRanges,
    );
  }

  return syncPortfolioWithValuations(
    workingPortfolio,
    accounts,
    institutionActiveRanges,
  );
}

export function resolveValuationTargetDate(
  draftDate: string,
  asOfDate: string | undefined,
): string {
  return isValidIsoDate(draftDate) ? draftDate : asOfDate || getTodayIsoDate();
}
