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
} from "../types/fire";
import { generateId } from "../utils/defaults";
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from "../utils/fireDefaults";
import {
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
  normalizeInstitution,
  resolveAddModeDefaults,
  resolveValuationTargetDate,
  sumPositiveRecordValues,
} from "../utils/portfolioAssetModalHelpers";
import {
  AccountPickerSection,
  AssetAllocationsSection,
  GeographyAllocationsSection,
  ValuationsHistorySection,
} from "./FirePortfolioAssetModalSections";
import { MODAL_BACKDROP } from "./modalStyles";
import { NumericInput } from "./NumericInput";

export type PortfolioAssetModalRequest =
  | {
      mode: "add";
      preset?: { institution?: string; accountId?: string };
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
    setDraftAssetValuationDate(defaultDate);

    if (request.mode === "add") {
      const defaults = resolveAddModeDefaults(
        request.preset,
        defaultDate,
        sortedAccounts,
        accountById,
        institutionActiveRanges,
      );
      setShowInactiveAccountsInModal(defaults.showInactive);
      setDraftAccountFiFilter(defaults.presetFi);
      setDraftAccountId(defaults.defaultAcct?.id ?? "");
      setDraftName("");
      setDraftValue("");
      setDraftAssetValuations([]);
      setDraftAllocations({});
      setDraftGeoAllocations({});
      setShowGeoSectionInModal(false);
      return;
    }

    const asset = request.asset;
    const matchedAcct = findMatchedAccountForAsset(
      asset,
      sortedAccounts,
      accountById,
    );
    setShowInactiveAccountsInModal(false);
    setDraftAccountFiFilter(
      matchedAcct ? normalizeInstitution(matchedAcct.institution) : "__ALL__",
    );
    setDraftAccountId(matchedAcct?.id ?? "");
    setDraftName(asset.name);
    setDraftValue(String(Math.round(asset.value)));
    setDraftAssetValuations(
      buildDraftValuationRows(portfolio.valuations ?? [], asset, defaultDate),
    );
    setDraftAllocations(
      buildAllocationDraftMap(
        asset.allocations,
        (a: { assetClassId: string }) => a.assetClassId,
      ),
    );
    setDraftGeoAllocations(
      buildAllocationDraftMap(
        asset.geographyAllocations,
        (g: { geographyId: string }) => g.geographyId,
      ),
    );
    setShowGeoSectionInModal((asset.geographyAllocations?.length ?? 0) > 0);
  }, [
    request,
    accountById,
    institutionActiveRanges,
    portfolio.asOfDate,
    portfolio.valuations,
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
  useEscapeKey(Boolean(request), () => {
    if (isAccountPickerOpen) {
      setIsAccountPickerOpen(false);
      return;
    }
    onClose();
  });

  const assetModalRefDate =
    draftAssetValuationDate || portfolio.asOfDate || getTodayIsoDate();

  const hiddenInactiveAccountsCount = useMemo(
    () =>
      sortedAccounts.filter(
        (a) =>
          a.id !== draftAccountId &&
          !isAccountActiveOnDate(a, assetModalRefDate, institutionActiveRanges),
      ).length,
    [
      assetModalRefDate,
      draftAccountId,
      institutionActiveRanges,
      sortedAccounts,
    ],
  );

  const availableAccountsForModal = useMemo(() => {
    if (showInactiveAccountsInModal) return sortedAccounts;
    return sortedAccounts.filter(
      (a) =>
        a.id === draftAccountId ||
        isAccountActiveOnDate(a, assetModalRefDate, institutionActiveRanges),
    );
  }, [
    assetModalRefDate,
    draftAccountId,
    institutionActiveRanges,
    showInactiveAccountsInModal,
    sortedAccounts,
  ]);

  const accountInstitutions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const acct of availableAccountsForModal) {
      const name = normalizeInstitution(acct.institution);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) =>
        a[0].localeCompare(b[0], undefined, { sensitivity: "base" }),
      )
      .map(([name, count]) => ({ name, count }));
  }, [availableAccountsForModal]);

  const filteredAccountsForModal = useMemo(() => {
    if (draftAccountFiFilter === "__ALL__") return availableAccountsForModal;
    const target = draftAccountFiFilter.trim().toLowerCase();
    return availableAccountsForModal.filter(
      (a) => normalizeInstitution(a.institution).toLowerCase() === target,
    );
  }, [availableAccountsForModal, draftAccountFiFilter]);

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

  if (!request || !assetModalMode) return null;

  const isInvalidDates =
    assetModalMode === "edit"
      ? hasInvalidNewValuationDates(draftAssetValuations)
      : !draftAssetValuationDate;

  const canSubmit =
    Boolean(draftName.trim()) &&
    Boolean(selectedDraftAccount) &&
    !isInvalidDates &&
    !draftAllocationOverLimit &&
    !draftGeoAllocationOverLimit;

  const handleAddDraftAssetValuationRow = () => {
    setDraftAssetValuations((prev) => [
      {
        key: generateId("valrow"),
        valuationId: null,
        date: getTodayIsoDate(),
        amount: "",
        initialAmount: "",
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
    const allocations = buildAssetClassAllocations(draftAllocations);
    const geographyAllocations = buildGeographyAllocations(draftGeoAllocations);

    if (assetModalMode === "add") {
      const parsedValue = Number(draftValue);
      const safeValue = Number.isFinite(parsedValue)
        ? Math.max(0, Math.round(parsedValue))
        : 0;
      const targetDate = resolveValuationTargetDate(
        draftAssetValuationDate,
        portfolio.asOfDate,
      );
      const created = buildNewAssetFromDraft(
        selectedDraftAccount,
        trimmedName,
        safeValue,
        allocations,
        geographyAllocations,
      );
      onUpdatePortfolio(
        (prev) =>
          upsertValuationForDate(
            { ...prev, assets: [...prev.assets, created] },
            targetDate,
            created.id,
            safeValue,
            accounts,
            institutionActiveRanges,
          ),
        `Add portfolio asset "${trimmedName}"`,
      );
    } else if (editingAssetId) {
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
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-asset-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl shadow-xl overflow-hidden">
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
                placeholder="e.g., TFSA Equity Index ETFs"
                className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            {assetModalMode === "add" ? (
              <div className="grid grid-cols-2 gap-2">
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
                    onEmpty={() => setDraftValue("")}
                    onChange={(n) => setDraftValue(String(Math.round(n)))}
                    placeholder="0"
                    className="w-full"
                    inputClassName="min-h-[34px] sm:min-h-[38px] rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-right"
                  />
                </div>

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
                    onChange={(e) => setDraftAssetValuationDate(e.target.value)}
                    className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              </div>
            ) : (
              <ValuationsHistorySection
                rows={draftAssetValuations}
                highlightedValuationId={highlightedValuationId}
                highlightedRowRef={highlightedValRowRef}
                selectedDraftAccount={selectedDraftAccount}
                institutionActiveRanges={institutionActiveRanges}
                onAddRow={handleAddDraftAssetValuationRow}
                onChangeDate={(key, date) => patchValuationRow(key, { date })}
                onChangeAmount={(key, amount) =>
                  patchValuationRow(key, { amount })
                }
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
          </div>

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
        </form>
      </div>
    </div>
  );
}
