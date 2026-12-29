import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  Landmark,
  PiggyBank,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useClickOutside } from '../hooks/useClickOutside';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  FireAccount,
  FireActiveDateRange,
  FireAssetClassAllocation,
  FireGeographyAllocation,
  FireGeographyId,
  FirePerson,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FireStandardAssetClassId,
} from '../types/fire';
import { generateId, maskAccountNumber } from '../utils/defaults';
import {
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
} from '../utils/fireDefaults';
import {
  formatShortActiveStatusLabel,
  getEffectiveAccountActiveStatus,
  getOwnerDisplayName,
  isAccountActiveOnDate,
  sortValuationsAsc,
  syncPortfolioWithValuations,
  upsertValuationForDate,
} from '../utils/firePortfolio';
import { evaluateBasicArithmetic } from '../utils/mathEval';
import { NumericInput } from './NumericInput';
import { PersonBadge } from './PersonBadge';
import { MODAL_BACKDROP } from './modalStyles';

const ASSET_CLASS_ALLOCATION_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  values: Partial<Record<FireStandardAssetClassId, number>>;
}> = [
  { id: '100_equities', label: '100% Equities', values: { equities: 100 } },
  { id: '80_20_growth', label: '80/20 Growth', values: { equities: 80, bonds: 20 } },
  { id: '60_40_balanced', label: '60/40 Balanced', values: { equities: 60, bonds: 40 } },
  { id: '100_cash', label: '100% Cash', values: { cash: 100 } },
];

