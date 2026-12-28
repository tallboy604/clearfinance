import {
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
  FireSetupChecklistState,
  FireStandardAssetClassId,
  FireYearOverride,
} from '../types/fire';
import { DEFAULT_FIRE_MODELING_SETTINGS } from '../utils/fireModeling';
import { normalizeTaxBrackets } from '../utils/fireTax';
import {
  normalizeUnsavedChangesLog,
  UnsavedChangeEntry,
} from '../utils/saveChangeSummary';
import {
  canUseNativeOpenPicker,
  canUseNativeSavePicker,
  LocalFileHandle,
  readFileTextWithProgress,
} from './localFile';
import { downloadBlobFile } from '../utils/download';
import { generateId } from '../utils/defaults';
import { yieldToMain } from '../utils/importers';
import type { TaskProgressCallback } from '../components/TaskProgressOverlay';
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
} from '../utils/fireDefaults';
import {
  collectInstitutions,
  getInstitutionKey,
  normalizeIsoDateOrNull,
} from '../utils/firePortfolio';

const IDB_NAME = 'clear_fire_db';
const IDB_VERSION = 1;
const IDB_STORE = 'fire_state';
const IDB_KEY = 'active_fire_doc';
const LOCAL_STORAGE_FALLBACK_KEY = 'clear_fire_doc_v1';

export const DEFAULT_FIRE_FILENAME = 'my-fire-plan.cfire.json';
export const FIRE_FILE_EXTENSION = '.cfire.json';
export const FIRE_FILE_DESCRIPTION = 'ClearFIRE Data File';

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

export interface SavedFireLocalFileResult {
  fileName: string;
  fileHandle: LocalFileHandle | null;
  method: 'handle' | 'download';
  savedAt: string;
}

const VALID_PORTFOLIO_TYPES: ReadonlySet<FirePortfolioAssetType> = new Set([
  'cash_savings',
  'rrsp',
  'tfsa',
  'resp',
  'non_registered',
  'term_deposit',
]);

function normalizeAccountTaxType(raw: unknown): FireAccountTaxType {
  if (raw === 'rrsp' || raw === 'rrsp_401k') return 'rrsp';
  if (raw === 'tfsa' || raw === 'tfsa_roth') return 'tfsa';
  if (
    raw === 'taxable' ||
    raw === 'resp' ||
    raw === 'cash' ||
    raw === 'property' ||
    raw === 'mortgage' ||
    raw === 'loan' ||
    raw === 'other'
  ) {
    return raw;
  }
  return 'other';
}

function mapLegacyTaxTypeToPortfolioType(
  taxType: FireAccountTaxType | string,
  category: string
): FirePortfolioAssetType {
  if (category === 'cash' || taxType === 'cash') return 'cash_savings';
  if (taxType === 'rrsp' || taxType === 'rrsp_401k') return 'rrsp';
  if (taxType === 'tfsa' || taxType === 'tfsa_roth') return 'tfsa';
  if (taxType === 'resp') return 'resp';
  return 'non_registered';
}

