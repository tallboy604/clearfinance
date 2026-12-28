import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  History,
  Landmark,
  LayoutDashboard,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  FireAccount,
  FireActiveDateRange,
  FireAssetClassAllocation,
  FireDocument,
  FireGeographyAllocation,
  FireGeographyId,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FirePortfolioValuation,
  FireStandardAssetClassId,
} from '../types/fire';
import { formatCurrency, generateId, maskAccountNumber } from '../utils/defaults';
import {
  getPersonColor,
  getPortfolioAssetTypeLabel,
  getTodayIsoDate,
  JOINT_OWNER_COLOR,
  mapAccountToPortfolioAssetType,
  STANDARD_ASSET_CLASSES,
  STANDARD_GEOGRAPHIES,
  UNALLOCATED_ASSET_CLASS_COLOR,
  UNSPECIFIED_GEOGRAPHY_COLOR,
} from '../utils/fireDefaults';
import {
  buildAnnualPortfolioSeries,
  buildValuationTimeline,
  formatShortActiveStatusLabel,
  getEffectiveAccountActiveStatus,
  getOwnerDisplayName,
  isAccountActiveOnDate,
  isAssetActiveOnDate,
  sortValuationsAsc,
  summarizePortfolio,
  syncPortfolioWithValuations,
  upsertValuationForDate,
} from '../utils/firePortfolio';
import { evaluateBasicArithmetic } from '../utils/mathEval';
import { FirePeopleAccountsSubTab, FirePortfolioSubTab } from '../utils/urlRouting';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { ConfirmDialog } from './ConfirmDialog';
import {
  AssetClassRatioChart,
  PortfolioBreakdownPieCard,
} from './FirePortfolioCharts';
import { FirePortfolioHierarchyView } from './FirePortfolioHierarchyView';
import { NumericInput } from './NumericInput';
import { PersonIcon } from './PersonBadge';

export type { FirePortfolioSubTab };

const PORTFOLIO_TABS: ReadonlyArray<SubpageTabItem<FirePortfolioSubTab>> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'assets', label: 'Assets', icon: Wallet },
  { id: 'valuations', label: 'Valuations', icon: History },
];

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

interface FirePortfolioViewProps {
  fireDoc: FireDocument;
  subTab?: FirePortfolioSubTab;
  onSelectSubTab?: (tab: FirePortfolioSubTab) => void;
  onUpdatePortfolio: (updater: (prev: FirePortfolio) => FirePortfolio, label?: string) => void;
  onUpdateAccounts: (accounts: FireAccount[], label?: string) => void;
  onAddInstitution: (name: string) => void;
  onRenameInstitution: (previousName: string, nextName: string) => void;
  onUpdateInstitutionRange: (institutionName: string, range: FireActiveDateRange | null) => void;
  onDeleteInstitution: (name: string) => void;
  onGoToPeopleAccounts: (subTab?: FirePeopleAccountsSubTab) => void;
}

