import {
  Calendar,
  History,
  LayoutDashboard,
  LineChart,
  Plus,
  Wallet,
} from "lucide-react";
import type React from "react";
import { useId, useMemo, useState } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type {
  FireAccount,
  FireActiveDateRange,
  FireDocument,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioValuation,
  FireSecurity,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import { getTodayIsoDate } from "../utils/fireDefaults";
import {
  buildAnnualPortfolioSeries,
  buildSecurityByIdMap,
  buildValuationTimeline,
  computeSecurityHoldingValue,
  resolveEffectiveAssetAllocations,
  sortValuationsAsc,
  summarizePortfolio,
  syncPortfolioWithValuations,
} from "../utils/firePortfolio";
import {
  buildGroupedSelectedYearAssetRows,
  buildNewValuationSnapshot,
  buildSelectedYearAssetRows,
  buildSnapshotListStatsById,
  buildValFormAssetsInfo,
  buildValViewAccountGroups,
  buildValViewAssetsInfo,
  buildValViewFiGroups,
  computeDraftValuationTotal,
  type PendingDeleteSnapshot,
  removeAssetFromValuation,
  toggleSetItem,
  updateValuationAssetBalance,
  updateValuationSecurityPriceInSnapshot,
  type ValAssetRow,
  type ValFiGroup,
} from "../utils/firePortfolioViewHelpers";
import { evaluateBasicArithmetic } from "../utils/mathEval";
import type {
  FirePeopleAccountsSubTab,
  FirePortfolioSubTab,
} from "../utils/urlRouting";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  FirePortfolioAssetModal,
  type PortfolioAssetModalRequest,
} from "./FirePortfolioAssetModal";
import { FirePortfolioHierarchyView } from "./FirePortfolioHierarchyView";
import {
  FirePortfolioOverviewPanel,
  type PortfolioOverviewDrilldown,
} from "./FirePortfolioOverviewPanel";
import {
  FirePortfolioOverviewTab,
  PortfolioOverviewEmptyState,
} from "./FirePortfolioOverviewTab";
import { FirePortfolioValuationsTab } from "./FirePortfolioValuationsTab";
import { FireSecuritiesTab } from "./FireSecuritiesTab";
import { type SubpageTabItem, SubpageTabs } from "./SubpageTabs";

export type { FirePortfolioSubTab };

const PORTFOLIO_TABS: ReadonlyArray<SubpageTabItem<FirePortfolioSubTab>> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "assets", label: "Assets", icon: Wallet },
  { id: "securities", label: "Stocks & ETFs", icon: LineChart },
  { id: "valuations", label: "Valuations", icon: History },
];

interface FirePortfolioViewProps {
  fireDoc: FireDocument;
  subTab?: FirePortfolioSubTab;
  onSelectSubTab?: (tab: FirePortfolioSubTab) => void;
  onUpdatePortfolio: (
    updater: (prev: FirePortfolio) => FirePortfolio,
    label?: string,
  ) => void;
  onUpdateAccounts: (accounts: FireAccount[], label?: string) => void;
  onAddInstitution: (name: string) => void;
  onRenameInstitution: (previousName: string, nextName: string) => void;
  onUpdateInstitutionRange: (
    institutionName: string,
    range: FireActiveDateRange | null,
  ) => void;
  onDeleteInstitution: (name: string) => void;
  onGoToPeopleAccounts: (subTab?: FirePeopleAccountsSubTab) => void;
}

function resolvePortfolioTabs(
  assetsCount: number,
  accountsCount: number,
  totalBalance: number,
  assetsWithAllocationsCount: number,
): ReadonlyArray<SubpageTabItem<FirePortfolioSubTab>> {
  const needsAssets =
    assetsCount === 0 && !(accountsCount > 0 && totalBalance > 0);
  const needsAllocations = assetsCount > 0 && assetsWithAllocationsCount === 0;
  return PORTFOLIO_TABS.map((tab) => {
    if (tab.id !== "assets") return tab;
    if (needsAssets) {
      return {
        ...tab,
        todo: true,
        todoLabel: "Add institutions, accounts & asset balances",
      };
    }
    if (needsAllocations) {
      return {
        ...tab,
        todo: true,
        todoLabel: "Classify asset classes for holdings",
      };
    }
    return tab;
  });
}

function resolveDeleteSnapshotCopy(
  pending: PendingDeleteSnapshot | null,
  fmt: (n: number) => string,
): { title: string; description: string; details: string[] | undefined } {
  if (!pending) {
    return { title: "Delete snapshot?", description: "", details: undefined };
  }
  const word = pending.assetCount === 1 ? "asset" : "assets";
  return {
    title: `Delete snapshot ${pending.date}?`,
    description: `This snapshot contains valuations for ${pending.assetCount} ${word}. Deleting it cannot be undone.`,
    details: [
      `${pending.assetCount} ${word} valued in this snapshot`,
      `Snapshot total: ${fmt(pending.totalBalance)}`,
    ],
  };
}

