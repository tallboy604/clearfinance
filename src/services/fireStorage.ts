import type { TaskProgressCallback } from "../components/TaskProgressOverlay";
import type {
  FireAccount,
  FireAccountTaxType,
  FireActiveDateRange,
  FireAssetClassAllocation,
  FireAssumptions,
  FireDocument,
  FireExpenseWorksheet,
  FireGeographyAllocation,
  FireGeographyId,
  FireIncomeWorksheet,
  FireLifeEvent,
  FireModelingSettings,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FirePortfolioValuation,
  FireSecurity,
  FireSetupChecklistState,
  FireStandardAssetClassId,
  FireYearOverride,
} from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  createEmptyFireDocument,
  createEmptyIncomeWorksheet,
  createEmptyPortfolio,
  DEFAULT_FIRE_ASSUMPTIONS,
  getDefaultPersonColor,
  getTodayIsoDate,
  isStandardAssetClassId,
  isStandardGeographyId,
  isValidHexColor,
  mapAccountToPortfolioAssetType,
} from "../utils/fireDefaults";
import { DEFAULT_FIRE_MODELING_SETTINGS } from "../utils/fireModeling";
import {
  collectInstitutions,
  getInstitutionKey,
  isAssetActiveOnDate,
  normalizeIsoDateOrNull,
} from "../utils/firePortfolio";
import { normalizeTaxBrackets } from "../utils/fireTax";
import { yieldToMain } from "../utils/importers";
import {
  normalizeUnsavedChangesLog,
  type UnsavedChangeEntry,
} from "../utils/saveChangeSummary";
import { createIndexedDbKeyValueStore } from "./indexedDbStore";
import {
  canUseNativeOpenPicker,
  type LocalFileHandle,
  openJsonDocumentWithNativePicker,
  readFileTextWithProgress,
  type SavedLocalFileResult,
  saveJsonDocumentToLocalFile,
} from "./localFileTransport";

const IDB_NAME = "clear_fire_db";
const IDB_VERSION = 1;
const IDB_STORE = "fire_state";
const IDB_KEY = "active_fire_doc";
const LOCAL_STORAGE_FALLBACK_KEY = "clear_fire_doc_v1";

export const DEFAULT_FIRE_FILENAME = "my-fire-plan.cfire.json";
export const FIRE_FILE_EXTENSION = ".cfire.json";
export const FIRE_FILE_DESCRIPTION = "ClearFIRE Data File";

export interface StoredFireBrowserState {
  doc: FireDocument;
  localFileName: string | null;
  localFileSavedAt: string | null;
  hasUnsavedFileChanges: boolean;
  unsavedChangesLog?: UnsavedChangeEntry[];
  browserSavedAt: string;
}

export interface LoadedFireLocalFileResult {
  doc: FireDocument;
  fileName: string;
  fileHandle: LocalFileHandle | null;
}

export type SavedFireLocalFileResult = SavedLocalFileResult;

const VALID_PORTFOLIO_TYPES: ReadonlySet<FirePortfolioAssetType> = new Set([
  "cash_savings",
  "rrsp",
  "tfsa",
  "resp",
  "non_registered",
  "term_deposit",
]);

function normalizeAccountTaxType(raw: unknown): FireAccountTaxType {
  if (raw === "rrsp" || raw === "rrsp_401k") return "rrsp";
  if (raw === "tfsa" || raw === "tfsa_roth") return "tfsa";
  if (
    raw === "taxable" ||
    raw === "resp" ||
    raw === "cash" ||
    raw === "property" ||
    raw === "mortgage" ||
    raw === "loan" ||
    raw === "other"
  ) {
    return raw;
  }
  return "other";
}

function mapLegacyTaxTypeToPortfolioType(
  taxType: FireAccountTaxType | string,
  category: string,
): FirePortfolioAssetType {
  if (category === "cash" || taxType === "cash") return "cash_savings";
  if (taxType === "rrsp" || taxType === "rrsp_401k") return "rrsp";
  if (taxType === "tfsa" || taxType === "tfsa_roth") return "tfsa";
  if (taxType === "resp") return "resp";
  return "non_registered";
}

function clampNum(
  v: unknown,
  def: number,
  min = -100,
  max = 1000000000,
): number {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : def;
}

function normalizeNullablePositiveNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : null;
}

function normalizeNullableYear(
  v: unknown,
  minYear = 1950,
  maxYear = 2200,
): number | null {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.min(maxYear, Math.max(minYear, Math.round(v)))
    : null;
}

function normalizeTrimmedString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function normalizeUniqueStringIds(rawIds: unknown): string[] {
  if (!Array.isArray(rawIds)) return [];
  return Array.from(
    new Set(
      rawIds
        .filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0,
        )
        .map((id) => id.trim()),
    ),
  );
}