export function normalizeFireDocument(raw: unknown): FireDocument {
  const fallback = createEmptyFireDocument();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<FireDocument> & Record<string, unknown>;
  const rawVersion = typeof obj.version === 'number' ? obj.version : 1;

  const rawAssumptions: Partial<FireAssumptions> =
    obj.assumptions && typeof obj.assumptions === 'object' ? obj.assumptions : {};

  const num = (v: unknown, def: number, min = -100, max = 1000000000) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;

  const assumptions: FireAssumptions = {
    currentAge: num(rawAssumptions.currentAge, DEFAULT_FIRE_ASSUMPTIONS.currentAge, 1, 110),
    targetRetirementAge: num(
      rawAssumptions.targetRetirementAge,
      DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge,
      1,
      115
    ),
    lifeExpectancyAge: num(
      rawAssumptions.lifeExpectancyAge,
      DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge,
      1,
      125
    ),
    annualIncome: num(rawAssumptions.annualIncome, DEFAULT_FIRE_ASSUMPTIONS.annualIncome, 0),
    annualExpenses: num(rawAssumptions.annualExpenses, DEFAULT_FIRE_ASSUMPTIONS.annualExpenses, 0),
    retirementExpenseRatioPct: num(
      rawAssumptions.retirementExpenseRatioPct,
      DEFAULT_FIRE_ASSUMPTIONS.retirementExpenseRatioPct,
      0,
      300
    ),
    incomeGrowthRatePct: num(
      rawAssumptions.incomeGrowthRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.incomeGrowthRatePct,
      -20,
      50
    ),
    inflationRatePct: num(
      rawAssumptions.inflationRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.inflationRatePct,
      -5,
      30
    ),
    preRetirementReturnPct: num(
      rawAssumptions.preRetirementReturnPct,
      DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct,
      -20,
      50
    ),
    postRetirementReturnPct: num(
      rawAssumptions.postRetirementReturnPct,
      DEFAULT_FIRE_ASSUMPTIONS.postRetirementReturnPct,
      -20,
      50
    ),
    safeWithdrawalRatePct: num(
      rawAssumptions.safeWithdrawalRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.safeWithdrawalRatePct,
      0.5,
      20
    ),
    retirementTaxRatePct: num(
      rawAssumptions.retirementTaxRatePct,
      DEFAULT_FIRE_ASSUMPTIONS.retirementTaxRatePct,
      0,
      80
    ),
    taxBaseMode:
      rawAssumptions.taxBaseMode === 'income' ||
      rawAssumptions.taxBaseMode === 'expenses' ||
      rawAssumptions.taxBaseMode === 'higher_of_income_or_expenses'
        ? rawAssumptions.taxBaseMode
        : DEFAULT_FIRE_ASSUMPTIONS.taxBaseMode,
    taxBracketsEnabled:
      typeof rawAssumptions.taxBracketsEnabled === 'boolean'
        ? rawAssumptions.taxBracketsEnabled
        : false,
    taxBrackets: Array.isArray(rawAssumptions.taxBrackets)
      ? normalizeTaxBrackets(rawAssumptions.taxBrackets)
      : undefined,
    taxIncomeSplittingEnabled:
      typeof rawAssumptions.taxIncomeSplittingEnabled === 'boolean'
        ? rawAssumptions.taxIncomeSplittingEnabled
        : false,
    taxSplitPrimaryPct: num(
      rawAssumptions.taxSplitPrimaryPct,
      DEFAULT_FIRE_ASSUMPTIONS.taxSplitPrimaryPct ?? 50,
      0,
      100
    ),
    annualIncomeOverride:
      typeof rawAssumptions.annualIncomeOverride === 'number' &&
      Number.isFinite(rawAssumptions.annualIncomeOverride)
        ? Math.max(0, rawAssumptions.annualIncomeOverride)
        : null,
    annualExpensesOverride:
      typeof rawAssumptions.annualExpensesOverride === 'number' &&
      Number.isFinite(rawAssumptions.annualExpensesOverride)
        ? Math.max(0, rawAssumptions.annualExpensesOverride)
        : null,
    startingPortfolioOverride:
      typeof rawAssumptions.startingPortfolioOverride === 'number' &&
      Number.isFinite(rawAssumptions.startingPortfolioOverride)
        ? Math.max(0, rawAssumptions.startingPortfolioOverride)
        : null,
    displayInRealDollars:
      rawVersion >= 2 && typeof rawAssumptions.displayInRealDollars === 'boolean'
        ? rawAssumptions.displayInRealDollars
        : DEFAULT_FIRE_ASSUMPTIONS.displayInRealDollars,
    matchPreRetirementReturn:
      typeof rawAssumptions.matchPreRetirementReturn === 'boolean'
        ? rawAssumptions.matchPreRetirementReturn
        : DEFAULT_FIRE_ASSUMPTIONS.matchPreRetirementReturn,
  };

  const accounts: FireAccount[] = Array.isArray(obj.accounts)
    ? obj.accounts
        .filter((a): a is FireAccount => Boolean(a && typeof a === 'object' && a.name))
        .map((a) => ({
          id: typeof a.id === 'string' && a.id ? a.id : generateId('fa'),
          name: String(a.name).trim(),
          institution: typeof a.institution === 'string' && a.institution.trim() ? a.institution.trim() : 'Other',
          ownerId: typeof a.ownerId === 'string' || a.ownerId === null ? a.ownerId : null,
          category:
            a.category === 'investment' ||
            a.category === 'cash' ||
            a.category === 'property' ||
            a.category === 'debt'
              ? a.category
              : 'investment',
          taxType: normalizeAccountTaxType(a.taxType),
          includeInFirePortfolio:
            typeof a.includeInFirePortfolio === 'boolean'
              ? a.includeInFirePortfolio
              : a.category === 'investment' || a.category === 'cash',
          closed: Boolean(a.closed),
          ...(typeof a.linkedCashflowAccount === 'string'
            ? { linkedCashflowAccount: a.linkedCashflowAccount }
            : {}),
          ...(typeof a.accountNumber === 'string' && a.accountNumber.trim()
            ? { accountNumber: a.accountNumber.trim() }
            : {}),
          ...(normalizeIsoDateOrNull(a.activeFrom)
            ? { activeFrom: normalizeIsoDateOrNull(a.activeFrom) }
            : {}),
          ...(normalizeIsoDateOrNull(a.activeTo)
            ? { activeTo: normalizeIsoDateOrNull(a.activeTo) }
            : {}),
        }))
    : [];

  // Legacy custom lifeEvents have no UI and are replaced by Income/Expense worksheets.
  const lifeEvents: FireLifeEvent[] = [];

  const yearOverrides: Record<number, FireYearOverride> = {};
  if (obj.yearOverrides && typeof obj.yearOverrides === 'object') {
    for (const [key, val] of Object.entries(obj.yearOverrides)) {
      const y = Number(key);
      if (!Number.isFinite(y) || !val || typeof val !== 'object') continue;
      const ov = val as FireYearOverride;
      yearOverrides[y] = {
        year: y,
        annualIncome:
          typeof ov.annualIncome === 'number' && Number.isFinite(ov.annualIncome)
            ? ov.annualIncome
            : null,
        annualExpenses:
          typeof ov.annualExpenses === 'number' && Number.isFinite(ov.annualExpenses)
            ? ov.annualExpenses
            : null,
        ...(typeof ov.note === 'string' && ov.note.trim() ? { note: ov.note.trim() } : {}),
      };
    }
  }

  const rawWorksheet =
    obj.expenseWorksheet && typeof obj.expenseWorksheet === 'object'
      ? (obj.expenseWorksheet as Partial<FireExpenseWorksheet>)
      : undefined;

  const expenseWorksheet: FireExpenseWorksheet = {
    annualItems: Array.isArray(rawWorksheet?.annualItems)
      ? rawWorksheet.annualItems
          .filter((item) => Boolean(item && typeof item === 'object' && item.name))
          .map((item) => ({
            id: typeof item.id === 'string' && item.id ? item.id : generateId('exp_ann'),
            ...(typeof item.categoryId === 'string' || item.categoryId === null
              ? { categoryId: item.categoryId }
              : {}),
            name: String(item.name).trim(),
            historical12mAmount:
              typeof item.historical12mAmount === 'number' &&
              Number.isFinite(item.historical12mAmount)
                ? Math.max(0, item.historical12mAmount)
                : 0,
            projectedAnnualAmount:
              typeof item.projectedAnnualAmount === 'number' &&
              Number.isFinite(item.projectedAnnualAmount)
                ? Math.max(0, item.projectedAnnualAmount)
                : 0,
            ...(typeof item.notes === 'string' && item.notes.trim()
              ? { notes: item.notes.trim() }
              : {}),
          }))
      : [],
    periodicItems: Array.isArray(rawWorksheet?.periodicItems)
      ? rawWorksheet.periodicItems
          .filter((item) => Boolean(item && typeof item === 'object' && item.name))
          .map((item) => ({
            id: typeof item.id === 'string' && item.id ? item.id : generateId('exp_per'),
            name: String(item.name).trim(),
            estimatedCost:
              typeof item.estimatedCost === 'number' && Number.isFinite(item.estimatedCost)
                ? Math.max(0, item.estimatedCost)
                : 0,
            isRecurring: typeof item.isRecurring === 'boolean' ? item.isRecurring : true,
            frequencyYears:
              typeof item.frequencyYears === 'number' && Number.isFinite(item.frequencyYears)
                ? Math.max(1, item.frequencyYears)
                : 5,
            startingYear:
              typeof item.startingYear === 'number' && Number.isFinite(item.startingYear)
                ? Math.round(item.startingYear)
                : new Date().getFullYear() + 1,
            ...(typeof item.occurrences === 'number' &&
            Number.isFinite(item.occurrences) &&
            item.occurrences >= 1
              ? { occurrences: Math.round(item.occurrences) }
              : {}),
            ...(typeof item.endYear === 'number' && Number.isFinite(item.endYear)
              ? { endYear: Math.round(item.endYear) }
              : {}),
            ...(typeof item.notes === 'string' && item.notes.trim()
              ? { notes: item.notes.trim() }
              : {}),
          }))
      : [],
    ...(typeof rawWorksheet?.populatedFromPeriodLabel === 'string'
      ? { populatedFromPeriodLabel: rawWorksheet.populatedFromPeriodLabel }
      : {}),
    ...(typeof rawWorksheet?.populatedAt === 'string'
      ? { populatedAt: rawWorksheet.populatedAt }
      : {}),
  };

  const defaultIncomeWorksheet = createEmptyIncomeWorksheet(
    assumptions.currentAge,
    assumptions.preRetirementReturnPct
  );
  const rawIncomeWorksheet =
    obj.incomeWorksheet && typeof obj.incomeWorksheet === 'object'
      ? (obj.incomeWorksheet as Partial<FireIncomeWorksheet>)
      : undefined;

  const currentYear = new Date().getFullYear();
  const normalizedPeople =
    Array.isArray(rawIncomeWorksheet?.people) && rawIncomeWorksheet.people.length > 0
      ? rawIncomeWorksheet.people
          .filter((p) => Boolean(p && typeof p === 'object'))
          .map((p, idx) => ({
            id: typeof p.id === 'string' && p.id ? p.id : generateId('person'),
            name:
              typeof p.name === 'string' && p.name.trim()
                ? p.name.trim()
                : idx === 0
                ? 'Primary Planner'
                : 'Household Member',
            role:
              p.role === 'primary' || p.role === 'spouse' || p.role === 'child'
                ? p.role
                : idx === 0
                ? ('primary' as const)
                : ('child' as const),
            birthYear:
              typeof p.birthYear === 'number' && Number.isFinite(p.birthYear)
                ? Math.min(currentYear + 5, Math.max(1900, Math.round(p.birthYear)))
                : currentYear - assumptions.currentAge,
            color: isValidHexColor(p.color)
              ? p.color.trim()
              : getDefaultPersonColor(
                  p.role === 'primary' || p.role === 'spouse' || p.role === 'child'
                    ? p.role
                    : idx === 0
                    ? 'primary'
                    : 'child',
                  idx
                ),
          }))
      : defaultIncomeWorksheet.people;

  if (!normalizedPeople.some((p) => p.role === 'primary') && normalizedPeople.length > 0) {
    normalizedPeople[0] = { ...normalizedPeople[0], role: 'primary' };
  }

  const incomeWorksheet: FireIncomeWorksheet = {
    people: normalizedPeople,
    employmentItems: Array.isArray(rawIncomeWorksheet?.employmentItems)
      ? rawIncomeWorksheet.employmentItems
          .filter((item) => Boolean(item && typeof item === 'object' && item.label))
          .map((item) => ({
            id: typeof item.id === 'string' && item.id ? item.id : generateId('emp'),
            label: String(item.label).trim(),
            ...(typeof item.personId === 'string' || item.personId === null
              ? { personId: item.personId }
              : {}),
            annualAmount:
              typeof item.annualAmount === 'number' && Number.isFinite(item.annualAmount)
                ? Math.max(0, item.annualAmount)
                : 0,
            annualGrowthPct:
              typeof item.annualGrowthPct === 'number' && Number.isFinite(item.annualGrowthPct)
                ? Math.min(50, Math.max(-20, item.annualGrowthPct))
                : 0,
            inflationIndexed: item.inflationIndexed !== false,
            startYear:
              typeof item.startYear === 'number' && Number.isFinite(item.startYear)
                ? Math.min(2200, Math.max(1950, Math.round(item.startYear)))
                : null,
            endYear:
              typeof item.endYear === 'number' && Number.isFinite(item.endYear)
                ? Math.min(2200, Math.max(1950, Math.round(item.endYear)))
                : null,
            ...(typeof item.notes === 'string' && item.notes.trim()
              ? { notes: item.notes.trim() }
              : {}),
          }))
      : [],
    pensions:
      Array.isArray(rawIncomeWorksheet?.pensions) && rawIncomeWorksheet.pensions.length > 0
        ? rawIncomeWorksheet.pensions
            .filter((p) => Boolean(p && typeof p === 'object' && p.personId))
            .map((p) => ({
              id: typeof p.id === 'string' && p.id ? p.id : generateId('pension'),
              personId: String(p.personId),
              cppAnnualAmount:
                typeof p.cppAnnualAmount === 'number' && Number.isFinite(p.cppAnnualAmount)
                  ? Math.max(0, p.cppAnnualAmount)
                  : 0,
              cppStartAge:
                typeof p.cppStartAge === 'number' && Number.isFinite(p.cppStartAge)
                  ? Math.min(90, Math.max(50, Math.round(p.cppStartAge)))
                  : 65,
              ...(typeof p.cppNotes === 'string' && p.cppNotes.trim()
                ? { cppNotes: p.cppNotes.trim() }
                : {}),
              oasAnnualAmount:
                typeof p.oasAnnualAmount === 'number' && Number.isFinite(p.oasAnnualAmount)
                  ? Math.max(0, p.oasAnnualAmount)
                  : 0,
              oasStartAge:
                typeof p.oasStartAge === 'number' && Number.isFinite(p.oasStartAge)
                  ? Math.min(90, Math.max(55, Math.round(p.oasStartAge)))
                  : 65,
              ...(typeof p.oasNotes === 'string' && p.oasNotes.trim()
                ? { oasNotes: p.oasNotes.trim() }
                : {}),
            }))
        : defaultIncomeWorksheet.pensions,
    customPensions: Array.isArray(rawIncomeWorksheet?.customPensions)
      ? rawIncomeWorksheet.customPensions
          .filter((cp) => Boolean(cp && typeof cp === 'object' && cp.personId && cp.name))
          .map((cp) => ({
            id: typeof cp.id === 'string' && cp.id ? cp.id : generateId('cpension'),
            personId: String(cp.personId),
            name: String(cp.name).trim(),
            annualAmount:
              typeof cp.annualAmount === 'number' && Number.isFinite(cp.annualAmount)
                ? Math.max(0, cp.annualAmount)
                : 0,
            startAge:
              typeof cp.startAge === 'number' && Number.isFinite(cp.startAge)
                ? Math.min(100, Math.max(18, Math.round(cp.startAge)))
                : 65,
            endAge:
              typeof cp.endAge === 'number' && Number.isFinite(cp.endAge)
                ? Math.min(120, Math.max(18, Math.round(cp.endAge)))
                : null,
            inflationIndexed:
              typeof cp.inflationIndexed === 'boolean' ? cp.inflationIndexed : true,
            ...(typeof cp.notes === 'string' && cp.notes.trim()
              ? { notes: cp.notes.trim() }
              : {}),
          }))
      : [],
    windfallItems: Array.isArray(rawIncomeWorksheet?.windfallItems)
      ? rawIncomeWorksheet.windfallItems
          .filter((wf) => Boolean(wf && typeof wf === 'object' && wf.name))
          .map((wf) => ({
            id: typeof wf.id === 'string' && wf.id ? wf.id : generateId('windfall'),
            name: String(wf.name).trim(),
            personId: typeof wf.personId === 'string' && wf.personId ? wf.personId : null,
            year:
              typeof wf.year === 'number' && Number.isFinite(wf.year)
                ? Math.min(2200, Math.max(1950, Math.round(wf.year)))
                : new Date().getFullYear(),
            amount:
              typeof wf.amount === 'number' && Number.isFinite(wf.amount)
                ? Math.max(0, wf.amount)
                : 0,
            inflationIndexed:
              typeof wf.inflationIndexed === 'boolean' ? wf.inflationIndexed : true,
            ...(typeof wf.notes === 'string' && wf.notes.trim()
              ? { notes: wf.notes.trim() }
              : {}),
          }))
      : [],
    portfolioGrowthPct:
      typeof rawIncomeWorksheet?.portfolioGrowthPct === 'number' &&
      Number.isFinite(rawIncomeWorksheet.portfolioGrowthPct)
        ? Math.min(50, Math.max(-20, rawIncomeWorksheet.portfolioGrowthPct))
        : assumptions.preRetirementReturnPct,
    applyGrowthToPostRetirement: Boolean(rawIncomeWorksheet?.applyGrowthToPostRetirement),
  };

  let portfolio: FirePortfolio = createEmptyPortfolio();
  const rawPortfolio =
    obj.portfolio && typeof obj.portfolio === 'object'
      ? (obj.portfolio as Partial<FirePortfolio>)
      : undefined;

  if (rawPortfolio) {
    const asOfDate =
      typeof rawPortfolio.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawPortfolio.asOfDate)
        ? rawPortfolio.asOfDate.slice(0, 10)
        : getTodayIsoDate();

    const accountById = new Map(accounts.map((a) => [a.id, a]));

    const findBestMatchingAccount = (
      institution: string,
      ownerId: string | null,
      type: FirePortfolioAssetType
    ): FireAccount | undefined => {
      const instKey = institution.trim().toLowerCase();
      return (
        accounts.find(
          (a) =>
            a.institution.trim().toLowerCase() === instKey &&
            (a.ownerId ?? null) === ownerId &&
            mapAccountToPortfolioAssetType(a) === type
        ) ??
        accounts.find(
          (a) =>
            a.institution.trim().toLowerCase() === instKey &&
            mapAccountToPortfolioAssetType(a) === type
        ) ??
        undefined
      );
    };

    const assets: FirePortfolioAsset[] = Array.isArray(rawPortfolio.assets)
      ? rawPortfolio.assets
          .filter((asset): asset is FirePortfolioAsset =>
            Boolean(asset && typeof asset === 'object')
          )
          .map((asset) => {
            // Only keep canonical standard asset classes ('equities' | 'bonds' | 'cash');
            // legacy custom asset class allocations are intentionally cleared for a fresh start.
            const allocMap = new Map<FireStandardAssetClassId, number>();
            let totalClassPct = 0;
            if (Array.isArray(asset.allocations)) {
              for (const alloc of asset.allocations) {
                if (!alloc || typeof alloc !== 'object') continue;
                const classId = typeof alloc.assetClassId === 'string' ? alloc.assetClassId.trim() : '';
                if (!isStandardAssetClassId(classId)) continue;
                const pct =
                  typeof alloc.percentage === 'number' && Number.isFinite(alloc.percentage)
                    ? Math.min(100, Math.max(0, alloc.percentage))
                    : 0;
                const usablePct = Math.min(pct, Math.max(0, 100 - totalClassPct));
                if (usablePct <= 0) continue;
                totalClassPct += usablePct;
                allocMap.set(classId, Math.round(((allocMap.get(classId) ?? 0) + usablePct) * 100) / 100);
              }
            }
            const allocations: FireAssetClassAllocation[] = Array.from(allocMap.entries()).map(
              ([assetClassId, percentage]) => ({ assetClassId, percentage })
            );

            const geoMap = new Map<FireGeographyId, number>();
            let totalGeoPct = 0;
            if (Array.isArray(asset.geographyAllocations)) {
              for (const geo of asset.geographyAllocations) {
                if (!geo || typeof geo !== 'object') continue;
                const geoId = typeof geo.geographyId === 'string' ? geo.geographyId.trim() : '';
                if (!isStandardGeographyId(geoId)) continue;
                const pct =
                  typeof geo.percentage === 'number' && Number.isFinite(geo.percentage)
                    ? Math.min(100, Math.max(0, geo.percentage))
                    : 0;
                const usablePct = Math.min(pct, Math.max(0, 100 - totalGeoPct));
                if (usablePct <= 0) continue;
                totalGeoPct += usablePct;
                geoMap.set(geoId, Math.round(((geoMap.get(geoId) ?? 0) + usablePct) * 100) / 100);
              }
            }
            const geographyAllocations: FireGeographyAllocation[] = Array.from(geoMap.entries()).map(
              ([geographyId, percentage]) => ({ geographyId, percentage })
            );

            const rawInst =
              typeof asset.institution === 'string' && asset.institution.trim()
                ? asset.institution.trim()
                : 'Unspecified';
            const rawOwnerId =
              typeof asset.ownerId === 'string' && asset.ownerId ? asset.ownerId : null;
            const rawType = VALID_PORTFOLIO_TYPES.has(asset.type) ? asset.type : 'non_registered';

            const explicitAccountId =
              typeof asset.accountId === 'string' && asset.accountId.trim()
                ? asset.accountId.trim()
                : null;
            const linkedAccount =
              (explicitAccountId ? accountById.get(explicitAccountId) : undefined) ??
              findBestMatchingAccount(rawInst, rawOwnerId, rawType);

            return {
              id: typeof asset.id === 'string' && asset.id ? asset.id : generateId('asset'),
              accountId: linkedAccount ? linkedAccount.id : explicitAccountId,
              institution: linkedAccount ? linkedAccount.institution : rawInst,
              ownerId: linkedAccount ? linkedAccount.ownerId ?? null : rawOwnerId,
              name:
                typeof asset.name === 'string' && asset.name.trim()
                  ? asset.name.trim()
                  : 'Untitled Asset',
              type: linkedAccount ? mapAccountToPortfolioAssetType(linkedAccount) : rawType,
              value:
                typeof asset.value === 'number' && Number.isFinite(asset.value)
                  ? Math.max(0, asset.value)
                  : 0,
              ...(allocations.length > 0 ? { allocations } : {}),
              ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
            };
          })
      : [];

    const rawValuations = Array.isArray(rawPortfolio.valuations) ? rawPortfolio.valuations : [];
    const valuations: FirePortfolioValuation[] = rawValuations
      .filter(
        (v): v is FirePortfolioValuation =>
          Boolean(
            v &&
              typeof v === 'object' &&
              typeof v.date === 'string' &&
              /^\d{4}-\d{2}-\d{2}/.test(v.date)
          )
      )
      .map((v) => {
        const cleanValues: Record<string, number> = {};
        if (v.values && typeof v.values === 'object') {
          for (const [assetId, val] of Object.entries(v.values)) {
            if (typeof val === 'number' && Number.isFinite(val)) {
              cleanValues[assetId] = Math.max(0, val);
            }
          }
        }
        const cleanAssetDates: Record<string, string> = {};
        if (v.assetDates && typeof v.assetDates === 'object') {
          for (const [assetId, dt] of Object.entries(v.assetDates)) {
            if (typeof dt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dt)) {
              cleanAssetDates[assetId] = dt.slice(0, 10);
            }
          }
        }
        return {
          id: typeof v.id === 'string' && v.id.trim() ? v.id.trim() : generateId('val'),
          date: v.date.slice(0, 10),
          values: cleanValues,
          ...(Object.keys(cleanAssetDates).length > 0 ? { assetDates: cleanAssetDates } : {}),
          ...(typeof v.note === 'string' && v.note.trim() ? { note: v.note.trim() } : {}),
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

    // Seed an initial valuation for legacy documents that already have assets
    if (valuations.length === 0 && assets.length > 0) {
      const seedValues: Record<string, number> = {};
      for (const asset of assets) {
        seedValues[asset.id] = asset.value;
      }
      valuations.push({
        id: generateId('val'),
        date: asOfDate,
        values: seedValues,
        note: 'Initial balance',
      });
    }

    const latestVal = valuations.length > 0 ? valuations[valuations.length - 1] : null;
    const syncedAssets = latestVal
      ? assets.map((asset) =>
          Object.prototype.hasOwnProperty.call(latestVal.values, asset.id)
            ? { ...asset, value: latestVal.values[asset.id] }
            : asset
        )
      : assets;

    portfolio = {
      asOfDate: latestVal ? latestVal.date : asOfDate,
      assets: syncedAssets,
      valuations,
    };
  } else if (Array.isArray(obj.snapshots) && obj.snapshots.length > 0) {
    // One-time migration from legacy v1/v2 snapshots into point-in-time Portfolio assets
    interface LegacyEntry {
      accountId?: string;
      balance?: number;
    }
    interface LegacySnapshot {
      date?: string;
      entries?: LegacyEntry[];
    }
    const validSnaps = (obj.snapshots as LegacySnapshot[])
      .filter((s) => Boolean(s && typeof s.date === 'string' && Array.isArray(s.entries)))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const latest = validSnaps[validSnaps.length - 1];
    if (latest) {
      const accountById = new Map(accounts.map((a) => [a.id, a]));
      const primaryId = normalizedPeople.find((p) => p.role === 'primary')?.id ?? null;
      const migratedAssets: FirePortfolioAsset[] = [];
      for (const entry of latest.entries ?? []) {
        const bal =
          typeof entry.balance === 'number' && Number.isFinite(entry.balance)
            ? Math.max(0, entry.balance)
            : 0;
        const acct = entry.accountId ? accountById.get(entry.accountId) : undefined;
        if (!acct || !acct.includeInFirePortfolio || acct.category === 'debt') continue;
        migratedAssets.push({
          id: generateId('asset'),
          accountId: acct.id,
          institution: acct.institution || 'Unspecified',
          ownerId: acct.ownerId ?? primaryId,
          name: acct.name,
          type: mapLegacyTaxTypeToPortfolioType(acct.taxType, acct.category),
          value: bal,
        });
      }
      portfolio = {
        asOfDate: String(latest.date).slice(0, 10) || getTodayIsoDate(),
        assets: migratedAssets,
      };
    }
  }

  const rawInstitutions = Array.isArray(obj.institutions)
    ? obj.institutions.filter((inst): inst is string => typeof inst === 'string')
    : [];
  const institutions = collectInstitutions(rawInstitutions, accounts, portfolio.assets);

  const institutionActiveRanges: Record<string, FireActiveDateRange> = {};
  if (obj.institutionActiveRanges && typeof obj.institutionActiveRanges === 'object') {
    for (const [rawKey, rawVal] of Object.entries(obj.institutionActiveRanges as Record<string, unknown>)) {
      if (!rawVal || typeof rawVal !== 'object') continue;
      const key = getInstitutionKey(rawKey);
      if (!key) continue;
      const rec = rawVal as Partial<FireActiveDateRange>;
      const activeFrom = normalizeIsoDateOrNull(rec.activeFrom);
      const activeTo = normalizeIsoDateOrNull(rec.activeTo);
      if (activeFrom || activeTo) {
        institutionActiveRanges[key] = {
          ...(activeFrom ? { activeFrom } : {}),
          ...(activeTo ? { activeTo } : {}),
        };
      }
    }
  }

  const rawChecklist =
    obj.setupChecklist && typeof obj.setupChecklist === 'object'
      ? (obj.setupChecklist as Partial<FireSetupChecklistState>)
      : undefined;
  const setupChecklist: FireSetupChecklistState | undefined = rawChecklist
    ? {
        checkedIds: Array.isArray(rawChecklist.checkedIds)
          ? Array.from(
              new Set(
                rawChecklist.checkedIds
                  .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                  .map((id) => id.trim())
              )
            )
          : [],
        ...(Array.isArray(rawChecklist.uncheckedAutoIds) && rawChecklist.uncheckedAutoIds.length > 0
          ? {
              uncheckedAutoIds: Array.from(
                new Set(
                  rawChecklist.uncheckedAutoIds
                    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                    .map((id) => id.trim())
                )
              ),
            }
          : {}),
        ...(typeof rawChecklist.bannerDismissed === 'boolean'
          ? { bannerDismissed: rawChecklist.bannerDismissed }
          : {}),
        ...(typeof rawChecklist.buttonHidden === 'boolean'
          ? { buttonHidden: rawChecklist.buttonHidden }
          : {}),
        ...(rawChecklist.buttonPosition === 'top-right' ||
        rawChecklist.buttonPosition === 'top-left' ||
        rawChecklist.buttonPosition === 'bottom-right' ||
        rawChecklist.buttonPosition === 'bottom-left'
          ? { buttonPosition: rawChecklist.buttonPosition }
          : {}),
        ...(rawChecklist.useCase === 'portfolio' ||
        rawChecklist.useCase === 'full_planning' ||
        rawChecklist.useCase === 'quick_planning' ||
        rawChecklist.useCase === 'portfolio_full' ||
        rawChecklist.useCase === 'portfolio_quick'
          ? { useCase: rawChecklist.useCase }
          : {}),
      }
    : undefined;

  const rawModeling =
    obj.modelingSettings && typeof obj.modelingSettings === 'object'
      ? (obj.modelingSettings as Partial<FireModelingSettings>)
      : undefined;
  const modelingSettings: FireModelingSettings | undefined = rawModeling
    ? {
        usePortfolioMix:
          typeof rawModeling.usePortfolioMix === 'boolean'
            ? rawModeling.usePortfolioMix
            : DEFAULT_FIRE_MODELING_SETTINGS.usePortfolioMix,
        customEquityPct: num(
          rawModeling.customEquityPct,
          DEFAULT_FIRE_MODELING_SETTINGS.customEquityPct,
          0,
          100
        ),
        customBondPct: num(
          rawModeling.customBondPct,
          DEFAULT_FIRE_MODELING_SETTINGS.customBondPct,
          0,
          100
        ),
        customCashPct: num(
          rawModeling.customCashPct,
          DEFAULT_FIRE_MODELING_SETTINGS.customCashPct,
          0,
          100
        ),
        equityMeanPct: num(
          rawModeling.equityMeanPct,
          DEFAULT_FIRE_MODELING_SETTINGS.equityMeanPct,
          -10,
          25
        ),
        equityStdDevPct: num(
          rawModeling.equityStdDevPct,
          DEFAULT_FIRE_MODELING_SETTINGS.equityStdDevPct,
          0,
          50
        ),
        bondMeanPct: num(
          rawModeling.bondMeanPct,
          DEFAULT_FIRE_MODELING_SETTINGS.bondMeanPct,
          -10,
          20
        ),
        bondStdDevPct: num(
          rawModeling.bondStdDevPct,
          DEFAULT_FIRE_MODELING_SETTINGS.bondStdDevPct,
          0,
          35
        ),
        cashMeanPct: num(
          rawModeling.cashMeanPct,
          DEFAULT_FIRE_MODELING_SETTINGS.cashMeanPct,
          -5,
          15
        ),
        cashStdDevPct: num(
          rawModeling.cashStdDevPct,
          DEFAULT_FIRE_MODELING_SETTINGS.cashStdDevPct,
          0,
          15
        ),
        inflationStdDevPct: num(
          rawModeling.inflationStdDevPct,
          DEFAULT_FIRE_MODELING_SETTINGS.inflationStdDevPct,
          0,
          10
        ),
        equityBondCorr: num(
          rawModeling.equityBondCorr,
          DEFAULT_FIRE_MODELING_SETTINGS.equityBondCorr,
          -0.95,
          0.95
        ),
        trialCount: Math.round(
          num(rawModeling.trialCount, DEFAULT_FIRE_MODELING_SETTINGS.trialCount, 100, 10000)
        ),
        seed: Math.round(
          num(rawModeling.seed, DEFAULT_FIRE_MODELING_SETTINGS.seed, 1, 2147483647)
        ),
        wrapHistoricalPeriods:
          typeof rawModeling.wrapHistoricalPeriods === 'boolean'
            ? rawModeling.wrapHistoricalPeriods
            : DEFAULT_FIRE_MODELING_SETTINGS.wrapHistoricalPeriods,
      }
    : undefined;

  return {
    version: Math.max(3, rawVersion),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    currency: typeof obj.currency === 'string' && obj.currency ? obj.currency : 'CAD',
    ...(typeof obj.darkMode === 'boolean' ? { darkMode: obj.darkMode } : {}),
    assumptions,
    institutions,
    ...(Object.keys(institutionActiveRanges).length > 0 ? { institutionActiveRanges } : {}),
    accounts,
    portfolio,
    lifeEvents,
    yearOverrides,
    expenseWorksheet,
    incomeWorksheet,
    ...(setupChecklist ? { setupChecklist } : {}),
    ...(modelingSettings ? { modelingSettings } : {}),
  };
}

function parseStoredState(raw: unknown): StoredFireBrowserState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.doc || typeof obj.doc !== 'object') return null;
  const hasUnsavedFileChanges = Boolean(obj.hasUnsavedFileChanges);
  return {
    doc: normalizeFireDocument(obj.doc),
    localFileName: typeof obj.localFileName === 'string' && obj.localFileName ? obj.localFileName : null,
    localFileSavedAt:
      typeof obj.localFileSavedAt === 'string' && obj.localFileSavedAt ? obj.localFileSavedAt : null,
    hasUnsavedFileChanges,
    unsavedChangesLog: hasUnsavedFileChanges
      ? normalizeUnsavedChangesLog(obj.unsavedChangesLog)
      : [],
    browserSavedAt:
      typeof obj.browserSavedAt === 'string' && obj.browserSavedAt
        ? obj.browserSavedAt
        : new Date().toISOString(),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadFireBrowserDoc(): Promise<StoredFireBrowserState | null> {
  try {
    const db = await openDatabase();
    try {
      const idbData = await new Promise<StoredFireBrowserState | null>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(IDB_KEY);
        req.onsuccess = () => resolve(parseStoredState(req.result));
        req.onerror = () => reject(req.error ?? new Error('Failed to read from IndexedDB'));
      });
      if (idbData) return idbData;
    } finally {
      db.close();
    }
  } catch {
    // fallback
  }

  try {
    const rawText = window.localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (!rawText) return null;
    return parseStoredState(JSON.parse(rawText));
  } catch {
    return null;
  }
}

