import { Trash2, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type {
  FireAccount,
  FireActiveDateRange,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FireSecurity,
} from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "../utils/fireDefaults";
import {
  computeSecurityHoldingValue,
  isAccountActiveOnDate,
  upsertValuationForDate,
} from "../utils/firePortfolio";
import {
  applyAssetEditToPortfolio,
  buildAllocationDraftMap,
  buildAssetClassAllocations,
  buildDraftValuationRows,
  buildGeographyAllocations,
  buildNewAssetFromDraft,
  type DraftAssetValuationEntry,
  findActiveAllocationPresetId,
  findMatchedAccountForAsset,
  hasInvalidNewValuationDates,
  mergePortfolioSecurities,
  normalizeInstitution,
  parseNonNegUnits,
  resolveAddModeDefaults,
  resolveValuationTargetDate,
  stampSecuritySnapshotMetadata,
  sumPositiveRecordValues,
} from "../utils/portfolioAssetModalHelpers";
import {
  AccountPickerSection,
  AssetAllocationsSection,
  GeographyAllocationsSection,
  InheritedAllocationsBanner,
  SecurityPickerSection,
  ValuationsHistorySection,
} from "./FirePortfolioAssetModalSections";
import { ModalDialog } from "./ModalDialog";
import { NumericInput } from "./NumericInput";

export type PortfolioAssetModalRequest =
  | {
      mode: "add";
      preset?: {
        institution?: string;
        accountId?: string;
        securityId?: string;
      };
    }
  | {
      mode: "edit";
      asset: FirePortfolioAsset;
      highlightValuationId?: string | null;
    }
  | null;

interface FirePortfolioAssetModalProps {
  request: PortfolioAssetModalRequest;
  currency: string;
  portfolio: FirePortfolio;
  accounts: FireAccount[];
  sortedAccounts: FireAccount[];
  accountById: Map<string, FireAccount>;
  people: FirePerson[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  fmt: (val: number) => string;
  onClose: () => void;
  onGoToAssetsTab: () => void;
  onUpdatePortfolio: (
    updater: (prev: FirePortfolio) => FirePortfolio,
    label?: string,
  ) => void;
  onDeleteAsset: (assetId: string) => void;
}

interface AssetModalFormSeed {
  showInactive: boolean;
  fiFilter: string;
  accountId: string;
  name: string;
  valuationMode: "manual" | "security";
  securityId: string;
  units: string;
  overrideSecAlloc: boolean;
  value: string;
  valuationRows: DraftAssetValuationEntry[];
  allocations: Record<string, string>;
  geoAllocations: Record<string, string>;
  showGeoSection: boolean;
}

function buildAddModeModalSeed(params: {
  preset:
    | {
        institution?: string;
        accountId?: string;
        securityId?: string;
      }
    | undefined;
  defaultDate: string;
  securities: FireSecurity[];
  sortedAccounts: FireAccount[];
  accountById: Map<string, FireAccount>;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}): AssetModalFormSeed {
  const {
    preset,
    defaultDate,
    securities,
    sortedAccounts,
    accountById,
    institutionActiveRanges,
  } = params;
  const defaults = resolveAddModeDefaults(
    preset,
    defaultDate,
    sortedAccounts,
    accountById,
    institutionActiveRanges,
  );
  const presetSecId = preset?.securityId ?? "";
  const presetSec = presetSecId
    ? (securities.find((s) => s.id === presetSecId) ?? null)
    : null;
  return {
    showInactive: defaults.showInactive,
    fiFilter: defaults.presetFi,
    accountId: defaults.defaultAcct?.id ?? "",
    name: presetSec ? presetSec.symbol : "",
    valuationMode: presetSec ? "security" : "manual",
    securityId: presetSec ? presetSec.id : "",
    units: "",
    overrideSecAlloc: false,
    value: "",
    valuationRows: [],
    allocations: {},
    geoAllocations: {},
    showGeoSection: false,
  };
}

function buildEditModeModalSeed(params: {
  asset: FirePortfolioAsset;
  defaultDate: string;
  portfolio: FirePortfolio;
  sortedAccounts: FireAccount[];
  accountById: Map<string, FireAccount>;
}): AssetModalFormSeed {
  const { asset, defaultDate, portfolio, sortedAccounts, accountById } = params;
  const matchedAcct = findMatchedAccountForAsset(
    asset,
    sortedAccounts,
    accountById,
  );
  const linkedSec = asset.securityId
    ? ((portfolio.securities ?? []).find((s) => s.id === asset.securityId) ??
      null)
    : null;

  return {
    showInactive: false,
    fiFilter: matchedAcct
      ? normalizeInstitution(matchedAcct.institution)
      : "__ALL__",
    accountId: matchedAcct?.id ?? "",
    name: asset.name,
    valuationMode: linkedSec ? "security" : "manual",
    securityId: linkedSec?.id ?? "",
    units: linkedSec && asset.units !== undefined ? String(asset.units) : "",
    overrideSecAlloc: Boolean(asset.overrideSecurityAllocations),
    value: String(Math.round(asset.value)),
    valuationRows: buildDraftValuationRows(
      portfolio.valuations ?? [],
      asset,
      defaultDate,
      linkedSec,
    ),
    allocations: buildAllocationDraftMap(
      asset.allocations,
      (a: { assetClassId: string }) => a.assetClassId,
    ),
    geoAllocations: buildAllocationDraftMap(
      asset.geographyAllocations,
      (g: { geographyId: string }) => g.geographyId,
    ),
    showGeoSection: (asset.geographyAllocations?.length ?? 0) > 0,
  };
}

function buildInitialAssetModalSeed(params: {
  request: Exclude<PortfolioAssetModalRequest, null>;
  defaultDate: string;
  portfolio: FirePortfolio;
  sortedAccounts: FireAccount[];
  accountById: Map<string, FireAccount>;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}): AssetModalFormSeed {
  const {
    request,
    defaultDate,
    portfolio,
    sortedAccounts,
    accountById,
    institutionActiveRanges,
  } = params;
  if (request.mode === "add") {
    return buildAddModeModalSeed({
      preset: request.preset,
      defaultDate,
      securities: portfolio.securities ?? [],
      sortedAccounts,
      accountById,
      institutionActiveRanges,
    });
  }
  return buildEditModeModalSeed({
    asset: request.asset,
    defaultDate,
    portfolio,
    sortedAccounts,
    accountById,
  });
}

function buildFilteredAccountState(params: {
  sortedAccounts: FireAccount[];
  draftAccountId: string;
  draftAccountFiFilter: string;
  showInactiveAccountsInModal: boolean;
  refDate: string;
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}) {
  const {
    sortedAccounts,
    draftAccountId,
    draftAccountFiFilter,
    showInactiveAccountsInModal,
    refDate,
    institutionActiveRanges,
  } = params;

  const hiddenInactiveCount = sortedAccounts.filter(
    (a) =>
      a.id !== draftAccountId &&
      !isAccountActiveOnDate(a, refDate, institutionActiveRanges),
  ).length;

  const availableAccounts = showInactiveAccountsInModal
    ? sortedAccounts
    : sortedAccounts.filter(
        (a) =>
          a.id === draftAccountId ||
          isAccountActiveOnDate(a, refDate, institutionActiveRanges),
      );

  const counts = new Map<string, number>();
  for (const acct of availableAccounts) {
    const name = normalizeInstitution(acct.institution);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const accountInstitutions = Array.from(counts.entries())
    .sort((a, b) =>
      a[0].localeCompare(b[0], undefined, { sensitivity: "base" }),
    )
    .map(([name, count]) => ({ name, count }));

  const filteredAccounts =
    draftAccountFiFilter === "__ALL__"
      ? availableAccounts
      : availableAccounts.filter(
          (a) =>
            normalizeInstitution(a.institution).toLowerCase() ===
            draftAccountFiFilter.trim().toLowerCase(),
        );

  return {
    hiddenInactiveCount,
    availableAccounts,
    accountInstitutions,
    filteredAccounts,
  };
}

function saveNewAssetToPortfolio(params: {
  prev: FirePortfolio;
  account: FireAccount;
  trimmedName: string;
  isLinkedMode: boolean;
  selectedSecurity: FireSecurity | null;
  draftUnits: string;
  draftValue: string;
  draftAssetValuationDate: string;
  overrideSecAlloc: boolean;
  allocations: ReturnType<typeof buildAssetClassAllocations>;
  geographyAllocations: ReturnType<typeof buildGeographyAllocations>;
  inlineCreatedSecurities: FireSecurity[];
  accounts: FireAccount[];
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
}): FirePortfolio {
  const {
    prev,
    account,
    trimmedName,
    isLinkedMode,
    selectedSecurity,
    draftUnits,
    draftValue,
    draftAssetValuationDate,
    overrideSecAlloc,
    allocations,
    geographyAllocations,
    inlineCreatedSecurities,
    accounts,
    institutionActiveRanges,
  } = params;
  const safeUnits = isLinkedMode ? parseNonNegUnits(draftUnits) : undefined;
  const parsedManual = Number(draftValue);
  const safeValue =
    isLinkedMode && selectedSecurity
      ? computeSecurityHoldingValue(safeUnits ?? 0, selectedSecurity.unitPrice)
      : Number.isFinite(parsedManual)
        ? Math.max(0, Math.round(parsedManual))
        : 0;
  const targetDate = resolveValuationTargetDate(
    draftAssetValuationDate,
    prev.asOfDate,
  );
  const created = buildNewAssetFromDraft({
    account,
    name: trimmedName,
    safeValue,
    allocations,
    geographyAllocations,
    securityId: isLinkedMode ? selectedSecurity?.id : null,
    units: safeUnits,
    overrideSecurityAllocations: isLinkedMode && overrideSecAlloc,
  });
  const nextSecs = mergePortfolioSecurities(
    prev.securities,
    inlineCreatedSecurities,
  );
  let next = upsertValuationForDate(
    {
      ...prev,
      ...(nextSecs.length > 0 ? { securities: nextSecs } : {}),
      assets: [...prev.assets, created],
    },
    targetDate,
    created.id,
    safeValue,
    accounts,
    institutionActiveRanges,
  );
  if (isLinkedMode && selectedSecurity && safeUnits !== undefined) {
    next = stampSecuritySnapshotMetadata(
      next,
      targetDate,
      created.id,
      safeUnits,
      selectedSecurity.id,
      selectedSecurity.unitPrice,
    );
  }
  return next;
}

function computeAssetModalSubmitState(params: {
  assetModalMode: "add" | "edit" | null;
  valuationMode: "manual" | "security";
  overrideSecAlloc: boolean;
  draftName: string;
  selectedDraftAccount: FireAccount | null;
  selectedSecurity: FireSecurity | null;
  draftAssetValuationDate: string;
  draftAssetValuations: DraftAssetValuationEntry[];
  draftAllocationOverLimit: boolean;
  draftGeoAllocationOverLimit: boolean;
}) {
  const {
    assetModalMode,
    valuationMode,
    overrideSecAlloc,
    draftName,
    selectedDraftAccount,
    selectedSecurity,
    draftAssetValuationDate,
    draftAssetValuations,
    draftAllocationOverLimit,
    draftGeoAllocationOverLimit,
  } = params;
  const isLinkedMode = valuationMode === "security";
  const showAllocationEditors = !isLinkedMode || overrideSecAlloc;
  const isInvalidDates =
    assetModalMode === "edit"
      ? hasInvalidNewValuationDates(draftAssetValuations, isLinkedMode)
      : !draftAssetValuationDate;

  const canSubmit =
    Boolean(draftName.trim()) &&
    Boolean(selectedDraftAccount) &&
    (!isLinkedMode || Boolean(selectedSecurity)) &&
    !isInvalidDates &&
    (!showAllocationEditors ||
      (!draftAllocationOverLimit && !draftGeoAllocationOverLimit));

  return { isLinkedMode, showAllocationEditors, canSubmit };
}

function AssetModalHeader({
  assetModalMode,
  editingAsset,
  fmt,
  onClose,
}: {
  assetModalMode: "add" | "edit";
  editingAsset: FirePortfolioAsset | null;
  fmt: (val: number) => string;
  onClose: () => void;
}) {
  return (
    <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
      <div className="min-w-0">
        <h2
          id="portfolio-asset-modal-title"
          className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
        >
          {assetModalMode === "add"
            ? "Add Financial Asset"
            : "Edit Financial Asset"}
        </h2>
        {editingAsset && (
          <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {editingAsset.institution} ·{" "}
            {getPortfolioAssetTypeLabel(editingAsset.type)} ·{" "}
            {fmt(editingAsset.value)}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close modal"
        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function ValuationSourceToggle({
  valuationMode,
  onSwitch,
}: {
  valuationMode: "manual" | "security";
  onSwitch: (mode: "manual" | "security") => void;
}) {
  return (
    <div>
      <span className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
        Valuation Source
      </span>
      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] p-0.5">
        <button
          type="button"
          aria-pressed={valuationMode === "manual"}
          onClick={() => onSwitch("manual")}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            valuationMode === "manual"
              ? "bg-blue-600 text-white"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          Manual Value
        </button>
        <button
          type="button"
          aria-pressed={valuationMode === "security"}
          onClick={() => onSwitch("security")}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            valuationMode === "security"
              ? "bg-blue-600 text-white"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          Linked Stock / ETF
        </button>
      </div>
    </div>
  );
}

function AddModeValueDateFields({
  isLinkedMode,
  currency,
  assetValueInputId,
  valuationDateInputId,
  draftValue,
  draftAssetValuationDate,
  onChangeValue,
  onChangeDate,
}: {
  isLinkedMode: boolean;
  currency: string;
  assetValueInputId: string;
  valuationDateInputId: string;
  draftValue: string;
  draftAssetValuationDate: string;
  onChangeValue: (val: string) => void;
  onChangeDate: (val: string) => void;
}) {
  return (
    <div
      className={`grid gap-2 ${isLinkedMode ? "grid-cols-1" : "grid-cols-2"}`}
    >
      {!isLinkedMode && (
        <div>
          <label
            htmlFor={assetValueInputId}
            className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
          >
            Latest Value ({currency})
          </label>
          <NumericInput
            id={assetValueInputId}
            value={draftValue.trim() === "" ? null : Number(draftValue)}
            min={0}
            step={1}
            required
            allowEmpty
            onEmpty={() => onChangeValue("")}
            onChange={(n) => onChangeValue(String(Math.round(n)))}
            placeholder="0"
            className="w-full"
            inputClassName="min-h-[34px] sm:min-h-[38px] rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-right"
          />
        </div>
      )}

      <div>
        <label
          htmlFor={valuationDateInputId}
          className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
        >
          Valuation Date
        </label>
        <input
          id={valuationDateInputId}
          type="date"
          required
          aria-label="Latest valuation date"
          value={draftAssetValuationDate}
          onChange={(e) => onChangeDate(e.target.value)}
          className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />
      </div>
    </div>
  );
}

function AssetModalFooter({
  assetModalMode,
  editingAsset,
  canSubmit,
  onClose,
  onDeleteAsset,
}: {
  assetModalMode: "add" | "edit";
  editingAsset: FirePortfolioAsset | null;
  canSubmit: boolean;
  onClose: () => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  return (
    <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
      <div>
        {editingAsset && (
          <button
            type="button"
            onClick={() => {
              const targetId = editingAsset.id;
              onClose();
              onDeleteAsset(targetId);
            }}
            className="min-h-[32px] sm:min-h-[34px] px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 ml-auto">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[32px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-[32px] sm:min-h-[34px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          {assetModalMode === "add" ? "Add Asset" : "Save Asset"}
        </button>
      </div>
    </div>
  );
}

export function FirePortfolioAssetModal({
  request,
  currency,
  portfolio,
  accounts,
  sortedAccounts,
  accountById,
  people,
  institutionActiveRanges,
  fmt,
  onClose,
  onGoToAssetsTab,
  onUpdatePortfolio,
  onDeleteAsset,
}: FirePortfolioAssetModalProps) {
  const accountPickerBtnId = useId();
  const assetNameInputId = useId();
  const assetValueInputId = useId();
  const valuationDateInputId = useId();
  const [draftAccountFiFilter, setDraftAccountFiFilter] = useState("__ALL__");
  const [draftAccountId, setDraftAccountId] = useState("");
  const [isAccountPickerOpen, setIsAccountPickerOpen] = useState(false);
  const accountPickerRef = useRef<HTMLDivElement>(null);
  const [draftName, setDraftName] = useState("");
  const [valuationMode, setValuationMode] = useState<"manual" | "security">(
    "manual",
  );
  const [draftSecurityId, setDraftSecurityId] = useState("");
  const [draftUnits, setDraftUnits] = useState("");
  const [overrideSecAlloc, setOverrideSecAlloc] = useState(false);
  const [inlineCreatedSecurities, setInlineCreatedSecurities] = useState<
    FireSecurity[]
  >([]);
  const [draftValue, setDraftValue] = useState("");
  const [draftAssetValuationDate, setDraftAssetValuationDate] = useState("");
  const [draftAssetValuations, setDraftAssetValuations] = useState<
    DraftAssetValuationEntry[]
  >([]);
  const highlightedValRowRef = useRef<HTMLDivElement>(null);
  const [showInactiveAccountsInModal, setShowInactiveAccountsInModal] =
    useState(false);
  const [draftAllocations, setDraftAllocations] = useState<
    Record<string, string>
  >({});
  const [draftGeoAllocations, setDraftGeoAllocations] = useState<
    Record<string, string>
  >({});
  const [showGeoSectionInModal, setShowGeoSectionInModal] = useState(false);

  const assetModalMode = request?.mode ?? null;
  const editingAsset = request?.mode === "edit" ? request.asset : null;
  const editingAssetId = editingAsset?.id ?? null;
  const highlightedValuationId =
    request?.mode === "edit" ? (request.highlightValuationId ?? null) : null;

  useEffect(() => {
    if (!request) {
      setIsAccountPickerOpen(false);
      return;
    }

    const defaultDate = portfolio.asOfDate || getTodayIsoDate();
    setIsAccountPickerOpen(false);
    setInlineCreatedSecurities([]);
    setDraftAssetValuationDate(defaultDate);

    const seed = buildInitialAssetModalSeed({
      request,
      defaultDate,
      portfolio,
      sortedAccounts,
      accountById,
      institutionActiveRanges,
    });
    setShowInactiveAccountsInModal(seed.showInactive);
    setDraftAccountFiFilter(seed.fiFilter);
    setDraftAccountId(seed.accountId);
    setDraftName(seed.name);
    setValuationMode(seed.valuationMode);
    setDraftSecurityId(seed.securityId);
    setDraftUnits(seed.units);
    setOverrideSecAlloc(seed.overrideSecAlloc);
    setDraftValue(seed.value);
    setDraftAssetValuations(seed.valuationRows);
    setDraftAllocations(seed.allocations);
    setDraftGeoAllocations(seed.geoAllocations);
    setShowGeoSectionInModal(seed.showGeoSection);
  }, [
    request,
    accountById,
    institutionActiveRanges,
    portfolio,
    sortedAccounts,
  ]);

  useEffect(() => {
    if (assetModalMode === "edit" && highlightedValuationId) {
      const id = requestAnimationFrame(() => {
        highlightedValRowRef.current?.scrollIntoView({ block: "nearest" });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [assetModalMode, highlightedValuationId]);

  useClickOutside(accountPickerRef, isAccountPickerOpen, () =>
    setIsAccountPickerOpen(false),
  );
  useEscapeKey(Boolean(request) && isAccountPickerOpen, () => {
    setIsAccountPickerOpen(false);
  });

  const securitiesForModal = useMemo(
    () =>
      mergePortfolioSecurities(portfolio.securities, inlineCreatedSecurities),
    [inlineCreatedSecurities, portfolio.securities],
  );
  const selectedSecurity = useMemo(
    () =>
      valuationMode === "security" && draftSecurityId
        ? (securitiesForModal.find((s) => s.id === draftSecurityId) ?? null)
        : null,
    [draftSecurityId, securitiesForModal, valuationMode],
  );

  const assetModalRefDate =
    draftAssetValuationDate || portfolio.asOfDate || getTodayIsoDate();

  const {
    hiddenInactiveCount: hiddenInactiveAccountsCount,
    availableAccounts: availableAccountsForModal,
    accountInstitutions,
    filteredAccounts: filteredAccountsForModal,
  } = useMemo(
    () =>
      buildFilteredAccountState({
        sortedAccounts,
        draftAccountId,
        draftAccountFiFilter,
        showInactiveAccountsInModal,
        refDate: assetModalRefDate,
        institutionActiveRanges,
      }),
    [
      assetModalRefDate,
      draftAccountFiFilter,
      draftAccountId,
      institutionActiveRanges,
      showInactiveAccountsInModal,
      sortedAccounts,
    ],
  );

  const selectedDraftAccount = useMemo(
    () => (draftAccountId ? (accountById.get(draftAccountId) ?? null) : null),
    [accountById, draftAccountId],
  );

  const draftAllocationTotal = useMemo(
    () => sumPositiveRecordValues(draftAllocations, STANDARD_ASSET_CLASSES),
    [draftAllocations],
  );
  const draftAllocationOverLimit = draftAllocationTotal > 100.001;

  const activeAllocationPresetId = useMemo(
    () => findActiveAllocationPresetId(draftAllocations),
    [draftAllocations],
  );

  const draftGeoAllocationTotal = useMemo(
    () => sumPositiveRecordValues(draftGeoAllocations, STANDARD_GEOGRAPHIES),
    [draftGeoAllocations],
  );
  const draftGeoAllocationOverLimit = draftGeoAllocationTotal > 100.001;

  const { isLinkedMode, showAllocationEditors, canSubmit } =
    computeAssetModalSubmitState({
      assetModalMode,
      valuationMode,
      overrideSecAlloc,
      draftName,
      selectedDraftAccount,
      selectedSecurity,
      draftAssetValuationDate,
      draftAssetValuations,
      draftAllocationOverLimit,
      draftGeoAllocationOverLimit,
    });

  if (!request || !assetModalMode) return null;

  const handleSelectSecurity = (secId: string, createdSec?: FireSecurity) => {
    const sec =
      createdSec ?? securitiesForModal.find((s) => s.id === secId) ?? null;
    setDraftSecurityId(secId);
    if (!sec) return;
    if (!draftName.trim() && assetModalMode === "add") {
      setDraftName(sec.symbol);
    }
    if (draftUnits.trim() === "" && editingAsset && sec.unitPrice > 0) {
      const suggestedUnits =
        Math.round((editingAsset.value / sec.unitPrice) * 10000) / 10000;
      const suggestedStr = String(suggestedUnits);
      setDraftUnits(suggestedStr);
      if (draftAssetValuations.length > 0 && !draftAssetValuations[0].units) {
        setDraftAssetValuations((prev) =>
          prev.map((row, idx) =>
            idx === 0
              ? { ...row, units: suggestedStr, unitPriceOnDate: sec.unitPrice }
              : row,
          ),
        );
      }
    }
  };

  const handleSwitchValuationMode = (nextMode: "manual" | "security") => {
    setValuationMode(nextMode);
    if (nextMode === "security" && !draftSecurityId && securitiesForModal[0]) {
      handleSelectSecurity(securitiesForModal[0].id);
    }
  };

  const handleAddDraftAssetValuationRow = () => {
    setDraftAssetValuations((prev) => [
      {
        key: generateId("valrow"),
        valuationId: null,
        date: getTodayIsoDate(),
        amount: "",
        initialAmount: "",
        units: "",
        initialUnits: "",
        unitPriceOnDate: selectedSecurity?.unitPrice ?? null,
        isRecorded: false,
        staleSourceDate: null,
        isNew: true,
      },
      ...prev,
    ]);
  };

  const handleAssetFiFilterChange = (nextFi: string) => {
    setDraftAccountFiFilter(nextFi);
    if (nextFi === "__ALL__") return;
    const target = nextFi.trim().toLowerCase();
    const matches = sortedAccounts.filter(
      (a) => normalizeInstitution(a.institution).toLowerCase() === target,
    );
    if (!matches.some((a) => a.id === draftAccountId)) {
      setDraftAccountId(matches[0]?.id ?? "");
    }
  };

  const handleSaveAssetModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedDraftAccount) return;

    const trimmedName = draftName.trim();
    const allocations = showAllocationEditors
      ? buildAssetClassAllocations(draftAllocations)
      : [];
    const geographyAllocations = showAllocationEditors
      ? buildGeographyAllocations(draftGeoAllocations)
      : [];

    if (assetModalMode === "add") {
      onUpdatePortfolio(
        (prev) =>
          saveNewAssetToPortfolio({
            prev,
            account: selectedDraftAccount,
            trimmedName,
            isLinkedMode,
            selectedSecurity,
            draftUnits,
            draftValue,
            draftAssetValuationDate,
            overrideSecAlloc,
            allocations,
            geographyAllocations,
            inlineCreatedSecurities,
            accounts,
            institutionActiveRanges,
          }),
        `Add portfolio asset "${trimmedName}"`,
      );
      onClose();
      return;
    }

    if (editingAssetId) {
      const latestUnitsRow = draftAssetValuations.find(
        (r) => !r.isDeleted && r.units.trim() !== "",
      );
      const resolvedUnits = isLinkedMode
        ? parseNonNegUnits(latestUnitsRow?.units ?? draftUnits)
        : undefined;

      onUpdatePortfolio(
        (prev) =>
          applyAssetEditToPortfolio({
            prev,
            editingAssetId,
            selectedAccount: selectedDraftAccount,
            trimmedName,
            allocations,
            geographyAllocations,
            draftAssetValuations,
            accounts,
            institutionActiveRanges,
            securityId: isLinkedMode ? (selectedSecurity?.id ?? null) : null,
            units: resolvedUnits,
            overrideSecurityAllocations: isLinkedMode && overrideSecAlloc,
            extraSecurities: inlineCreatedSecurities,
          }),
        `Update portfolio asset "${trimmedName}"`,
      );
    }

    onClose();
  };

  const patchValuationRow = (
    key: string,
    patch: Partial<DraftAssetValuationEntry>,
  ) => {
    setDraftAssetValuations((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  return (
    <ModalDialog
      open={Boolean(request && assetModalMode)}
      onClose={onClose}
      closeOnEscape={!isAccountPickerOpen}
      maxWidthClass="max-w-lg"
      panelClassName="max-h-[92vh] sm:max-h-[88vh] rounded-xl sm:rounded-2xl"
      ariaLabelledBy="portfolio-asset-modal-title"
    >
      <AssetModalHeader
        assetModalMode={assetModalMode}
        editingAsset={editingAsset}
        fmt={fmt}
        onClose={onClose}
      />

      <form
        onSubmit={handleSaveAssetModal}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto thin-scrollbar p-3 sm:p-4 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5 sm:space-y-3">
          {sortedAccounts.length === 0 ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>
                Create an account first so this asset can inherit its
                institution, owner, and type.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToAssetsTab();
                }}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Add Account
              </button>
            </div>
          ) : (
            <AccountPickerSection
              accountPickerBtnId={accountPickerBtnId}
              accountPickerRef={accountPickerRef}
              draftAccountFiFilter={draftAccountFiFilter}
              draftAccountId={draftAccountId}
              selectedDraftAccount={selectedDraftAccount}
              availableAccounts={availableAccountsForModal}
              filteredAccounts={filteredAccountsForModal}
              accountInstitutions={accountInstitutions}
              hiddenInactiveCount={hiddenInactiveAccountsCount}
              showInactive={showInactiveAccountsInModal}
              isOpen={isAccountPickerOpen}
              people={people}
              refDate={assetModalRefDate}
              institutionActiveRanges={institutionActiveRanges}
              onToggleInactive={() =>
                setShowInactiveAccountsInModal((prev) => !prev)
              }
              onFiFilterChange={handleAssetFiFilterChange}
              onToggleOpen={() => setIsAccountPickerOpen((prev) => !prev)}
              onSelectAccount={(id) => {
                setDraftAccountId(id);
                setIsAccountPickerOpen(false);
              }}
            />
          )}

          <ValuationSourceToggle
            valuationMode={valuationMode}
            onSwitch={handleSwitchValuationMode}
          />

          {isLinkedMode && (
            <SecurityPickerSection
              securities={securitiesForModal}
              selectedSecurityId={draftSecurityId}
              unitsStr={draftUnits}
              currency={currency}
              defaultDate={assetModalRefDate}
              fmt={fmt}
              onSelectSecurity={(id) => handleSelectSecurity(id)}
              onChangeUnits={(nextUnits) => {
                setDraftUnits(nextUnits);
                if (
                  assetModalMode === "edit" &&
                  draftAssetValuations.length > 0
                ) {
                  patchValuationRow(draftAssetValuations[0].key, {
                    units: nextUnits,
                  });
                }
              }}
              onCreateInlineSecurity={(sec) => {
                setInlineCreatedSecurities((prev) => [...prev, sec]);
                handleSelectSecurity(sec.id, sec);
              }}
            />
          )}

          <div>
            <label
              htmlFor={assetNameInputId}
              className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1"
            >
              Asset Name
            </label>
            <input
              id={assetNameInputId}
              type="text"
              required
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={
                isLinkedMode
                  ? "e.g., XEQT.TO (TFSA)"
                  : "e.g., High-Interest Cash"
              }
              className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          {assetModalMode === "add" ? (
            <AddModeValueDateFields
              isLinkedMode={isLinkedMode}
              currency={currency}
              assetValueInputId={assetValueInputId}
              valuationDateInputId={valuationDateInputId}
              draftValue={draftValue}
              draftAssetValuationDate={draftAssetValuationDate}
              onChangeValue={setDraftValue}
              onChangeDate={setDraftAssetValuationDate}
            />
          ) : (
            <ValuationsHistorySection
              rows={draftAssetValuations}
              linkedSecurity={selectedSecurity}
              fmt={fmt}
              highlightedValuationId={highlightedValuationId}
              highlightedRowRef={highlightedValRowRef}
              selectedDraftAccount={selectedDraftAccount}
              institutionActiveRanges={institutionActiveRanges}
              onAddRow={handleAddDraftAssetValuationRow}
              onChangeDate={(key, date) => patchValuationRow(key, { date })}
              onChangeAmount={(key, amount) =>
                patchValuationRow(key, { amount })
              }
              onChangeUnits={(key, units) => {
                patchValuationRow(key, { units });
                if (draftAssetValuations[0]?.key === key) {
                  setDraftUnits(units);
                }
              }}
              onRemoveNew={(key) =>
                setDraftAssetValuations((prev) =>
                  prev.filter((item) => item.key !== key),
                )
              }
              onToggleDelete={(key) =>
                setDraftAssetValuations((prev) =>
                  prev.map((item) =>
                    item.key === key
                      ? { ...item, isDeleted: !item.isDeleted }
                      : item,
                  ),
                )
              }
            />
          )}

          {isLinkedMode && selectedSecurity && (
            <InheritedAllocationsBanner
              security={selectedSecurity}
              overrideAllocations={overrideSecAlloc}
              onToggleOverride={(nextOverride) => {
                setOverrideSecAlloc(nextOverride);
                if (
                  nextOverride &&
                  Object.keys(draftAllocations).length === 0
                ) {
                  setDraftAllocations(
                    buildAllocationDraftMap(
                      selectedSecurity.allocations,
                      (a: { assetClassId: string }) => a.assetClassId,
                    ),
                  );
                  setDraftGeoAllocations(
                    buildAllocationDraftMap(
                      selectedSecurity.geographyAllocations,
                      (g: { geographyId: string }) => g.geographyId,
                    ),
                  );
                  setShowGeoSectionInModal(
                    (selectedSecurity.geographyAllocations?.length ?? 0) > 0,
                  );
                }
              }}
            />
          )}

          {showAllocationEditors && (
            <>
              <AssetAllocationsSection
                draftAllocations={draftAllocations}
                total={draftAllocationTotal}
                overLimit={draftAllocationOverLimit}
                activePresetId={activeAllocationPresetId}
                onReplaceAll={setDraftAllocations}
                onSetValue={(id, value) =>
                  setDraftAllocations((prev) => ({ ...prev, [id]: value }))
                }
              />

              <GeographyAllocationsSection
                isOpen={showGeoSectionInModal}
                draftGeoAllocations={draftGeoAllocations}
                total={draftGeoAllocationTotal}
                overLimit={draftGeoAllocationOverLimit}
                onToggleOpen={() => setShowGeoSectionInModal((prev) => !prev)}
                onReplaceAll={setDraftGeoAllocations}
                onSetValue={(id, value) =>
                  setDraftGeoAllocations((prev) => ({ ...prev, [id]: value }))
                }
              />
            </>
          )}
        </div>

        <AssetModalFooter
          assetModalMode={assetModalMode}
          editingAsset={editingAsset}
          canSubmit={canSubmit}
          onClose={onClose}
          onDeleteAsset={onDeleteAsset}
        />
      </form>
    </ModalDialog>
  );
}