function normalizeFireAssumptions(
  rawInput: unknown,
  rawVersion: number,
): FireAssumptions {
  const rawAssumptions: Partial<FireAssumptions> =
    rawInput && typeof rawInput === "object" ? rawInput : {};
  const validTaxBase =
    rawAssumptions.taxBaseMode === "income" ||
    rawAssumptions.taxBaseMode === "expenses" ||
    rawAssumptions.taxBaseMode === "higher_of_income_or_expenses";

  return {
    currentAge: clampNum(
      rawAssumptions.currentAge,
      DEFAULT_FIRE_ASSUMPTIONS.currentAge,
      1,
      110,
    ),
    targetRetirementAge: clampNum(
      rawAssumptions.targetRetirementAge,
      DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge,
      1,
      115,
    ),
    lifeExpectancyAge: clampNum(
      rawAssumptions.lifeExpectancyAge,
      DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge,
      1,
      125,
    ),
    annualIncome: clampNum(
      rawAssumptions.annualIncome,
      DEFAULT_FIRE_ASSUMPTIONS.annualIncome,
      0,
    ),
    annualExpenses: clampNum(
      rawAssumptions.annualExpenses,
      DEFAULT_FIRE_ASSUMPTIONS.annualExpenses,
      0,
    ),
    retirementExpenseRatioPct: clampNum(
      rawAssumptions.retirementExpenseRatioPct,
      DEFAULT_FIRE_ASSUMPTIONS.retirementExpenseRatioPct,
      0,
      300,
    ),
    incomeGrowthRatePct: clampNum(
      rawAssumptions.incomeGrowthRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.incomeGrowthRatePct,
      -20,
      50,
    ),
    inflationRatePct: clampNum(
      rawAssumptions.inflationRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.inflationRatePct,
      -5,
      30,
    ),
    preRetirementReturnPct: clampNum(
      rawAssumptions.preRetirementReturnPct,
      DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct,
      -20,
      50,
    ),
    postRetirementReturnPct: clampNum(
      rawAssumptions.postRetirementReturnPct,
      DEFAULT_FIRE_ASSUMPTIONS.postRetirementReturnPct,
      -20,
      50,
    ),
    safeWithdrawalRatePct: clampNum(
      rawAssumptions.safeWithdrawalRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.safeWithdrawalRatePct,
      0.5,
      20,
    ),
    retirementTaxRatePct: clampNum(
      rawAssumptions.retirementTaxRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.retirementTaxRatePct,
      0,
      80,
    ),
    taxBaseMode: validTaxBase
      ? rawAssumptions.taxBaseMode
      : DEFAULT_FIRE_ASSUMPTIONS.taxBaseMode,
    taxBracketsEnabled: Boolean(rawAssumptions.taxBracketsEnabled),
    taxBrackets: Array.isArray(rawAssumptions.taxBrackets)
      ? normalizeTaxBrackets(rawAssumptions.taxBrackets)
      : undefined,
    taxIncomeSplittingEnabled: Boolean(
      rawAssumptions.taxIncomeSplittingEnabled,
    ),
    taxSplitPrimaryPct: clampNum(
      rawAssumptions.taxSplitPrimaryPct,
      DEFAULT_FIRE_ASSUMPTIONS.taxSplitPrimaryPct ?? 50,
      0,
      100,
    ),
    annualIncomeOverride: normalizeNullablePositiveNum(
      rawAssumptions.annualIncomeOverride,
    ),
    annualExpensesOverride: normalizeNullablePositiveNum(
      rawAssumptions.annualExpensesOverride,
    ),
    startingPortfolioOverride: normalizeNullablePositiveNum(
      rawAssumptions.startingPortfolioOverride,
    ),
    displayInRealDollars:
      rawVersion >= 2 &&
      typeof rawAssumptions.displayInRealDollars === "boolean"
        ? rawAssumptions.displayInRealDollars
        : DEFAULT_FIRE_ASSUMPTIONS.displayInRealDollars,
    matchPreRetirementReturn:
      typeof rawAssumptions.matchPreRetirementReturn === "boolean"
        ? rawAssumptions.matchPreRetirementReturn
        : DEFAULT_FIRE_ASSUMPTIONS.matchPreRetirementReturn,
  };
}

const VALID_ACCOUNT_CATEGORIES = new Set<FireAccount["category"]>([
  "investment",
  "cash",
  "property",
  "debt",
]);

function normalizeFireAccountItem(a: FireAccount): FireAccount {
  const hasOwner = typeof a.ownerId === "string" && a.ownerId.length > 0;
  const jointOwnerIds = hasOwner
    ? []
    : normalizeUniqueStringIds(a.jointOwnerIds);
  const category = VALID_ACCOUNT_CATEGORIES.has(a.category)
    ? a.category
    : "investment";
  const accountNumber = normalizeTrimmedString(a.accountNumber);
  const activeFrom = normalizeIsoDateOrNull(a.activeFrom);
  const activeTo = normalizeIsoDateOrNull(a.activeTo);

  return {
    id: typeof a.id === "string" && a.id ? a.id : generateId("fa"),
    name: String(a.name).trim(),
    institution: normalizeTrimmedString(a.institution) ?? "Other",
    ownerId:
      typeof a.ownerId === "string" || a.ownerId === null ? a.ownerId : null,
    ...(jointOwnerIds.length > 0 ? { jointOwnerIds } : {}),
    category,
    taxType: normalizeAccountTaxType(a.taxType),
    includeInFirePortfolio:
      typeof a.includeInFirePortfolio === "boolean"
        ? a.includeInFirePortfolio
        : category === "investment" || category === "cash",
    closed: Boolean(a.closed),
    ...(typeof a.linkedCashflowAccount === "string"
      ? { linkedCashflowAccount: a.linkedCashflowAccount }
      : {}),
    ...(accountNumber ? { accountNumber } : {}),
    ...(activeFrom ? { activeFrom } : {}),
    ...(activeTo ? { activeTo } : {}),
  };
}

function normalizeYearOverridesRecord(
  rawOverrides: unknown,
): Record<number, FireYearOverride> {
  const yearOverrides: Record<number, FireYearOverride> = {};
  if (!rawOverrides || typeof rawOverrides !== "object") return yearOverrides;
  for (const [key, val] of Object.entries(rawOverrides)) {
    const y = Number(key);
    if (!Number.isFinite(y) || !val || typeof val !== "object") continue;
    const ov = val as FireYearOverride;
    const note = normalizeTrimmedString(ov.note);
    yearOverrides[y] = {
      year: y,
      annualIncome:
        typeof ov.annualIncome === "number" && Number.isFinite(ov.annualIncome)
          ? ov.annualIncome
          : null,
      annualExpenses:
        typeof ov.annualExpenses === "number" &&
        Number.isFinite(ov.annualExpenses)
          ? ov.annualExpenses
          : null,
      ...(note ? { note } : {}),
    };
  }
  return yearOverrides;
}

function normalizeExpenseAnnualItem(
  item: FireExpenseWorksheet["annualItems"][number],
): FireExpenseWorksheet["annualItems"][number] {
  const notes = normalizeTrimmedString(item.notes);
  return {
    id:
      typeof item.id === "string" && item.id ? item.id : generateId("exp_ann"),
    ...(typeof item.categoryId === "string" || item.categoryId === null
      ? { categoryId: item.categoryId }
      : {}),
    name: String(item.name).trim(),
    historical12mAmount: clampNum(item.historical12mAmount, 0, 0),
    projectedAnnualAmount: clampNum(item.projectedAnnualAmount, 0, 0),
    ...(notes ? { notes } : {}),
  };
}

function normalizeExpensePeriodicItem(
  item: FireExpenseWorksheet["periodicItems"][number],
): FireExpenseWorksheet["periodicItems"][number] {
  const occurrences =
    typeof item.occurrences === "number" &&
    Number.isFinite(item.occurrences) &&
    item.occurrences >= 1
      ? Math.round(item.occurrences)
      : undefined;
  const endYear =
    typeof item.endYear === "number" && Number.isFinite(item.endYear)
      ? Math.round(item.endYear)
      : undefined;
  const notes = normalizeTrimmedString(item.notes);

  return {
    id:
      typeof item.id === "string" && item.id ? item.id : generateId("exp_per"),
    name: String(item.name).trim(),
    estimatedCost: clampNum(item.estimatedCost, 0, 0),
    isRecurring:
      typeof item.isRecurring === "boolean" ? item.isRecurring : true,
    frequencyYears: clampNum(item.frequencyYears, 5, 1),
    startingYear:
      typeof item.startingYear === "number" &&
      Number.isFinite(item.startingYear)
        ? Math.round(item.startingYear)
        : new Date().getFullYear() + 1,
    ...(occurrences !== undefined ? { occurrences } : {}),
    ...(endYear !== undefined ? { endYear } : {}),
    ...(notes ? { notes } : {}),
  };
}