export async function saveFireBrowserDoc(
  state: Omit<StoredFireBrowserState, 'browserSavedAt'> & { browserSavedAt?: string }
): Promise<StoredFireBrowserState> {
  const payload: StoredFireBrowserState = {
    ...state,
    browserSavedAt: state.browserSavedAt ?? new Date().toISOString(),
  };

  try {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.put(payload, IDB_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to write to IndexedDB'));
      });
      try {
        window.localStorage.removeItem(LOCAL_STORAGE_FALLBACK_KEY);
      } catch {
        // ignore
      }
      return payload;
    } finally {
      db.close();
    }
  } catch {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
    return payload;
  }
}

export async function clearFireBrowserDoc(): Promise<void> {
  if (typeof window !== 'undefined' && 'indexedDB' in window) {
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          const store = tx.objectStore(IDB_STORE);
          const req = store.clear();
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error ?? new Error('Failed to clear IndexedDB'));
        });
      } finally {
        db.close();
      }
    } catch {
      try {
        window.indexedDB.deleteDatabase(IDB_NAME);
      } catch {
        // ignore
      }
    }
  }
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_FALLBACK_KEY);
  } catch {
    // ignore
  }
}

export function ensureFireFileName(fileName?: string | null): string {
  const trimmed = fileName?.trim() ?? '';
  if (!trimmed) return DEFAULT_FIRE_FILENAME;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith(FIRE_FILE_EXTENSION)) return trimmed;
  if (lower.endsWith('.json')) return `${trimmed.slice(0, -5)}${FIRE_FILE_EXTENSION}`;
  return `${trimmed}${FIRE_FILE_EXTENSION}`;
}