function usePortfolioDerivedTimeline(
  fireDoc: FireDocument,
  selectedAnnualYear: number | null,
  selectedValuationId: string | null,
  compareValuationId: string | null,
) {
  const { portfolio, accounts, institutionActiveRanges, incomeWorksheet } =
    fireDoc;
  const people = useMemo(
    () => incomeWorksheet?.people ?? [],
    [incomeWorksheet?.people],
  );
  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );
  const sortedAccounts = useMemo(
    () =>
      [...accounts].sort(
        (a, b) =>
          a.institution.localeCompare(b.institution, undefined, {
            sensitivity: "base",
          }) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      ),
    [accounts],
  );
  const valuations = useMemo(
    () => sortValuationsAsc(portfolio.valuations),
    [portfolio.valuations],
  );
  const summary = useMemo(
    () =>
      summarizePortfolio(portfolio, people, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, people, portfolio],
  );
  const fullTimeline = useMemo(
    () => buildValuationTimeline(portfolio, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, portfolio],
  );
  const annualSeries = useMemo(
    () =>
      buildAnnualPortfolioSeries(portfolio, accounts, institutionActiveRanges),
    [accounts, institutionActiveRanges, portfolio],
  );
  const reversedTimeline = useMemo(
    () => [...fullTimeline].reverse(),
    [fullTimeline],
  );
  const selectedAnnualPoint = useMemo(() => {
    if (annualSeries.length === 0) return null;
    if (selectedAnnualYear !== null) {
      const match = annualSeries.find((pt) => pt.year === selectedAnnualYear);
      if (match) return match;
    }
    return annualSeries[annualSeries.length - 1];
  }, [annualSeries, selectedAnnualYear]);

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
    selectedValuationIndex > 0
      ? fullTimeline[selectedValuationIndex - 1]
      : null;

  const selectedValuationRaw = useMemo(
    () =>
      selectedValuationPoint
        ? (valuations.find((v) => v.id === selectedValuationPoint.id) ?? null)
        : null,
    [selectedValuationPoint, valuations],
  );

  const compareCandidates = useMemo(
    () =>
      selectedValuationPoint
        ? reversedTimeline.filter((pt) => pt.id !== selectedValuationPoint.id)
        : [],
    [reversedTimeline, selectedValuationPoint],
  );

  const compareValuationPoint = useMemo(() => {
    if (!selectedValuationPoint || compareValuationId === "__none__") {
      return null;
    }
    if (compareValuationId) {
      const found = fullTimeline.find(
        (pt) =>
          pt.id === compareValuationId && pt.id !== selectedValuationPoint.id,
      );
      if (found) return found;
    }
    return prevValuationPoint;
  }, [
    compareValuationId,
    fullTimeline,
    prevValuationPoint,
    selectedValuationPoint,
  ]);

  const valuationSortedAssets = useMemo(
    () =>
      [...portfolio.assets].sort(
        (a, b) =>
          a.institution.localeCompare(b.institution, undefined, {
            sensitivity: "base",
          }) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      ),
    [portfolio.assets],
  );

  return {
    people,
    accountById,
    sortedAccounts,
    valuations,
    summary,
    fullTimeline,
    annualSeries,
    reversedTimeline,
    selectedAnnualPoint,
    selectedValuationIndex,
    selectedValuationPoint,
    prevValuationPoint,
    selectedValuationRaw,
    compareCandidates,
    compareValuationPoint,
    valuationSortedAssets,
  };
}