function normalizeExpenseWorksheet(rawInput: unknown): FireExpenseWorksheet {
  const rawWorksheet =
    rawInput && typeof rawInput === "object"
      ? (rawInput as Partial<FireExpenseWorksheet>)
      : undefined;

  return {
    annualItems: Array.isArray(rawWorksheet?.annualItems)
      ? rawWorksheet.annualItems
          .filter((item) =>
            Boolean(item && typeof item === "object" && item.name),
          )
          .map(normalizeExpenseAnnualItem)
      : [],
    periodicItems: Array.isArray(rawWorksheet?.periodicItems)
      ? rawWorksheet.periodicItems
          .filter((item) =>
            Boolean(item && typeof item === "object" && item.name),
          )
          .map(normalizeExpensePeriodicItem)
      : [],
    ...(typeof rawWorksheet?.populatedFromPeriodLabel === "string"
      ? { populatedFromPeriodLabel: rawWorksheet.populatedFromPeriodLabel }
      : {}),
    ...(typeof rawWorksheet?.populatedAt === "string"
      ? { populatedAt: rawWorksheet.populatedAt }
      : {}),
  };
}

function normalizePersonItem(
  p: FireIncomeWorksheet["people"][number],
  idx: number,
  currentYear: number,
  fallbackAge: number,
): FireIncomeWorksheet["people"][number] {
  const validRole =
    p.role === "primary" || p.role === "spouse" || p.role === "child";
  const role = validRole ? p.role : idx === 0 ? "primary" : "child";
  const fallbackName = idx === 0 ? "Primary Planner" : "Household Member";
  return {
    id: typeof p.id === "string" && p.id ? p.id : generateId("person"),
    name: normalizeTrimmedString(p.name) ?? fallbackName,
    role,
    birthYear:
      normalizeNullableYear(p.birthYear, 1900, currentYear + 5) ??
      currentYear - fallbackAge,
    color: isValidHexColor(p.color)
      ? p.color.trim()
      : getDefaultPersonColor(role, idx),
  };
}

function normalizeEmploymentItem(
  item: FireIncomeWorksheet["employmentItems"][number],
): FireIncomeWorksheet["employmentItems"][number] {
  const notes = normalizeTrimmedString(item.notes);
  return {
    id: typeof item.id === "string" && item.id ? item.id : generateId("emp"),
    label: String(item.label).trim(),
    ...(typeof item.personId === "string" || item.personId === null
      ? { personId: item.personId }
      : {}),
    annualAmount: clampNum(item.annualAmount, 0, 0),
    annualGrowthPct: clampNum(item.annualGrowthPct, 0, -20, 50),
    inflationIndexed: item.inflationIndexed !== false,
    startYear: normalizeNullableYear(item.startYear),
    endYear: normalizeNullableYear(item.endYear),
    ...(item.continueInRetirement === true
      ? { continueInRetirement: true }
      : {}),
    ...(notes ? { notes } : {}),
  };
}

function normalizePensionPlanItem(
  p: FireIncomeWorksheet["pensions"][number],
): FireIncomeWorksheet["pensions"][number] {
  const cppNotes = normalizeTrimmedString(p.cppNotes);
  const oasNotes = normalizeTrimmedString(p.oasNotes);
  return {
    id: typeof p.id === "string" && p.id ? p.id : generateId("pension"),
    personId: String(p.personId),
    cppAnnualAmount: clampNum(p.cppAnnualAmount, 0, 0),
    cppStartAge: Math.round(clampNum(p.cppStartAge, 65, 50, 90)),
    ...(cppNotes ? { cppNotes } : {}),
    oasAnnualAmount: clampNum(p.oasAnnualAmount, 0, 0),
    oasStartAge: Math.round(clampNum(p.oasStartAge, 65, 55, 90)),
    ...(oasNotes ? { oasNotes } : {}),
  };
}

function normalizeCustomPensionItem(
  cp: NonNullable<FireIncomeWorksheet["customPensions"]>[number],
): NonNullable<FireIncomeWorksheet["customPensions"]>[number] {
  const notes = normalizeTrimmedString(cp.notes);
  return {
    id: typeof cp.id === "string" && cp.id ? cp.id : generateId("cpension"),
    personId: String(cp.personId),
    name: String(cp.name).trim(),
    annualAmount: clampNum(cp.annualAmount, 0, 0),
    startAge: Math.round(clampNum(cp.startAge, 65, 18, 100)),
    endAge: normalizeNullableYear(cp.endAge, 18, 120),
    inflationIndexed:
      typeof cp.inflationIndexed === "boolean" ? cp.inflationIndexed : true,
    ...(notes ? { notes } : {}),
  };
}

function normalizeWindfallItem(
  wf: NonNullable<FireIncomeWorksheet["windfallItems"]>[number],
): NonNullable<FireIncomeWorksheet["windfallItems"]>[number] {
  const notes = normalizeTrimmedString(wf.notes);
  return {
    id: typeof wf.id === "string" && wf.id ? wf.id : generateId("windfall"),
    name: String(wf.name).trim(),
    personId:
      typeof wf.personId === "string" && wf.personId ? wf.personId : null,
    year: normalizeNullableYear(wf.year) ?? new Date().getFullYear(),
    amount: clampNum(wf.amount, 0, 0),
    inflationIndexed:
      typeof wf.inflationIndexed === "boolean" ? wf.inflationIndexed : true,
    ...(notes ? { notes } : {}),
  };
}

