import React, { useMemo, useState } from 'react';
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
  History,
  Landmark,
  LayoutDashboard,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  FireAccount,
  FireActiveDateRange,
  FireDocument,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioValuation,
} from '../types/fire';
import { formatCurrency, generateId } from '../utils/defaults';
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
  UNALLOCATED_ASSET_CLASS_ID,
  UNSPECIFIED_GEOGRAPHY_ID,
} from '../utils/firePortfolio';
import { evaluateBasicArithmetic } from '../utils/mathEval';
import { FirePeopleAccountsSubTab, FirePortfolioSubTab } from '../utils/urlRouting';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { ConfirmDialog } from './ConfirmDialog';
import {
  FirePortfolioAssetModal,
  PortfolioAssetModalRequest,
} from './FirePortfolioAssetModal';
import {
  AssetClassRatioChart,
  PortfolioBreakdownPieCard,
} from './FirePortfolioCharts';
import { FirePortfolioHierarchyView } from './FirePortfolioHierarchyView';
import {
  FirePortfolioOverviewPanel,
  PortfolioOverviewDrilldown,
} from './FirePortfolioOverviewPanel';
import { NumericInput } from './NumericInput';
import { PersonBadge } from './PersonBadge';

export type { FirePortfolioSubTab };

const PORTFOLIO_TABS: ReadonlyArray<SubpageTabItem<FirePortfolioSubTab>> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'assets', label: 'Assets', icon: Wallet },
  { id: 'valuations', label: 'Valuations', icon: History },
];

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
  const [assetModalRequest, setAssetModalRequest] = useState<PortfolioAssetModalRequest>(null);
  const [overviewDrilldown, setOverviewDrilldown] = useState<PortfolioOverviewDrilldown | null>(null);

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
      jointOwnerIds?: string[];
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
      const resolvedJointOwnerIds =
        resolvedOwnerId === null
          ? linkedAcct
            ? linkedAcct.jointOwnerIds
            : item.asset.jointOwnerIds
          : undefined;
      const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people, resolvedJointOwnerIds);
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
          jointOwnerIds: resolvedJointOwnerIds,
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

  // Close active on-page dialog or inline valuation editor on Escape
  useEscapeKey(
    !assetModalRequest &&
      (Boolean(pendingDeleteSnapshot) ||
        valuationPanelMode !== 'view' ||
        Boolean(editingInlineAssetId) ||
        Boolean(editingInlineNoteValId)),
    () => {
      if (pendingDeleteSnapshot) {
        setPendingDeleteSnapshot(null);
        return;
      }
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
  );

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
    setAssetModalRequest({ mode: 'add', preset });
  };

  const openEditAssetModal = (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null
  ) => {
    setAssetModalRequest({ mode: 'edit', asset, highlightValuationId });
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
      const resolvedJointOwnerIds =
        resolvedOwnerId === null
          ? linkedAcct
            ? linkedAcct.jointOwnerIds
            : asset.jointOwnerIds
          : undefined;
      const ownerLabel = getOwnerDisplayName(resolvedOwnerId, people, resolvedJointOwnerIds);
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
          jointOwnerIds: resolvedJointOwnerIds,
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
            onSelectPoint={(pt) =>
              setOverviewDrilldown({
                kind: 'point',
                pointId: pt.id,
                dimension: effectiveOverviewDimension,
              })
            }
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
              onSelectItem={(item) =>
                setOverviewDrilldown({
                  kind: 'assetClass',
                  key: item.key,
                  label: item.label,
                })
              }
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
              onSelectItem={(item) =>
                setOverviewDrilldown({
                  kind: 'geography',
                  key: item.key,
                  label: item.label,
                })
              }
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
              onSelectItem={(item) =>
                setOverviewDrilldown({
                  kind: 'accountType',
                  key: item.key,
                  label: item.label,
                })
              }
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
              onSelectItem={(item) =>
                setOverviewDrilldown({
                  kind: 'institution',
                  key: item.key,
                  label: item.label,
                })
              }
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
                  group.key === '__joint__' || group.key.startsWith('__joint__:')
                    ? JOINT_OWNER_COLOR
                    : getPersonColor(
                        people.find((p) => p.id === group.key),
                        people
                      ),
              }))}
              currency={currency}
              palette="owner"
              emptyText="Assign owners to accounts to see ownership breakdown."
              onSelectItem={(item) =>
                setOverviewDrilldown({
                  kind: 'owner',
                  key: item.key,
                  label: item.label,
                })
              }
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
                      Values in whole {currency}. Click any balance or split cell to inspect.{' '}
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
                              className="bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-left align-middle whitespace-nowrap border-r border-slate-200 dark:border-slate-800 min-w-[180px]"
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
                                emphasis: 'fi' | 'acct' | 'asset',
                                onSelect?: () => void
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
                                const clickable = !isZero && Boolean(onSelect);
                                const handleClick = clickable
                                  ? (e: React.MouseEvent) => {
                                      e.stopPropagation();
                                      onSelect?.();
                                    }
                                  : undefined;
                                const hoverCls = clickable
                                  ? 'cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/35 transition-colors'
                                  : '';

                                if (splitDisplayMode === 'both') {
                                  return (
                                    <React.Fragment key={keyPrefix}>
                                      <td
                                        onClick={handleClick}
                                        className={`pl-2.5 pr-1.5 py-1 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${hoverCls}`}
                                      >
                                        {isZero ? (
                                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                                            —
                                          </span>
                                        ) : (
                                          <span className={amtClass}>{fmtNum(amount)}</span>
                                        )}
                                      </td>
                                      <td
                                        onClick={handleClick}
                                        className={`pl-1.5 pr-2.5 py-1 text-right whitespace-nowrap text-[10px] font-normal text-slate-500 dark:text-slate-400 ${hoverCls}`}
                                      >
                                        {isZero ? '' : `${pct.toFixed(1)}%`}
                                      </td>
                                    </React.Fragment>
                                  );
                                }

                                return (
                                  <td
                                    key={keyPrefix}
                                    onClick={handleClick}
                                    className={`px-3 py-1 text-right whitespace-nowrap border-l border-slate-200/70 dark:border-slate-800/80 ${hoverCls}`}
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
                              const activeDim = isGeoTable ? 'geography' : 'assetClass';
                              const remColId = isGeoTable
                                ? UNSPECIFIED_GEOGRAPHY_ID
                                : UNALLOCATED_ASSET_CLASS_ID;

                              return (
                                <React.Fragment key={fiGroup.institution}>
                                  {/* Financial Institution Group Row */}
                                  <tr
                                    onClick={() => toggleOverviewFi(fiGroup.institution)}
                                    className="bg-slate-100/80 dark:bg-slate-800/65 hover:bg-slate-200/70 dark:hover:bg-slate-800/85 font-semibold cursor-pointer transition-colors"
                                  >
                                    <td className="bg-slate-100 dark:bg-[#1E272E] px-2.5 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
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
                                    <td
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOverviewDrilldown({
                                          kind: 'institution',
                                          key: fiGroup.institution,
                                          label: fiGroup.institution,
                                          point: selectedAnnualPoint,
                                        });
                                      }}
                                      title={`Inspect ${fiGroup.institution} in ${selectedAnnualPoint.year}`}
                                      className="bg-blue-100/55 dark:bg-blue-950/45 hover:bg-blue-200/70 dark:hover:bg-blue-900/55 px-3 py-1 text-right whitespace-nowrap font-semibold text-slate-950 dark:text-white border-r border-blue-200/90 dark:border-blue-800/70 cursor-pointer transition-colors"
                                    >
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
                                        'fi',
                                        () =>
                                          setOverviewDrilldown({
                                            kind: 'institution',
                                            key: fiGroup.institution,
                                            label: fiGroup.institution,
                                            point: selectedAnnualPoint,
                                            dimension: activeDim,
                                            colId: col.id,
                                            colLabel: col.name,
                                          })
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
                                        'fi',
                                        () =>
                                          setOverviewDrilldown({
                                            kind: 'institution',
                                            key: fiGroup.institution,
                                            label: fiGroup.institution,
                                            point: selectedAnnualPoint,
                                            dimension: activeDim,
                                            colId: remColId,
                                            colLabel: remainderLabel,
                                          })
                                      )}
                                  </tr>

                                  {/* Account / Owner Subgroups */}
                                  {!isFiCollapsed &&
                                    fiGroup.subgroups.map((sub) => {
                                      const acctCompositeKey = `${fiGroup.institution}::${sub.key}`;
                                      const isAcctExpanded =
                                        expandedOverviewAccounts.has(acctCompositeKey);
                                      const openAccountPanel = (colId?: string, colLabel?: string) =>
                                        setOverviewDrilldown({
                                          kind: 'account',
                                          institution: fiGroup.institution,
                                          accountKey: sub.key,
                                          accountLabel: sub.accountLabel,
                                          ownerId: sub.ownerId,
                                          jointOwnerIds: sub.jointOwnerIds,
                                          ownerLabel: sub.ownerLabel,
                                          assetIds: sub.rows.map((r) => r.asset.id),
                                          point: selectedAnnualPoint,
                                          dimension: activeDim,
                                          colId,
                                          colLabel,
                                        });

                                      return (
                                        <React.Fragment key={acctCompositeKey}>
                                          <tr
                                            onClick={() => toggleOverviewAccount(acctCompositeKey)}
                                            className="bg-slate-50/80 dark:bg-slate-800/30 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                                          >
                                            <td className="bg-slate-50 dark:bg-[#192127] pl-4 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans">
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
                                                  <>
                                                    <span aria-hidden="true" className="text-[10px] text-slate-400 dark:text-slate-500">·</span>
                                                    <PersonBadge
                                                      personId={sub.ownerId}
                                                      people={people}
                                                      jointOwnerIds={sub.jointOwnerIds}
                                                      iconClassName="w-2.5 h-2.5 shrink-0"
                                                      className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                                                      showJointIcon
                                                    >
                                                      {sub.ownerLabel}
                                                    </PersonBadge>
                                                  </>
                                                )}
                                                {!isAcctExpanded && sub.rows.length > 0 && (
                                                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                                    ({sub.rows.length})
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                            <td
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openAccountPanel();
                                              }}
                                              title={`Inspect ${sub.accountLabel} in ${selectedAnnualPoint.year}`}
                                              className="bg-blue-50/75 dark:bg-blue-950/35 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70 cursor-pointer transition-colors"
                                            >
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
                                                'acct',
                                                () => openAccountPanel(col.id, col.name)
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
                                                'acct',
                                                () => openAccountPanel(remColId, remainderLabel)
                                              )}
                                          </tr>

                                          {/* Individual Asset Rows */}
                                          {isAcctExpanded &&
                                            sub.rows.map((row) => {
                                              const openAssetPanel = (
                                                colId?: string,
                                                colLabel?: string
                                              ) =>
                                                setOverviewDrilldown({
                                                  kind: 'asset',
                                                  assetId: row.asset.id,
                                                  point: selectedAnnualPoint,
                                                  dimension: activeDim,
                                                  colId,
                                                  colLabel,
                                                });
                                              return (
                                                <tr
                                                  key={row.asset.id}
                                                  className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                                                >
                                                  <td
                                                    onClick={() => openAssetPanel()}
                                                    className="bg-white dark:bg-[#161D22] group-hover:bg-slate-50 dark:group-hover:bg-[#1B2329] pl-9 pr-3 py-1 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800 font-sans cursor-pointer"
                                                  >
                                                    <span className="text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                                      {row.asset.name}
                                                    </span>
                                                  </td>

                                                  <td
                                                    onClick={() => openAssetPanel()}
                                                    className="bg-blue-50/55 dark:bg-blue-950/25 group-hover:bg-blue-100/60 dark:group-hover:bg-blue-950/45 px-3 py-1 text-right whitespace-nowrap font-medium text-slate-900 dark:text-slate-100 border-r border-blue-200/90 dark:border-blue-800/70 transition-colors cursor-pointer"
                                                  >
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
                                                      'asset',
                                                      () => openAssetPanel(col.id, col.name)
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
                                                      'asset',
                                                      () =>
                                                        openAssetPanel(remColId, remainderLabel)
                                                    )}
                                                </tr>
                                              );
                                            })}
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
                            <td
                              onClick={() =>
                                setOverviewDrilldown({
                                  kind: 'point',
                                  pointId: selectedAnnualPoint.id,
                                  dimension: isGeoTable ? 'geography' : 'assetClass',
                                })
                              }
                              className="bg-[#EFF6FF] dark:bg-[#132030] hover:bg-blue-100/90 dark:hover:bg-blue-900/50 px-3 py-2 text-left whitespace-nowrap border-r border-blue-200 dark:border-blue-800/80 font-sans font-bold text-slate-950 dark:text-white cursor-pointer transition-colors"
                            >
                              <span>Total ({selectedAnnualPoint.year})</span>
                              <span className="ml-1.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                {selectedAnnualPoint.date}
                              </span>
                            </td>

                            <td
                              onClick={() =>
                                setOverviewDrilldown({
                                  kind: 'point',
                                  pointId: selectedAnnualPoint.id,
                                  dimension: isGeoTable ? 'geography' : 'assetClass',
                                })
                              }
                              className="bg-blue-100/90 dark:bg-blue-900/50 hover:bg-blue-200/80 dark:hover:bg-blue-900/70 px-3 py-2 text-right whitespace-nowrap font-bold text-blue-950 dark:text-white border-r border-blue-200 dark:border-blue-800/80 cursor-pointer transition-colors"
                            >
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
                              const openColPanel = isZero
                                ? undefined
                                : () =>
                                    setOverviewDrilldown({
                                      kind: 'point',
                                      pointId: selectedAnnualPoint.id,
                                      dimension: isGeoTable ? 'geography' : 'assetClass',
                                      colId: col.id,
                                      colLabel: col.name,
                                    });
                              const colHoverCls = openColPanel
                                ? 'cursor-pointer hover:bg-blue-100/80 dark:hover:bg-blue-900/50 transition-colors'
                                : '';
                              if (splitDisplayMode === 'both') {
                                return (
                                  <React.Fragment key={`total-${col.id}`}>
                                    <td
                                      onClick={openColPanel}
                                      className={`pl-2.5 pr-1.5 py-2 text-right whitespace-nowrap text-slate-950 dark:text-white border-l border-blue-200/60 dark:border-blue-900/50 ${colHoverCls}`}
                                    >
                                      {isZero ? (
                                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                                          —
                                        </span>
                                      ) : (
                                        fmtNum(entry.amount)
                                      )}
                                    </td>
                                    <td
                                      onClick={openColPanel}
                                      className={`pl-1.5 pr-2.5 py-2 text-right whitespace-nowrap text-[10px] font-medium text-slate-600 dark:text-slate-300 ${colHoverCls}`}
                                    >
                                      {isZero ? '' : `${entry.pct.toFixed(1)}%`}
                                    </td>
                                  </React.Fragment>
                                );
                              }
                              return (
                                <td
                                  key={`total-${col.id}`}
                                  onClick={openColPanel}
                                  className={`px-3 py-2 text-right whitespace-nowrap text-slate-950 dark:text-white border-l border-blue-200/60 dark:border-blue-900/50 ${colHoverCls}`}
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
                                const remColId = isGeoTable
                                  ? UNSPECIFIED_GEOGRAPHY_ID
                                  : UNALLOCATED_ASSET_CLASS_ID;
                                const openRemPanel =
                                  remAmt <= 0.5
                                    ? undefined
                                    : () =>
                                        setOverviewDrilldown({
                                          kind: 'point',
                                          pointId: selectedAnnualPoint.id,
                                          dimension: isGeoTable ? 'geography' : 'assetClass',
                                          colId: remColId,
                                          colLabel: remainderLabel,
                                        });
                                const remHoverCls = openRemPanel
                                  ? 'cursor-pointer hover:bg-blue-100/80 dark:hover:bg-blue-900/50 transition-colors'
                                  : '';
                                if (splitDisplayMode === 'both') {
                                  return (
                                    <>
                                      <td
                                        onClick={openRemPanel}
                                        className={`pl-2.5 pr-1.5 py-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-200 border-l border-blue-200/60 dark:border-blue-900/50 ${remHoverCls}`}
                                      >
                                        {remAmt <= 0.5 ? '—' : fmtNum(remAmt)}
                                      </td>
                                      <td
                                        onClick={openRemPanel}
                                        className={`pl-1.5 pr-2.5 py-2 text-right whitespace-nowrap text-[10px] font-medium text-slate-600 dark:text-slate-300 ${remHoverCls}`}
                                      >
                                        {remAmt <= 0.5 ? '' : `${remPct.toFixed(1)}%`}
                                      </td>
                                    </>
                                  );
                                }
                                return (
                                  <td
                                    onClick={openRemPanel}
                                    className={`px-3 py-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-200 border-l border-blue-200/60 dark:border-blue-900/50 ${remHoverCls}`}
                                  >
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
                Track portfolio value and allocation across institutions over time.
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
                Add at least{' '}
                <button
                  type="button"
                  onClick={() => setActiveSubTab('assets')}
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  one portfolio asset
                </button>{' '}
                before capturing dated valuations.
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

                              const resolvedOwnerId = linkedAcct?.ownerId ?? asset.ownerId ?? null;
                              const resolvedJointOwnerIds =
                                resolvedOwnerId === null
                                  ? linkedAcct
                                    ? linkedAcct.jointOwnerIds
                                    : asset.jointOwnerIds
                                  : undefined;
                              const resolvedOwnerLabel = getOwnerDisplayName(
                                resolvedOwnerId,
                                people,
                                resolvedJointOwnerIds
                              );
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
                                    <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5">
                                      <span>{asset.institution}</span>
                                      <span className="sm:hidden">
                                        · {getPortfolioAssetTypeLabel(asset.type)}
                                      </span>
                                      {resolvedOwnerLabel && (
                                        <span className="md:hidden inline-flex items-center">
                                          <PersonBadge
                                            personId={resolvedOwnerId}
                                            people={people}
                                            jointOwnerIds={resolvedJointOwnerIds}
                                            iconClassName="w-2.5 h-2.5 shrink-0"
                                            className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                                            showJointIcon
                                          >
                                            {resolvedOwnerLabel}
                                          </PersonBadge>
                                        </span>
                                      )}
                                      {inactiveHint && (
                                        <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                          · {inactiveHint}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                                    {getPortfolioAssetTypeLabel(asset.type)}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                                    <PersonBadge
                                      personId={resolvedOwnerId}
                                      people={people}
                                      jointOwnerIds={resolvedJointOwnerIds}
                                      iconClassName="w-3 h-3 shrink-0"
                                      className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
                                      showJointIcon
                                    >
                                      {resolvedOwnerLabel}
                                    </PersonBadge>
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
                                                {(group.ownerLabel || group.inactiveHint || group.typeLabel) && (
                                                  <div className="md:hidden flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
                                                    {group.ownerLabel && (
                                                      <PersonBadge
                                                        personId={group.ownerId}
                                                        people={people}
                                                        jointOwnerIds={group.jointOwnerIds}
                                                        iconClassName="w-2.5 h-2.5 shrink-0"
                                                        className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                                                        showJointIcon
                                                      >
                                                        {group.ownerLabel}
                                                      </PersonBadge>
                                                    )}
                                                    {group.typeLabel && (
                                                      <span className="sm:hidden">{group.typeLabel}</span>
                                                    )}
                                                    {group.inactiveHint && (
                                                      <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                                        · {group.inactiveHint}
                                                      </span>
                                                    )}
                                                  </div>
                                                )}
                                                {group.inactiveHint && (
                                                  <div className="hidden md:block text-[10.5px] font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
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
                                            <PersonBadge
                                              personId={group.ownerId}
                                              people={people}
                                              jointOwnerIds={group.jointOwnerIds}
                                              iconClassName="w-3 h-3 shrink-0"
                                              className="text-[11px] font-medium px-1.5 py-0.5 rounded-md"
                                              showJointIcon
                                            >
                                              {group.ownerLabel}
                                            </PersonBadge>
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
      <FirePortfolioAssetModal
        request={assetModalRequest}
        currency={currency}
        portfolio={portfolio}
        accounts={accounts}
        sortedAccounts={sortedAccounts}
        accountById={accountById}
        people={people}
        institutionActiveRanges={institutionActiveRanges}
        fmt={fmt}
        onClose={() => setAssetModalRequest(null)}
        onGoToAssetsTab={() => setActiveSubTab('assets')}
        onUpdatePortfolio={onUpdatePortfolio}
        onDeleteAsset={handleDeleteAsset}
      />

      <FirePortfolioOverviewPanel
        drilldown={overviewDrilldown}
        activeSeries={activeSeries}
        assets={portfolio.assets}
        accounts={accounts}
        people={people}
        institutionActiveRanges={institutionActiveRanges}
        asOfDate={summary.asOfDate}
        currency={currency}
        dimension={effectiveOverviewDimension}
        onClose={() => setOverviewDrilldown(null)}
        onChangePoint={(pt) =>
          setOverviewDrilldown({
            kind: 'point',
            pointId: pt.id,
            dimension: effectiveOverviewDimension,
          })
        }
        onEditAsset={(asset) => openEditAssetModal(asset)}
      />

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