function computeGrowthStats(
  fullTimeline: ReturnType<typeof buildValuationTimeline>,
) {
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

function computeCompareDelta(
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

function PortfolioHeader({
  asOfDate,
  hasAssets,
  onOpenCapture,
}: {
  asOfDate: string;
  hasAssets: boolean;
  onOpenCapture: () => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
      <div>
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Portfolio
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Track multi-institution balances over time, classify holdings, and see
          how your allocation shifts.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="whitespace-nowrap">As of</span>
          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
            {asOfDate}
          </span>
        </span>

        {hasAssets && (
          <button
            type="button"
            onClick={onOpenCapture}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Capture Valuation
          </button>
        )}
      </div>
    </div>
  );
}

function useDraftValuationState(
  valuations: FirePortfolioValuation[],
  assets: FirePortfolioAsset[],
  securityById: ReadonlyMap<string, FireSecurity>,
  valuationPanelMode: "view" | "add",
  accountById: Map<string, FireAccount>,
  institutionActiveRanges: Record<string, FireActiveDateRange> | undefined,
  valuationSortedAssets: FirePortfolioAsset[],
) {
  const [draftValDate, setDraftValDate] = useState("");
  const [draftValNote, setDraftValNote] = useState("");
  const [draftValAmounts, setDraftValAmounts] = useState<
    Record<string, string>
  >({});
  const [draftSecurityPrices, setDraftSecurityPrices] = useState<
    Record<string, string>
  >({});
  const [draftAssetUnits, setDraftAssetUnits] = useState<
    Record<string, string>
  >({});
  const [showInactiveAssetsInValForm, setShowInactiveAssetsInValForm] =
    useState(false);

  const draftValuationTotal = useMemo(
    () =>
      computeDraftValuationTotal(
        assets,
        draftValAmounts,
        draftValDate,
        accountById,
        institutionActiveRanges,
        showInactiveAssetsInValForm,
        draftSecurityPrices,
        draftAssetUnits,
        securityById,
      ),
    [
      accountById,
      assets,
      draftAssetUnits,
      draftSecurityPrices,
      draftValAmounts,
      draftValDate,
      institutionActiveRanges,
      securityById,
      showInactiveAssetsInValForm,
    ],
  );

  const draftValuationPriorSnapshot = useMemo(() => {
    if (valuationPanelMode === "view" || !draftValDate) return null;
    const prior = valuations
      .filter((v) => v.date < draftValDate)
      .sort((a, b) => a.date.localeCompare(b.date));
    return prior.length > 0 ? prior[prior.length - 1] : null;
  }, [draftValDate, valuationPanelMode, valuations]);

  const draftValuationPrevTotal = useMemo(() => {
    if (!draftValuationPriorSnapshot) return null;
    return assets.reduce(
      (sum, asset) =>
        sum + Math.max(0, draftValuationPriorSnapshot.values[asset.id] ?? 0),
      0,
    );
  }, [assets, draftValuationPriorSnapshot]);

  const duplicateDateValuation = useMemo(() => {
    if (valuationPanelMode === "view" || !draftValDate) return null;
    return valuations.find((v) => v.date === draftValDate) ?? null;
  }, [draftValDate, valuationPanelMode, valuations]);

  const valFormAssetsInfo = useMemo(
    () =>
      buildValFormAssetsInfo(
        valuationSortedAssets,
        draftValDate,
        accountById,
        institutionActiveRanges,
        showInactiveAssetsInValForm,
      ),
    [
      accountById,
      draftValDate,
      institutionActiveRanges,
      showInactiveAssetsInValForm,
      valuationSortedAssets,
    ],
  );

  return {
    draftValDate,
    setDraftValDate,
    draftValNote,
    setDraftValNote,
    draftValAmounts,
    setDraftValAmounts,
    draftSecurityPrices,
    setDraftSecurityPrices,
    draftAssetUnits,
    setDraftAssetUnits,
    showInactiveAssetsInValForm,
    setShowInactiveAssetsInValForm,
    draftValuationTotal,
    draftValuationPriorSnapshot,
    draftValuationPrevTotal,
    duplicateDateValuation,
    valFormAssetsInfo,
  };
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
  const draftValDateId = useId();
  const draftValNoteId = useId();
  const {
    currency,
    portfolio,
    accounts,
    institutions,
    institutionActiveRanges,
  } = fireDoc;

  const [internalSubTab, setInternalSubTab] =
    useState<FirePortfolioSubTab>("overview");
  const activeSubTab = subTab ?? internalSubTab;
  const setActiveSubTab = (tab: FirePortfolioSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };

  const [chartGranularity, setChartGranularity] = useState<"annual" | "all">(
    "annual",
  );
  const [overviewDimension, setOverviewDimension] = useState<
    "assetClass" | "geography"
  >("assetClass");
  const [splitDisplayMode, setSplitDisplayMode] = useState<
    "both" | "pct" | "amount"
  >("both");
  const [selectedAnnualYear, setSelectedAnnualYear] = useState<number | null>(
    null,
  );
  const [collapsedOverviewFis, setCollapsedOverviewFis] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedOverviewAccounts, setExpandedOverviewAccounts] = useState<
    Set<string>
  >(() => new Set());
  const [assetModalRequest, setAssetModalRequest] =
    useState<PortfolioAssetModalRequest>(null);
  const [overviewDrilldown, setOverviewDrilldown] =
    useState<PortfolioOverviewDrilldown | null>(null);

  const [selectedValuationId, setSelectedValuationId] = useState<string | null>(
    null,
  );
  const [compareValuationId, setCompareValuationId] = useState<string | null>(
    null,
  );
  const [valuationPanelMode, setValuationPanelMode] = useState<"view" | "add">(
    "view",
  );
  const [showInactiveAssetsInValView, setShowInactiveAssetsInValView] =
    useState(false);
  const [collapsedValFis, setCollapsedValFis] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedValAccounts, setExpandedValAccounts] = useState<Set<string>>(
    () => new Set(),
  );
  const [editingInlineAssetId, setEditingInlineAssetId] = useState<
    string | null
  >(null);
  const [inlineAssetAmount, setInlineAssetAmount] = useState("");
  const [editingInlineNoteValId, setEditingInlineNoteValId] = useState<
    string | null
  >(null);
  const [inlineNoteDraft, setInlineNoteDraft] = useState("");
  const [pendingDeleteSnapshot, setPendingDeleteSnapshot] =
    useState<PendingDeleteSnapshot | null>(null);

  const derived = usePortfolioDerivedTimeline(
    fireDoc,
    selectedAnnualYear,
    selectedValuationId,
    compareValuationId,
  );
  const {
    people,
    accountById,
    sortedAccounts,
    valuations,
    summary,
    fullTimeline,
    annualSeries,
    reversedTimeline,
    selectedAnnualPoint,
    selectedValuationIndex,
    selectedValuationPoint,
    prevValuationPoint,
    selectedValuationRaw,
    compareCandidates,
    compareValuationPoint,
    valuationSortedAssets,
  } = derived;

  const securityById = useMemo(
    () => buildSecurityByIdMap(portfolio.securities),
    [portfolio.securities],
  );

  const draft = useDraftValuationState(
    valuations,
    portfolio.assets,
    securityById,
    valuationPanelMode,
    accountById,
    institutionActiveRanges,
    valuationSortedAssets,
  );

  const effectiveOverviewDimension =
    overviewDimension === "geography" && summary.hasGeographyAllocations
      ? "geography"
      : "assetClass";
  const activeSeries =
    chartGranularity === "annual" ? annualSeries : fullTimeline;

  const selectedYearAssetRows = useMemo(
    () =>
      buildSelectedYearAssetRows(
        portfolio.assets,
        selectedAnnualPoint,
        portfolio.securities,
      ),
    [portfolio.assets, portfolio.securities, selectedAnnualPoint],
  );
  const groupedSelectedYearAssetRows = useMemo(
    () =>
      buildGroupedSelectedYearAssetRows(
        selectedYearAssetRows,
        accountById,
        people,
      ),
    [accountById, people, selectedYearAssetRows],
  );
  const allOverviewAccountKeys = useMemo(
    () =>
      groupedSelectedYearAssetRows.flatMap((fiGroup) =>
        fiGroup.subgroups.map((sub) => `${fiGroup.institution}::${sub.key}`),
      ),
    [groupedSelectedYearAssetRows],
  );
  const areAllOverviewAccountsExpanded =
    allOverviewAccountKeys.length > 0 &&
    collapsedOverviewFis.size === 0 &&
    allOverviewAccountKeys.every((key) => expandedOverviewAccounts.has(key));

  const valViewAssetsInfo = useMemo(
    () =>
      buildValViewAssetsInfo(
        valuationSortedAssets,
        selectedValuationPoint,
        compareValuationPoint,
        selectedValuationRaw,
        accountById,
        institutionActiveRanges,
        showInactiveAssetsInValView,
      ),
    [
      accountById,
      compareValuationPoint,
      institutionActiveRanges,
      selectedValuationPoint,
      selectedValuationRaw,
      showInactiveAssetsInValView,
      valuationSortedAssets,
    ],
  );
  const valViewAccountGroups = useMemo(
    () =>
      buildValViewAccountGroups({
        assetsToShow: valViewAssetsInfo.assetsToShow,
        selectedValuationPoint,
        prevValuationPoint,
        compareValuationPoint,
        selectedValuationRaw,
        selectedValuationIndex,
        fullTimeline,
        accountById,
        securityById,
        institutionActiveRanges,
        people,
      }),
    [
      accountById,
      compareValuationPoint,
      fullTimeline,
      institutionActiveRanges,
      people,
      prevValuationPoint,
      securityById,
      selectedValuationIndex,
      selectedValuationPoint,
      selectedValuationRaw,
      valViewAssetsInfo.assetsToShow,
    ],
  );
  const valViewFiGroups = useMemo(
    () =>
      buildValViewFiGroups(
        valViewAccountGroups,
        selectedValuationPoint,
        compareValuationPoint,
      ),
    [compareValuationPoint, selectedValuationPoint, valViewAccountGroups],
  );
  const snapshotListStatsById = useMemo(
    () =>
      buildSnapshotListStatsById(
        valuations,
        fullTimeline,
        valuationSortedAssets,
        accountById,
        institutionActiveRanges,
      ),
    [
      accountById,
      fullTimeline,
      institutionActiveRanges,
      valuationSortedAssets,
      valuations,
    ],
  );

  const valViewStaleCount = useMemo(
    () => valViewFiGroups.reduce((sum, fi) => sum + fi.staleCount, 0),
    [valViewFiGroups],
  );
  const valViewOutOfRangeCount = useMemo(
    () => valViewFiGroups.reduce((sum, fi) => sum + fi.outOfRangeCount, 0),
    [valViewFiGroups],
  );
  const areAllValAccountsExpanded =
    valViewAccountGroups.length > 0 &&
    collapsedValFis.size === 0 &&
    valViewAccountGroups.every((g) => expandedValAccounts.has(g.key));

  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });
  const fmtNum = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true, omitSymbol: true });

  const growthStats = computeGrowthStats(fullTimeline);
  const compareDelta = computeCompareDelta(
    selectedValuationPoint,
    compareValuationPoint,
    prevValuationPoint,
  );

  const assetsWithAllocationsCount = useMemo(
    () =>
      portfolio.assets.filter(
        (a) =>
          (resolveEffectiveAssetAllocations(a, securityById).allocations
            ?.length ?? 0) > 0,
      ).length,
    [portfolio.assets, securityById],
  );
  const portfolioTabs = useMemo(
    () =>
      resolvePortfolioTabs(
        portfolio.assets.length,
        accounts.length,
        summary.totalBalance,
        assetsWithAllocationsCount,
      ),
    [
      accounts.length,
      assetsWithAllocationsCount,
      portfolio.assets.length,
      summary.totalBalance,
    ],
  );

  useEscapeKey(
    !assetModalRequest &&
      (Boolean(pendingDeleteSnapshot) ||
        valuationPanelMode !== "view" ||
        Boolean(editingInlineAssetId) ||
        Boolean(editingInlineNoteValId)),
    () => {
      if (pendingDeleteSnapshot) {
        setPendingDeleteSnapshot(null);
        return;
      }
      if (valuationPanelMode !== "view") setValuationPanelMode("view");
      if (editingInlineAssetId) {
        setEditingInlineAssetId(null);
        setInlineAssetAmount("");
      }
      if (editingInlineNoteValId) {
        setEditingInlineNoteValId(null);
        setInlineNoteDraft("");
      }
    },
  );

  const handleToggleAllOverviewRows = () => {
    setCollapsedOverviewFis(new Set());
    setExpandedOverviewAccounts(
      areAllOverviewAccountsExpanded
        ? new Set()
        : new Set(allOverviewAccountKeys),
    );
  };

  const handleToggleAllValAccounts = () => {
    setCollapsedValFis(new Set());
    setExpandedValAccounts(
      areAllValAccountsExpanded
        ? new Set()
        : new Set(valViewAccountGroups.map((g) => g.key)),
    );
  };

  const handleToggleAllValAccountsForFi = (fiGroup: ValFiGroup) => {
    const isFiCollapsed = collapsedValFis.has(fiGroup.institution);
    const areAllFiExpanded =
      !isFiCollapsed &&
      fiGroup.accounts.length > 0 &&
      fiGroup.accounts.every((g) => expandedValAccounts.has(g.key));

    if (!areAllFiExpanded) {
      setCollapsedValFis((prev) => {
        const next = new Set(prev);
        next.delete(fiGroup.institution);
        return next;
      });
    }
    setExpandedValAccounts((prev) => {
      const next = new Set(prev);
      for (const g of fiGroup.accounts) {
        if (areAllFiExpanded) next.delete(g.key);
        else next.add(g.key);
      }
      return next;
    });
  };

  const openAddAssetModal = (preset?: {
    institution?: string;
    accountId?: string;
    securityId?: string;
  }) => setAssetModalRequest({ mode: "add", preset });

  const openEditAssetModal = (
    asset: FirePortfolioAsset,
    highlightValuationId?: string | null,
  ) => setAssetModalRequest({ mode: "edit", asset, highlightValuationId });

  const handleDeleteAsset = (id: string) => {
    const target = portfolio.assets.find((a) => a.id === id);
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            assets: prev.assets.filter((asset) => asset.id !== id),
            valuations: (prev.valuations ?? []).map((v) =>
              removeAssetFromValuation(v, id),
            ),
          },
          accounts,
          institutionActiveRanges,
        ),
      `Remove asset "${target?.name ?? ""}"`,
    );
  };

  const selectValuationSnapshot = (id: string) => {
    setSelectedValuationId(id);
    setCompareValuationId(null);
    setValuationPanelMode("view");
    setShowInactiveAssetsInValView(false);
    setEditingInlineAssetId(null);
    setInlineAssetAmount("");
    setEditingInlineNoteValId(null);
    setInlineNoteDraft("");
  };

  const openCaptureValuationInline = () => {
    draft.setDraftValDate(getTodayIsoDate());
    draft.setDraftValNote("");
    draft.setShowInactiveAssetsInValForm(false);
    setEditingInlineAssetId(null);
    setEditingInlineNoteValId(null);
    const latestSnap = valuations.at(-1) ?? null;
    const prefill: Record<string, string> = {};
    const prefillUnits: Record<string, string> = {};
    for (const asset of portfolio.assets) {
      prefill[asset.id] = String(Math.round(asset.value));
      if (asset.securityId) {
        const units = asset.units ?? latestSnap?.assetUnits?.[asset.id] ?? 0;
        prefillUnits[asset.id] = String(units);
      }
    }
    const prefillPrices: Record<string, string> = {};
    for (const sec of portfolio.securities ?? []) {
      prefillPrices[sec.id] = String(sec.unitPrice);
    }
    draft.setDraftValAmounts(prefill);
    draft.setDraftAssetUnits(prefillUnits);
    draft.setDraftSecurityPrices(prefillPrices);
    setActiveSubTab("valuations");
    setValuationPanelMode("add");
  };

  const commitInlineBalanceEdit = (assetId: string) => {
    if (!selectedValuationRaw) return;
    const evalRes = evaluateBasicArithmetic(inlineAssetAmount);
    const raw = evalRes.value ?? Number(inlineAssetAmount);
    const targetAsset = portfolio.assets.find((a) => a.id === assetId);
    const linkedSec = targetAsset?.securityId
      ? (securityById.get(targetAsset.securityId) ?? null)
      : null;

    let nextVal = 0;
    let nextUnits: number | undefined;
    if (linkedSec) {
      const units = Number.isFinite(raw)
        ? Math.max(0, Math.round(raw * 1e6) / 1e6)
        : 0;
      const snapPrice =
        selectedValuationRaw.securityPrices?.[linkedSec.id] ??
        linkedSec.unitPrice;
      nextUnits = units;
      nextVal = computeSecurityHoldingValue(units, snapPrice);
    } else {
      nextVal = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    }

    const targetId = selectedValuationRaw.id;
    const targetDate = selectedValuationRaw.date;

    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).map((v) =>
              v.id === targetId
                ? updateValuationAssetBalance(
                    v,
                    assetId,
                    nextVal,
                    targetDate,
                    nextUnits,
                  )
                : v,
            ),
          },
          accounts,
          institutionActiveRanges,
        ),
      linkedSec
        ? `Update units on ${targetDate}`
        : `Update balance on ${targetDate}`,
    );
    setEditingInlineAssetId(null);
    setInlineAssetAmount("");
  };

  const handleCommitSnapshotSecurityPrice = (
    security: FireSecurity,
    nextPrice: number,
  ) => {
    if (!selectedValuationRaw) return;
    const targetId = selectedValuationRaw.id;
    const targetDate = selectedValuationRaw.date;
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).map((v) =>
              v.id === targetId
                ? updateValuationSecurityPriceInSnapshot({
                    valuation: v,
                    security,
                    nextPrice,
                    assets: prev.assets,
                    accountById,
                    institutionActiveRanges,
                  })
                : v,
            ),
          },
          accounts,
          institutionActiveRanges,
        ),
      `Update ${security.symbol} price on ${targetDate}`,
    );
  };

  const handleDeleteAssetValuationValue = (
    valuationId: string,
    assetId: string,
  ) => {
    const assetName =
      portfolio.assets.find((a) => a.id === assetId)?.name ?? "asset";
    const valDate = valuations.find((v) => v.id === valuationId)?.date ?? "";
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          {
            ...prev,
            valuations: (prev.valuations ?? []).map((v) =>
              v.id === valuationId ? removeAssetFromValuation(v, assetId) : v,
            ),
          },
          accounts,
          institutionActiveRanges,
        ),
      `Remove out-of-range value for "${assetName}" on ${valDate}`,
    );
    if (editingInlineAssetId === assetId) {
      setEditingInlineAssetId(null);
      setInlineAssetAmount("");
    }
  };

  const commitInlineNoteEdit = (valId: string) => {
    const trimmed = inlineNoteDraft.trim();
    const targetVal = valuations.find((v) => v.id === valId);
    onUpdatePortfolio(
      (prev) => ({
        ...prev,
        valuations: (prev.valuations ?? []).map((v) =>
          v.id === valId
            ? { ...v, ...(trimmed ? { note: trimmed } : { note: undefined }) }
            : v,
        ),
      }),
      `Update note for ${targetVal?.date ?? "valuation"}`,
    );
    setEditingInlineNoteValId(null);
    setInlineNoteDraft("");
  };

  const handleSaveValuationForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !draft.draftValDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.draftValDate)
    ) {
      return;
    }
    const newVal = buildNewValuationSnapshot({
      portfolio,
      shownAssetIds: new Set(
        draft.valFormAssetsInfo.assetsToShow.map((a) => a.id),
      ),
      draftValDate: draft.draftValDate,
      draftValNote: draft.draftValNote,
      draftValAmounts: draft.draftValAmounts,
      draftSecurityPrices: draft.draftSecurityPrices,
      draftAssetUnits: draft.draftAssetUnits,
    });
    onUpdatePortfolio(
      (prev) =>
        syncPortfolioWithValuations(
          { ...prev, valuations: [...(prev.valuations ?? []), newVal] },
          accounts,
          institutionActiveRanges,
        ),
      `Capture valuation for ${draft.draftValDate}`,
    );
    setSelectedValuationId(newVal.id);
    setCompareValuationId(null);
    setValuationPanelMode("view");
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
          institutionActiveRanges,
        ),
      `Delete valuation ${target?.date ?? ""}`,
    );
    if (selectedValuationId === id) {
      setSelectedValuationId(null);
      setCompareValuationId(null);
    } else if (compareValuationId === id) {
      setCompareValuationId(null);
    }
    setEditingInlineAssetId(null);
    setEditingInlineNoteValId(null);
    setValuationPanelMode("view");
  };

  const deleteCopy = resolveDeleteSnapshotCopy(pendingDeleteSnapshot, fmt);
  const hasAssets = portfolio.assets.length > 0;

  return (
    <div className="space-y-4">
      <PortfolioHeader
        asOfDate={portfolio.asOfDate}
        hasAssets={hasAssets}
        onOpenCapture={openCaptureValuationInline}
      />

      <SubpageTabs
        ariaLabel="Portfolio sections"
        tabs={portfolioTabs}
        activeId={activeSubTab}
        onSelect={setActiveSubTab}
      />

      {activeSubTab === "overview" && !hasAssets && (
        <PortfolioOverviewEmptyState
          onAddFirstAsset={() => openAddAssetModal()}
        />
      )}

      {activeSubTab === "overview" && hasAssets && (
        <FirePortfolioOverviewTab
          summary={summary}
          totalGrowthAmount={growthStats.totalGrowthAmount}
          totalGrowthPct={growthStats.totalGrowthPct}
          firstPoint={growthStats.firstPoint}
          activeSeries={activeSeries}
          fullTimelineCount={fullTimeline.length}
          annualSeries={annualSeries}
          selectedAnnualPoint={selectedAnnualPoint}
          groupedSelectedYearAssetRows={groupedSelectedYearAssetRows}
          effectiveOverviewDimension={effectiveOverviewDimension}
          chartGranularity={chartGranularity}
          splitDisplayMode={splitDisplayMode}
          hasUnallocatedInSelectedYear={
            (selectedAnnualPoint?.unallocatedAmount ?? 0) > 0.5
          }
          hasUnspecifiedGeoInSelectedYear={
            (selectedAnnualPoint?.unspecifiedGeoAmount ?? 0) > 0.5
          }
          areAllOverviewAccountsExpanded={areAllOverviewAccountsExpanded}
          collapsedOverviewFis={collapsedOverviewFis}
          expandedOverviewAccounts={expandedOverviewAccounts}
          people={people}
          currency={currency}
          fmt={fmt}
          fmtNum={fmtNum}
          onSelectDimension={setOverviewDimension}
          onSelectGranularity={setChartGranularity}
          onSelectSplitDisplayMode={setSplitDisplayMode}
          onSelectAnnualYear={setSelectedAnnualYear}
          onToggleAllOverviewRows={handleToggleAllOverviewRows}
          onToggleFi={(inst) =>
            setCollapsedOverviewFis((prev) => toggleSetItem(prev, inst))
          }
          onToggleAccount={(key) =>
            setExpandedOverviewAccounts((prev) => toggleSetItem(prev, key))
          }
          onSelectDrilldown={setOverviewDrilldown}
          onSelectSubTab={setActiveSubTab}
          onGoToPeopleAccounts={onGoToPeopleAccounts}
        />
      )}

      {activeSubTab === "assets" && (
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
          onGoToPeople={() => onGoToPeopleAccounts("people")}
        />
      )}

      {activeSubTab === "securities" && (
        <FireSecuritiesTab
          currency={currency}
          portfolio={portfolio}
          accounts={accounts}
          accountById={accountById}
          people={people}
          institutionActiveRanges={institutionActiveRanges}
          totalPortfolioBalance={summary.totalBalance}
          onUpdatePortfolio={onUpdatePortfolio}
          onOpenEditAsset={(asset) => openEditAssetModal(asset)}
          onOpenAddAssetWithSecurity={(securityId) =>
            openAddAssetModal({ securityId })
          }
        />
      )}

      {activeSubTab === "valuations" && (
        <FirePortfolioValuationsTab
          currency={currency}
          assetsCount={portfolio.assets.length}
          valuationsCount={valuations.length}
          fullTimeline={fullTimeline}
          reversedTimeline={reversedTimeline}
          valuationPanelMode={valuationPanelMode}
          selectedValuationIndex={selectedValuationIndex}
          selectedValuationPoint={selectedValuationPoint}
          selectedValuationRaw={selectedValuationRaw}
          prevValuationPoint={prevValuationPoint}
          compareValuationPoint={compareValuationPoint}
          compareValuationId={compareValuationId}
          compareCandidates={compareCandidates}
          compareSelectValue={compareDelta.compareSelectValue}
          isComparingToPrior={compareDelta.isComparingToPrior}
          selectedCompareDeltaAmount={compareDelta.selectedCompareDeltaAmount}
          selectedCompareDeltaPct={compareDelta.selectedCompareDeltaPct}
          draftValDateId={draftValDateId}
          draftValNoteId={draftValNoteId}
          draftValDate={draft.draftValDate}
          draftValNote={draft.draftValNote}
          draftValAmounts={draft.draftValAmounts}
          securities={portfolio.securities ?? []}
          securityById={securityById}
          draftSecurityPrices={draft.draftSecurityPrices}
          draftAssetUnits={draft.draftAssetUnits}
          duplicateDateValuation={draft.duplicateDateValuation}
          valFormAssetsInfo={draft.valFormAssetsInfo}
          showInactiveAssetsInValForm={draft.showInactiveAssetsInValForm}
          draftValuationPriorSnapshot={draft.draftValuationPriorSnapshot}
          draftValuationTotal={draft.draftValuationTotal}
          draftValuationPrevTotal={draft.draftValuationPrevTotal}
          valViewAssetsInfo={valViewAssetsInfo}
          showInactiveAssetsInValView={showInactiveAssetsInValView}
          valViewAccountGroups={valViewAccountGroups}
          valViewFiGroups={valViewFiGroups}
          valViewStaleCount={valViewStaleCount}
          valViewOutOfRangeCount={valViewOutOfRangeCount}
          areAllValAccountsExpanded={areAllValAccountsExpanded}
          collapsedValFis={collapsedValFis}
          expandedValAccounts={expandedValAccounts}
          snapshotListStatsById={snapshotListStatsById}
          editingInlineAssetId={editingInlineAssetId}
          inlineAssetAmount={inlineAssetAmount}
          editingInlineNoteValId={editingInlineNoteValId}
          inlineNoteDraft={inlineNoteDraft}
          accountById={accountById}
          institutionActiveRanges={institutionActiveRanges}
          people={people}
          fmt={fmt}
          fmtNum={fmtNum}
          onGoToAssets={() => setActiveSubTab("assets")}
          onOpenAddAsset={() => openAddAssetModal()}
          onOpenCaptureValuation={openCaptureValuationInline}
          onSelectSnapshot={selectValuationSnapshot}
          onChangeCompare={setCompareValuationId}
          onChangeDraftDate={draft.setDraftValDate}
          onChangeDraftNote={draft.setDraftValNote}
          onChangeDraftAmount={(assetId, val) =>
            draft.setDraftValAmounts((prev) => ({ ...prev, [assetId]: val }))
          }
          onChangeDraftSecurityPrice={(secId, val) =>
            draft.setDraftSecurityPrices((prev) => ({ ...prev, [secId]: val }))
          }
          onChangeDraftAssetUnits={(assetId, val) =>
            draft.setDraftAssetUnits((prev) => ({ ...prev, [assetId]: val }))
          }
          onCommitSnapshotSecurityPrice={handleCommitSnapshotSecurityPrice}
          onToggleShowInactiveForm={() =>
            draft.setShowInactiveAssetsInValForm((prev) => !prev)
          }
          onCancelValuationEdit={() => setValuationPanelMode("view")}
          onSaveValuationForm={handleSaveValuationForm}
          onToggleShowInactiveView={() =>
            setShowInactiveAssetsInValView((prev) => !prev)
          }
          onToggleAllValAccounts={handleToggleAllValAccounts}
          onToggleValFi={(inst) =>
            setCollapsedValFis((prev) => toggleSetItem(prev, inst))
          }
          onToggleAllValAccountsForFi={handleToggleAllValAccountsForFi}
          onToggleValAccount={(key) =>
            setExpandedValAccounts((prev) => toggleSetItem(prev, key))
          }
          onOpenEditAssetModal={openEditAssetModal}
          onChangeInlineAmount={setInlineAssetAmount}
          onCommitInlineBalanceEdit={commitInlineBalanceEdit}
          onCancelInlineBalanceEdit={() => {
            setEditingInlineAssetId(null);
            setInlineAssetAmount("");
          }}
          onStartInlineBalanceEdit={(row: ValAssetRow) => {
            setEditingInlineAssetId(row.asset.id);
            if (row.security) {
              setInlineAssetAmount(
                String(row.snapshotUnits ?? row.asset.units ?? 0),
              );
            } else {
              setInlineAssetAmount(String(Math.round(row.val)));
            }
          }}
          onDeleteAssetValuationValue={handleDeleteAssetValuationValue}
          onStartInlineNoteEdit={(val: FirePortfolioValuation) => {
            setEditingInlineNoteValId(val.id);
            setInlineNoteDraft(val.note ?? "");
          }}
          onChangeInlineNoteDraft={setInlineNoteDraft}
          onCancelInlineNoteEdit={() => {
            setEditingInlineNoteValId(null);
            setInlineNoteDraft("");
          }}
          onCommitInlineNoteEdit={commitInlineNoteEdit}
          onRequestDeleteSnapshot={setPendingDeleteSnapshot}
        />
      )}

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
        onGoToAssetsTab={() => setActiveSubTab("assets")}
        onUpdatePortfolio={onUpdatePortfolio}
        onDeleteAsset={handleDeleteAsset}
      />

      <FirePortfolioOverviewPanel
        drilldown={overviewDrilldown}
        activeSeries={activeSeries}
        assets={portfolio.assets}
        securities={portfolio.securities}
        accounts={accounts}
        people={people}
        institutionActiveRanges={institutionActiveRanges}
        asOfDate={summary.asOfDate}
        currency={currency}
        dimension={effectiveOverviewDimension}
        onClose={() => setOverviewDrilldown(null)}
        onChangePoint={(pt) =>
          setOverviewDrilldown({
            kind: "point",
            pointId: pt.id,
            dimension: effectiveOverviewDimension,
          })
        }
        onEditAsset={(asset) => openEditAssetModal(asset)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteSnapshot)}
        title={deleteCopy.title}
        description={deleteCopy.description}
        details={deleteCopy.details}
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