function normalizeIncomeWorksheet(
  rawInput: unknown,
  assumptions: FireAssumptions,
): FireIncomeWorksheet {
  const defaultIncomeWorksheet = createEmptyIncomeWorksheet(
    assumptions.currentAge,
    assumptions.preRetirementReturnPct,
  );
  const rawIncomeWorksheet =
    rawInput && typeof rawInput === "object"
      ? (rawInput as Partial<FireIncomeWorksheet>)
      : undefined;
  const currentYear = new Date().getFullYear();

  const normalizedPeople =
    Array.isArray(rawIncomeWorksheet?.people) &&
    rawIncomeWorksheet.people.length > 0
      ? rawIncomeWorksheet.people
          .filter((p) => Boolean(p && typeof p === "object"))
          .map((p, idx) =>
            normalizePersonItem(p, idx, currentYear, assumptions.currentAge),
          )
      : defaultIncomeWorksheet.people;

  if (
    !normalizedPeople.some((p) => p.role === "primary") &&
    normalizedPeople.length > 0
  ) {
    normalizedPeople[0] = { ...normalizedPeople[0], role: "primary" };
  }

  return {
    people: normalizedPeople,
    employmentItems: Array.isArray(rawIncomeWorksheet?.employmentItems)
      ? rawIncomeWorksheet.employmentItems
          .filter((item) =>
            Boolean(item && typeof item === "object" && item.label),
          )
          .map(normalizeEmploymentItem)
      : [],
    pensions:
      Array.isArray(rawIncomeWorksheet?.pensions) &&
      rawIncomeWorksheet.pensions.length > 0
        ? rawIncomeWorksheet.pensions
            .filter((p) => Boolean(p && typeof p === "object" && p.personId))
            .map(normalizePensionPlanItem)
        : defaultIncomeWorksheet.pensions,
    customPensions: Array.isArray(rawIncomeWorksheet?.customPensions)
      ? rawIncomeWorksheet.customPensions
          .filter((cp) =>
            Boolean(cp && typeof cp === "object" && cp.personId && cp.name),
          )
          .map(normalizeCustomPensionItem)
      : [],
    windfallItems: Array.isArray(rawIncomeWorksheet?.windfallItems)
      ? rawIncomeWorksheet.windfallItems
          .filter((wf) => Boolean(wf && typeof wf === "object" && wf.name))
          .map(normalizeWindfallItem)
      : [],
    portfolioGrowthPct: clampNum(
      rawIncomeWorksheet?.portfolioGrowthPct,
      assumptions.preRetirementReturnPct,
      -20,
      50,
    ),
    applyGrowthToPostRetirement: Boolean(
      rawIncomeWorksheet?.applyGrowthToPostRetirement,
    ),
  };
}

function normalizePercentBucketMap<T extends string>(
  rawEntries: unknown,
  extractId: (entry: Record<string, unknown>) => T | null,
): Map<T, number> {
  const result = new Map<T, number>();
  if (!Array.isArray(rawEntries)) return result;
  let totalPct = 0;
  for (const entry of rawEntries) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const key = extractId(rec);
    if (!key) continue;
    const pct = clampNum(rec.percentage, 0, 0, 100);
    const usablePct = Math.min(pct, Math.max(0, 100 - totalPct));
    if (usablePct <= 0) continue;
    totalPct += usablePct;
    result.set(
      key,
      Math.round(((result.get(key) ?? 0) + usablePct) * 100) / 100,
    );
  }
  return result;
}

function normalizeAssetAllocations(
  rawAllocs: unknown,
): FireAssetClassAllocation[] {
  const allocMap = normalizePercentBucketMap<FireStandardAssetClassId>(
    rawAllocs,
    (rec) => {
      const id =
        typeof rec.assetClassId === "string" ? rec.assetClassId.trim() : "";
      return isStandardAssetClassId(id) ? id : null;
    },
  );
  return Array.from(allocMap.entries()).map(([assetClassId, percentage]) => ({
    assetClassId,
    percentage,
  }));
}

function normalizeGeographyAllocations(
  rawGeos: unknown,
): FireGeographyAllocation[] {
  const geoMap = normalizePercentBucketMap<FireGeographyId>(rawGeos, (rec) => {
    const id =
      typeof rec.geographyId === "string" ? rec.geographyId.trim() : "";
    return isStandardGeographyId(id) ? id : null;
  });
  return Array.from(geoMap.entries()).map(([geographyId, percentage]) => ({
    geographyId,
    percentage,
  }));
}

function findBestMatchingFireAccount(
  accounts: FireAccount[],
  institution: string,
  ownerId: string | null,
  type: FirePortfolioAssetType,
): FireAccount | undefined {
  const instKey = institution.trim().toLowerCase();
  return (
    accounts.find(
      (a) =>
        a.institution.trim().toLowerCase() === instKey &&
        (a.ownerId ?? null) === ownerId &&
        mapAccountToPortfolioAssetType(a) === type,
    ) ??
    accounts.find(
      (a) =>
        a.institution.trim().toLowerCase() === instKey &&
        mapAccountToPortfolioAssetType(a) === type,
    )
  );
}

function resolvePortfolioAssetOwnership(
  linkedAccount: FireAccount | undefined,
  asset: FirePortfolioAsset,
): { ownerId: string | null; jointOwnerIds: string[] } {
  const rawOwnerId =
    typeof asset.ownerId === "string" && asset.ownerId ? asset.ownerId : null;
  const ownerId = linkedAccount ? (linkedAccount.ownerId ?? null) : rawOwnerId;
  if (ownerId !== null) return { ownerId, jointOwnerIds: [] };
  const jointOwnerIds = linkedAccount
    ? (linkedAccount.jointOwnerIds ?? [])
    : normalizeUniqueStringIds(asset.jointOwnerIds);
  return { ownerId, jointOwnerIds };
}

function resolvePortfolioAssetAccount(
  asset: FirePortfolioAsset,
  accountById: ReadonlyMap<string, FireAccount>,
  accounts: FireAccount[],
): {
  linkedAccount: FireAccount | undefined;
  explicitAccountId: string | null;
  rawInst: string;
  rawType: FirePortfolioAssetType;
} {
  const rawInst = normalizeTrimmedString(asset.institution) ?? "Unspecified";
  const rawOwnerId = normalizeTrimmedString(asset.ownerId) ?? null;
  const rawType = VALID_PORTFOLIO_TYPES.has(asset.type)
    ? asset.type
    : "non_registered";
  const explicitAccountId = normalizeTrimmedString(asset.accountId) ?? null;
  const linkedAccount =
    (explicitAccountId ? accountById.get(explicitAccountId) : undefined) ??
    findBestMatchingFireAccount(accounts, rawInst, rawOwnerId, rawType);
  return { linkedAccount, explicitAccountId, rawInst, rawType };
}

function normalizePortfolioSecurityItem(raw: FireSecurity): FireSecurity {
  const allocations = normalizeAssetAllocations(raw.allocations);
  const geographyAllocations = normalizeGeographyAllocations(
    raw.geographyAllocations,
  );
  const symbol = (normalizeTrimmedString(raw.symbol) ?? "STOCK").toUpperCase();
  const name = normalizeTrimmedString(raw.name) ?? symbol;
  const priceAsOfDate = normalizeIsoDateOrNull(raw.priceAsOfDate) ?? undefined;
  const notes = normalizeTrimmedString(raw.notes);
  return {
    id: normalizeTrimmedString(raw.id) ?? generateId("sec"),
    symbol,
    name,
    unitPrice: clampNum(raw.unitPrice, 0, 0),
    ...(priceAsOfDate ? { priceAsOfDate } : {}),
    ...(notes ? { notes } : {}),
    ...(allocations.length > 0 ? { allocations } : {}),
    ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
  };
}