export async function parseFireDocFromFile(
  file: File,
  onProgress?: TaskProgressCallback
): Promise<FireDocument> {
  const text = await readFileTextWithProgress(file, onProgress, 5, 45);
  onProgress?.({ phase: 'Parsing JSON…', percent: 55 });
  await yieldToMain();

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`"${file.name}" is not a valid JSON ${FIRE_FILE_DESCRIPTION}.`);
  }

  onProgress?.({ phase: 'Validating ClearFIRE plan…', percent: 70 });
  await yieldToMain();

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`"${file.name}" does not contain a valid ${FIRE_FILE_DESCRIPTION}.`);
  }
  const obj = raw as Record<string, unknown>;
  const hasFireFields =
    Boolean(obj.assumptions) ||
    Boolean(obj.portfolio) ||
    Array.isArray(obj.accounts) ||
    Array.isArray(obj.snapshots);
  if (!hasFireFields) {
    throw new Error(`"${file.name}" does not appear to be a ${FIRE_FILE_DESCRIPTION}.`);
  }

  onProgress?.({ phase: 'Normalizing plan data…', percent: 84 });
  await yieldToMain();
  return normalizeFireDocument(raw);
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<LocalFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<LocalFileHandle>;
}

function getFirePickerTypes(extension: typeof FIRE_FILE_EXTENSION | '.json') {
  return [
    {
      description: `${FIRE_FILE_DESCRIPTION} (${FIRE_FILE_EXTENSION})`,
      accept: { 'application/json': [extension] },
    },
  ];
}