interface DraftAssetValuationEntry {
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

function renderAssetTypeIcon(type: FirePortfolioAssetType) {
  if (type === 'cash_savings' || type === 'term_deposit') {
    return <PiggyBank className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }
  return <Landmark className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
}

export type PortfolioAssetModalRequest =
  | {
      mode: 'add';
      preset?: { institution?: string; accountId?: string };
    }
  | {
      mode: 'edit';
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
  onUpdatePortfolio: (updater: (prev: FirePortfolio) => FirePortfolio, label?: string) => void;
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
  const [draftAccountFiFilter, setDraftAccountFiFilter] = useState('__ALL__');
  const [draftAccountId, setDraftAccountId] = useState('');
  const [isAccountPickerOpen, setIsAccountPickerOpen] = useState(false);
  const accountPickerRef = useRef<HTMLDivElement>(null);
  const [draftName, setDraftName] = useState('');
  const [draftValue, setDraftValue] = useState('');
  const [draftAssetValuationDate, setDraftAssetValuationDate] = useState('');
  const [draftAssetValuations, setDraftAssetValuations] = useState<DraftAssetValuationEntry[]>([]);
  const highlightedValRowRef = useRef<HTMLDivElement>(null);
  const [showInactiveAccountsInModal, setShowInactiveAccountsInModal] = useState(false);
  const [draftAllocations, setDraftAllocations] = useState<Record<string, string>>({});
  const [draftGeoAllocations, setDraftGeoAllocations] = useState<Record<string, string>>({});
  const [showGeoSectionInModal, setShowGeoSectionInModal] = useState(false);

  const assetModalMode = request?.mode ?? null;
  const editingAsset = request?.mode === 'edit' ? request.asset : null;
  const editingAssetId = editingAsset?.id ?? null;
  const highlightedValuationId = request?.mode === 'edit' ? request.highlightValuationId ?? null : null;

  useEffect(() => {
    if (!request) {
      setIsAccountPickerOpen(false);
      return;
    }

    if (request.mode === 'add') {
      const preset = request.preset;
      const defaultDate = portfolio.asOfDate || getTodayIsoDate();
      const presetAcct = preset?.accountId ? accountById.get(preset.accountId) ?? null : null;
      const presetFi = presetAcct
        ? presetAcct.institution.trim() || 'Unspecified'
        : preset?.institution?.trim() || '__ALL__';
      const fiMatches =
        presetFi === '__ALL__'
          ? sortedAccounts
          : sortedAccounts.filter(
              (a) => (a.institution.trim() || 'Unspecified').toLowerCase() === presetFi.toLowerCase()
            );
      const activeFiMatches = fiMatches.filter((a) =>
        isAccountActiveOnDate(a, defaultDate, institutionActiveRanges)
      );
      const activeAll = sortedAccounts.filter((a) =>
        isAccountActiveOnDate(a, defaultDate, institutionActiveRanges)
      );
      const defaultAcct =
        presetAcct ??
        activeFiMatches.find((a) => a.includeInFirePortfolio && a.category !== 'debt') ??
        activeFiMatches[0] ??
        activeAll.find((a) => a.includeInFirePortfolio && a.category !== 'debt') ??
        activeAll[0] ??
        fiMatches[0] ??
        sortedAccounts[0] ??
        null;
      setShowInactiveAccountsInModal(
        Boolean(
          defaultAcct && !isAccountActiveOnDate(defaultAcct, defaultDate, institutionActiveRanges)
        )
      );
      setDraftAccountFiFilter(presetFi);
      setIsAccountPickerOpen(false);
      setDraftAccountId(defaultAcct?.id ?? '');
      setDraftName('');
      setDraftValue('');
      setDraftAssetValuationDate(defaultDate);
      setDraftAssetValuations([]);
      setDraftAllocations({});
      setDraftGeoAllocations({});
      setShowGeoSectionInModal(false);
      return;
    }

    const asset = request.asset;
    const matchedAcct =
      (asset.accountId ? accountById.get(asset.accountId) : undefined) ??
      sortedAccounts.find(
        (a) =>
          a.institution.trim().toLowerCase() === asset.institution.trim().toLowerCase() &&
          (a.ownerId ?? null) === (asset.ownerId ?? null) &&
          mapAccountToPortfolioAssetType(a) === asset.type
      );
    setShowInactiveAccountsInModal(false);
    setDraftAccountFiFilter(matchedAcct ? matchedAcct.institution.trim() || 'Unspecified' : '__ALL__');
    setIsAccountPickerOpen(false);
    setDraftAccountId(matchedAcct?.id ?? '');
    setDraftName(asset.name);
    setDraftValue(String(Math.round(asset.value)));
    setDraftAssetValuationDate(portfolio.asOfDate || getTodayIsoDate());

    const sortedVals = sortValuationsAsc(portfolio.valuations);
    const draftRows: DraftAssetValuationEntry[] = [...sortedVals].reverse().map((v, revIdx) => {
      const origIdx = sortedVals.length - 1 - revIdx;
      const prevValuation = origIdx > 0 ? sortedVals[origIdx - 1] : null;
      const hasEntry = Object.prototype.hasOwnProperty.call(v.values, asset.id);
      const amtStr = hasEntry ? String(Math.round(Math.max(0, v.values[asset.id]))) : '';
      const explicitDate = hasEntry ? v.assetDates?.[asset.id] : undefined;
      let staleSourceDate: string | null = null;
      if (explicitDate && explicitDate !== v.date) {
        staleSourceDate = explicitDate;
      } else if (hasEntry && prevValuation && Number.isFinite(v.values[asset.id]) && v.values[asset.id] > 0) {
        const val = Math.max(0, v.values[asset.id]);
        const prevVal = Number.isFinite(prevValuation.values[asset.id])
          ? Math.max(0, prevValuation.values[asset.id])
          : null;
        if (prevVal !== null && Math.abs(val - prevVal) < 0.5) {
          let earliestDate = prevValuation.date;
          for (let i = origIdx - 1; i >= 0; i -= 1) {
            const ptVal = sortedVals[i].values[asset.id];
            if (Number.isFinite(ptVal) && Math.abs(ptVal - val) < 0.5) {
              earliestDate = sortedVals[i].date;
            } else {
              break;
            }
          }
          staleSourceDate = earliestDate;
        }
      }
      return {
        key: v.id,
        valuationId: v.id,
        date: v.date,
        amount: amtStr,
        initialAmount: amtStr,
        isRecorded: hasEntry,
        staleSourceDate,
        isNew: false,
        isDeleted: false,
      };
    });
    if (draftRows.length === 0) {
      draftRows.push({
        key: generateId('valrow'),
        valuationId: null,
        date: portfolio.asOfDate || getTodayIsoDate(),
        amount: String(Math.round(Math.max(0, asset.value))),
        initialAmount: '',
        isRecorded: false,
        staleSourceDate: null,
        isNew: true,
      });
    }
    setDraftAssetValuations(draftRows);

    const allocDraft: Record<string, string> = {};
    for (const al of asset.allocations ?? []) {
      allocDraft[al.assetClassId] = String(al.percentage);
    }
    setDraftAllocations(allocDraft);

    const geoDraft: Record<string, string> = {};
    for (const geo of asset.geographyAllocations ?? []) {
      geoDraft[geo.geographyId] = String(geo.percentage);
    }
    setDraftGeoAllocations(geoDraft);
    setShowGeoSectionInModal((asset.geographyAllocations?.length ?? 0) > 0);
  }, [request, accountById, institutionActiveRanges, portfolio.asOfDate, portfolio.valuations, sortedAccounts]);

  useEffect(() => {
    if (assetModalMode === 'edit' && highlightedValuationId) {
      const id = requestAnimationFrame(() => {
        highlightedValRowRef.current?.scrollIntoView({ block: 'nearest' });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [assetModalMode, highlightedValuationId]);

  useClickOutside(accountPickerRef, isAccountPickerOpen, () => setIsAccountPickerOpen(false));
  useEscapeKey(Boolean(request), () => {
    if (isAccountPickerOpen) {
      setIsAccountPickerOpen(false);
      return;
    }
    onClose();
  });

  const assetModalRefDate = draftAssetValuationDate || portfolio.asOfDate || getTodayIsoDate();

  const hiddenInactiveAccountsCount = useMemo(
    () =>
      sortedAccounts.filter(
        (a) =>
          a.id !== draftAccountId &&
          !isAccountActiveOnDate(a, assetModalRefDate, institutionActiveRanges)
      ).length,
    [assetModalRefDate, draftAccountId, institutionActiveRanges, sortedAccounts]
  );

  const availableAccountsForModal = useMemo(() => {
    if (showInactiveAccountsInModal) return sortedAccounts;
    return sortedAccounts.filter(
      (a) =>
        a.id === draftAccountId ||
        isAccountActiveOnDate(a, assetModalRefDate, institutionActiveRanges)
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
      const name = acct.institution.trim() || 'Unspecified';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }))
      .map(([name, count]) => ({ name, count }));
  }, [availableAccountsForModal]);

  const filteredAccountsForModal = useMemo(() => {
    if (draftAccountFiFilter === '__ALL__') return availableAccountsForModal;
    const target = draftAccountFiFilter.trim().toLowerCase();
    return availableAccountsForModal.filter(
      (a) => (a.institution.trim() || 'Unspecified').toLowerCase() === target
    );
  }, [availableAccountsForModal, draftAccountFiFilter]);

  const selectedDraftAccount = useMemo(
    () => (draftAccountId ? accountById.get(draftAccountId) ?? null : null),
    [accountById, draftAccountId]
  );

  const draftAllocationTotal = useMemo(() => {
    let sum = 0;
    for (const ac of STANDARD_ASSET_CLASSES) {
      const raw = Number(draftAllocations[ac.id]);
      if (Number.isFinite(raw) && raw > 0) {
        sum += raw;
      }
    }
    return sum;
  }, [draftAllocations]);

  const draftAllocationOverLimit = draftAllocationTotal > 100.001;

  const activeAllocationPresetId = useMemo(() => {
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
  }, [draftAllocations]);

  const draftGeoAllocationTotal = useMemo(() => {
    let sum = 0;
    for (const g of STANDARD_GEOGRAPHIES) {
      const raw = Number(draftGeoAllocations[g.id]);
      if (Number.isFinite(raw) && raw > 0) {
        sum += raw;
      }
    }
    return sum;
  }, [draftGeoAllocations]);

  const draftGeoAllocationOverLimit = draftGeoAllocationTotal > 100.001;

  if (!request || !assetModalMode) return null;

  const handleAddDraftAssetValuationRow = () => {
    setDraftAssetValuations((prev) => [
      {
        key: generateId('valrow'),
        valuationId: null,
        date: getTodayIsoDate(),
        amount: '',
        initialAmount: '',
        isRecorded: false,
        staleSourceDate: null,
        isNew: true,
      },
      ...prev,
    ]);
  };

  const handleAssetFiFilterChange = (nextFi: string) => {
    setDraftAccountFiFilter(nextFi);
    if (nextFi === '__ALL__') return;
    const target = nextFi.trim().toLowerCase();
    const matches = sortedAccounts.filter(
      (a) => (a.institution.trim() || 'Unspecified').toLowerCase() === target
    );
    if (!matches.some((a) => a.id === draftAccountId)) {
      setDraftAccountId(matches[0]?.id ?? '');
    }
  };

  const handleSaveAssetModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (
      !trimmedName ||
      !selectedDraftAccount ||
      draftAllocationOverLimit ||
      draftGeoAllocationOverLimit
    ) {
      return;
    }

    if (assetModalMode === 'add' && !draftAssetValuationDate) {
      return;
    }
    if (
      assetModalMode === 'edit' &&
      draftAssetValuations.some(
        (r) => r.isNew && r.amount.trim() !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
      )
    ) {
      return;
    }

    const derivedInst = selectedDraftAccount.institution;
    const derivedOwnerId = selectedDraftAccount.ownerId ?? null;
    const derivedJointOwnerIds =
      derivedOwnerId === null &&
      selectedDraftAccount.jointOwnerIds &&
      selectedDraftAccount.jointOwnerIds.length > 0
        ? selectedDraftAccount.jointOwnerIds
        : undefined;
    const derivedType = mapAccountToPortfolioAssetType(selectedDraftAccount);

    const parsedValue = Number(draftValue);
    const safeValue = Number.isFinite(parsedValue) ? Math.max(0, Math.round(parsedValue)) : 0;
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(draftAssetValuationDate)
      ? draftAssetValuationDate
      : portfolio.asOfDate || getTodayIsoDate();

    const allocations: FireAssetClassAllocation[] = [];
    for (const ac of STANDARD_ASSET_CLASSES) {
      const raw = Number(draftAllocations[ac.id]);
      if (Number.isFinite(raw) && raw > 0) {
        allocations.push({
          assetClassId: ac.id as FireStandardAssetClassId,
          percentage: Math.min(100, Math.round(raw * 100) / 100),
        });
      }
    }

    const geographyAllocations: FireGeographyAllocation[] = [];
    for (const geo of STANDARD_GEOGRAPHIES) {
      const raw = Number(draftGeoAllocations[geo.id]);
      if (Number.isFinite(raw) && raw > 0) {
        geographyAllocations.push({
          geographyId: geo.id as FireGeographyId,
          percentage: Math.min(100, Math.round(raw * 100) / 100),
        });
      }
    }

    if (assetModalMode === 'add') {
      const created: FirePortfolioAsset = {
        id: generateId('asset'),
        accountId: selectedDraftAccount.id,
        institution: derivedInst,
        ownerId: derivedOwnerId,
        ...(derivedJointOwnerIds ? { jointOwnerIds: derivedJointOwnerIds } : {}),
        name: trimmedName,
        type: derivedType,
        value: safeValue,
        ...(allocations.length > 0 ? { allocations } : {}),
        ...(geographyAllocations.length > 0 ? { geographyAllocations } : {}),
      };
      onUpdatePortfolio(
        (prev) =>
          upsertValuationForDate(
            {
              ...prev,
              assets: [...prev.assets, created],
            },
            targetDate,
            created.id,
            safeValue,
            accounts,
            institutionActiveRanges
          ),
        `Add portfolio asset "${trimmedName}"`
      );
    } else if (assetModalMode === 'edit' && editingAssetId) {
      onUpdatePortfolio((prev) => {
        let workingPortfolio: FirePortfolio = {
          ...prev,
          assets: prev.assets.map((asset) =>
            asset.id === editingAssetId
              ? {
                  ...asset,
                  accountId: selectedDraftAccount.id,
                  institution: derivedInst,
                  ownerId: derivedOwnerId,
                  jointOwnerIds: derivedJointOwnerIds,
                  name: trimmedName,
                  type: derivedType,
                  ...(allocations.length > 0 ? { allocations } : { allocations: undefined }),
                  ...(geographyAllocations.length > 0
                    ? { geographyAllocations }
                    : { geographyAllocations: undefined }),
                }
              : asset
          ),
        };

        const existingRowMap = new Map(
          draftAssetValuations
            .filter((r) => !r.isNew && r.valuationId)
            .map((r) => [r.valuationId as string, r])
        );
        if (existingRowMap.size > 0) {
          workingPortfolio = {
            ...workingPortfolio,
            valuations: (workingPortfolio.valuations ?? []).map((v) => {
              const draftRow = existingRowMap.get(v.id);
              if (!draftRow) return v;
              if (draftRow.isDeleted) {
                const nextValues = { ...v.values };
                delete nextValues[editingAssetId];
                const nextAssetDates = v.assetDates ? { ...v.assetDates } : undefined;
                if (nextAssetDates) {
                  delete nextAssetDates[editingAssetId];
                }
                return {
                  ...v,
                  values: nextValues,
                  ...(nextAssetDates && Object.keys(nextAssetDates).length > 0
                    ? { assetDates: nextAssetDates }
                    : { assetDates: undefined }),
                };
              }
              const trimmedAmt = draftRow.amount.trim();
              if (!draftRow.isRecorded && trimmedAmt === '') {
                return v;
              }
              if (draftRow.isRecorded && trimmedAmt === draftRow.initialAmount) {
                return v;
              }
              const evalAmt = evaluateBasicArithmetic(trimmedAmt);
              const parsed = evalAmt.value ?? Number(trimmedAmt);
              const nextAmount = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
              const nextAssetDates: Record<string, string> = { ...(v.assetDates ?? {}) };
              nextAssetDates[editingAssetId] = v.date;
              return {
                ...v,
                values: {
                  ...v.values,
                  [editingAssetId]: nextAmount,
                },
                assetDates: nextAssetDates,
              };
            }),
          };
        }

        const newRows = draftAssetValuations
          .filter((r) => r.isNew && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.amount.trim() !== '')
          .sort((a, b) => a.date.localeCompare(b.date));

        for (const newRow of newRows) {
          const evalAmt = evaluateBasicArithmetic(newRow.amount);
          const parsed = evalAmt.value ?? Number(newRow.amount);
          const nextAmount = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
          workingPortfolio = upsertValuationForDate(
            workingPortfolio,
            newRow.date,
            editingAssetId,
            nextAmount,
            accounts,
            institutionActiveRanges
          );
        }

        return syncPortfolioWithValuations(workingPortfolio, accounts, institutionActiveRanges);
      }, `Update portfolio asset "${trimmedName}"`);
    }

    onClose();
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
    >
      <div className="w-full max-w-lg max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl shadow-xl overflow-hidden">
        <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h2
              id="portfolio-asset-modal-title"
              className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate"
            >
              {assetModalMode === 'add' ? 'Add Financial Asset' : 'Edit Financial Asset'}
            </h2>
            {assetModalMode === 'edit' && editingAsset && (
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {editingAsset.institution} · {getPortfolioAssetTypeLabel(editingAsset.type)} ·{' '}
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
                <span>Create an account first so this asset can inherit its institution, owner, and type.</span>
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
              <>
                <div>
                  <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                    <label
                      htmlFor="asset-modal-fi-filter"
                      className="text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400"
                    >
                      Financial Institution
                    </label>
                    {hiddenInactiveAccountsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowInactiveAccountsInModal((prev) => !prev)}
                        className="text-[10.5px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {showInactiveAccountsInModal
                          ? `Hide inactive (${hiddenInactiveAccountsCount})`
                          : `Show inactive (${hiddenInactiveAccountsCount})`}
                      </button>
                    )}
                  </div>
                  <select
                    id="asset-modal-fi-filter"
                    aria-label="Filter accounts by financial institution"
                    value={draftAccountFiFilter}
                    onChange={(e) => handleAssetFiFilterChange(e.target.value)}
                    className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  >
                    <option value="__ALL__">
                      All institutions ({availableAccountsForModal.length})
                    </option>
                    {accountInstitutions.map((inst) => (
                      <option key={inst.name} value={inst.name}>
                        {inst.name} ({inst.count})
                      </option>
                    ))}
                  </select>
                </div>

                <div ref={accountPickerRef} className="relative">
                  <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                    Account
                  </label>
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={isAccountPickerOpen}
                    aria-label="Select account"
                    onClick={() => setIsAccountPickerOpen((prev) => !prev)}
                    className={`w-full text-left rounded-lg sm:rounded-xl border px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer bg-white dark:bg-[#1B2329] ${
                      isAccountPickerOpen
                        ? 'border-blue-500 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {selectedDraftAccount ? (
                      <div className="min-w-0 flex items-center gap-2">
                        {renderAssetTypeIcon(mapAccountToPortfolioAssetType(selectedDraftAccount))}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                            <span className="truncate">{selectedDraftAccount.name}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                            <span>{selectedDraftAccount.institution}</span>
                            <span aria-hidden="true">·</span>
                            <PersonBadge
                              personId={selectedDraftAccount.ownerId ?? null}
                              people={people}
                              jointOwnerIds={
                                selectedDraftAccount.ownerId
                                  ? undefined
                                  : selectedDraftAccount.jointOwnerIds
                              }
                              iconClassName="w-2.5 h-2.5 shrink-0"
                              className="text-[10.5px] font-medium px-1.5 py-0.5 rounded"
                              showJointIcon
                            >
                              {getOwnerDisplayName(
                                selectedDraftAccount.ownerId ?? null,
                                people,
                                selectedDraftAccount.ownerId
                                  ? undefined
                                  : selectedDraftAccount.jointOwnerIds
                              )}
                            </PersonBadge>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              {getPortfolioAssetTypeLabel(mapAccountToPortfolioAssetType(selectedDraftAccount))}
                            </span>
                            {(() => {
                              const st = getEffectiveAccountActiveStatus(
                                selectedDraftAccount,
                                assetModalRefDate,
                                institutionActiveRanges
                              );
                              if (st.isActive) return null;
                              const lbl = `${st.source === 'institution' ? 'FI ' : ''}${
                                formatShortActiveStatusLabel(st.status, st.activeFrom, st.activeTo) ?? 'Inactive'
                              }`;
                              return (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                    {lbl}
                                  </span>
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs sm:text-sm text-slate-400 dark:text-slate-500">
                        Select an account…
                      </span>
                    )}
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        isAccountPickerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isAccountPickerOpen && (
                    <div
                      role="listbox"
                      aria-label="Accounts"
                      className="absolute left-0 right-0 mt-1 z-20 max-h-52 overflow-y-auto thin-scrollbar rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11171B] p-1.5 shadow-xl space-y-1"
                    >
                      {filteredAccountsForModal.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          No accounts found for this institution.
                        </div>
                      ) : (
                        filteredAccountsForModal.map((acct) => {
                          const acctType = mapAccountToPortfolioAssetType(acct);
                          const isSelected = acct.id === draftAccountId;
                          const activeStatus = getEffectiveAccountActiveStatus(
                            acct,
                            assetModalRefDate,
                            institutionActiveRanges
                          );
                          const statusLabel = !activeStatus.isActive
                            ? `${activeStatus.source === 'institution' ? 'FI ' : ''}${
                                formatShortActiveStatusLabel(
                                  activeStatus.status,
                                  activeStatus.activeFrom,
                                  activeStatus.activeTo
                                ) ?? 'Inactive'
                              }`
                            : null;
                          return (
                            <button
                              key={acct.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setDraftAccountId(acct.id);
                                setIsAccountPickerOpen(false);
                              }}
                              className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                                  : 'bg-white dark:bg-[#161D22] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#1B2329]'
                              } ${!activeStatus.isActive ? 'opacity-75' : ''}`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                {renderAssetTypeIcon(acctType)}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
                                    {acct.name}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                                    <span>{acct.institution}</span>
                                    <span aria-hidden="true">·</span>
                                    <PersonBadge
                                      personId={acct.ownerId ?? null}
                                      people={people}
                                      jointOwnerIds={acct.ownerId ? undefined : acct.jointOwnerIds}
                                      iconClassName="w-2.5 h-2.5 shrink-0"
                                      className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                                      showJointIcon
                                    >
                                      {getOwnerDisplayName(
                                        acct.ownerId ?? null,
                                        people,
                                        acct.ownerId ? undefined : acct.jointOwnerIds
                                      )}
                                    </PersonBadge>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                      {getPortfolioAssetTypeLabel(acctType)}
                                    </span>
                                    {acct.accountNumber && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                                          {maskAccountNumber(acct.accountNumber)}
                                        </span>
                                      </>
                                    )}
                                    {statusLabel && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                          {statusLabel}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            <div>
              <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                Asset Name
              </label>
              <input
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g., TFSA Equity Index ETFs"
                className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            {assetModalMode === 'add' ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                    Latest Value ({currency})
                  </label>
                  <NumericInput
                    value={draftValue.trim() === '' ? null : Number(draftValue)}
                    min={0}
                    step={1}
                    required
                    allowEmpty
                    onEmpty={() => setDraftValue('')}
                    onChange={(n) => setDraftValue(String(Math.round(n)))}
                    placeholder="0"
                    className="w-full"
                    inputClassName="min-h-[34px] sm:min-h-[38px] rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-right"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                    Valuation Date
                  </label>
                  <input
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
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Valuations ({draftAssetValuations.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddDraftAssetValuationRow}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>Add valuation</span>
                  </button>
                </div>

                <div className="rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] max-h-40 sm:max-h-48 overflow-y-auto thin-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80">
                  {draftAssetValuations.map((row) => {
                    const matchesExisting =
                      row.isNew &&
                      draftAssetValuations.some(
                        (other) => !other.isNew && other.date === row.date
                      );
                    const isCurrentSnapshot =
                      !row.isNew &&
                      Boolean(highlightedValuationId) &&
                      row.valuationId === highlightedValuationId;
                    const rowActiveStatus =
                      !row.isNew && selectedDraftAccount && row.date
                        ? getEffectiveAccountActiveStatus(
                            selectedDraftAccount,
                            row.date,
                            institutionActiveRanges
                          )
                        : null;
                    const isOutOfRange =
                      !row.isNew &&
                      row.isRecorded &&
                      Boolean(rowActiveStatus && !rowActiveStatus.isActive);
                    return (
                      <div
                        key={row.key}
                        ref={isCurrentSnapshot ? highlightedValRowRef : undefined}
                        className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                          row.isDeleted
                            ? 'bg-red-50/70 dark:bg-red-950/30 opacity-75'
                            : isOutOfRange
                            ? 'bg-rose-50/55 dark:bg-rose-950/20'
                            : isCurrentSnapshot
                            ? 'bg-blue-50/85 dark:bg-blue-950/40 border-l-2 border-l-blue-600 dark:border-l-blue-400'
                            : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          {row.isNew ? (
                            <div className="flex flex-col">
                              <input
                                type="date"
                                aria-label="New valuation date"
                                value={row.date}
                                onChange={(e) => {
                                  const nextDate = e.target.value;
                                  setDraftAssetValuations((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key ? { ...item, date: nextDate } : item
                                    )
                                  );
                                }}
                                className="max-w-[138px] min-h-[28px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-md px-1.5 py-0.5 text-[11.5px] font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                              />
                              {matchesExisting && (
                                <span className="text-[9.5px] text-amber-600 dark:text-amber-400 mt-0.5">
                                  Updates existing {row.date} snapshot
                                </span>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div className="flex items-center gap-1.5 leading-tight flex-wrap">
                                <span
                                  className={`text-xs font-mono tabular-nums ${
                                    row.isDeleted
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : isCurrentSnapshot
                                      ? 'font-semibold text-blue-700 dark:text-blue-300'
                                      : 'font-medium text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {row.date}
                                </span>
                                {isCurrentSnapshot && !row.isDeleted && (
                                  <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">
                                    Current
                                  </span>
                                )}
                                {isOutOfRange && !row.isDeleted && (
                                  <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                    <span>Outside active range · ignored</span>
                                  </span>
                                )}
                                {row.isDeleted && (
                                  <span className="text-[9.5px] font-semibold text-red-600 dark:text-red-400">
                                    Removed on save
                                  </span>
                                )}
                              </div>
                              {!row.isDeleted && !isOutOfRange && row.staleSourceDate ? (
                                <div className="text-[9.5px] font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-tight">
                                  From {row.staleSourceDate}
                                </div>
                              ) : !row.isDeleted && !row.isRecorded ? (
                                <div className="text-[9.5px] text-amber-600 dark:text-amber-400 leading-tight">
                                  Not recorded
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="relative w-24 sm:w-28">
                            <NumericInput
                              value={row.amount.trim() === '' ? null : Number(row.amount)}
                              min={0}
                              step={1}
                              disabled={Boolean(row.isDeleted)}
                              allowEmpty
                              onEmpty={() =>
                                setDraftAssetValuations((prev) =>
                                  prev.map((item) =>
                                    item.key === row.key ? { ...item, amount: '' } : item
                                  )
                                )
                              }
                              onChange={(n) =>
                                setDraftAssetValuations((prev) =>
                                  prev.map((item) =>
                                    item.key === row.key
                                      ? { ...item, amount: String(Math.round(n)) }
                                      : item
                                  )
                                )
                              }
                              ariaLabel={`Balance for ${row.date || 'new valuation'}`}
                              placeholder={row.isRecorded ? '0' : '—'}
                              className="w-full"
                              inputClassName={`min-h-[28px] sm:min-h-[30px] rounded-md px-2 py-0.5 text-xs text-right ${
                                row.isDeleted
                                  ? 'line-through text-slate-400 dark:text-slate-500 border-red-200 dark:border-red-900'
                                  : isCurrentSnapshot
                                  ? 'border-blue-400 dark:border-blue-500 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            />
                          </div>
                          {row.isNew ? (
                            <button
                              type="button"
                              aria-label="Remove new valuation row"
                              onClick={() =>
                                setDraftAssetValuations((prev) =>
                                  prev.filter((item) => item.key !== row.key)
                                )
                              }
                              className="w-6 h-6 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          ) : row.isRecorded ? (
                            <button
                              type="button"
                              aria-label={
                                row.isDeleted
                                  ? `Undo delete valuation for ${row.date}`
                                  : `Delete valuation for ${row.date}`
                              }
                              title={row.isDeleted ? 'Undo delete' : 'Delete valuation value'}
                              onClick={() =>
                                setDraftAssetValuations((prev) =>
                                  prev.map((item) =>
                                    item.key === row.key
                                      ? { ...item, isDeleted: !item.isDeleted }
                                      : item
                                  )
                                )
                              }
                              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                                row.isDeleted
                                  ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                                  : isOutOfRange
                                  ? 'text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/50'
                                  : 'text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                              }`}
                            >
                              {row.isDeleted ? (
                                <RotateCcw className="w-3.5 h-3.5" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-1.5 sm:pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Asset Class Allocations
                </span>
                <span
                  className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums font-medium ${
                    draftAllocationOverLimit
                      ? 'text-red-600 dark:text-red-400'
                      : Math.abs(draftAllocationTotal - 100) < 0.01
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {draftAllocationOverLimit
                    ? `${draftAllocationTotal.toFixed(0)}% (max 100%)`
                    : Math.abs(draftAllocationTotal - 100) < 0.01
                    ? '100% allocated'
                    : `${draftAllocationTotal.toFixed(0)}% allocated · ${(100 - draftAllocationTotal).toFixed(0)}% unallocated`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                {ASSET_CLASS_ALLOCATION_PRESETS.map((preset) => {
                  const isSelected = activeAllocationPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        const next: Record<string, string> = {};
                        for (const [k, v] of Object.entries(preset.values)) {
                          if (v && v > 0) next[k] = String(v);
                        }
                        setDraftAllocations(next);
                      }}
                      className={`px-2 py-0.5 rounded-md border text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {draftAllocationTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftAllocations({})}
                    className="ml-auto text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                {STANDARD_ASSET_CLASSES.map((ac) => {
                  const currentRaw = draftAllocations[ac.id] ?? '';
                  const currentVal = Number(currentRaw);
                  const otherSum =
                    draftAllocationTotal -
                    (Number.isFinite(currentVal) && currentVal > 0 ? currentVal : 0);
                  const remaining = Math.max(0, Math.round((100 - otherSum) * 100) / 100);

                  return (
                    <div key={ac.id} className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: ac.color }}
                      />
                      <span className="text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-200 flex-1 truncate">
                        {ac.name}
                      </span>
                      {remaining > 0 && currentVal !== remaining && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAllocations((prev) => ({
                              ...prev,
                              [ac.id]: String(remaining),
                            }))
                          }
                          className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Fill {remaining}%
                        </button>
                      )}
                      <div className="relative w-20 sm:w-24 shrink-0">
                        <NumericInput
                          value={currentRaw.trim() === '' ? null : Number(currentRaw)}
                          min={0}
                          max={100}
                          step="any"
                          noPrivacy
                          allowEmpty
                          onEmpty={() =>
                            setDraftAllocations((prev) => ({
                              ...prev,
                              [ac.id]: '',
                            }))
                          }
                          onChange={(n) =>
                            setDraftAllocations((prev) => ({
                              ...prev,
                              [ac.id]: String(n),
                            }))
                          }
                          ariaLabel={`${ac.name} allocation percentage`}
                          placeholder="0"
                          className="w-full"
                          inputClassName="min-h-[30px] sm:min-h-[34px] pl-2 pr-5 py-0.5 sm:py-1 text-right"
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-slate-400">
                          %
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-1.5 sm:pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 sm:space-y-2">
              <button
                type="button"
                onClick={() => setShowGeoSectionInModal((prev) => !prev)}
                aria-expanded={showGeoSectionInModal}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <span className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200">
                  {showGeoSectionInModal ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <Globe className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>Geography (Optional)</span>
                </span>
                <span
                  className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums font-medium ${
                    draftGeoAllocationOverLimit
                      ? 'text-red-600 dark:text-red-400'
                      : Math.abs(draftGeoAllocationTotal - 100) < 0.01
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {draftGeoAllocationTotal > 0
                    ? draftGeoAllocationOverLimit
                      ? `${draftGeoAllocationTotal.toFixed(0)}% (max 100%)`
                      : `${draftGeoAllocationTotal.toFixed(0)}% assigned`
                    : 'Unspecified'}
                </span>
              </button>

              {showGeoSectionInModal && (
                <div className="space-y-1.5 sm:space-y-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDraftGeoAllocations({ canada: '100' })}
                      className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      100% Canada
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftGeoAllocations({ us: '100' })}
                      className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      100% US
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftGeoAllocations({
                          canada: '30',
                          us: '45',
                          intl_developed: '20',
                          emerging: '5',
                        })
                      }
                      className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Global Mix
                    </button>
                    {draftGeoAllocationTotal > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftGeoAllocations({})}
                        className="ml-auto text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="space-y-1 sm:space-y-1.5">
                    {STANDARD_GEOGRAPHIES.map((geo) => {
                      const currentRaw = draftGeoAllocations[geo.id] ?? '';
                      const currentVal = Number(currentRaw);
                      const otherSum =
                        draftGeoAllocationTotal -
                        (Number.isFinite(currentVal) && currentVal > 0 ? currentVal : 0);
                      const remaining = Math.max(0, Math.round((100 - otherSum) * 100) / 100);

                      return (
                        <div key={geo.id} className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: geo.color }}
                          />
                          <span className="text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-200 flex-1 truncate">
                            {geo.name}
                          </span>
                          {remaining > 0 && currentVal !== remaining && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftGeoAllocations((prev) => ({
                                  ...prev,
                                  [geo.id]: String(remaining),
                                }))
                              }
                              className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              Fill {remaining}%
                            </button>
                          )}
                          <div className="relative w-20 sm:w-24 shrink-0">
                            <NumericInput
                              value={currentRaw.trim() === '' ? null : Number(currentRaw)}
                              min={0}
                              max={100}
                              step="any"
                              noPrivacy
                              allowEmpty
                              onEmpty={() =>
                                setDraftGeoAllocations((prev) => ({
                                  ...prev,
                                  [geo.id]: '',
                                }))
                              }
                              onChange={(n) =>
                                setDraftGeoAllocations((prev) => ({
                                  ...prev,
                                  [geo.id]: String(n),
                                }))
                              }
                              ariaLabel={`${geo.name} geography percentage`}
                              placeholder="0"
                              className="w-full"
                              inputClassName="min-h-[30px] sm:min-h-[34px] pl-2 pr-5 py-0.5 sm:py-1 text-right"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-slate-400">
                              %
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <div>
              {assetModalMode === 'edit' && editingAsset && (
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
                disabled={
                  !draftName.trim() ||
                  !selectedDraftAccount ||
                  (assetModalMode === 'add' && !draftAssetValuationDate) ||
                  (assetModalMode === 'edit' &&
                    draftAssetValuations.some(
                      (r) =>
                        r.isNew && r.amount.trim() !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
                    )) ||
                  draftAllocationOverLimit ||
                  draftGeoAllocationOverLimit
                }
                className="min-h-[32px] sm:min-h-[34px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                {assetModalMode === 'add' ? 'Add Asset' : 'Save Asset'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