function resolvePortfolioAssetSecurityValuation(
  asset: FirePortfolioAsset,
  securityById: ReadonlyMap<string, FireSecurity>,
): {
  value: number;
  securityPatch: Partial<FirePortfolioAsset>;
} {
  const rawSecurityId = normalizeTrimmedString(asset.securityId) ?? null;
  const linkedSecurity = rawSecurityId
    ? securityById.get(rawSecurityId)
    : undefined;
  if (!linkedSecurity) {
    return {
      value: clampNum(asset.value, 0, 0),
      securityPatch: {},
    };
  }
  const units =
    typeof asset.units === "number" && Number.isFinite(asset.units)
      ? Math.max(0, asset.units)
      : 0;
  return {
    value: Math.round(units * linkedSecurity.unitPrice * 100) / 100,
    securityPatch: {
      securityId: linkedSecurity.id,
      units,
      ...(asset.overrideSecurityAllocations
        ? { overrideSecurityAllocations: true }
        : {}),
    },
  };
}

function normalizePortfolioAssetItem(
  asset: FirePortfolioAsset,
  accountById: ReadonlyMap<string, FireAccount>,
  accounts: FireAccount[],
  securityById: ReadonlyMap<string, FireSecurity>,
): FirePortfolioAsset {
  const allocations = normalizeAssetAllocations(asset.allocations);
  const geographyAllocations = normalizeGeographyAllocations(
    asset.geographyAllocations,
  );
  const { linkedAccount, explicitAccountId, rawInst, rawType } =
    resolvePortfolioAssetAccount(asset, accountById, accounts);
  const ownership = resolvePortfolioAssetOwnership(linkedAccount, asset);
  const { value, securityPatch } = resolvePortfolioAssetSecurityValuation(
    asset,
    securityById,
  );

  return {
    id: normalizeTrimmedString(asset.id) ?? generateId("asset"),
    accountId: linkedAccount ? linkedAccount.id : explicitAccountId,
    institution: linkedAccount ? linkedAccount.institution : rawInst,
    ownerId: ownership.ownerId,
    ...(ownership.jointOwnerIds.length > 0
      ? { jointOwnerIds: ownership.jointOwnerIds }
      : {}),
    name: normalizeTrimmedString(asset.name) ?? "Untitled Asset",
    type: linkedAccount
      ? mapAccountToPortfolioAssetType(linkedAccount)
      : rawType,
    value,
    ...securityPatch,
    ...(allocations.length > 0 ? { allocations } : {}),
    ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
  };
}

function normalizeValuationValuesRecord(
  rawValues: unknown,
): Record<string, number> {
  const cleanValues: Record<string, number> = {};
  if (!rawValues || typeof rawValues !== "object") return cleanValues;
  for (const [assetId, val] of Object.entries(rawValues)) {
    if (typeof val === "number" && Number.isFinite(val)) {
      cleanValues[assetId] = Math.max(0, val);
    }
  }
  return cleanValues;
}

function normalizeValuationAssetDatesRecord(
  rawAssetDates: unknown,
): Record<string, string> {
  const cleanAssetDates: Record<string, string> = {};
  if (!rawAssetDates || typeof rawAssetDates !== "object") {
    return cleanAssetDates;
  }
  for (const [assetId, dt] of Object.entries(rawAssetDates)) {
    if (typeof dt === "string" && /^\d{4}-\d{2}-\d{2}/.test(dt)) {
      cleanAssetDates[assetId] = dt.slice(0, 10);
    }
  }
  return cleanAssetDates;
}

function filterRecordByValuesKeys<T>(
  record: Record<string, T>,
  values: Record<string, number>,
): Record<string, T> {
  const filtered: Record<string, T> = {};
  for (const [assetId, entry] of Object.entries(record)) {
    if (Object.hasOwn(values, assetId)) {
      filtered[assetId] = entry;
    }
  }
  return filtered;
}

function normalizePortfolioValuationItem(
  v: FirePortfolioValuation,
): FirePortfolioValuation {
  const cleanValues = normalizeValuationValuesRecord(v.values);
  const cleanAssetDates = filterRecordByValuesKeys(
    normalizeValuationAssetDatesRecord(v.assetDates),
    cleanValues,
  );
  const cleanSecurityPrices = normalizeValuationValuesRecord(v.securityPrices);
  const cleanAssetUnits = filterRecordByValuesKeys(
    normalizeValuationValuesRecord(v.assetUnits),
    cleanValues,
  );
  const note = normalizeTrimmedString(v.note);
  return {
    id: normalizeTrimmedString(v.id) ?? generateId("val"),
    date: v.date.slice(0, 10),
    values: cleanValues,
    ...(Object.keys(cleanAssetDates).length > 0
      ? { assetDates: cleanAssetDates }
      : {}),
    ...(Object.keys(cleanSecurityPrices).length > 0
      ? { securityPrices: cleanSecurityPrices }
      : {}),
    ...(Object.keys(cleanAssetUnits).length > 0
      ? { assetUnits: cleanAssetUnits }
      : {}),
    ...(note ? { note } : {}),
  };
}

function migrateLegacySnapshotsToPortfolio(
  rawSnapshots: unknown[],
  accounts: FireAccount[],
  normalizedPeople: FireIncomeWorksheet["people"],
): FirePortfolio {
  interface LegacyEntry {
    accountId?: string;
    balance?: number;
  }
  interface LegacySnapshot {
    date?: string;
    entries?: LegacyEntry[];
  }
  const validSnaps = (rawSnapshots as LegacySnapshot[])
    .filter((s) =>
      Boolean(s && typeof s.date === "string" && Array.isArray(s.entries)),
    )
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latest = validSnaps[validSnaps.length - 1];
  if (!latest) return createEmptyPortfolio();

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const primaryId =
    normalizedPeople.find((p) => p.role === "primary")?.id ?? null;
  const migratedAssets: FirePortfolioAsset[] = [];
  for (const entry of latest.entries ?? []) {
    const acct = entry.accountId ? accountById.get(entry.accountId) : undefined;
    if (!acct?.includeInFirePortfolio || acct.category === "debt") continue;
    migratedAssets.push({
      id: generateId("asset"),
      accountId: acct.id,
      institution: acct.institution || "Unspecified",
      ownerId: acct.ownerId ?? primaryId,
      name: acct.name,
      type: mapLegacyTaxTypeToPortfolioType(acct.taxType, acct.category),
      value: clampNum(entry.balance, 0, 0),
    });
  }
  return {
    asOfDate: String(latest.date).slice(0, 10) || getTodayIsoDate(),
    assets: migratedAssets,
  };
}