export function FirePortfolioView({
  fireDoc,
  subTab,
  onSelectSubTab,
  onUpdatePortfolio,
  onUpdateAccounts,
  onAddInstitution,
  onRenameInstitution,
  onUpdateInstitutionRange,
  onDeleteInstitution,
  onGoToPeopleAccounts,
}: FirePortfolioViewProps) {
  const { currency, portfolio, accounts, institutions, institutionActiveRanges, incomeWorksheet } = fireDoc;
  const people = useMemo(() => incomeWorksheet?.people ?? [], [incomeWorksheet?.people]);

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const sortedAccounts = useMemo(
    () =>
      [...accounts].sort(
        (a, b) =>
          a.institution.localeCompare(b.institution, undefined, { sensitivity: 'base' }) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    [accounts]
  );

  const valuations = useMemo(
    () => sortValuationsAsc(portfolio.valuations),
    [portfolio.valuations]
  );

  const [internalSubTab, setInternalSubTab] = useState<FirePortfolioSubTab>('overview');
  const activeSubTab = subTab ?? internalSubTab;
  const setActiveSubTab = (tab: FirePortfolioSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };
  const [chartGranularity, setChartGranularity] = useState<'annual' | 'all'>('annual');
  const [overviewDimension, setOverviewDimension] = useState<'assetClass' | 'geography'>(
    'assetClass'
  );
  const [splitDisplayMode, setSplitDisplayMode] = useState<'both' | 'pct' | 'amount'>('both');
  const [selectedAnnualYear, setSelectedAnnualYear] = useState<number | null>(null);
  const [collapsedOverviewFis, setCollapsedOverviewFis] = useState<Set<string>>(() => new Set());
  const [expandedOverviewAccounts, setExpandedOverviewAccounts] = useState<Set<string>>(
    () => new Set()
  );

  // Add / Edit Asset Modal State
  const [assetModalMode, setAssetModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [draftAccountFiFilter, setDraftAccountFiFilter] = useState('__ALL__');
  const [draftAccountId, setDraftAccountId] = useState('');
  const [isAccountPickerOpen, setIsAccountPickerOpen] = useState(false);
  const accountPickerRef = useRef<HTMLDivElement>(null);
  const [draftName, setDraftName] = useState('');
  const [draftValue, setDraftValue] = useState('');
  const [draftAssetValuationDate, setDraftAssetValuationDate] = useState('');
  const [draftAssetValuations, setDraftAssetValuations] = useState<DraftAssetValuationEntry[]>([]);
  const [highlightedValuationId, setHighlightedValuationId] = useState<string | null>(null);
  const highlightedValRowRef = useRef<HTMLDivElement>(null);
  const [showInactiveAccountsInModal, setShowInactiveAccountsInModal] = useState(false);
  const [draftAllocations, setDraftAllocations] = useState<Record<string, string>>({});
  const [draftGeoAllocations, setDraftGeoAllocations] = useState<Record<string, string>>({});
  const [showGeoSectionInModal, setShowGeoSectionInModal] = useState(false);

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

  // On-Page Valuation Snapshot Viewer / Editor State
  const [selectedValuationId, setSelectedValuationId] = useState<string | null>(null);
  const [compareValuationId, setCompareValuationId] = useState<string | null>(null);
  const [valuationPanelMode, setValuationPanelMode] = useState<'view' | 'add'>('view');
  const [draftValDate, setDraftValDate] = useState('');
  const [draftValNote, setDraftValNote] = useState('');
  const [draftValAmounts, setDraftValAmounts] = useState<Record<string, string>>({});
  const [showInactiveAssetsInValForm, setShowInactiveAssetsInValForm] = useState(false);
  const [showInactiveAssetsInValView, setShowInactiveAssetsInValView] = useState(false);
  const [collapsedValFis, setCollapsedValFis] = useState<Set<string>>(() => new Set());
  const [expandedValAccounts, setExpandedValAccounts] = useState<Set<string>>(() => new Set());
  const [editingInlineAssetId, setEditingInlineAssetId] = useState<string | null>(null);
  const [inlineAssetAmount, setInlineAssetAmount] = useState('');
  const [editingInlineNoteValId, setEditingInlineNoteValId] = useState<string | null>(null);
  const [inlineNoteDraft, setInlineNoteDraft] = useState('');
  const [pendingDeleteSnapshot, setPendingDeleteSnapshot] = useState<{
    id: string;
    date: string;
    assetCount: number;
    totalBalance: number;
  } | null>(null);

  const summary = useMemo(
    () => summarizePortfolio(portfolio, people, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, people, portfolio]
  );

  const effectiveOverviewDimension =
    overviewDimension === 'geography' && summary.hasGeographyAllocations
      ? 'geography'
      : 'assetClass';

  const fullTimeline = useMemo(
    () => buildValuationTimeline(portfolio, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, portfolio]
  );

  const annualSeries = useMemo(
    () => buildAnnualPortfolioSeries(portfolio, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, portfolio]
  );

  const activeSeries = chartGranularity === 'annual' ? annualSeries : fullTimeline;

  const selectedAnnualPoint = useMemo(() => {
    if (annualSeries.length === 0) return null;
    if (selectedAnnualYear !== null) {
      const match = annualSeries.find((pt) => pt.year === selectedAnnualYear);
      if (match) return match;
    }
    return annualSeries[annualSeries.length - 1];
  }, [annualSeries, selectedAnnualYear]);

  const selectedYearAssetRows = useMemo(() => {
    if (!selectedAnnualPoint) return [];
    const validClassIds = new Set<string>(STANDARD_ASSET_CLASSES.map((ac) => ac.id));
    const validGeoIds = new Set<string>(STANDARD_GEOGRAPHIES.map((g) => g.id));

    return portfolio.assets.map((asset) => {
      const val = Math.max(0, selectedAnnualPoint.assetValues[asset.id] ?? 0);
      const byClass: Record<string, { amount: number; pct: number }> = {};
      for (const ac of STANDARD_ASSET_CLASSES) {
        byClass[ac.id] = { amount: 0, pct: 0 };
      }

      let allocatedPct = 0;
      for (const alloc of asset.allocations ?? []) {
        if (!validClassIds.has(alloc.assetClassId)) continue;
        const pct = Number.isFinite(alloc.percentage)
          ? Math.max(0, Math.min(100, alloc.percentage))
          : 0;
        if (pct <= 0) continue;
        const effectivePct = Math.min(pct, Math.max(0, 100 - allocatedPct));
        if (effectivePct <= 0) continue;
        allocatedPct += effectivePct;
        byClass[alloc.assetClassId].pct += effectivePct;
        byClass[alloc.assetClassId].amount += val * (effectivePct / 100);
      }

      const unallocatedPct = Math.max(0, 100 - allocatedPct);
      const unallocatedAmount = val * (unallocatedPct / 100);

      const byGeo: Record<string, { amount: number; pct: number }> = {};
      for (const g of STANDARD_GEOGRAPHIES) {
        byGeo[g.id] = { amount: 0, pct: 0 };
      }

      let allocatedGeoPct = 0;
      for (const geo of asset.geographyAllocations ?? []) {
        if (!validGeoIds.has(geo.geographyId)) continue;
        const pct = Number.isFinite(geo.percentage)
          ? Math.max(0, Math.min(100, geo.percentage))
          : 0;
        if (pct <= 0) continue;
        const effectivePct = Math.min(pct, Math.max(0, 100 - allocatedGeoPct));
        if (effectivePct <= 0) continue;
        allocatedGeoPct += effectivePct;
        byGeo[geo.geographyId].pct += effectivePct;
        byGeo[geo.geographyId].amount += val * (effectivePct / 100);
      }

      const unspecifiedGeoPct = Math.max(0, 100 - allocatedGeoPct);
      const unspecifiedGeoAmount = val * (unspecifiedGeoPct / 100);

      return {
        asset,
        value: val,
        byClass,
        unallocatedPct,
        unallocatedAmount,
        byGeo,
        unspecifiedGeoPct,
        unspecifiedGeoAmount,
      };
    });
  }, [portfolio.assets, selectedAnnualPoint]);

  const groupedSelectedYearAssetRows = useMemo(() => {
    type AssetRowItem = (typeof selectedYearAssetRows)[number];
    interface SubtotalBucket {
      total: number;
      byClass: Record<string, { amount: number; pct: number }>;
      unallocatedAmount: number;
      unallocatedPct: number;
      byGeo: Record<string, { amount: number; pct: number }>;
      unspecifiedGeoAmount: number;
      unspecifiedGeoPct: number;
    }
    interface AccountOwnerGroup extends SubtotalBucket {
      key: string;
      accountLabel: string;
      ownerId: string | null;
      ownerLabel: string;
      rows: AssetRowItem[];
    }
    interface InstitutionGroup extends SubtotalBucket {
      institution: string;
      subgroups: AccountOwnerGroup[];
    }

    const createEmptyBucket = (): SubtotalBucket => {
      const byClass: Record<string, { amount: number; pct: number }> = {};
      for (const ac of STANDARD_ASSET_CLASSES) {
        byClass[ac.id] = { amount: 0, pct: 0 };
      }
      const byGeo: Record<string, { amount: number; pct: number }> = {};
      for (const g of STANDARD_GEOGRAPHIES) {
        byGeo[g.id] = { amount: 0, pct: 0 };
      }
      return {
        total: 0,
        byClass,
        unallocatedAmount: 0,
        unallocatedPct: 0,
        byGeo,
        unspecifiedGeoAmount: 0,
        unspecifiedGeoPct: 0,
      };
    };

    const addRowToBucket = (bucket: SubtotalBucket, item: AssetRowItem) => {
      bucket.total += item.value;
      for (const ac of STANDARD_ASSET_CLASSES) {
        bucket.byClass[ac.id].amount += item.byClass[ac.id]?.amount ?? 0;
      }
      bucket.unallocatedAmount += item.unallocatedAmount;
      for (const g of STANDARD_GEOGRAPHIES) {
        bucket.byGeo[g.id].amount += item.byGeo[g.id]?.amount ?? 0;
      }
      bucket.unspecifiedGeoAmount += item.unspecifiedGeoAmount;
    };

    const finalizeBucketPcts = (bucket: SubtotalBucket) => {
      if (bucket.total > 0) {
        for (const ac of STANDARD_ASSET_CLASSES) {
          bucket.byClass[ac.id].pct = (bucket.byClass[ac.id].amount / bucket.total) * 100;
        }
        bucket.unallocatedPct = (bucket.unallocatedAmount / bucket.total) * 100;
        for (const g of STANDARD_GEOGRAPHIES) {
          bucket.byGeo[g.id].pct = (bucket.byGeo[g.id].amount / bucket.total) * 100;
        }
        bucket.unspecifiedGeoPct = (bucket.unspecifiedGeoAmount / bucket.total) * 100;
      }
    };

    const fiMap = new Map<string, { group: InstitutionGroup; subMap: Map<string, AccountOwnerGroup> }>();

    for (const item of selectedYearAssetRows) {
      const linkedAcct = item.asset.accountId ? accountById.get(item.asset.accountId) ?? null : null;
      const institution =
        (linkedAcct?.institution || item.asset.institution || 'Unassigned Institution').trim();
      const resolvedOwnerId = linkedAcct?.ownerId ?? item.asset.ownerId ?? null;
      const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people);
      const accountLabel =
        linkedAcct?.name?.trim() || getPortfolioAssetTypeLabel(item.asset.type);
      const subKey = linkedAcct
        ? `acct:${linkedAcct.id}`
        : `type:${item.asset.type}|owner:${ownerLabel}`;

      let fiEntry = fiMap.get(institution);
      if (!fiEntry) {
        fiEntry = {
          group: {
            institution,
            ...createEmptyBucket(),
            subgroups: [],
          },
          subMap: new Map(),
        };
        fiMap.set(institution, fiEntry);
      }

      let sub = fiEntry.subMap.get(subKey);
      if (!sub) {
        sub = {
          key: subKey,
          accountLabel,
          ownerId: resolvedOwnerId,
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

    const groups = Array.from(fiMap.values())
      .map(({ group }) => {
        finalizeBucketPcts(group);
        group.subgroups.sort(
          (a, b) =>
            a.accountLabel.localeCompare(b.accountLabel, undefined, { sensitivity: 'base' }) ||
            a.ownerLabel.localeCompare(b.ownerLabel, undefined, { sensitivity: 'base' })
        );
        for (const sub of group.subgroups) {
          finalizeBucketPcts(sub);
          sub.rows.sort((a, b) =>
            a.asset.name.localeCompare(b.asset.name, undefined, { sensitivity: 'base' })
          );
        }
        return group;
      })
      .sort((a, b) =>
        a.institution.localeCompare(b.institution, undefined, { sensitivity: 'base' })
      );

    return groups;
  }, [accountById, people, selectedYearAssetRows]);

  const allOverviewAccountKeys = useMemo(
    () =>
      groupedSelectedYearAssetRows.flatMap((fiGroup) =>
        fiGroup.subgroups.map((sub) => `${fiGroup.institution}::${sub.key}`)
      ),
    [groupedSelectedYearAssetRows]
  );

  const areAllOverviewAccountsExpanded =
    allOverviewAccountKeys.length > 0 &&
    collapsedOverviewFis.size === 0 &&
    allOverviewAccountKeys.every((key) => expandedOverviewAccounts.has(key));

  const toggleOverviewFi = (institution: string) => {
    setCollapsedOverviewFis((prev) => {
      const next = new Set(prev);
      if (next.has(institution)) next.delete(institution);
      else next.add(institution);
      return next;
    });
  };

  const toggleOverviewAccount = (accountKey: string) => {
    setExpandedOverviewAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(accountKey)) next.delete(accountKey);
      else next.add(accountKey);
      return next;
    });
  };

  const handleToggleAllOverviewRows = () => {
    if (areAllOverviewAccountsExpanded) {
      setExpandedOverviewAccounts(new Set());
      setCollapsedOverviewFis(new Set());
    } else {
      setCollapsedOverviewFis(new Set());
      setExpandedOverviewAccounts(new Set(allOverviewAccountKeys));
    }
  };

  const hasUnallocatedInSelectedYear = useMemo(
    () => (selectedAnnualPoint ? selectedAnnualPoint.unallocatedAmount > 0.5 : false),
    [selectedAnnualPoint]
  );

  const hasUnspecifiedGeoInSelectedYear = useMemo(
    () => (selectedAnnualPoint ? selectedAnnualPoint.unspecifiedGeoAmount > 0.5 : false),
    [selectedAnnualPoint]
  );

  const latestPoint = fullTimeline.length > 0 ? fullTimeline[fullTimeline.length - 1] : null;
  const firstPoint = fullTimeline.length > 0 ? fullTimeline[0] : null;

  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });
  const fmtNum = (n: number) => formatCurrency(n, currency, { wholeDollars: true, omitSymbol: true });

  const editingAsset = useMemo(
    () => (editingAssetId ? portfolio.assets.find((a) => a.id === editingAssetId) ?? null : null),
    [editingAssetId, portfolio.assets]
  );

  const selectedValuationIndex = useMemo(() => {
    if (fullTimeline.length === 0) return -1;
    if (selectedValuationId) {
      const idx = fullTimeline.findIndex((pt) => pt.id === selectedValuationId);
      if (idx !== -1) return idx;
    }
    return fullTimeline.length - 1;
  }, [fullTimeline, selectedValuationId]);

  const selectedValuationPoint =
    selectedValuationIndex >= 0 ? fullTimeline[selectedValuationIndex] : null;
  const prevValuationPoint =
    selectedValuationIndex > 0 ? fullTimeline[selectedValuationIndex - 1] : null;

  const selectedValuationRaw = useMemo(
    () =>
      selectedValuationPoint
        ? valuations.find((v) => v.id === selectedValuationPoint.id) ?? null
        : null,
    [selectedValuationPoint, valuations]
  );

  const reversedTimeline = useMemo(() => [...fullTimeline].reverse(), [fullTimeline]);

  const compareCandidates = useMemo(
    () =>
      selectedValuationPoint
        ? reversedTimeline.filter((pt) => pt.id !== selectedValuationPoint.id)
        : [],
    [reversedTimeline, selectedValuationPoint]
  );

  const compareValuationPoint = useMemo(() => {
    if (!selectedValuationPoint) return null;
    if (compareValuationId === '__none__') return null;
    if (compareValuationId) {
      const found = fullTimeline.find(
        (pt) => pt.id === compareValuationId && pt.id !== selectedValuationPoint.id
      );
      if (found) return found;
    }
    return prevValuationPoint;
  }, [compareValuationId, fullTimeline, prevValuationPoint, selectedValuationPoint]);

  const isComparingToPrior =
    Boolean(compareValuationPoint) &&
    Boolean(prevValuationPoint) &&
    compareValuationPoint?.id === prevValuationPoint?.id;

  const selectedCompareDeltaAmount =
    selectedValuationPoint && compareValuationPoint
      ? selectedValuationPoint.totalBalance - compareValuationPoint.totalBalance
      : null;

  const selectedCompareDeltaPct =
    compareValuationPoint &&
    compareValuationPoint.totalBalance > 0 &&
    selectedCompareDeltaAmount !== null
      ? (selectedCompareDeltaAmount / compareValuationPoint.totalBalance) * 100
      : null;

  const compareSelectValue = compareValuationPoint ? compareValuationPoint.id : '__none__';

  const valuationSortedAssets = useMemo(
    () =>
      [...portfolio.assets].sort(
        (a, b) =>
          a.institution.localeCompare(b.institution, undefined, { sensitivity: 'base' }) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    [portfolio.assets]
  );

  // Close account picker on outside click
  useEffect(() => {
    if (!isAccountPickerOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (accountPickerRef.current && !accountPickerRef.current.contains(e.target as Node)) {
        setIsAccountPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [isAccountPickerOpen]);

  // Close active modal (or open picker / inline valuation editor) on Escape
  useEffect(() => {
    if (
      !assetModalMode &&
      !pendingDeleteSnapshot &&
      valuationPanelMode === 'view' &&
      !editingInlineAssetId &&
      !editingInlineNoteValId
    ) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteSnapshot) {
          setPendingDeleteSnapshot(null);
          return;
        }
        if (isAccountPickerOpen) {
          setIsAccountPickerOpen(false);
          return;
        }
        setAssetModalMode(null);
        setEditingAssetId(null);
        setHighlightedValuationId(null);
        if (valuationPanelMode !== 'view') {
          setValuationPanelMode('view');
        }
        if (editingInlineAssetId) {
          setEditingInlineAssetId(null);
          setInlineAssetAmount('');
        }
        if (editingInlineNoteValId) {
          setEditingInlineNoteValId(null);
          setInlineNoteDraft('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    assetModalMode,
    editingInlineAssetId,
    editingInlineNoteValId,
    isAccountPickerOpen,
    pendingDeleteSnapshot,
    valuationPanelMode,
  ]);

  // Asset allocation draft total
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

  // Geography allocation draft total (optional)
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

  // Valuation draft total and comparison
  const draftValuationTotal = useMemo(() => {
    const refDate = draftValDate || getTodayIsoDate();
    let sum = 0;
    for (const asset of portfolio.assets) {
      if (!showInactiveAssetsInValForm) {
        const linkedAcct = asset.accountId ? accountById.get(asset.accountId) : undefined;
        const isActive = linkedAcct
          ? isAccountActiveOnDate(linkedAcct, refDate, institutionActiveRanges)
          : true;
        if (!isActive) continue;
      }
      const raw = Number(draftValAmounts[asset.id]);
      if (Number.isFinite(raw) && raw > 0) sum += raw;
    }
    return sum;
  }, [
    accountById,
    draftValAmounts,
    draftValDate,
    institutionActiveRanges,
    portfolio.assets,
    showInactiveAssetsInValForm,
  ]);

  const draftValuationPriorSnapshot = useMemo(() => {
    if (valuationPanelMode === 'view' || !draftValDate) return null;
    const prior = valuations
      .filter((v) => v.date < draftValDate)
      .sort((a, b) => a.date.localeCompare(b.date));
    return prior.length > 0 ? prior[prior.length - 1] : null;
  }, [draftValDate, valuationPanelMode, valuations]);

  const draftValuationPrevTotal = useMemo(() => {
    if (!draftValuationPriorSnapshot) return null;
    return portfolio.assets.reduce(
      (sum, asset) => sum + Math.max(0, draftValuationPriorSnapshot.values[asset.id] ?? 0),
      0
    );
  }, [draftValuationPriorSnapshot, portfolio.assets]);

  const duplicateDateValuation = useMemo(() => {
    if (valuationPanelMode === 'view' || !draftValDate) return null;
    return valuations.find((v) => v.date === draftValDate) ?? null;
  }, [draftValDate, valuationPanelMode, valuations]);

  // --- Asset Modal Handlers ---
  const openAddAssetModal = (preset?: { institution?: string; accountId?: string }) => {
    setEditingAssetId(null);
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
    setHighlightedValuationId(null);
    setDraftAllocations({});
    setDraftGeoAllocations({});
    setShowGeoSectionInModal(false);
    setAssetModalMode('add');
  };

  const openEditAssetModal = (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null
  ) => {
    setEditingAssetId(asset.id);
    setHighlightedValuationId(highlightValuationId ?? null);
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
    setAssetModalMode('edit');
  };

  const closeAssetModal = () => {
    setIsAccountPickerOpen(false);
    setAssetModalMode(null);
    setEditingAssetId(null);
    setHighlightedValuationId(null);
  };

  useEffect(() => {
    if (assetModalMode === 'edit' && highlightedValuationId) {
      const id = requestAnimationFrame(() => {
        highlightedValRowRef.current?.scrollIntoView({ block: 'nearest' });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [assetModalMode, highlightedValuationId]);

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

    closeAssetModal();
  };

  const handleDeleteAsset = (id: string) => {
    const target = portfolio.assets.find((a) => a.id === id);
    onUpdatePortfolio((prev) => {
      const nextAssets = prev.assets.filter((asset) => asset.id !== id);
      const nextValuations = (prev.valuations ?? []).map((v) => {
        if (!Object.prototype.hasOwnProperty.call(v.values, id)) return v;
        const copy = { ...v.values };
        delete copy[id];
        return { ...v, values: copy };
      });
      return syncPortfolioWithValuations(
        {
          ...prev,
          assets: nextAssets,
          valuations: nextValuations,
        },
        accounts,
        institutionActiveRanges
      );
    }, `Remove asset "${target?.name ?? ''}"`);
  };

  // --- On-Page Valuation Handlers ---
  const selectValuationSnapshot = (id: string) => {
    setSelectedValuationId(id);
    setCompareValuationId(null);
    setValuationPanelMode('view');
    setShowInactiveAssetsInValView(false);
    setEditingInlineAssetId(null);
    setInlineAssetAmount('');
    setEditingInlineNoteValId(null);
    setInlineNoteDraft('');
  };

  const openCaptureValuationInline = () => {
    setDraftValDate(getTodayIsoDate());
    setDraftValNote('');
    setShowInactiveAssetsInValForm(false);
    setEditingInlineAssetId(null);
    setEditingInlineNoteValId(null);
    const prefill: Record<string, string> = {};
    for (const asset of portfolio.assets) {
      prefill[asset.id] = String(Math.round(asset.value));
    }
    setDraftValAmounts(prefill);
    setActiveSubTab('valuations');
    setValuationPanelMode('add');
  };

  const cancelValuationEdit = () => {
    setValuationPanelMode('view');
  };

  const startInlineBalanceEdit = (assetId: string, currentVal: number) => {
    setEditingInlineAssetId(assetId);
    setInlineAssetAmount(String(Math.round(currentVal)));
  };

  const cancelInlineBalanceEdit = () => {
    setEditingInlineAssetId(null);
    setInlineAssetAmount('');
  };

  const commitInlineBalanceEdit = (assetId: string) => {
    if (!selectedValuationRaw) return;
    const evalRes = evaluateBasicArithmetic(inlineAssetAmount);
    const raw = evalRes.value ?? Number(inlineAssetAmount);
    const nextVal = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    const targetSnapshotId = selectedValuationRaw.id;
    const targetSnapshotDate = selectedValuationRaw.date;

    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).map((v) => {
              if (v.id !== targetSnapshotId) return v;
              const nextAssetDates: Record<string, string> = { ...(v.assetDates ?? {}) };
              nextAssetDates[assetId] = targetSnapshotDate;
              return {
                ...v,
                values: {
                  ...v.values,
                  [assetId]: nextVal,
                },
                assetDates: nextAssetDates,
              };
            }),
          },
          accounts,
          institutionActiveRanges
        ),
      `Update balance on ${targetSnapshotDate}`
    );

    setEditingInlineAssetId(null);
    setInlineAssetAmount('');
  };

  const handleDeleteAssetValuationValue = (valuationId: string, assetId: string) => {
    const assetName = portfolio.assets.find((a) => a.id === assetId)?.name ?? 'asset';
    const valDate = valuations.find((v) => v.id === valuationId)?.date ?? '';
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).map((v) => {
              if (v.id !== valuationId) return v;
              if (!Object.prototype.hasOwnProperty.call(v.values, assetId)) return v;
              const nextValues = { ...v.values };
              delete nextValues[assetId];
              const nextAssetDates = v.assetDates ? { ...v.assetDates } : undefined;
              if (nextAssetDates) {
                delete nextAssetDates[assetId];
              }
              return {
                ...v,
                values: nextValues,
                ...(nextAssetDates && Object.keys(nextAssetDates).length > 0
                  ? { assetDates: nextAssetDates }
                  : { assetDates: undefined }),
              };
            }),
          },
          accounts,
          institutionActiveRanges
        ),
      `Remove out-of-range value for "${assetName}" on ${valDate}`
    );
    if (editingInlineAssetId === assetId) {
      setEditingInlineAssetId(null);
      setInlineAssetAmount('');
    }
  };

  const startInlineNoteEdit = (val: FirePortfolioValuation) => {
    setEditingInlineNoteValId(val.id);
    setInlineNoteDraft(val.note ?? '');
  };

  const cancelInlineNoteEdit = () => {
    setEditingInlineNoteValId(null);
    setInlineNoteDraft('');
  };

  const commitInlineNoteEdit = (valId: string) => {
    const trimmed = inlineNoteDraft.trim();
    const targetVal = valuations.find((v) => v.id === valId);
    onUpdatePortfolio(
      (prev) => ({
        ...prev,
        valuations: (prev.valuations ?? []).map((v) =>
          v.id === valId
            ? {
                ...v,
                ...(trimmed ? { note: trimmed } : { note: undefined }),
              }
            : v
        ),
      }),
      `Update note for ${targetVal?.date ?? 'valuation'}`
    );
    setEditingInlineNoteValId(null);
    setInlineNoteDraft('');
  };

  const valFormAssetsInfo = useMemo(() => {
    const refDate = draftValDate || getTodayIsoDate();
    const activeAssets: FirePortfolioAsset[] = [];
    let hiddenCount = 0;
    for (const asset of valuationSortedAssets) {
      const linkedAcct = asset.accountId ? accountById.get(asset.accountId) : undefined;
      const isActive = linkedAcct
        ? isAccountActiveOnDate(linkedAcct, refDate, institutionActiveRanges)
        : true;
      if (isActive) {
        activeAssets.push(asset);
      } else {
        hiddenCount += 1;
      }
    }
    return {
      refDate,
      assetsToShow: showInactiveAssetsInValForm ? valuationSortedAssets : activeAssets,
      activeCount: activeAssets.length,
      hiddenCount,
    };
  }, [
    accountById,
    draftValDate,
    institutionActiveRanges,
    showInactiveAssetsInValForm,
    valuationSortedAssets,
  ]);

  const valViewAssetsInfo = useMemo(() => {
    if (!selectedValuationPoint) {
      return {
        assetsToShow: [] as FirePortfolioAsset[],
        hiddenCount: 0,
        shownCount: 0,
      };
    }
    const nonClosed: FirePortfolioAsset[] = [];
    const visible: FirePortfolioAsset[] = [];
    let hiddenCount = 0;
    for (const asset of valuationSortedAssets) {
      const val = selectedValuationPoint.assetValues[asset.id] ?? 0;
      const compareVal = compareValuationPoint?.assetValues[asset.id] ?? 0;
      const hasRawEntry = Boolean(
        selectedValuationRaw &&
          Object.prototype.hasOwnProperty.call(selectedValuationRaw.values, asset.id)
      );
      const linkedAcct = asset.accountId ? accountById.get(asset.accountId) : undefined;
      const activeStatus = linkedAcct
        ? getEffectiveAccountActiveStatus(
            linkedAcct,
            selectedValuationPoint.date,
            institutionActiveRanges
          )
        : null;
      const isOutOfRangeWithRecordedEntry = Boolean(
        hasRawEntry && activeStatus && !activeStatus.isActive
      );
      if (activeStatus?.status === 'inactive' && !hasRawEntry) {
        continue;
      }
      nonClosed.push(asset);
      const isActive = activeStatus ? activeStatus.isActive : true;
      if (val > 0 || compareVal > 0 || isActive || isOutOfRangeWithRecordedEntry) {
        visible.push(asset);
      } else {
        hiddenCount += 1;
      }
    }
    return {
      assetsToShow: showInactiveAssetsInValView ? nonClosed : visible,
      hiddenCount,
      shownCount: visible.length,
    };
  }, [
    accountById,
    compareValuationPoint,
    institutionActiveRanges,
    selectedValuationPoint,
    selectedValuationRaw,
    showInactiveAssetsInValView,
    valuationSortedAssets,
  ]);

  const valViewAccountGroups = useMemo(() => {
    if (!selectedValuationPoint) return [];

    interface ValAssetRow {
      asset: FirePortfolioAsset;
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

    interface ValAccountGroup {
      key: string;
      accountLabel: string;
      institution: string;
      typeLabel: string;
      ownerId: string | null;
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

    const groupMap = new Map<string, ValAccountGroup>();

    for (const asset of valViewAssetsInfo.assetsToShow) {
      const val = Math.max(0, selectedValuationPoint.assetValues[asset.id] ?? 0);
      const prevVal = prevValuationPoint
        ? Math.max(0, prevValuationPoint.assetValues[asset.id] ?? 0)
        : null;
      const compareVal = compareValuationPoint
        ? Math.max(0, compareValuationPoint.assetValues[asset.id] ?? 0)
        : null;
      const diff = compareVal !== null ? val - compareVal : null;
      const diffPct =
        compareVal !== null && compareVal > 0 && diff !== null ? (diff / compareVal) * 100 : null;
      const sharePct =
        selectedValuationPoint.totalBalance > 0
          ? (val / selectedValuationPoint.totalBalance) * 100
          : 0;

      const linkedAcct = asset.accountId ? accountById.get(asset.accountId) : undefined;
      const activeStatus = linkedAcct
        ? getEffectiveAccountActiveStatus(
            linkedAcct,
            selectedValuationPoint.date,
            institutionActiveRanges
          )
        : null;
      const inactiveHint =
        activeStatus && !activeStatus.isActive
          ? `${activeStatus.source === 'institution' ? 'FI ' : ''}${
              formatShortActiveStatusLabel(
                activeStatus.status,
                activeStatus.activeFrom,
                activeStatus.activeTo
              ) ?? 'Inactive'
            }`
          : null;

      let isNotCurrent = false;
      let staleLabel: string | null = null;
      let isOutOfRangeRecorded = false;
      let outOfRangeRecordedVal: number | null = null;

      if (selectedValuationRaw) {
        const hasEntry = Object.prototype.hasOwnProperty.call(
          selectedValuationRaw.values,
          asset.id
        );
        const isActiveOnDate = isAssetActiveOnDate(
          asset,
          selectedValuationPoint.date,
          accountById,
          institutionActiveRanges
        );
        if (hasEntry && !isActiveOnDate) {
          isOutOfRangeRecorded = true;
          const rawStored = selectedValuationRaw.values[asset.id];
          outOfRangeRecordedVal = Number.isFinite(rawStored) ? Math.max(0, rawStored) : 0;
        } else if (!hasEntry && isActiveOnDate) {
          isNotCurrent = true;
          staleLabel = 'Not recorded';
        } else if (hasEntry && isActiveOnDate) {
          const explicitDate = selectedValuationRaw.assetDates?.[asset.id];
          if (explicitDate && explicitDate !== selectedValuationPoint.date && (val > 0 || !inactiveHint)) {
            isNotCurrent = true;
            staleLabel = `From ${explicitDate}`;
          } else if (
            prevValuationPoint !== null &&
            val > 0 &&
            prevVal !== null &&
            Math.abs(val - prevVal) < 0.5
          ) {
            let earliestDate = prevValuationPoint.date;
            for (let i = selectedValuationIndex - 1; i >= 0; i -= 1) {
              const pt = fullTimeline[i];
              const ptVal = Math.max(0, pt.assetValues[asset.id] ?? 0);
              if (Math.abs(ptVal - val) < 0.5) {
                earliestDate = pt.date;
              } else {
                break;
              }
            }
            isNotCurrent = true;
            staleLabel = `From ${earliestDate}`;
          }
        }
      }

      const institution = (
        linkedAcct?.institution ||
        asset.institution ||
        'Unassigned Institution'
      ).trim();
      const resolvedOwnerId = linkedAcct?.ownerId ?? asset.ownerId ?? null;
      const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people);
      const typeLabel = getPortfolioAssetTypeLabel(
        linkedAcct ? mapAccountToPortfolioAssetType(linkedAcct) : asset.type
      );
      const accountLabel = linkedAcct?.name?.trim() || typeLabel;
      const key = linkedAcct
        ? `acct:${linkedAcct.id}`
        : `inst:${institution}|type:${asset.type}|owner:${ownerLabel}`;

      let group = groupMap.get(key);
      if (!group) {
        group = {
          key,
          accountLabel,
          institution,
          typeLabel,
          ownerId: resolvedOwnerId,
          ownerLabel,
          total: 0,
          prevTotal: compareValuationPoint ? 0 : null,
          diff: null,
          diffPct: null,
          sharePct: 0,
          inactiveHint,
          staleCount: 0,
          outOfRangeCount: 0,
          assets: [],
        };
        groupMap.set(key, group);
      }

      group.total += val;
      if (group.prevTotal !== null && compareVal !== null) {
        group.prevTotal += compareVal;
      }
      if (isNotCurrent) {
        group.staleCount += 1;
      }
      if (isOutOfRangeRecorded) {
        group.outOfRangeCount += 1;
      }
      group.assets.push({
        asset,
        val,
        prevVal,
        diff,
        diffPct,
        sharePct,
        inactiveHint,
        isNotCurrent,
        staleLabel,
        isOutOfRangeRecorded,
        outOfRangeRecordedVal,
      });
    }

    return Array.from(groupMap.values())
      .map((group) => {
        group.assets.sort((a, b) =>
          a.asset.name.localeCompare(b.asset.name, undefined, { sensitivity: 'base' })
        );
        group.sharePct =
          selectedValuationPoint.totalBalance > 0
            ? (group.total / selectedValuationPoint.totalBalance) * 100
            : 0;
        if (group.prevTotal !== null) {
          group.diff = group.total - group.prevTotal;
          group.diffPct =
            group.prevTotal > 0 ? (group.diff / group.prevTotal) * 100 : null;
        }
        return group;
      })
      .sort(
        (a, b) =>
          a.institution.localeCompare(b.institution, undefined, { sensitivity: 'base' }) ||
          a.accountLabel.localeCompare(b.accountLabel, undefined, { sensitivity: 'base' }) ||
          a.ownerLabel.localeCompare(b.ownerLabel, undefined, { sensitivity: 'base' })
      );
  }, [
    accountById,
    compareValuationPoint,
    fullTimeline,
    institutionActiveRanges,
    people,
    prevValuationPoint,
    selectedValuationIndex,
    selectedValuationPoint,
    selectedValuationRaw,
    valViewAssetsInfo.assetsToShow,
  ]);

  const valViewFiGroups = useMemo(() => {
    if (!selectedValuationPoint) return [];

    type AccountGroup = (typeof valViewAccountGroups)[number];
    interface ValFiGroup {
      institution: string;
      total: number;
      prevTotal: number | null;
      diff: number | null;
      diffPct: number | null;
      sharePct: number;
      staleCount: number;
      outOfRangeCount: number;
      accounts: AccountGroup[];
    }

    const fiMap = new Map<string, ValFiGroup>();
    for (const acct of valViewAccountGroups) {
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
      .sort((a, b) =>
        a.institution.localeCompare(b.institution, undefined, { sensitivity: 'base' })
      );
  }, [compareValuationPoint, selectedValuationPoint, valViewAccountGroups]);

  const valViewStaleCount = useMemo(
    () => valViewFiGroups.reduce((sum, fi) => sum + fi.staleCount, 0),
    [valViewFiGroups]
  );

  const valViewOutOfRangeCount = useMemo(
    () => valViewFiGroups.reduce((sum, fi) => sum + fi.outOfRangeCount, 0),
    [valViewFiGroups]
  );

  const snapshotListStatsById = useMemo(() => {
    const valById = new Map(valuations.map((v) => [v.id, v]));
    const stats = new Map<string, { assetCount: number; staleCount: number }>();

    for (let idx = 0; idx < fullTimeline.length; idx += 1) {
      const pt = fullTimeline[idx];
      const prevPt = idx > 0 ? fullTimeline[idx - 1] : null;
      const rawVal = valById.get(pt.id) ?? null;

      let staleCount = 0;
      for (const asset of valuationSortedAssets) {
        const val = Math.max(0, pt.assetValues[asset.id] ?? 0);
        const prevVal = prevPt ? Math.max(0, prevPt.assetValues[asset.id] ?? 0) : null;
        const isActiveOnDate = isAssetActiveOnDate(
          asset,
          pt.date,
          accountById,
          institutionActiveRanges
        );
        if (!isActiveOnDate) {
          continue;
        }

        if (rawVal) {
          const hasEntry = Object.prototype.hasOwnProperty.call(rawVal.values, asset.id);
          if (!hasEntry) {
            staleCount += 1;
          } else {
            const explicitDate = rawVal.assetDates?.[asset.id];
            if (explicitDate && explicitDate !== pt.date) {
              staleCount += 1;
            } else if (
              prevPt !== null &&
              val > 0 &&
              prevVal !== null &&
              Math.abs(val - prevVal) < 0.5
            ) {
              staleCount += 1;
            }
          }
        }
      }

      stats.set(pt.id, {
        assetCount: pt.recordedAssetCount,
        staleCount,
      });
    }

    return stats;
  }, [accountById, fullTimeline, institutionActiveRanges, valuationSortedAssets, valuations]);

  const areAllValAccountsExpanded =
    valViewAccountGroups.length > 0 &&
    collapsedValFis.size === 0 &&
    valViewAccountGroups.every((g) => expandedValAccounts.has(g.key));

  const toggleValFi = (institution: string) => {
    setCollapsedValFis((prev) => {
      const next = new Set(prev);
      if (next.has(institution)) next.delete(institution);
      else next.add(institution);
      return next;
    });
  };

  const toggleValAccount = (accountKey: string) => {
    setExpandedValAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(accountKey)) next.delete(accountKey);
      else next.add(accountKey);
      return next;
    });
  };

  const handleToggleAllValAccounts = () => {
    if (areAllValAccountsExpanded) {
      setExpandedValAccounts(new Set());
      setCollapsedValFis(new Set());
    } else {
      setCollapsedValFis(new Set());
      setExpandedValAccounts(new Set(valViewAccountGroups.map((g) => g.key)));
    }
  };

  const handleToggleAllValAccountsForFi = (fiGroup: (typeof valViewFiGroups)[number]) => {
    const isFiCollapsed = collapsedValFis.has(fiGroup.institution);
    const areAllFiExpanded =
      !isFiCollapsed &&
      fiGroup.accounts.length > 0 &&
      fiGroup.accounts.every((g) => expandedValAccounts.has(g.key));

    if (areAllFiExpanded) {
      setExpandedValAccounts((prev) => {
        const next = new Set(prev);
        for (const g of fiGroup.accounts) {
          next.delete(g.key);
        }
        return next;
      });
    } else {
      setCollapsedValFis((prev) => {
        const next = new Set(prev);
        next.delete(fiGroup.institution);
        return next;
      });
      setExpandedValAccounts((prev) => {
        const next = new Set(prev);
        for (const g of fiGroup.accounts) {
          next.add(g.key);
        }
        return next;
      });
    }
  };

  const handleSaveValuationForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftValDate || !/^\d{4}-\d{2}-\d{2}$/.test(draftValDate)) return;

    const shownIds = new Set(valFormAssetsInfo.assetsToShow.map((a) => a.id));
    const values: Record<string, number> = {};
    const assetDates: Record<string, string> = {};
    const priorSorted = sortValuationsAsc(portfolio.valuations).filter((v) => v.date < draftValDate);
    const seedSource = priorSorted.length > 0 ? priorSorted[priorSorted.length - 1] : null;

    for (const asset of portfolio.assets) {
      if (shownIds.has(asset.id)) {
        const raw = Number(draftValAmounts[asset.id]);
        const nextAmt = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
        values[asset.id] = nextAmt;
        if (
          seedSource &&
          Object.prototype.hasOwnProperty.call(seedSource.values, asset.id) &&
          Math.abs(nextAmt - seedSource.values[asset.id]) < 0.5
        ) {
          const priorDt = seedSource.assetDates?.[asset.id] ?? seedSource.date;
          if (priorDt !== draftValDate) {
            assetDates[asset.id] = priorDt;
          }
        } else {
          assetDates[asset.id] = draftValDate;
        }
      }
    }

    const trimmedNote = draftValNote.trim();
    const newVal: FirePortfolioValuation = {
      id: generateId('val'),
      date: draftValDate,
      values,
      ...(Object.keys(assetDates).length > 0 ? { assetDates } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: [...(prev.valuations ?? []), newVal],
          },
          accounts,
          institutionActiveRanges
        ),
      `Capture valuation for ${draftValDate}`
    );
    setSelectedValuationId(newVal.id);
    setCompareValuationId(null);
    setValuationPanelMode('view');
  };

  const handleDeleteValuation = (id: string) => {
    const target = valuations.find((v) => v.id === id);
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).filter((v) => v.id !== id),
          },
          accounts,
          institutionActiveRanges
        ),
      `Delete valuation ${target?.date ?? ''}`
    );
    if (selectedValuationId === id) {
      setSelectedValuationId(null);
      setCompareValuationId(null);
    } else if (compareValuationId === id) {
      setCompareValuationId(null);
    }
    setEditingInlineAssetId(null);
    setEditingInlineNoteValId(null);
    setValuationPanelMode('view');
  };

  const totalGrowthAmount =
    firstPoint && latestPoint && fullTimeline.length > 1
      ? latestPoint.totalBalance - firstPoint.totalBalance
      : null;
  const totalGrowthPct =
    totalGrowthAmount !== null && firstPoint && firstPoint.totalBalance > 0
      ? (totalGrowthAmount / firstPoint.totalBalance) * 100
      : null;

  const assetsWithAllocationsCount = useMemo(
    () => portfolio.assets.filter((a) => (a.allocations?.length ?? 0) > 0).length,
    [portfolio.assets]
  );

  const portfolioTabs = useMemo<ReadonlyArray<SubpageTabItem<FirePortfolioSubTab>>>(() => {
    const needsAssets =
      portfolio.assets.length === 0 && !(accounts.length > 0 && summary.totalBalance > 0);
    const needsAllocations = portfolio.assets.length > 0 && assetsWithAllocationsCount === 0;
    return PORTFOLIO_TABS.map((tab) => {
      if (tab.id === 'assets' && needsAssets) {
        return { ...tab, todo: true, todoLabel: 'Add institutions, accounts & asset balances' };
      }
      if (tab.id === 'assets' && needsAllocations) {
        return { ...tab, todo: true, todoLabel: 'Classify asset classes for holdings' };
      }
      return tab;
    });
  }, [accounts.length, assetsWithAllocationsCount, portfolio.assets.length, summary.totalBalance]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
            Portfolio
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track multi-institution balances over time, classify holdings, and see how your allocation shifts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="whitespace-nowrap">As of</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {portfolio.asOfDate}
            </span>
          </span>

          {portfolio.assets.length > 0 && (
            <button
              type="button"
              onClick={openCaptureValuationInline}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Capture Valuation
            </button>
          )}
        </div>
      </div>

      {/* Subpage Tabs */}
      <SubpageTabs
        ariaLabel="Portfolio sections"
        tabs={portfolioTabs}
        activeId={activeSubTab}
        onSelect={setActiveSubTab}
      />

      {/* Empty State when no assets exist on Overview */}
      {activeSubTab === 'overview' && portfolio.assets.length === 0 && (
        <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No portfolio assets recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add your Canadian accounts (RRSP, TFSA, RESP, Non-Registered, Cash &amp; Savings, Term Deposits), classify asset &amp; optional geography mix, and capture dated valuations to track growth over time.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openAddAssetModal()}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Asset
            </button>
          </div>
        </section>
      )}

      {/* ================= OVERVIEW TAB ================= */}
      {activeSubTab === 'overview' && portfolio.assets.length > 0 && (
        <div className="space-y-4">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total Portfolio
              </p>
              <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50 mt-0.5">
                {fmt(summary.totalBalance)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {summary.asOfDate}
              </p>
            </div>

            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Change Since Start
              </p>
              {totalGrowthAmount !== null ? (
                <>
                  <p
                    className={`font-mono tabular-nums font-bold text-lg mt-0.5 inline-flex items-center gap-1 ${
                      totalGrowthAmount >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {totalGrowthAmount >= 0 ? (
                      <ArrowUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ArrowDown className="w-4 h-4 shrink-0" />
                    )}
                    {fmt(Math.abs(totalGrowthAmount))}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {totalGrowthPct !== null
                      ? `${totalGrowthPct >= 0 ? '+' : ''}${totalGrowthPct.toFixed(1)}% since ${firstPoint?.date}`
                      : `Since ${firstPoint?.date}`}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-mono tabular-nums font-bold text-lg text-slate-400 dark:text-slate-500 mt-0.5">
                    —
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Capture another date to track change
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Shared Granularity & Dimension Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 tracking-tight">
              Allocation Over Time
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {summary.hasGeographyAllocations && (
                <div
                  role="group"
                  aria-label="Allocation breakdown dimension"
                  className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => setOverviewDimension('assetClass')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      effectiveOverviewDimension === 'assetClass'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Asset Class
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewDimension('geography')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      effectiveOverviewDimension === 'geography'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Geography
                  </button>
                </div>
              )}

              <div
                role="group"
                aria-label="Timeline granularity"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setChartGranularity('annual')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    chartGranularity === 'annual'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Annual
                </button>
                <button
                  type="button"
                  onClick={() => setChartGranularity('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    chartGranularity === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  All Dates ({fullTimeline.length})
                </button>
              </div>
            </div>
          </div>

          {/* Asset Class / Geography Mix Chart */}
          <AssetClassRatioChart
            points={activeSeries}
            assetClasses={STANDARD_ASSET_CLASSES}
            granularity={chartGranularity}
            currency={currency}
            mode={effectiveOverviewDimension}
          />

          {/* Breakdown Pie Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
            <PortfolioBreakdownPieCard
              title="By Asset Class"
              className="xl:col-span-2"
              items={summary.byAssetClass.map((group) => ({
                key: group.key,
                label: group.label,
                total: group.total,
                pct: group.pct,
                color: group.color || '#4F46E5',
              }))}
              currency={currency}
              emptyText="Assign asset classes in Assets to see your mix."
              headerRight={
                <button
                  type="button"
                  onClick={() => setActiveSubTab('assets')}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Manage
                </button>
              }
            />

            <PortfolioBreakdownPieCard
              title="By Geography"
              className="xl:col-span-2"
              items={
                summary.hasGeographyAllocations
                  ? summary.byGeography.map((group) => ({
                      key: group.key,
                      label: group.label,
                      total: group.total,
                      pct: group.pct,
                      color: group.color || UNSPECIFIED_GEOGRAPHY_COLOR,
                    }))
                  : []
              }
              currency={currency}
              emptyText="Optional: assign regional splits per asset."
              headerRight={
                <button
                  type="button"
                  onClick={() => setActiveSubTab('assets')}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {summary.hasGeographyAllocations ? 'Manage' : 'Add'}
                </button>
              }
            />

            <PortfolioBreakdownPieCard
              title="By Account Type"
              className="xl:col-span-2"
              items={summary.byType.map((group) => ({
                key: group.key,
                label: group.label,
                total: group.total,
                pct: group.pct,
                count: group.count,
              }))}
              currency={currency}
              palette="accountType"
            />

            <PortfolioBreakdownPieCard
              title="By Financial Institution"
              className="xl:col-span-3"
              items={summary.byInstitution.map((group) => ({
                key: group.key,
                label: group.label,
                total: group.total,
                pct: group.pct,
                count: group.count,
              }))}
              currency={currency}
              palette="institution"
            />

            <PortfolioBreakdownPieCard
              title="By Account Owner"
              className="md:col-span-2 xl:col-span-3"
              items={summary.byOwner.map((group) => ({
                key: group.key,
                label: group.label,
                total: group.total,
                pct: group.pct,
                count: group.count,
                color:
                  group.key === '__joint__'
                    ? JOINT_OWNER_COLOR
                    : getPersonColor(
                        people.find((p) => p.id === group.key),
                        people
                      ),
              }))}
              currency={currency}
              palette="owner"
              emptyText="Assign owners to accounts to see ownership breakdown."
              headerRight={
                <button
                  type="button"
                  onClick={() => onGoToPeopleAccounts('people')}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Manage
                </button>
              }
            />
          </div>

          {/* Annual Assets & Asset Class / Geography Split (one table per year) */}
          {(() => {
            const isGeoTable = effectiveOverviewDimension === 'geography';
            const tableColumns = isGeoTable ? STANDARD_GEOGRAPHIES : STANDARD_ASSET_CLASSES;
            const tableHasRemainder = isGeoTable
              ? hasUnspecifiedGeoInSelectedYear
              : hasUnallocatedInSelectedYear;
            const remainderLabel = isGeoTable ? 'Unspecified' : 'Unallocated';
            const remainderColor = isGeoTable
              ? UNSPECIFIED_GEOGRAPHY_COLOR
              : UNALLOCATED_ASSET_CLASS_COLOR;

            return (
              <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
                <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {isGeoTable
                        ? 'Annual Assets & Geography Split'
                        : 'Annual Assets & Asset Class Split'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Values in whole {currency} (symbols omitted for compact reading).{' '}
                      {isGeoTable
                        ? "Geography allocations apply current regional ratios to each year's balance."
                        : "Asset class allocations apply current ratios to each year's balance."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {summary.hasGeographyAllocations && (
                      <div
                        role="group"
                        aria-label="Annual table split dimension"
                        className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => setOverviewDimension('assetClass')}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            !isGeoTable
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Class
                        </button>
                        <button
                          type="button"
                          onClick={() => setOverviewDimension('geography')}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            isGeoTable
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Geography
                        </button>
                      </div>
                    )}

                    <div
                      role="group"
                      aria-label="Allocation display format"
                      className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
                    >
                      {(['both', 'pct', 'amount'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSplitDisplayMode(m)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            splitDisplayMode === m
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {m === 'both' ? '$ + %' : m === 'pct' ? '%' : '$'}
                        </button>
                      ))}
                    </div>

                    {groupedSelectedYearAssetRows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleAllOverviewRows}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        {areAllOverviewAccountsExpanded ? (
                          <>
                            <ChevronRight className="w-3 h-3" />
                            Collapse accounts
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3 h-3" />
                            Expand all
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {annualSeries.length === 0 || !selectedAnnualPoint ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No annual valuation snapshots recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Year Switcher Tabs & Selected Year Summary */}
                    <div className="px-4 py-1.5 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                      <div
                        role="tablist"
                        aria-label="Annual snapshot year"
                        className="flex items-center gap-1 overflow-x-auto pb-0.5 md:pb-0"
                      >
                        {annualSeries.map((pt) => {
                          const isActive = pt.year === selectedAnnualPoint.year;
                          return (
                            <button
                              key={pt.year}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setSelectedAnnualYear(pt.year)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                                isActive
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                              }`}
                            >
                              {pt.year}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums shrink-0">
                        <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                          As of {selectedAnnualPoint.date}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {fmt(selectedAnnualPoint.totalBalance)}
                        </span>
                        {selectedAnnualPoint.deltaAmount !== null && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                              selectedAnnualPoint.deltaAmount >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {selectedAnnualPoint.deltaAmount >= 0 ? (
                              <ArrowUp className="w-3 h-3 shrink-0" />
                            ) : (
                              <ArrowDown className="w-3 h-3 shrink-0" />
                            )}
                            {fmt(Math.abs(selectedAnnualPoint.deltaAmount))}
                            {selectedAnnualPoint.deltaPct !== null && (
                              <span className="ml-0.5">
                                ({selectedAnnualPoint.deltaPct >= 0 ? '+' : ''}
                                {selectedAnnualPoint.deltaPct.toFixed(1)}%)
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      role="tabpanel"
                      aria-label={`${selectedAnnualPoint.year} assets by ${
                        isGeoTable ? 'geography' : 'asset class'
                      }`}
                      className="overflow-x-auto"
                    >
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <th
                              rowSpan={splitDisplayMode === 'both' ? 2 : 1}
                              className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-left align-middle whitespace-nowrap border-r border-slate-200 dark:border-slate-800 min-w-[180px]"
                            >
                              Asset
                            </th>
                            <th
                              rowSpan={splitDisplayMode === 'both' ? 2 : 1}
                              className="bg-blue-100/75 dark:bg-blue-950/55 px-3 py-1.5 text-right align-middle whitespace-nowrap text-blue-950 dark:text-blue-100 border-r border-blue-200 dark:border-blue-800/80 min-w-[96px]"
                            >
                              Balance
                            </th>

                            {tableColumns.map((col) => (
                              <th
                                key={col.id}
                                colSpan={splitDisplayMode === 'both' ? 2 : 1}
                                className={`px-3 py-1.5 whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${
                                  splitDisplayMode === 'both'
                                    ? 'text-center min-w-[132px]'
                                    : 'text-right min-w-[96px]'
                                }`}
                              >
                                <span
                                  className={`inline-flex items-center gap-1.5 ${
                                    splitDisplayMode === 'both' ? 'justify-center' : 'justify-end'
                                  }`}
                                >
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: col.color }}
                                  />
                                  <span>{col.name}</span>
                                </span>
                              </th>
                            ))}

                            {tableHasRemainder && (
                              <th
                                colSpan={splitDisplayMode === 'both' ? 2 : 1}
                                className={`px-3 py-1.5 whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${
                                  splitDisplayMode === 'both'
                                    ? 'text-center min-w-[132px]'
                                    : 'text-right min-w-[96px]'
                                }`}
                              >
                                <span
                                  className={`inline-flex items-center gap-1.5 ${
                                    splitDisplayMode === 'both' ? 'justify-center' : 'justify-end'
                                  }`}
                                >
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: remainderColor }}
                                  />
                                  <span>{remainderLabel}</span>
                                </span>
                              </th>
                            )}
                          </tr>

                          {splitDisplayMode === 'both' && (
                            <tr className="bg-slate-50/50 dark:bg-slate-900/25 border-b border-slate-200 dark:border-slate-800 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {tableColumns.map((col) => (
                                <React.Fragment key={`${col.id}-sub`}>
                                  <th className="pl-2.5 pr-1.5 py-0.5 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80">
                                    {currency}
                                  </th>
                                  <th className="pl-1.5 pr-2.5 py-0.5 text-right whitespace-nowrap">
                                    %
                                  </th>
                                </React.Fragment>
                              ))}
                              {tableHasRemainder && (
                                <>
                                  <th className="pl-2.5 pr-1.5 py-0.5 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80">
                                    {currency}
                                  </th>
                                  <th className="pl-1.5 pr-2.5 py-0.5 text-right whitespace-nowrap">
                                    %
                                  </th>
                                </>
                              )}
                            </tr>
                          )}
                        </thead>

                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                          {groupedSelectedYearAssetRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={
                                  2 +
                                  (tableColumns.length + (tableHasRemainder ? 1 : 0)) *
                                    (splitDisplayMode === 'both' ? 2 : 1)
                                }
                                className="px-3 py-4 text-center font-sans text-xs text-slate-400 dark:text-slate-500"
                              >
                                No assets tracked yet.
                              </td>
                            </tr>
                          ) : (
                            groupedSelectedYearAssetRows.map((fiGroup) => {
                              const renderSplitCells = (
                                keyPrefix: string,
                                amount: number,
                                pct: number,
                                isUnalloc: boolean,
                                emphasis: 'fi' | 'acct' | 'asset'
                              ) => {
                                const isZero = isUnalloc
                                  ? amount <= 0.5
                                  : amount <= 0.5 && pct <= 0.05;
                                const amtClass =
                                  emphasis === 'fi'
                                    ? 'text-slate-900 dark:text-slate-100 font-semibold'
                                    : emphasis === 'acct'
                                    ? 'text-slate-800 dark:text-slate-200 font-medium'
                                    : isUnalloc
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : 'text-slate-900 dark:text-slate-100 font-medium';

                                if (splitDisplayMode === 'both') {
                                  return (
                                    <React.Fragment key={keyPrefix}>
                                      <td className="pl-2.5 pr-1.5 py-1 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80">
                                        {isZero ? (
                                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                                            —
                                          </span>
                                        ) : (
                                          <span className={amtClass}>{fmtNum(amount)}</span>
                                        )}
                                      </td>
                                      <td className="pl-1.5 pr-2.5 py-1 text-right whitespace-nowrap text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                        {isZero ? '' : `${pct.toFixed(1)}%`}
                                      </td>
                                    </React.Fragment>
                                  );
                                }

                                return (
                                  <td
                                    key={keyPrefix}
                                    className="px-3 py-1 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80"
                                  >
                                    {isZero ? (
                                      <span className="text-slate-400 dark:text-slate-500 font-normal">
                                        —
                                      </span>
                                    ) : splitDisplayMode === 'pct' ? (
                                      <span className={amtClass}>{pct.toFixed(1)}%</span>
                                    ) : (
                                      <span className={amtClass}>{fmtNum(amount)}</span>
                                    )}
                                  </td>
                                );
                              };

                              const isFiCollapsed = collapsedOverviewFis.has(fiGroup.institution);

                              return (
                                <React.Fragment key={fiGroup.institution}>
                                  {/* Financial Institution Group Row */}
                                  <tr
                                    onClick={() => toggleOverviewFi(fiGroup.institution)}
                                    className="bg-slate-100/80 dark:bg-slate-800/65 hover:bg-slate-200/70 dark:hover:bg-slate-800/85 font-semibold cursor-pointer transition-colors"
                                  >
                                    <td className="sticky left-0 z-10 bg-slate-100 dark:bg-[#1E272E] px-2.5 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
                                      <div className="inline-flex items-center gap-1 text-slate-900 dark:text-slate-50">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleOverviewFi(fiGroup.institution);
                                          }}
                                          aria-expanded={!isFiCollapsed}
                                          aria-label={`${isFiCollapsed ? 'Expand' : 'Collapse'} ${fiGroup.institution}`}
                                          className="p-0.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700/70 text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
                                        >
                                          {isFiCollapsed ? (
                                            <ChevronRight className="w-3.5 h-3.5" />
                                          ) : (
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                        <Landmark className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                                        <span>{fiGroup.institution}</span>
                                        {isFiCollapsed && (
                                          <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                            ({fiGroup.subgroups.length})
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="bg-blue-100/55 dark:bg-blue-950/45 px-3 py-1 text-right whitespace-nowrap font-semibold text-slate-950 dark:text-white border-r border-blue-200/90 dark:border-blue-800/70">
                                      {fiGroup.total > 0 ? fmtNum(fiGroup.total) : '—'}
                                    </td>
                                    {tableColumns.map((col) => {
                                      const entry = (isGeoTable
                                        ? fiGroup.byGeo[col.id]
                                        : fiGroup.byClass[col.id]) ?? { amount: 0, pct: 0 };
                                      return renderSplitCells(
                                        `${fiGroup.institution}-${col.id}`,
                                        entry.amount,
                                        entry.pct,
                                        false,
                                        'fi'
                                      );
                                    })}
                                    {tableHasRemainder &&
                                      renderSplitCells(
                                        `${fiGroup.institution}-unalloc`,
                                        isGeoTable
                                          ? fiGroup.unspecifiedGeoAmount
                                          : fiGroup.unallocatedAmount,
                                        isGeoTable
                                          ? fiGroup.unspecifiedGeoPct
                                          : fiGroup.unallocatedPct,
                                        true,
                                        'fi'
                                      )}
                                  </tr>

                                  {/* Account / Owner Subgroups */}
                                  {!isFiCollapsed &&
                                    fiGroup.subgroups.map((sub) => {
                                      const acctCompositeKey = `${fiGroup.institution}::${sub.key}`;
                                      const isAcctExpanded =
                                        expandedOverviewAccounts.has(acctCompositeKey);

                                      return (
                                        <React.Fragment key={acctCompositeKey}>
                                          <tr
                                            onClick={() => toggleOverviewAccount(acctCompositeKey)}
                                            className="bg-slate-50/80 dark:bg-slate-800/30 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                                          >
                                            <td className="sticky left-0 z-10 bg-slate-50 dark:bg-[#192127] pl-4 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
                                              <div className="inline-flex items-center gap-1">
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleOverviewAccount(acctCompositeKey);
                                                  }}
                                                  aria-expanded={isAcctExpanded}
                                                  aria-label={`${isAcctExpanded ? 'Collapse' : 'Expand'} ${sub.accountLabel} assets`}
                                                  className="p-0.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700/70 text-slate-400 dark:text-slate-500 shrink-0 cursor-pointer"
                                                >
                                                  {isAcctExpanded ? (
                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                  ) : (
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                  )}
                                                </button>
                                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                                  {sub.accountLabel}
                                                </span>
                                                {sub.ownerLabel && (
                                                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                                    <span>·</span>
                                                    <PersonIcon
                                                      personId={sub.ownerId}
                                                      people={people}
                                                      className="w-2.5 h-2.5 shrink-0"
                                                      showJointIcon
                                                    />
                                                    <span>{sub.ownerLabel}</span>
                                                  </span>
                                                )}
                                                {!isAcctExpanded && sub.rows.length > 0 && (
                                                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                                    ({sub.rows.length})
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                            <td className="bg-blue-50/75 dark:bg-blue-950/35 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70">
                                              {sub.total > 0 ? fmtNum(sub.total) : '—'}
                                            </td>
                                            {tableColumns.map((col) => {
                                              const entry = (isGeoTable
                                                ? sub.byGeo[col.id]
                                                : sub.byClass[col.id]) ?? {
                                                amount: 0,
                                                pct: 0,
                                              };
                                              return renderSplitCells(
                                                `${sub.key}-${col.id}`,
                                                entry.amount,
                                                entry.pct,
                                                false,
                                                'acct'
                                              );
                                            })}
                                            {tableHasRemainder &&
                                              renderSplitCells(
                                                `${sub.key}-unalloc`,
                                                isGeoTable
                                                  ? sub.unspecifiedGeoAmount
                                                  : sub.unallocatedAmount,
                                                isGeoTable
                                                  ? sub.unspecifiedGeoPct
                                                  : sub.unallocatedPct,
                                                true,
                                                'acct'
                                              )}
                                          </tr>

                                          {/* Individual Asset Rows */}
                                          {isAcctExpanded &&
                                            sub.rows.map((row) => (
                                              <tr
                                                key={row.asset.id}
                                                className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                                              >
                                                <td className="sticky left-0 z-10 bg-white dark:bg-[#161D22] group-hover:bg-slate-50 dark:group-hover:bg-[#1B2329] pl-9 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
                                                  <span className="text-slate-700 dark:text-slate-300">
                                                    {row.asset.name}
                                                  </span>
                                                </td>

                                                <td className="bg-blue-50/55 dark:bg-blue-950/25 group-hover:bg-blue-100/60 dark:group-hover:bg-blue-950/45 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70 transition-colors">
                                                  {row.value > 0 ? fmtNum(row.value) : '—'}
                                                </td>

                                                {tableColumns.map((col) => {
                                                  const entry = (isGeoTable
                                                    ? row.byGeo[col.id]
                                                    : row.byClass[col.id]) ?? {
                                                    amount: 0,
                                                    pct: 0,
                                                  };
                                                  return renderSplitCells(
                                                    `${row.asset.id}-${col.id}`,
                                                    entry.amount,
                                                    entry.pct,
                                                    false,
                                                    'asset'
                                                  );
                                                })}

                                                {tableHasRemainder &&
                                                  renderSplitCells(
                                                    `${row.asset.id}-unalloc`,
                                                    isGeoTable
                                                      ? row.unspecifiedGeoAmount
                                                      : row.unallocatedAmount,
                                                    isGeoTable
                                                      ? row.unspecifiedGeoPct
                                                      : row.unallocatedPct,
                                                    true,
                                                    'asset'
                                                  )}
                                              </tr>
                                            ))}
                                        </React.Fragment>
                                      );
                                    })}
                                </React.Fragment>
                              );
                            })
                          )}
                        </tbody>

                        <tfoot>
                          <tr className="bg-blue-50/80 dark:bg-blue-950/40 border-t-2 border-blue-200 dark:border-blue-800/80 font-mono tabular-nums font-semibold">
                            <td className="sticky left-0 z-10 bg-[#EFF6FF] dark:bg-[#132030] px-3 py-2 text-left whitespace-nowrap border-r border-blue-200 dark:border-blue-800/80 font-sans font-bold text-slate-950 dark:text-white">
                              <span>Total ({selectedAnnualPoint.year})</span>
                              <span className="ml-1.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                {selectedAnnualPoint.date}
                              </span>
                            </td>

                            <td className="bg-blue-100/90 dark:bg-blue-900/50 px-3 py-2 text-right whitespace-nowrap font-bold text-blue-950 dark:text-white border-r border-blue-200 dark:border-blue-800/80">
                              {fmtNum(selectedAnnualPoint.totalBalance)}
                            </td>

                            {tableColumns.map((col) => {
                              const entry = (isGeoTable
                                ? selectedAnnualPoint.byGeography[col.id]
                                : selectedAnnualPoint.byAssetClass[col.id]) ?? {
                                amount: 0,
                                pct: 0,
                              };
                              const isZero = entry.amount <= 0.5 && entry.pct <= 0.05;
                              if (splitDisplayMode === 'both') {
                                return (
                                  <React.Fragment key={`total-${col.id}`}>
                                    <td className="pl-2.5 pr-1.5 py-2 text-right whitespace-nowrap text-slate-950 dark:text-white border-l border-blue-200/60 dark:border-blue-900/50">
                                      {isZero ? (
                                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                                          —
                                        </span>
                                      ) : (
                                        fmtNum(entry.amount)
                                      )}
                                    </td>
                                    <td className="pl-1.5 pr-2.5 py-2 text-right whitespace-nowrap text-[10px] font-medium text-slate-600 dark:text-slate-300">
                                      {isZero ? '' : `${entry.pct.toFixed(1)}%`}
                                    </td>
                                  </React.Fragment>
                                );
                              }
                              return (
                                <td
                                  key={`total-${col.id}`}
                                  className="px-3 py-2 text-right whitespace-nowrap text-slate-950 dark:text-white border-l border-blue-200/60 dark:border-blue-900/50"
                                >
                                  {isZero ? (
                                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                                      —
                                    </span>
                                  ) : splitDisplayMode === 'pct' ? (
                                    <span>{entry.pct.toFixed(1)}%</span>
                                  ) : (
                                    <span>{fmtNum(entry.amount)}</span>
                                  )}
                                </td>
                              );
                            })}

                            {tableHasRemainder &&
                              (() => {
                                const remAmt = isGeoTable
                                  ? selectedAnnualPoint.unspecifiedGeoAmount
                                  : selectedAnnualPoint.unallocatedAmount;
                                const remPct = isGeoTable
                                  ? selectedAnnualPoint.unspecifiedGeoPct
                                  : selectedAnnualPoint.unallocatedPct;
                                if (splitDisplayMode === 'both') {
                                  return (
                                    <>
                                      <td className="pl-2.5 pr-1.5 py-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-200 border-l border-blue-200/60 dark:border-blue-900/50">
                                        {remAmt <= 0.5 ? '—' : fmtNum(remAmt)}
                                      </td>
                                      <td className="pl-1.5 pr-2.5 py-2 text-right whitespace-nowrap text-[10px] font-medium text-slate-600 dark:text-slate-300">
                                        {remAmt <= 0.5 ? '' : `${remPct.toFixed(1)}%`}
                                      </td>
                                    </>
                                  );
                                }
                                return (
                                  <td className="px-3 py-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-200 border-l border-blue-200/60 dark:border-blue-900/50">
                                    {remAmt <= 0.5 ? (
                                      '—'
                                    ) : splitDisplayMode === 'pct' ? (
                                      <span>{remPct.toFixed(1)}%</span>
                                    ) : (
                                      <span>{fmtNum(remAmt)}</span>
                                    )}
                                  </td>
                                );
                              })()}
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </>
                )}
              </section>
            );
          })()}
        </div>
      )}

      {/* ================= ACCOUNTS & ASSETS HIERARCHY TAB ================= */}
      {activeSubTab === 'assets' && (
        <FirePortfolioHierarchyView
          currency={currency}
          portfolio={portfolio}
          accounts={accounts}
          institutions={institutions}
          institutionActiveRanges={institutionActiveRanges}
          people={people}
          totalBalance={summary.totalBalance}
          onUpdateAccounts={onUpdateAccounts}
          onAddInstitution={onAddInstitution}
          onRenameInstitution={onRenameInstitution}
          onUpdateInstitutionRange={onUpdateInstitutionRange}
          onDeleteInstitution={onDeleteInstitution}
          onOpenAddAsset={(preset) => openAddAssetModal(preset)}
          onOpenEditAsset={openEditAssetModal}
          onDeleteAsset={handleDeleteAsset}
          onGoToPeople={() => onGoToPeopleAccounts('people')}
        />
      )}

      {/* ================= VALUATIONS TAB ================= */}
      {activeSubTab === 'valuations' && (
        <div className="space-y-2.5 sm:space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-slate-50 tracking-tight truncate">
                  Portfolio Valuations
                </h2>
                <button
                  type="button"
                  onClick={openCaptureValuationInline}
                  disabled={portfolio.assets.length === 0 || valuationPanelMode === 'add'}
                  className="sm:hidden min-h-[28px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Capture
                </button>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
                Track your portfolio's value and shape over time and institutions.
              </p>
            </div>
            <button
              type="button"
              onClick={openCaptureValuationInline}
              disabled={portfolio.assets.length === 0 || valuationPanelMode === 'add'}
              className="hidden sm:inline-flex min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-medium items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Capture Valuation
            </button>
          </div>

          {portfolio.assets.length === 0 ? (
            <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2 shadow-xs">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add at least one portfolio asset before capturing dated valuations.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('assets');
                  openAddAssetModal();
                }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Add your first asset
              </button>
            </section>
          ) : valuations.length === 0 && valuationPanelMode !== 'add' ? (
            <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                <History className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No dated valuations captured yet
              </p>
              <button
                type="button"
                onClick={openCaptureValuationInline}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Capture First Valuation
              </button>
            </section>
          ) : (
            <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-4 lg:items-start">
              {/* Mobile Horizontal Snapshot Switcher */}
              <div className="lg:hidden space-y-1">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Snapshots ({valuations.length})
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label="Choose valuation snapshot"
                  className="flex items-stretch gap-1.5 overflow-x-auto pb-1 thin-scrollbar"
                >
                  {valuationPanelMode === 'add' && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={true}
                      className="shrink-0 min-w-[122px] text-left rounded-lg border border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 px-2.5 py-1.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                          {draftValDate || 'New'}
                        </span>
                        <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">
                          Draft
                        </span>
                      </div>
                      <p className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight mt-0.5">
                        {fmt(draftValuationTotal)}
                      </p>
                    </button>
                  )}
                  {reversedTimeline.map((pt, revIdx) => {
                    const isSelected =
                      valuationPanelMode !== 'add' && selectedValuationPoint?.id === pt.id;
                    const isLatest = revIdx === 0;
                    const snapStats = snapshotListStatsById.get(pt.id) ?? {
                      assetCount: pt.recordedAssetCount,
                      staleCount: 0,
                    };
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => selectValuationSnapshot(pt.id)}
                        className={`shrink-0 min-w-[138px] text-left rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`font-mono tabular-nums text-[11px] font-semibold leading-tight ${
                              isSelected
                                ? 'text-blue-700 dark:text-blue-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {pt.date}
                          </span>
                          {isLatest && (
                            <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400 leading-tight">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
                          <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight">
                            {fmt(pt.totalBalance)}
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[9.5px] leading-tight shrink-0 ${
                              pt.deltaAmount === null
                                ? 'text-slate-400 dark:text-slate-500'
                                : pt.deltaAmount >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {pt.deltaAmount === null
                              ? 'Base'
                              : pt.deltaPct !== null
                              ? `${pt.deltaPct >= 0 ? '+' : ''}${pt.deltaPct.toFixed(1)}%`
                              : `${pt.deltaAmount >= 0 ? '+' : '-'}${fmt(Math.abs(pt.deltaAmount))}`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5 text-[9.5px] leading-tight">
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {snapStats.assetCount} {snapStats.assetCount === 1 ? 'asset' : 'assets'}
                          </span>
                          {snapStats.staleCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                              {snapStats.staleCount} out of date
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Desktop Sidebar Snapshot Picker */}
              <aside
                aria-label="Valuation snapshots"
                className="hidden lg:flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs lg:sticky lg:top-4 max-h-[calc(100vh-8rem)]"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                  <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Snapshots ({valuations.length})
                  </h3>
                  <button
                    type="button"
                    onClick={openCaptureValuationInline}
                    disabled={valuationPanelMode === 'add'}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-45 cursor-pointer inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    New
                  </button>
                </div>

                <div
                  role="tablist"
                  aria-orientation="vertical"
                  aria-label="Saved valuation snapshots"
                  className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar"
                >
                  {valuationPanelMode === 'add' && (
                    <div
                      role="tab"
                      aria-selected={true}
                      className="px-3.5 py-2.5 bg-blue-50/80 dark:bg-blue-950/35 border-l-2 border-l-blue-600"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-300">
                          {draftValDate || 'New snapshot'}
                        </span>
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                          Draft
                        </span>
                      </div>
                      <p className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                        {fmt(draftValuationTotal)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {draftValNote.trim() || 'Unsaved new valuation'}
                      </p>
                    </div>
                  )}

                  {reversedTimeline.map((pt, revIdx) => {
                    const isSelected =
                      valuationPanelMode !== 'add' && selectedValuationPoint?.id === pt.id;
                    const isLatest = revIdx === 0;
                    const snapStats = snapshotListStatsById.get(pt.id) ?? {
                      assetCount: pt.recordedAssetCount,
                      staleCount: 0,
                    };
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => selectValuationSnapshot(pt.id)}
                        className={`w-full text-left px-3.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/80 dark:bg-blue-950/35 border-l-blue-600'
                            : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono tabular-nums text-xs font-semibold inline-flex items-center gap-1.5 ${
                              isSelected
                                ? 'text-blue-700 dark:text-blue-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {pt.date}
                          </span>
                          {isLatest && (
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-2 mt-0.5">
                          <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50">
                            {fmt(pt.totalBalance)}
                          </span>
                          {pt.deltaAmount !== null ? (
                            <span
                              className={`font-mono tabular-nums text-[10px] font-medium inline-flex items-center gap-0.5 ${
                                pt.deltaAmount >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {pt.deltaAmount >= 0 ? (
                                <ArrowUp className="w-2.5 h-2.5 shrink-0" />
                              ) : (
                                <ArrowDown className="w-2.5 h-2.5 shrink-0" />
                              )}
                              {pt.deltaPct !== null
                                ? `${pt.deltaPct >= 0 ? '+' : ''}${pt.deltaPct.toFixed(1)}%`
                                : fmt(Math.abs(pt.deltaAmount))}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">
                              Baseline
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] leading-tight">
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {snapStats.assetCount} {snapStats.assetCount === 1 ? 'asset' : 'assets'}
                          </span>
                          {snapStats.staleCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400 tabular-nums shrink-0"
                              title={`${snapStats.staleCount} out of date ${
                                snapStats.staleCount === 1 ? 'valuation' : 'valuations'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {snapStats.staleCount} out of date
                            </span>
                          )}
                        </div>
                        {pt.note && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {pt.note}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Main Full Snapshot Detail / Capture Valuation Pane */}
              <section
                role="tabpanel"
                aria-label={
                  valuationPanelMode === 'add'
                    ? 'New portfolio valuation'
                    : `Valuation snapshot ${selectedValuationPoint?.date ?? ''}`
                }
                className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs"
              >
                {valuationPanelMode === 'add' ? (
                  <form onSubmit={handleSaveValuationForm}>
                    <div className="px-3 py-2 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                          New Valuation
                        </h3>
                        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Enter each account balance as of the selected date (whole {currency}).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={cancelValuationEdit}
                        className="min-h-[28px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-4">
                      <div className="grid grid-cols-2 gap-2 sm:gap-3">
                        <div className="min-w-0">
                          <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            required
                            value={draftValDate}
                            onChange={(e) => setDraftValDate(e.target.value)}
                            className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10.5px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 sm:mb-1">
                            Note (optional)
                          </label>
                          <input
                            type="text"
                            value={draftValNote}
                            onChange={(e) => setDraftValNote(e.target.value)}
                            placeholder="e.g., Year-end"
                            className="w-full min-h-[34px] sm:min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                          />
                        </div>
                      </div>

                      {duplicateDateValuation && (
                        <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Another valuation already exists on {draftValDate}. Consider switching to that snapshot or picking a different date.
                          </span>
                        </div>
                      )}

                      {valFormAssetsInfo.hiddenCount > 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <span>
                            {showInactiveAssetsInValForm
                              ? `Showing all ${portfolio.assets.length} assets (including ${valFormAssetsInfo.hiddenCount} inactive on ${valFormAssetsInfo.refDate}).`
                              : `Showing ${valFormAssetsInfo.activeCount} of ${portfolio.assets.length} assets active on ${valFormAssetsInfo.refDate}.`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowInactiveAssetsInValForm((prev) => !prev)}
                            className="font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            {showInactiveAssetsInValForm ? 'Active only' : 'Show all'}
                          </button>
                        </div>
                      )}

                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[10.5px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-left">Asset</th>
                              <th className="px-3 py-2 text-left hidden sm:table-cell">Type</th>
                              <th className="px-3 py-2 text-left hidden md:table-cell">Owner</th>
                              {draftValuationPriorSnapshot && (
                                <th className="px-3 py-2 text-right hidden sm:table-cell whitespace-nowrap">
                                  Prior ({draftValuationPriorSnapshot.date})
                                </th>
                              )}
                              <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right whitespace-nowrap">
                                Balance ({currency})
                              </th>
                              {draftValuationPriorSnapshot && (
                                <th className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right whitespace-nowrap">
                                  <span className="sm:hidden">Δ</span>
                                  <span className="hidden sm:inline">Change</span>
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {valFormAssetsInfo.assetsToShow.map((asset) => {
                              const linkedAcct = asset.accountId
                                ? accountById.get(asset.accountId)
                                : undefined;
                              const activeStatus = linkedAcct
                                ? getEffectiveAccountActiveStatus(
                                    linkedAcct,
                                    valFormAssetsInfo.refDate,
                                    institutionActiveRanges
                                  )
                                : null;
                              const inactiveHint =
                                activeStatus && !activeStatus.isActive
                                  ? `${activeStatus.source === 'institution' ? 'FI ' : ''}${
                                      formatShortActiveStatusLabel(
                                        activeStatus.status,
                                        activeStatus.activeFrom,
                                        activeStatus.activeTo
                                      ) ?? 'Inactive'
                                    }`
                                  : null;

                              const priorVal = draftValuationPriorSnapshot
                                ? Math.max(0, draftValuationPriorSnapshot.values[asset.id] ?? 0)
                                : null;
                              const parsedDraft = Number(draftValAmounts[asset.id]);
                              const currentVal = Number.isFinite(parsedDraft)
                                ? Math.max(0, parsedDraft)
                                : 0;
                              const diff = priorVal !== null ? currentVal - priorVal : null;

                              return (
                                <tr
                                  key={asset.id}
                                  className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/25 ${
                                    inactiveHint ? 'opacity-75' : ''
                                  }`}
                                >
                                  <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                      {asset.name}
                                    </div>
                                    <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                                      {asset.institution}
                                      <span className="sm:hidden">
                                        {' '}
                                        · {getPortfolioAssetTypeLabel(asset.type)}
                                      </span>
                                      {inactiveHint && (
                                        <span className="ml-1 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                          · {inactiveHint}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                                    {getPortfolioAssetTypeLabel(asset.type)}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1.5">
                                      <PersonIcon
                                        personId={asset.ownerId ?? null}
                                        people={people}
                                        className="w-3 h-3 shrink-0"
                                        showJointIcon
                                      />
                                      <span>{getOwnerDisplayName(asset.ownerId, people)}</span>
                                    </span>
                                  </td>
                                  {draftValuationPriorSnapshot && (
                                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                                      {priorVal && priorVal > 0 ? fmtNum(priorVal) : '—'}
                                    </td>
                                  )}
                                  <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right">
                                    <NumericInput
                                      value={
                                        (draftValAmounts[asset.id] ?? '').trim() === ''
                                          ? null
                                          : Number(draftValAmounts[asset.id])
                                      }
                                      min={0}
                                      step={1}
                                      allowEmpty
                                      onEmpty={() =>
                                        setDraftValAmounts((prev) => ({
                                          ...prev,
                                          [asset.id]: '',
                                        }))
                                      }
                                      onChange={(n) =>
                                        setDraftValAmounts((prev) => ({
                                          ...prev,
                                          [asset.id]: String(Math.round(n)),
                                        }))
                                      }
                                      ariaLabel={`${asset.name} balance`}
                                      placeholder="0"
                                      className="w-24 sm:w-36"
                                      inputClassName="min-h-[30px] sm:min-h-[34px] px-2 sm:px-2.5 py-0.5 sm:py-1 text-right"
                                    />
                                  </td>
                                  {draftValuationPriorSnapshot && (
                                    <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap text-[10.5px] sm:text-[11px]">
                                      {diff === null || Math.abs(diff) < 0.5 ? (
                                        <span className="text-slate-400 dark:text-slate-500">—</span>
                                      ) : (
                                        <span
                                          className={
                                            diff > 0
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : 'text-red-600 dark:text-red-400'
                                          }
                                        >
                                          {diff > 0 ? '+' : '-'}
                                          {fmtNum(Math.abs(diff))}
                                        </span>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-50 dark:bg-slate-900/70 border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                              <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-slate-900 dark:text-slate-100">
                                <span className="sm:hidden">Total</span>
                                <span className="hidden sm:inline">Total Portfolio</span>
                              </td>
                              <td className="hidden sm:table-cell" />
                              <td className="hidden md:table-cell" />
                              {draftValuationPriorSnapshot && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                                  {draftValuationPrevTotal !== null
                                    ? fmt(draftValuationPrevTotal)
                                    : '—'}
                                </td>
                              )}
                              <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-slate-50 whitespace-nowrap">
                                {fmt(draftValuationTotal)}
                              </td>
                              {draftValuationPriorSnapshot && (
                                <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-[10.5px] sm:text-[11px] whitespace-nowrap">
                                  {draftValuationPrevTotal === null ? (
                                    '—'
                                  ) : (
                                    <span
                                      className={
                                        draftValuationTotal - draftValuationPrevTotal >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-red-600 dark:text-red-400'
                                      }
                                    >
                                      {draftValuationTotal - draftValuationPrevTotal >= 0 ? '+' : '-'}
                                      {fmt(Math.abs(draftValuationTotal - draftValuationPrevTotal))}
                                    </span>
                                  )}
                                </td>
                              )}
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 sm:gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={cancelValuationEdit}
                          className="min-h-[32px] sm:min-h-[36px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!draftValDate}
                          className="min-h-[32px] sm:min-h-[36px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                        >
                          Save Valuation
                        </button>
                      </div>
                    </div>
                  </form>
                ) : selectedValuationPoint && selectedValuationRaw ? (
                  <>
                    {/* Snapshot Header + Stepper Controls */}
                    <div className="px-2.5 py-2 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 shrink-0">
                          <button
                            type="button"
                            disabled={selectedValuationIndex <= 0}
                            onClick={() => {
                              if (selectedValuationIndex > 0) {
                                selectValuationSnapshot(fullTimeline[selectedValuationIndex - 1].id);
                              }
                            }}
                            aria-label="Previous snapshot"
                            title="Older snapshot"
                            className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-l-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={selectedValuationIndex >= fullTimeline.length - 1}
                            onClick={() => {
                              if (selectedValuationIndex < fullTimeline.length - 1) {
                                selectValuationSnapshot(fullTimeline[selectedValuationIndex + 1].id);
                              }
                            }}
                            aria-label="Next snapshot"
                            title="Newer snapshot"
                            className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-r-lg border-l border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-x-1.5 sm:gap-x-2 min-w-0">
                            <Calendar className="hidden sm:block w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <h3 className="font-mono tabular-nums font-bold text-xs sm:text-base text-slate-900 dark:text-slate-50 truncate">
                              {selectedValuationPoint.date}
                            </h3>
                            {selectedValuationIndex === fullTimeline.length - 1 && (
                              <span className="text-[10px] sm:text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                                Latest
                              </span>
                            )}
                            <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums shrink-0">
                              ({selectedValuationIndex + 1} of {fullTimeline.length})
                            </span>
                          </div>
                          {editingInlineNoteValId === selectedValuationRaw.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitInlineNoteEdit(selectedValuationRaw.id);
                              }}
                              className="mt-1 flex items-center gap-1 max-w-sm"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={inlineNoteDraft}
                                onChange={(e) => setInlineNoteDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    cancelInlineNoteEdit();
                                  }
                                }}
                                placeholder="Snapshot note (e.g., Year-end)"
                                aria-label="Snapshot note"
                                className="min-w-0 flex-1 min-h-[26px] bg-white dark:bg-[#1B2329] border border-blue-500 rounded-md px-2 py-0.5 text-[11px] sm:text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                              />
                              <button
                                type="submit"
                                aria-label="Save snapshot note"
                                className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineNoteEdit}
                                aria-label="Cancel snapshot note edit"
                                className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          ) : (
                            <div className="mt-0.5 flex items-center gap-1 min-w-0">
                              {selectedValuationPoint.note ? (
                                <>
                                  <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 truncate leading-tight">
                                    {selectedValuationPoint.note}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => startInlineNoteEdit(selectedValuationRaw)}
                                    aria-label="Edit snapshot note"
                                    title="Edit note"
                                    className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startInlineNoteEdit(selectedValuationRaw)}
                                  className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
                                >
                                  <Pencil className="w-2.5 h-2.5 shrink-0" />
                                  <span>Add note</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {fullTimeline.length > 1 && (
                          <label className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="whitespace-nowrap">Compare to</span>
                            <select
                              aria-label="Compare to snapshot"
                              value={compareSelectValue}
                              onChange={(e) => {
                                const next = e.target.value;
                                setCompareValuationId(
                                  prevValuationPoint && next === prevValuationPoint.id
                                    ? null
                                    : next
                                );
                              }}
                              className="min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] px-2 py-0.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                            >
                              <option value="__none__">None</option>
                              {compareCandidates.map((cand) => {
                                const isPrior = prevValuationPoint?.id === cand.id;
                                return (
                                  <option key={cand.id} value={cand.id}>
                                    {cand.date}
                                    {isPrior ? ' (Prior)' : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDeleteSnapshot({
                              id: selectedValuationRaw.id,
                              date: selectedValuationPoint.date,
                              assetCount: selectedValuationPoint.recordedAssetCount,
                              totalBalance: selectedValuationPoint.totalBalance,
                            })
                          }
                          aria-label={`Delete valuation ${selectedValuationPoint.date}`}
                          title="Delete snapshot"
                          className="min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {fullTimeline.length > 1 && (
                      <div className="sm:hidden px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/25 flex items-center justify-between gap-2">
                        <label
                          htmlFor="mobile-compare-snapshot-select"
                          className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        >
                          Compare to
                        </label>
                        <select
                          id="mobile-compare-snapshot-select"
                          aria-label="Compare to snapshot"
                          value={compareSelectValue}
                          onChange={(e) => {
                            const next = e.target.value;
                            setCompareValuationId(
                              prevValuationPoint && next === prevValuationPoint.id
                                ? null
                                : next
                            );
                          }}
                          className="min-h-[28px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                        >
                          <option value="__none__">None</option>
                          {compareCandidates.map((cand) => {
                            const isPrior = prevValuationPoint?.id === cand.id;
                            return (
                              <option key={cand.id} value={cand.id}>
                                {cand.date}
                                {isPrior ? ' (Prior)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    {/* Snapshot Summary Strip */}
                    <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/25">
                      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
                        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                          <span className="sm:hidden">Total</span>
                          <span className="hidden sm:inline">Total Portfolio</span>
                        </p>
                        <p className="font-mono tabular-nums font-bold text-sm sm:text-lg text-slate-900 dark:text-slate-50 mt-0.5 truncate leading-tight">
                          {fmt(selectedValuationPoint.totalBalance)}
                        </p>
                      </div>

                      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
                        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                          <span className="sm:hidden">
                            {!compareValuationPoint
                              ? 'Compare'
                              : isComparingToPrior
                              ? 'vs Prior'
                              : `vs ${compareValuationPoint.date.slice(5)}`}
                          </span>
                          <span className="hidden sm:inline">
                            {compareValuationPoint
                              ? `Change vs ${compareValuationPoint.date}`
                              : 'Change vs Prior'}
                          </span>
                        </p>
                        {selectedCompareDeltaAmount === null ? (
                          <p className="text-[11px] sm:text-sm font-medium text-slate-400 dark:text-slate-500 mt-0.5 sm:mt-1 truncate leading-tight">
                            {compareValuationId === '__none__' ? (
                              'None'
                            ) : (
                              <>
                                Baseline
                                <span className="hidden sm:inline"> snapshot</span>
                              </>
                            )}
                          </p>
                        ) : (
                          <div
                            className={`font-mono tabular-nums font-bold text-xs sm:text-base mt-0.5 leading-tight flex flex-col sm:flex-row sm:items-center sm:gap-1 ${
                              selectedCompareDeltaAmount >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            <span className="inline-flex items-center gap-0.5 sm:gap-1 truncate">
                              {selectedCompareDeltaAmount >= 0 ? (
                                <ArrowUp className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
                              ) : (
                                <ArrowDown className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
                              )}
                              {fmt(Math.abs(selectedCompareDeltaAmount))}
                            </span>
                            {selectedCompareDeltaPct !== null && (
                              <span className="text-[10px] sm:text-xs font-semibold">
                                ({selectedCompareDeltaPct >= 0 ? '+' : ''}
                                {selectedCompareDeltaPct.toFixed(1)}%)
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
                        <p className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                          <span className="sm:hidden">Assets</span>
                          <span className="hidden sm:inline">Assets Recorded</span>
                        </p>
                        <p className="font-mono tabular-nums font-bold text-sm sm:text-lg text-slate-900 dark:text-slate-50 mt-0.5 leading-tight truncate">
                          {selectedValuationPoint.recordedAssetCount}
                          <span className="text-[10.5px] sm:text-xs font-normal text-slate-400 dark:text-slate-500 ml-0.5 sm:ml-1">
                            / {portfolio.assets.length}
                          </span>
                        </p>
                      </div>
                    </div>

                    {valViewAssetsInfo.hiddenCount > 0 && (
                      <div className="px-2.5 py-1 sm:px-4 sm:py-1.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {showInactiveAssetsInValView
                            ? `Showing all ${portfolio.assets.length} (${valViewAssetsInfo.hiddenCount} inactive).`
                            : `Hiding ${valViewAssetsInfo.hiddenCount} inactive asset${valViewAssetsInfo.hiddenCount === 1 ? '' : 's'}.`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowInactiveAssetsInValView((prev) => !prev)}
                          className="font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer shrink-0"
                        >
                          {showInactiveAssetsInValView ? 'Hide inactive' : 'Show all'}
                        </button>
                      </div>
                    )}

                    {valViewStaleCount > 0 && (
                      <div className="px-2.5 py-1.5 sm:px-4 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[10.5px] sm:text-[11px] text-slate-600 dark:text-slate-300">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {valViewStaleCount}{' '}
                            {valViewStaleCount === 1 ? 'asset balance' : 'asset balances'}
                          </span>{' '}
                          {valViewStaleCount === 1 ? 'is' : 'are'} not current for{' '}
                          <span className="font-mono tabular-nums font-medium">
                            {selectedValuationPoint.date}
                          </span>
                          .
                        </span>
                      </div>
                    )}

                    {valViewOutOfRangeCount > 0 && (
                      <div className="px-2.5 py-1.5 sm:px-4 bg-rose-50/60 dark:bg-rose-950/25 border-b border-rose-200/80 dark:border-rose-900/60 flex items-center gap-2 text-[10.5px] sm:text-[11px] text-rose-800 dark:text-rose-200">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                        <span>
                          <span className="font-semibold">
                            {valViewOutOfRangeCount}{' '}
                            {valViewOutOfRangeCount === 1 ? 'valuation' : 'valuations'}
                          </span>{' '}
                          {valViewOutOfRangeCount === 1 ? 'falls' : 'fall'} outside the parent account&apos;s active period on{' '}
                          <span className="font-mono tabular-nums font-medium">
                            {selectedValuationPoint.date}
                          </span>{' '}
                          and {valViewOutOfRangeCount === 1 ? 'is' : 'are'} ignored in totals. Expand the account below to remove {valViewOutOfRangeCount === 1 ? 'it' : 'them'}.
                        </span>
                      </div>
                    )}

                    {/* Full Snapshot FI -> Account -> Asset Drilldown Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 text-[10.5px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <th className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-left">
                              <div className="flex items-center gap-2">
                                <span>Institution / Account</span>
                                {valViewAccountGroups.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleToggleAllValAccounts}
                                    className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    {areAllValAccountsExpanded ? 'Collapse all' : 'Expand all'}
                                  </button>
                                )}
                              </div>
                            </th>
                            <th className="px-3 py-2.5 text-left hidden sm:table-cell">Type</th>
                            <th className="px-3 py-2.5 text-left hidden md:table-cell">Owner</th>
                            <th className="px-2.5 py-1.5 sm:px-3 sm:py-2.5 text-right whitespace-nowrap">
                              <div className="pr-[22px]">
                                <span className="sm:hidden">Balance</span>
                                <span className="hidden sm:inline">Balance ({currency})</span>
                              </div>
                            </th>
                            <th className="px-3 py-2.5 text-right hidden sm:table-cell whitespace-nowrap">
                              % Share
                            </th>
                            {compareValuationPoint && (
                              <th className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-right whitespace-nowrap">
                                {isComparingToPrior
                                  ? 'vs Prior'
                                  : `vs ${compareValuationPoint.date}`}
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {valViewFiGroups.map((fiGroup) => {
                            const isFiCollapsed = collapsedValFis.has(fiGroup.institution);
                            const areAllFiAccountsExpanded =
                              !isFiCollapsed &&
                              fiGroup.accounts.length > 0 &&
                              fiGroup.accounts.every((g) => expandedValAccounts.has(g.key));
                            return (
                              <React.Fragment key={fiGroup.institution}>
                                {/* Financial Institution Group Row */}
                                <tr
                                  onClick={() => toggleValFi(fiGroup.institution)}
                                  className={`bg-slate-100/80 dark:bg-slate-800/65 hover:bg-slate-200/70 dark:hover:bg-slate-800/85 font-semibold cursor-pointer transition-colors ${
                                    fiGroup.total === 0 ? 'opacity-65' : ''
                                  }`}
                                >
                                  <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 min-w-0">
                                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                      <button
                                        type="button"
                                        aria-expanded={!isFiCollapsed}
                                        aria-label={`${isFiCollapsed ? 'Expand' : 'Collapse'} ${fiGroup.institution}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleValFi(fiGroup.institution);
                                        }}
                                        className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 shrink-0 cursor-pointer"
                                      >
                                        {isFiCollapsed ? (
                                          <ChevronRight className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      <Landmark className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                                      <span className="text-slate-900 dark:text-slate-50 truncate">
                                        {fiGroup.institution}
                                      </span>
                                      <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 shrink-0">
                                        {fiGroup.accounts.length}{' '}
                                        {fiGroup.accounts.length === 1 ? 'acct' : 'accts'}
                                      </span>
                                      {fiGroup.accounts.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleAllValAccountsForFi(fiGroup);
                                          }}
                                          className="ml-1 text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                                        >
                                          {areAllFiAccountsExpanded ? 'Collapse all' : 'Expand all'}
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 hidden sm:table-cell" />
                                  <td className="px-3 py-2 hidden md:table-cell" />
                                  <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                    <div className="pr-[22px]">
                                      <div className="font-bold leading-tight text-slate-900 dark:text-slate-50">
                                        {fiGroup.total > 0 ? fmtNum(fiGroup.total) : '—'}
                                      </div>
                                      {fiGroup.staleCount > 0 && (
                                        <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
                                          <Clock className="w-2.5 h-2.5 shrink-0" />
                                          <span>{fiGroup.staleCount} not current</span>
                                        </div>
                                      )}
                                      {fiGroup.total > 0 && (
                                        <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 leading-tight">
                                          {fiGroup.sharePct.toFixed(1)}%
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 hidden sm:table-cell whitespace-nowrap">
                                    {fiGroup.total > 0 ? `${fiGroup.sharePct.toFixed(1)}%` : '—'}
                                  </td>
                                  {compareValuationPoint && (
                                    <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                      {fiGroup.diff === null || Math.abs(fiGroup.diff) < 0.5 ? (
                                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                                          —
                                        </span>
                                      ) : (
                                        <div
                                          className={`leading-tight ${
                                            fiGroup.diff > 0
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : 'text-red-600 dark:text-red-400'
                                          }`}
                                        >
                                          <div className="font-semibold text-[11px] sm:text-xs">
                                            {fiGroup.diff > 0 ? '+' : '-'}
                                            {fmtNum(Math.abs(fiGroup.diff))}
                                          </div>
                                          {fiGroup.diffPct !== null && (
                                            <div className="text-[9.5px] sm:text-[10px] font-medium opacity-85">
                                              {fiGroup.diffPct >= 0 ? '+' : ''}
                                              {fiGroup.diffPct.toFixed(1)}%
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  )}
                                </tr>

                                {/* Account Rows under FI */}
                                {!isFiCollapsed &&
                                  fiGroup.accounts.map((group) => {
                                    const isExpanded = expandedValAccounts.has(group.key);
                                    return (
                                      <React.Fragment key={group.key}>
                                        <tr
                                          onClick={() => toggleValAccount(group.key)}
                                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/35 cursor-pointer transition-colors ${
                                            group.total === 0 ? 'opacity-65' : ''
                                          } ${isExpanded ? 'bg-slate-50/60 dark:bg-slate-800/20' : ''}`}
                                        >
                                          <td className="pl-5 pr-2.5 py-1.5 sm:pl-8 sm:pr-4 sm:py-2 min-w-0">
                                            <div className="flex items-start gap-1.5 sm:gap-2 min-w-0">
                                              <button
                                                type="button"
                                                aria-expanded={isExpanded}
                                                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${group.accountLabel}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  toggleValAccount(group.key);
                                                }}
                                                className="mt-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                                              >
                                                {isExpanded ? (
                                                  <ChevronDown className="w-3.5 h-3.5" />
                                                ) : (
                                                  <ChevronRight className="w-3.5 h-3.5" />
                                                )}
                                              </button>
                                              <div className="min-w-0">
                                                <div className="flex items-baseline gap-1.5 flex-wrap leading-snug">
                                                  <span className="font-medium text-slate-900 dark:text-slate-100">
                                                    {group.accountLabel}
                                                  </span>
                                                  <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                                                    {group.assets.length}{' '}
                                                    {group.assets.length === 1 ? 'asset' : 'assets'}
                                                  </span>
                                                </div>
                                                {(group.inactiveHint || group.typeLabel) && (
                                                  <div className="sm:hidden text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
                                                    {group.typeLabel}
                                                    {group.inactiveHint && (
                                                      <span className="ml-1 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                                        · {group.inactiveHint}
                                                      </span>
                                                    )}
                                                  </div>
                                                )}
                                                {group.inactiveHint && (
                                                  <div className="hidden sm:block text-[10.5px] font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
                                                    {group.inactiveHint}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          </td>
                                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                                            {group.typeLabel}
                                          </td>
                                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                                            <span className="inline-flex items-center gap-1.5">
                                              <PersonIcon
                                                personId={group.ownerId}
                                                people={people}
                                                className="w-3 h-3 shrink-0"
                                                showJointIcon
                                              />
                                              <span>{group.ownerLabel}</span>
                                            </span>
                                          </td>
                                          <td className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                            <div className="pr-[22px]">
                                              <div className="font-semibold leading-tight text-slate-900 dark:text-slate-50">
                                                {group.total > 0 ? fmtNum(group.total) : '—'}
                                              </div>
                                              {group.staleCount > 0 && (
                                                <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
                                                  <Clock className="w-2.5 h-2.5 shrink-0" />
                                                  <span>{group.staleCount} not current</span>
                                                </div>
                                              )}
                                              {group.outOfRangeCount > 0 && (
                                                <div className="flex items-center justify-end gap-0.5 text-[9.5px] sm:text-[10px] font-medium font-sans text-rose-600 dark:text-rose-400 leading-tight">
                                                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                                  <span>{group.outOfRangeCount} out of range (ignored)</span>
                                                </div>
                                              )}
                                              {group.total > 0 && (
                                                <div className="sm:hidden text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                                                  {group.sharePct.toFixed(1)}%
                                                </div>
                                              )}
                                            </div>
                                          </td>
                                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                                            {group.total > 0 ? `${group.sharePct.toFixed(1)}%` : '—'}
                                          </td>
                                          {compareValuationPoint && (
                                            <td className="px-2.5 py-1.5 sm:px-4 sm:py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                              {group.diff === null || Math.abs(group.diff) < 0.5 ? (
                                                <span className="text-slate-400 dark:text-slate-500">
                                                  —
                                                </span>
                                              ) : (
                                                <div
                                                  className={`leading-tight ${
                                                    group.diff > 0
                                                      ? 'text-emerald-600 dark:text-emerald-400'
                                                      : 'text-red-600 dark:text-red-400'
                                                  }`}
                                                >
                                                  <div className="font-medium text-[11px] sm:text-xs">
                                                    {group.diff > 0 ? '+' : '-'}
                                                    {fmtNum(Math.abs(group.diff))}
                                                  </div>
                                                  {group.diffPct !== null && (
                                                    <div className="text-[9.5px] sm:text-[10px] opacity-85">
                                                      {group.diffPct >= 0 ? '+' : ''}
                                                      {group.diffPct.toFixed(1)}%
                                                    </div>
                                                  )}
                                                </div>
                                              )}
                                            </td>
                                          )}
                                        </tr>

                                        {/* Individual Asset Rows under Account */}
                                        {isExpanded &&
                                          group.assets.map((row) => (
                                            <tr
                                              key={row.asset.id}
                                              className={`bg-slate-50/55 dark:bg-slate-900/35 hover:bg-slate-100/70 dark:hover:bg-slate-800/40 ${
                                                row.val === 0 ? 'opacity-65' : ''
                                              }`}
                                            >
                                              <td className="pl-10 pr-2.5 py-1.5 sm:pl-14 sm:pr-4 sm:py-1.5 min-w-0">
                                                <div className="border-l-2 border-slate-200 dark:border-slate-700 pl-2.5 min-w-0">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      openEditAssetModal(
                                                        row.asset,
                                                        selectedValuationRaw.id
                                                      )
                                                    }
                                                    title={`Edit ${row.asset.name}`}
                                                    className="text-left font-normal text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:underline leading-snug cursor-pointer transition-colors"
                                                  >
                                                    {row.asset.name}
                                                  </button>
                                                  {row.inactiveHint && (
                                                    <div className="text-[10px] font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
                                                      {row.inactiveHint}
                                                    </div>
                                                  )}
                                                  {row.isOutOfRangeRecorded && (
                                                    <div className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-600 dark:text-rose-400 leading-tight">
                                                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                                      <span>Outside active range · ignored</span>
                                                    </div>
                                                  )}
                                                </div>
                                              </td>
                                              <td className="px-3 py-1.5 text-slate-400 dark:text-slate-500 hidden sm:table-cell whitespace-nowrap text-[11px]">
                                                —
                                              </td>
                                              <td className="px-3 py-1.5 text-slate-400 dark:text-slate-500 hidden md:table-cell whitespace-nowrap text-[11px]">
                                                —
                                              </td>
                                              <td className="px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                                                {editingInlineAssetId === row.asset.id ? (
                                                  <div className="inline-flex items-center justify-end gap-1">
                                                    <NumericInput
                                                      value={
                                                        inlineAssetAmount.trim() === ''
                                                          ? null
                                                          : Number(inlineAssetAmount)
                                                      }
                                                      min={0}
                                                      step={1}
                                                      autoFocus
                                                      allowEmpty
                                                      onEmpty={() => setInlineAssetAmount('')}
                                                      onChange={(n) => setInlineAssetAmount(String(Math.round(n)))}
                                                      ariaLabel={`Edit balance for ${row.asset.name}`}
                                                      className="w-20 sm:w-28"
                                                      inputClassName="min-h-[26px] border-blue-500 rounded-md px-1.5 py-0.5 text-[11.5px] sm:text-xs text-right"
                                                    />
                                                    <button
                                                      type="button"
                                                      onClick={() => commitInlineBalanceEdit(row.asset.id)}
                                                      aria-label={`Save balance for ${row.asset.name}`}
                                                      className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                                                    >
                                                      <Check className="w-3 h-3" />
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={cancelInlineBalanceEdit}
                                                      aria-label={`Cancel editing balance for ${row.asset.name}`}
                                                      className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                                                    >
                                                      <X className="w-3 h-3" />
                                                    </button>
                                                  </div>
                                                ) : (
                                                  <>
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                      {row.isOutOfRangeRecorded ? (
                                                        <>
                                                          <span
                                                            title="Recorded value falls outside account active range and is ignored"
                                                            className="font-medium text-[11.5px] sm:text-xs leading-tight text-slate-400 dark:text-slate-500 line-through"
                                                          >
                                                            {row.outOfRangeRecordedVal !== null && row.outOfRangeRecordedVal > 0
                                                              ? fmtNum(row.outOfRangeRecordedVal)
                                                              : '0'}
                                                          </span>
                                                          <button
                                                            type="button"
                                                            onClick={() =>
                                                              handleDeleteAssetValuationValue(
                                                                selectedValuationRaw.id,
                                                                row.asset.id
                                                              )
                                                            }
                                                            aria-label={`Delete out-of-range valuation for ${row.asset.name}`}
                                                            title="Delete out-of-range valuation"
                                                            className="w-4 h-4 flex items-center justify-center text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 rounded transition-colors cursor-pointer shrink-0"
                                                          >
                                                            <Trash2 className="w-3 h-3" />
                                                          </button>
                                                        </>
                                                      ) : (
                                                        <>
                                                          <span className="font-medium text-[11.5px] sm:text-xs leading-tight text-slate-700 dark:text-slate-200">
                                                            {row.val > 0 ? fmtNum(row.val) : '—'}
                                                          </span>
                                                          <button
                                                            type="button"
                                                            onClick={() => startInlineBalanceEdit(row.asset.id, row.val)}
                                                            aria-label={`Edit balance for ${row.asset.name}`}
                                                            title="Edit balance"
                                                            className="w-4 h-4 flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded transition-colors cursor-pointer shrink-0"
                                                          >
                                                            <Pencil className="w-3 h-3" />
                                                          </button>
                                                        </>
                                                      )}
                                                    </div>
                                                    {row.isNotCurrent && row.staleLabel && (
                                                      <div className="pr-[22px] flex items-center justify-end gap-0.5 text-[9.5px] font-medium font-sans text-amber-600 dark:text-amber-400 leading-tight">
                                                        <Clock className="w-2.5 h-2.5 shrink-0" />
                                                        <span>{row.staleLabel}</span>
                                                      </div>
                                                    )}
                                                    {row.val > 0 && (
                                                      <div className="sm:hidden pr-[22px] text-[9.5px] text-slate-400 dark:text-slate-500 leading-tight">
                                                        {row.sharePct.toFixed(1)}%
                                                      </div>
                                                    )}
                                                  </>
                                                )}
                                              </td>
                                              <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                                                {row.val > 0 ? `${row.sharePct.toFixed(1)}%` : '—'}
                                              </td>
                                              {compareValuationPoint && (
                                                <td className="px-2.5 py-1.5 sm:px-4 sm:py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                                                  {row.diff === null || Math.abs(row.diff) < 0.5 ? (
                                                    <span className="text-slate-400 dark:text-slate-500">
                                                      —
                                                    </span>
                                                  ) : (
                                                    <div
                                                      className={`leading-tight ${
                                                        row.diff > 0
                                                          ? 'text-emerald-600/90 dark:text-emerald-400/90'
                                                          : 'text-red-600/90 dark:text-red-400/90'
                                                      }`}
                                                    >
                                                      <div className="font-medium text-[10.5px] sm:text-[11px]">
                                                        {row.diff > 0 ? '+' : '-'}
                                                        {fmtNum(Math.abs(row.diff))}
                                                      </div>
                                                      {row.diffPct !== null && (
                                                        <div className="text-[9px] sm:text-[10px] opacity-80">
                                                          {row.diffPct >= 0 ? '+' : ''}
                                                          {row.diffPct.toFixed(1)}%
                                                        </div>
                                                      )}
                                                    </div>
                                                  )}
                                                </td>
                                              )}
                                            </tr>
                                          ))}
                                      </React.Fragment>
                                    );
                                  })}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-50 dark:bg-slate-900/70 border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                            <td className="px-2.5 py-2 sm:px-4 sm:py-2.5 text-slate-900 dark:text-slate-100">
                              <span className="sm:hidden">Total</span>
                              <span className="hidden sm:inline">
                                Total ({selectedValuationPoint.date})
                              </span>
                            </td>
                            <td className="hidden sm:table-cell" />
                            <td className="hidden md:table-cell" />
                            <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-slate-50 whitespace-nowrap">
                              <div className="pr-[22px]">
                                <div>{fmtNum(selectedValuationPoint.totalBalance)}</div>
                                <div className="sm:hidden text-[9.5px] font-normal text-slate-500 dark:text-slate-400">
                                  100.0%
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 hidden sm:table-cell whitespace-nowrap">
                              100.0%
                            </td>
                            {compareValuationPoint && (
                              <td className="px-2.5 py-2 sm:px-4 sm:py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                                {selectedCompareDeltaAmount === null ? (
                                  '—'
                                ) : (
                                  <div
                                    className={`leading-tight ${
                                      selectedCompareDeltaAmount >= 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-red-600 dark:text-red-400'
                                    }`}
                                  >
                                    <div className="text-[11px] sm:text-xs">
                                      {selectedCompareDeltaAmount >= 0 ? '+' : '-'}
                                      {fmtNum(Math.abs(selectedCompareDeltaAmount))}
                                    </div>
                                    {selectedCompareDeltaPct !== null && (
                                      <div className="text-[9.5px] sm:text-[10px] font-medium">
                                        {selectedCompareDeltaPct >= 0 ? '+' : ''}
                                        {selectedCompareDeltaPct.toFixed(1)}%
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </>
                ) : null}
              </section>
            </div>
          )}
        </div>
      )}


      {/* ================= ADD / EDIT ASSET MODAL ================= */}
      {assetModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-asset-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAssetModal();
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
                onClick={closeAssetModal}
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
                      closeAssetModal();
                      setActiveSubTab('assets');
                    }}
                    className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Add Account
                  </button>
                </div>
              ) : (
                <>
                  {/* Financial Institution Filter Dropdown */}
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

                  {/* Account Mini-Card Dropdown */}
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
                              <span className="inline-flex items-center gap-1">
                                <PersonIcon
                                  personId={selectedDraftAccount.ownerId ?? null}
                                  people={people}
                                  className="w-2.5 h-2.5 shrink-0"
                                  showJointIcon
                                />
                                <span>{getOwnerDisplayName(selectedDraftAccount.ownerId ?? null, people)}</span>
                              </span>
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
                                      <span className="inline-flex items-center gap-1">
                                        <PersonIcon
                                          personId={acct.ownerId ?? null}
                                          people={people}
                                          className="w-2.5 h-2.5 shrink-0"
                                          showJointIcon
                                        />
                                        <span>{getOwnerDisplayName(acct.ownerId ?? null, people)}</span>
                                      </span>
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

              {/* Standard Asset Class Allocations Editor */}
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

                {/* Quick Presets */}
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

              {/* Optional Geography Classification (Collapsible) */}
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
                        closeAssetModal();
                        handleDeleteAsset(targetId);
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
                    onClick={closeAssetModal}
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
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteSnapshot)}
        title={
          pendingDeleteSnapshot
            ? `Delete snapshot ${pendingDeleteSnapshot.date}?`
            : 'Delete snapshot?'
        }
        description={
          pendingDeleteSnapshot
            ? `This snapshot contains valuations for ${pendingDeleteSnapshot.assetCount} ${
                pendingDeleteSnapshot.assetCount === 1 ? 'asset' : 'assets'
              }. Deleting it cannot be undone.`
            : ''
        }
        details={
          pendingDeleteSnapshot
            ? [
                `${pendingDeleteSnapshot.assetCount} ${
                  pendingDeleteSnapshot.assetCount === 1 ? 'asset' : 'assets'
                } valued in this snapshot`,
                `Snapshot total: ${fmt(pendingDeleteSnapshot.totalBalance)}`,
              ]
            : undefined
        }
        confirmLabel="Delete Snapshot"
        destructive
        onCancel={() => setPendingDeleteSnapshot(null)}
        onConfirm={() => {
          if (!pendingDeleteSnapshot) return;
          handleDeleteValuation(pendingDeleteSnapshot.id);
          setPendingDeleteSnapshot(null);
        }}
      />
    </div>
  );
}