export async function openFireDocWithNativePicker(
  onProgress?: TaskProgressCallback
): Promise<LoadedFireLocalFileResult | null> {
  const pickerWin = window as PickerWindow;
  if (!pickerWin.showOpenFilePicker) {
    throw new Error('Native file picker is not supported in this browser.');
  }
  let handles: LocalFileHandle[];
  try {
    handles = await pickerWin.showOpenFilePicker({
      multiple: false,
      excludeAcceptAllOption: false,
      types: getFirePickerTypes(FIRE_FILE_EXTENSION),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    if (err instanceof TypeError) {
      try {
        handles = await pickerWin.showOpenFilePicker({
          multiple: false,
          excludeAcceptAllOption: false,
          types: getFirePickerTypes('.json'),
        });
      } catch (fallbackErr) {
        if (fallbackErr instanceof DOMException && fallbackErr.name === 'AbortError') {
          return null;
        }
        throw fallbackErr;
      }
    } else {
      throw err;
    }
  }
  const handle = handles[0];
  if (!handle) return null;
  onProgress?.({ phase: `Opening ${handle.name}…`, percent: 3 });
  const file = await handle.getFile();
  const doc = await parseFireDocFromFile(file, onProgress);
  return {
    doc,
    fileName: handle.name || file.name,
    fileHandle: handle,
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
  } = {}
): Promise<SavedFireLocalFileResult | null> {
  const suggestedName = ensureFireFileName(options.suggestedName);
  const { onProgress } = options;

  const serialize = () =>
    JSON.stringify({ ...doc, updatedAt: new Date().toISOString() }, null, 2);

  if (options.forceDownload) {
    onProgress?.({ phase: 'Serializing plan…', percent: 25 });
    await yieldToMain();
    const content = serialize();
    onProgress?.({ phase: 'Preparing download…', percent: 85 });
    await yieldToMain();
    downloadBlobFile(content, suggestedName, 'application/json;charset=utf-8');
    return {
      fileName: suggestedName,
      fileHandle: null,
      method: 'download',
      savedAt: new Date().toISOString(),
    };
  }

  if (options.fileHandle && !options.forceSaveAs) {
    try {
      onProgress?.({ phase: 'Serializing plan…', percent: 25 });
      await yieldToMain();
      const content = serialize();
      onProgress?.({ phase: `Writing ${options.fileHandle.name}…`, percent: 65 });
      const writable = await options.fileHandle.createWritable();
      await writable.write(content);
      onProgress?.({ phase: 'Finalizing backup…', percent: 95 });
      await writable.close();
      return {
        fileName: options.fileHandle.name,
        fileHandle: options.fileHandle,
        method: 'handle',
        savedAt: new Date().toISOString(),
      };
    } catch {
      // fall through
    }
  }

  if (canUseNativeSavePicker()) {
    const pickerWin = window as PickerWindow;
    try {
      const handle = await pickerWin.showSaveFilePicker!({
        suggestedName,
        excludeAcceptAllOption: false,
        types: [
          {
            description: `${FIRE_FILE_DESCRIPTION} (${FIRE_FILE_EXTENSION})`,
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      onProgress?.({ phase: 'Serializing plan…', percent: 25 });
      await yieldToMain();
      const content = serialize();
      onProgress?.({ phase: `Writing ${handle.name || suggestedName}…`, percent: 65 });
      const writable = await handle.createWritable();
      await writable.write(content);
      onProgress?.({ phase: 'Finalizing backup…', percent: 95 });
      await writable.close();
      return {
        fileName: handle.name || suggestedName,
        fileHandle: handle,
        method: 'handle',
        savedAt: new Date().toISOString(),
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
      if (options.forcePicker) {
        throw new Error(
          err instanceof Error ? `Device save dialog error: ${err.message}` : 'Could not open device save dialog.'
        );
      }
    }
  }

  onProgress?.({ phase: 'Serializing plan…', percent: 25 });
  await yieldToMain();
  const content = serialize();
  onProgress?.({ phase: 'Preparing download…', percent: 85 });
  await yieldToMain();
  downloadBlobFile(content, suggestedName, 'application/json;charset=utf-8');
  return {
    fileName: suggestedName,
    fileHandle: null,
    method: 'download',
    savedAt: new Date().toISOString(),
  };
}

export { canUseNativeOpenPicker };