function isValidDatedValuation(v: unknown): v is FirePortfolioValuation {
  return Boolean(
    v &&
      typeof v === "object" &&
      typeof (v as FirePortfolioValuation).date === "string" &&
      /^\d{4}-\d{2}-\d{2}/.test((v as FirePortfolioValuation).date),
  );
}

function seedValuationIfEmpty(
  valuations: FirePortfolioValuation[],
  assets: FirePortfolioAsset[],
  asOfDate: string,
): void {
  if (valuations.length > 0 || assets.length === 0) return;
  const seedValues: Record<string, number> = {};
  for (const asset of assets) seedValues[asset.id] = asset.value;
  valuations.push({
    id: generateId("val"),
    date: asOfDate,
    values: seedValues,
    note: "Initial balance",
  });
}

function syncNormalizedSecuritiesFromLatestValuation(
  rawSecurities: FireSecurity[],
  latestVal: FirePortfolioValuation | null,
): FireSecurity[] {
  if (!latestVal?.securityPrices) return rawSecurities;
  const prices = latestVal.securityPrices;
  return rawSecurities.map((sec) =>
    Object.hasOwn(prices, sec.id)
      ? {
          ...sec,
          unitPrice: prices[sec.id] ?? sec.unitPrice,
          priceAsOfDate: latestVal.date,
        }
      : sec,
  );
}

function syncAssetWithLatestNormalizedValuation(params: {
  asset: FirePortfolioAsset;
  latestVal: FirePortfolioValuation;
  enforceActiveRanges: boolean;
  accountById: Map<string, FireAccount>;
  institutionActiveRanges: Record<string, FireActiveDateRange>;
}): FirePortfolioAsset {
  const {
    asset,
    latestVal,
    enforceActiveRanges,
    accountById,
    institutionActiveRanges,
  } = params;
  const isInactive =
    enforceActiveRanges &&
    !isAssetActiveOnDate(
      asset,
      latestVal.date,
      accountById,
      institutionActiveRanges,
    );
  const nextVal = isInactive
    ? 0
    : Object.hasOwn(latestVal.values, asset.id)
      ? latestVal.values[asset.id]
      : asset.value;
  const hasUnits =
    Boolean(asset.securityId) &&
    Boolean(latestVal.assetUnits) &&
    Object.hasOwn(latestVal.assetUnits ?? {}, asset.id);
  const nextUnits = hasUnits ? latestVal.assetUnits?.[asset.id] : asset.units;
  return {
    ...asset,
    value: nextVal,
    ...(asset.securityId && nextUnits !== undefined
      ? { units: nextUnits }
      : {}),
  };
}

function normalizeFirePortfolioSection(
  rawPortfolioInput: unknown,
  rawSnapshots: unknown,
  accounts: FireAccount[],
  normalizedPeople: FireIncomeWorksheet["people"],
  institutionActiveRanges: Record<string, FireActiveDateRange>,
): FirePortfolio {
  const rawPortfolio =
    rawPortfolioInput && typeof rawPortfolioInput === "object"
      ? (rawPortfolioInput as Partial<FirePortfolio>)
      : undefined;
  if (!rawPortfolio) {
    return Array.isArray(rawSnapshots) && rawSnapshots.length > 0
      ? migrateLegacySnapshotsToPortfolio(
          rawSnapshots,
          accounts,
          normalizedPeople,
        )
      : createEmptyPortfolio();
  }

  const rawDate = rawPortfolio.asOfDate;
  const asOfDate =
    typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : getTodayIsoDate();
  const rawSecurities = Array.isArray(rawPortfolio.securities)
    ? rawPortfolio.securities
        .filter((sec): sec is FireSecurity =>
          Boolean(sec && typeof sec === "object"),
        )
        .map(normalizePortfolioSecurityItem)
    : [];
  const securityById = new Map(rawSecurities.map((s) => [s.id, s]));

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const assets: FirePortfolioAsset[] = Array.isArray(rawPortfolio.assets)
    ? rawPortfolio.assets
        .filter((asset): asset is FirePortfolioAsset =>
          Boolean(asset && typeof asset === "object"),
        )
        .map((asset) =>
          normalizePortfolioAssetItem(
            asset,
            accountById,
            accounts,
            securityById,
          ),
        )
    : [];

  const valuations: FirePortfolioValuation[] = Array.isArray(
    rawPortfolio.valuations,
  )
    ? rawPortfolio.valuations
        .filter(isValidDatedValuation)
        .map(normalizePortfolioValuationItem)
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        )
    : [];

  seedValuationIfEmpty(valuations, assets, asOfDate);

  const latestVal = valuations[valuations.length - 1] ?? null;
  const syncedSecurities = syncNormalizedSecuritiesFromLatestValuation(
    rawSecurities,
    latestVal,
  );
  const enforceActiveRanges =
    accountById.size > 0 || Object.keys(institutionActiveRanges).length > 0;
  const syncedAssets = latestVal
    ? assets.map((asset) =>
        syncAssetWithLatestNormalizedValuation({
          asset,
          latestVal,
          enforceActiveRanges,
          accountById,
          institutionActiveRanges,
        }),
      )
    : assets;

  return {
    asOfDate: latestVal ? latestVal.date : asOfDate,
    assets: syncedAssets,
    securities: syncedSecurities,
    valuations,
  };
}

function normalizeSingleActiveRange(
  rawVal: unknown,
): FireActiveDateRange | null {
  if (!rawVal || typeof rawVal !== "object") return null;
  const rec = rawVal as Partial<FireActiveDateRange>;
  const activeFrom = normalizeIsoDateOrNull(rec.activeFrom);
  const activeTo = normalizeIsoDateOrNull(rec.activeTo);
  if (!activeFrom && !activeTo) return null;
  return {
    ...(activeFrom ? { activeFrom } : {}),
    ...(activeTo ? { activeTo } : {}),
  };
}

function normalizeInstitutionActiveRanges(
  rawRanges: unknown,
): Record<string, FireActiveDateRange> {
  const ranges: Record<string, FireActiveDateRange> = {};
  if (!rawRanges || typeof rawRanges !== "object") return ranges;
  for (const [rawKey, rawVal] of Object.entries(
    rawRanges as Record<string, unknown>,
  )) {
    const key = getInstitutionKey(rawKey);
    const range = key ? normalizeSingleActiveRange(rawVal) : null;
    if (key && range) ranges[key] = range;
  }
  return ranges;
}

const VALID_CHECKLIST_POSITIONS = new Set<string>([
  "top-right",
  "top-left",
  "bottom-right",
  "bottom-left",
]);

const VALID_CHECKLIST_USE_CASES = new Set<string>([
  "portfolio",
  "full_planning",
  "quick_planning",
  "portfolio_full",
  "portfolio_quick",
]);

function normalizeSetupChecklistState(
  rawInput: unknown,
): FireSetupChecklistState | undefined {
  if (!rawInput || typeof rawInput !== "object") return undefined;
  const rawChecklist = rawInput as Partial<FireSetupChecklistState>;
  const uncheckedAutoIds = normalizeUniqueStringIds(
    rawChecklist.uncheckedAutoIds,
  );
  const pos = rawChecklist.buttonPosition;
  const useCase = rawChecklist.useCase;

  return {
    checkedIds: normalizeUniqueStringIds(rawChecklist.checkedIds),
    ...(uncheckedAutoIds.length > 0 ? { uncheckedAutoIds } : {}),
    ...(typeof rawChecklist.bannerDismissed === "boolean"
      ? { bannerDismissed: rawChecklist.bannerDismissed }
      : {}),
    ...(typeof rawChecklist.buttonHidden === "boolean"
      ? { buttonHidden: rawChecklist.buttonHidden }
      : {}),
    ...(typeof pos === "string" && VALID_CHECKLIST_POSITIONS.has(pos)
      ? { buttonPosition: pos as FireSetupChecklistState["buttonPosition"] }
      : {}),
    ...(typeof useCase === "string" && VALID_CHECKLIST_USE_CASES.has(useCase)
      ? { useCase: useCase as FireSetupChecklistState["useCase"] }
      : {}),
  };
}

function normalizeModelingSettingsState(
  rawInput: unknown,
): FireModelingSettings | undefined {
  if (!rawInput || typeof rawInput !== "object") return undefined;
  const rawModeling = rawInput as Partial<FireModelingSettings>;
  return {
    usePortfolioMix:
      typeof rawModeling.usePortfolioMix === "boolean"
        ? rawModeling.usePortfolioMix
        : DEFAULT_FIRE_MODELING_SETTINGS.usePortfolioMix,
    customEquityPct: clampNum(
      rawModeling.customEquityPct,
      DEFAULT_FIRE_MODELING_SETTINGS.customEquityPct,
      0,
      100,
    ),
    customBondPct: clampNum(
      rawModeling.customBondPct,
      DEFAULT_FIRE_MODELING_SETTINGS.customBondPct,
      0,
      100,
    ),
    customCashPct: clampNum(
      rawModeling.customCashPct,
      DEFAULT_FIRE_MODELING_SETTINGS.customCashPct,
      0,
      100,
    ),
    equityMeanPct: clampNum(
      rawModeling.equityMeanPct,
      DEFAULT_FIRE_MODELING_SETTINGS.equityMeanPct,
      -10,
      25,
    ),
    equityStdDevPct: clampNum(
      rawModeling.equityStdDevPct,
      DEFAULT_FIRE_MODELING_SETTINGS.equityStdDevPct,
      0,
      50,
    ),
    bondMeanPct: clampNum(
      rawModeling.bondMeanPct,
      DEFAULT_FIRE_MODELING_SETTINGS.bondMeanPct,
      -10,
      20,
    ),
    bondStdDevPct: clampNum(
      rawModeling.bondStdDevPct,
      DEFAULT_FIRE_MODELING_SETTINGS.bondStdDevPct,
      0,
      35,
    ),
    cashMeanPct: clampNum(
      rawModeling.cashMeanPct,
      DEFAULT_FIRE_MODELING_SETTINGS.cashMeanPct,
      -5,
      15,
    ),
    cashStdDevPct: clampNum(
      rawModeling.cashStdDevPct,
      DEFAULT_FIRE_MODELING_SETTINGS.cashStdDevPct,
      0,
      15,
    ),
    inflationStdDevPct: clampNum(
      rawModeling.inflationStdDevPct,
      DEFAULT_FIRE_MODELING_SETTINGS.inflationStdDevPct,
      0,
      10,
    ),
    equityBondCorr: clampNum(
      rawModeling.equityBondCorr,
      DEFAULT_FIRE_MODELING_SETTINGS.equityBondCorr,
      -0.95,
      0.95,
    ),
    trialCount: Math.round(
      clampNum(
        rawModeling.trialCount,
        DEFAULT_FIRE_MODELING_SETTINGS.trialCount,
        100,
        10000,
      ),
    ),
    seed: Math.round(
      clampNum(
        rawModeling.seed,
        DEFAULT_FIRE_MODELING_SETTINGS.seed,
        1,
        2147483647,
      ),
    ),
    wrapHistoricalPeriods:
      typeof rawModeling.wrapHistoricalPeriods === "boolean"
        ? rawModeling.wrapHistoricalPeriods
        : DEFAULT_FIRE_MODELING_SETTINGS.wrapHistoricalPeriods,
  };
}

function normalizeStockQuoteDocFields(
  obj: Record<string, unknown>,
): Pick<
  FireDocument,
  "stockQuoteProvider" | "alphaVantageApiKey" | "finnhubApiKey"
> {
  const stockQuoteProvider =
    obj.stockQuoteProvider === "finnhub" ||
    obj.stockQuoteProvider === "alpha_vantage"
      ? obj.stockQuoteProvider
      : undefined;
  const alphaVantageApiKey = normalizeTrimmedString(obj.alphaVantageApiKey);
  const finnhubApiKey = normalizeTrimmedString(obj.finnhubApiKey);
  return {
    ...(stockQuoteProvider ? { stockQuoteProvider } : {}),
    ...(alphaVantageApiKey ? { alphaVantageApiKey } : {}),
    ...(finnhubApiKey ? { finnhubApiKey } : {}),
  };
}

export function normalizeFireDocument(raw: unknown): FireDocument {
  const fallback = createEmptyFireDocument();
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Partial<FireDocument> & Record<string, unknown>;
  const rawVersion = typeof obj.version === "number" ? obj.version : 1;

  const assumptions = normalizeFireAssumptions(obj.assumptions, rawVersion);
  const accounts: FireAccount[] = Array.isArray(obj.accounts)
    ? obj.accounts
        .filter((a): a is FireAccount =>
          Boolean(a && typeof a === "object" && a.name),
        )
        .map(normalizeFireAccountItem)
    : [];
  const lifeEvents: FireLifeEvent[] = [];
  const yearOverrides = normalizeYearOverridesRecord(obj.yearOverrides);
  const expenseWorksheet = normalizeExpenseWorksheet(obj.expenseWorksheet);
  const incomeWorksheet = normalizeIncomeWorksheet(
    obj.incomeWorksheet,
    assumptions,
  );
  const institutionActiveRanges = normalizeInstitutionActiveRanges(
    obj.institutionActiveRanges,
  );
  const portfolio = normalizeFirePortfolioSection(
    obj.portfolio,
    obj.snapshots,
    accounts,
    incomeWorksheet.people,
    institutionActiveRanges,
  );

  const rawInstitutions = Array.isArray(obj.institutions)
    ? obj.institutions.filter(
        (inst): inst is string => typeof inst === "string",
      )
    : [];
  const institutions = collectInstitutions(
    rawInstitutions,
    accounts,
    portfolio.assets,
  );
  const setupChecklist = normalizeSetupChecklistState(obj.setupChecklist);
  const modelingSettings = normalizeModelingSettingsState(obj.modelingSettings);
  const quoteFields = normalizeStockQuoteDocFields(obj);

  return {
    version: Math.max(3, rawVersion),
    updatedAt:
      typeof obj.updatedAt === "string"
        ? obj.updatedAt
        : new Date().toISOString(),
    currency:
      typeof obj.currency === "string" && obj.currency ? obj.currency : "CAD",
    ...(typeof obj.darkMode === "boolean" ? { darkMode: obj.darkMode } : {}),
    assumptions,
    institutions,
    ...(Object.keys(institutionActiveRanges).length > 0
      ? { institutionActiveRanges }
      : {}),
    accounts,
    portfolio,
    lifeEvents,
    yearOverrides,
    expenseWorksheet,
    incomeWorksheet,
    ...(setupChecklist ? { setupChecklist } : {}),
    ...(modelingSettings ? { modelingSettings } : {}),
    ...quoteFields,
  };
}

function parseStoredState(raw: unknown): StoredFireBrowserState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.doc || typeof obj.doc !== "object") return null;
  const hasUnsavedFileChanges = Boolean(obj.hasUnsavedFileChanges);
  return {
    doc: normalizeFireDocument(obj.doc),
    localFileName:
      typeof obj.localFileName === "string" && obj.localFileName
        ? obj.localFileName
        : null,
    localFileSavedAt:
      typeof obj.localFileSavedAt === "string" && obj.localFileSavedAt
        ? obj.localFileSavedAt
        : null,
    hasUnsavedFileChanges,
    unsavedChangesLog: hasUnsavedFileChanges
      ? normalizeUnsavedChangesLog(obj.unsavedChangesLog)
      : [],
    browserSavedAt:
      typeof obj.browserSavedAt === "string" && obj.browserSavedAt
        ? obj.browserSavedAt
        : new Date().toISOString(),
  };
}

const fireBrowserStore = createIndexedDbKeyValueStore<StoredFireBrowserState>({
  dbName: IDB_NAME,
  dbVersion: IDB_VERSION,
  storeName: IDB_STORE,
  key: IDB_KEY,
  localStorageKey: LOCAL_STORAGE_FALLBACK_KEY,
  parse: parseStoredState,
});

export async function loadFireBrowserDoc(): Promise<StoredFireBrowserState | null> {
  return fireBrowserStore.load();
}

export async function saveFireBrowserDoc(
  state: Omit<StoredFireBrowserState, "browserSavedAt"> & {
    browserSavedAt?: string;
  },
): Promise<StoredFireBrowserState> {
  const payload: StoredFireBrowserState = {
    ...state,
    browserSavedAt: state.browserSavedAt ?? new Date().toISOString(),
  };
  return fireBrowserStore.save(payload);
}

export async function clearFireBrowserDoc(): Promise<void> {
  return fireBrowserStore.clear();
}

export function ensureFireFileName(fileName?: string | null): string {
  const trimmed = fileName?.trim() ?? "";
  if (!trimmed) return DEFAULT_FIRE_FILENAME;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith(FIRE_FILE_EXTENSION)) return trimmed;
  if (lower.endsWith(".json"))
    return `${trimmed.slice(0, -5)}${FIRE_FILE_EXTENSION}`;
  return `${trimmed}${FIRE_FILE_EXTENSION}`;
}

export async function parseFireDocFromFile(
  file: File,
  onProgress?: TaskProgressCallback,
): Promise<FireDocument> {
  const text = await readFileTextWithProgress(file, onProgress, 5, 45);
  onProgress?.({ phase: "Parsing JSON…", percent: 55 });
  await yieldToMain();

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(
      `"${file.name}" is not a valid JSON ${FIRE_FILE_DESCRIPTION}.`,
    );
  }

  onProgress?.({ phase: "Validating ClearFIRE plan…", percent: 70 });
  await yieldToMain();

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(
      `"${file.name}" does not contain a valid ${FIRE_FILE_DESCRIPTION}.`,
    );
  }
  const obj = raw as Record<string, unknown>;
  const hasFireFields =
    Boolean(obj.assumptions) ||
    Boolean(obj.portfolio) ||
    Array.isArray(obj.accounts) ||
    Array.isArray(obj.snapshots);
  if (!hasFireFields) {
    throw new Error(
      `"${file.name}" does not appear to be a ${FIRE_FILE_DESCRIPTION}.`,
    );
  }

  onProgress?.({ phase: "Normalizing plan data…", percent: 84 });
  await yieldToMain();
  return normalizeFireDocument(raw);
}

export async function openFireDocWithNativePicker(
  onProgress?: TaskProgressCallback,
): Promise<LoadedFireLocalFileResult | null> {
  const loaded = await openJsonDocumentWithNativePicker({
    description: FIRE_FILE_DESCRIPTION,
    extensionLabel: FIRE_FILE_EXTENSION,
    parseFile: parseFireDocFromFile,
    onProgress,
  });
  if (!loaded) return null;
  return {
    doc: loaded.data,
    fileName: loaded.fileName,
    fileHandle: loaded.fileHandle,
  };
}

export async function saveFireDocToLocalFile(
  doc: FireDocument,
  options: {
    fileHandle?: LocalFileHandle | null;
    suggestedName?: string;
    forceSaveAs?: boolean;
    forcePicker?: boolean;
    forceDownload?: boolean;
    onProgress?: TaskProgressCallback;
  } = {},
): Promise<SavedFireLocalFileResult | null> {
  return saveJsonDocumentToLocalFile({
    serialize: () =>
      JSON.stringify({ ...doc, updatedAt: new Date().toISOString() }, null, 2),
    ensureFileName: ensureFireFileName,
    description: FIRE_FILE_DESCRIPTION,
    extensionLabel: FIRE_FILE_EXTENSION,
    serializePhaseLabel: "Serializing plan…",
    finalizePhaseLabel: "Finalizing backup…",
    options: {
      ...options,
      checkWritePermission: false,
    },
  });
}

export { canUseNativeOpenPicker };
