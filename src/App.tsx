import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, Undo2, X } from 'lucide-react';
import { AnnualReportView, ReportSubTab } from './components/AnnualReportView';
import { AppSidebar, MobileBottomNav, MobileTopBar, NavTab } from './components/AppNavigation';
import { AutoCategorizeConfirmModal } from './components/AutoCategorizeConfirmModal';
import { CashflowChecklistModal } from './components/CashflowChecklistView';
import { CashflowUseCaseWelcomeModal } from './components/CashflowUseCaseWelcomeModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DataFileModal } from './components/DataFileModal';
import { DrillDownSheet } from './components/DrillDownSheet';
import { FireChecklistModal } from './components/FireChecklistView';
import { FireDataFileModal } from './components/FireDataFileModal';
import { FireExpenseWorksheetView } from './components/FireExpenseWorksheetView';
import { FireIncomeWorksheetView } from './components/FireIncomeWorksheetView';
import { FireMobileBottomNav, FireMobileTopBar, FireSidebar } from './components/FireNavigation';
import { FirePeopleAccountsView } from './components/FirePeopleAccountsView';
import { FirePortfolioView } from './components/FirePortfolioView';
import { FireProjectionView } from './components/FireProjectionView';
import { FireSettingsView } from './components/FireSettingsView';
import { FireUseCaseWelcomeModal } from './components/FireUseCaseWelcomeModal';
import { FireWelcomeView } from './components/FireWelcomeView';
import { ImportModal } from './components/ImportModal';
import { SettingsSubTab, SettingsView } from './components/SettingsView';
import { SingleRuleApplyModal } from './components/SingleRuleApplyModal';
import { SuiteSplashView } from './components/SuiteSplashView';
import { TaskProgressOverlay } from './components/TaskProgressOverlay';
import { TransactionEditorModal } from './components/TransactionEditorModal';
import { TransactionsView } from './components/TransactionsView';
import { WelcomeView } from './components/WelcomeView';
import { useFirePersistence } from './hooks/useFirePersistence';
import { useLedgerPersistence } from './hooks/useLedgerPersistence';
import { usePrivacyMode } from './hooks/usePrivacyMode';
import { useToast } from './hooks/useToast';
import {
  buildAppDocumentTitle,
  buildMajorNavKey,
  buildUrl,
  FireExpenseSubTab,
  FireIncomeSubTab,
  FireNavTab,
  FirePeopleAccountsSubTab,
  FirePortfolioSubTab,
  FireProjectionSubTab,
  FireSettingsSubTab,
  parseUrlState,
  SuiteApp,
  TxUrlFilters,
  updateBrowserUrl,
} from './utils/urlRouting';
import {
  getDefaultReportPeriod,
  isDateInPeriod,
  ReportPeriod,
} from './utils/dateRange';
import {
  ChecklistButtonPosition,
  FireAccount,
  FireActiveDateRange,
  FireAssumptions,
  FireExpenseWorksheet,
  FireIncomeWorksheet,
  FireModelingSettings,
  FirePortfolio,
  FireYearOverride,
} from './types/fire';
import { DEFAULT_FIRE_MODELING_SETTINGS } from './utils/fireModeling';
import {
  createEmptyFireDocument,
  createEmptyIncomeWorksheet,
} from './utils/fireDefaults';
import { summarizeExpenseWorksheet } from './utils/fireExpenseWorksheet';
import { calculateAgeFromBirthYear } from './utils/fireIncomeWorksheet';
import {
  buildFireChecklistSummary,
  buildFirePageTodos,
  ChecklistDestination,
  ChecklistUseCase,
  FireChecklistItem,
  getChecklistUseCaseMeta,
  hasFireUserData,
} from './utils/fireChecklist';
import {
  collectInstitutions,
  getInstitutionKey,
  normalizeIsoDateOrNull,
  summarizePortfolio,
  syncAssetsWithAccounts,
} from './utils/firePortfolio';
import {
  AccountType,
  CashflowChecklistUseCase,
  CategorizationRule,
  Category,
  DrillDownContext,
  ParsedImportRow,
  RuleAppliesTo,
  RuleMatchType,
  Tag,
  Transaction,
  TransactionExportSettings,
} from './types/finance';
import {
  buildCashflowChecklistSummary,
  buildCashflowPageTodos,
  CashflowChecklistDestination,
  CashflowChecklistItem,
  getCashflowUseCaseMeta,
  hasCashflowUserData,
} from './utils/cashflowChecklist';
import { exportTransactions, TransactionExportFormat } from './utils/transactionExport';
import {
  analyzeRulesOnTransactions,
  applyRulesToTransactions,
  getRuleKeywords,
} from './utils/categorizer';
import {
  buildCategoryDisplayNameMap,
  DEFAULT_CATEGORIES,
  DEFAULT_RULES,
  formatCurrency,
  generateId,
  getAccountTypeLabel,
  normalizePageSize,
} from './utils/defaults';
import { filterDrillDownTransactions } from './utils/drillDown';
import {
  createImportHash,
  ImportProgressCallback,
  SLICE_BUDGET_MS,
  yieldToMain,
} from './utils/importers';
import { findTagByName, normalizeTagName, pickNextTagColor } from './utils/tags';
import { normalizeCategorySortKey } from './utils/categories';

export default function App() {
  const { toastState, showToast } = useToast();
  const { privacyMode, togglePrivacyMode } = usePrivacyMode();

  // Initial URL parsing
  const initialUrlState = useMemo(() => parseUrlState(), []);

  // Navigation & Modals
  const [suiteApp, setSuiteApp] = useState<SuiteApp>(() => initialUrlState.suiteApp ?? 'suite');
  const [activeTab, setActiveTab] = useState<NavTab>(() => initialUrlState.activeTab);
  const [fireTab, setFireTab] = useState<FireNavTab>(() => initialUrlState.fireTab ?? 'projection');
  const [fireProjectionSubTab, setFireProjectionSubTab] = useState<FireProjectionSubTab>(
    () => initialUrlState.fireProjectionSubTab ?? 'overview'
  );
  const [firePortfolioSubTab, setFirePortfolioSubTab] = useState<FirePortfolioSubTab>(
    () => initialUrlState.firePortfolioSubTab ?? 'overview'
  );
  const [fireIncomeSubTab, setFireIncomeSubTab] = useState<FireIncomeSubTab>(
    () => initialUrlState.fireIncomeSubTab ?? 'overview'
  );
  const [fireExpenseSubTab, setFireExpenseSubTab] = useState<FireExpenseSubTab>(
    () => initialUrlState.fireExpenseSubTab ?? 'overview'
  );
  const [firePeopleAccountsSubTab, setFirePeopleAccountsSubTab] =
    useState<FirePeopleAccountsSubTab>(() => initialUrlState.firePeopleAccountsSubTab ?? 'people');
  const [fireSettingsSubTab, setFireSettingsSubTab] = useState<FireSettingsSubTab>(
    () => initialUrlState.fireSettingsSubTab ?? 'display'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ccf_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>(() => initialUrlState.reportSubTab);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(() => initialUrlState.settingsSubTab);
  const [reportYear, setReportYear] = useState<number>(() => initialUrlState.reportYear ?? new Date().getFullYear());
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>(
    () => initialUrlState.reportPeriod ?? getDefaultReportPeriod()
  );
  const [comparisonYear, setComparisonYear] = useState<number | undefined>(() => initialUrlState.compYear);
  const [comparisonMode, setComparisonMode] = useState<'monthly' | 'annual' | undefined>(() => initialUrlState.compMode);
  const [txFilters, setTxFilters] = useState<TxUrlFilters>(() => initialUrlState.txFilters ?? {});
  const [importOpen, setImportOpen] = useState(false);
  const [dataFileModalOpen, setDataFileModalOpen] = useState(false);
  const [fireDataFileModalOpen, setFireDataFileModalOpen] = useState(false);
  const [fireChecklistModalOpen, setFireChecklistModalOpen] = useState(false);
  const [checklistHiddenNoticeOpen, setChecklistHiddenNoticeOpen] = useState(false);
  const [cashflowChecklistModalOpen, setCashflowChecklistModalOpen] = useState(false);
  const [cashflowChecklistHiddenNoticeOpen, setCashflowChecklistHiddenNoticeOpen] = useState(false);
  const [fireConfirmClearStorageOpen, setFireConfirmClearStorageOpen] = useState(false);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ccf_sidebar_collapsed', String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    transaction: Transaction | null;
    title?: string;
  }>({ open: false, transaction: null });
  const [drillDown, setDrillDown] = useState<DrillDownContext | null>(() => initialUrlState.drillDown ?? null);

  const isPopStateNavRef = useRef(false);
  const lastMajorNavKeyRef = useRef<string>('');
  const [popStateSeq, setPopStateSeq] = useState(0);

  // Handle browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      isPopStateNavRef.current = true;
      const state = parseUrlState();
      setSuiteApp(state.suiteApp ?? 'suite');
      setActiveTab(state.activeTab);
      setFireTab(state.fireTab ?? 'projection');
      setFireProjectionSubTab(state.fireProjectionSubTab ?? 'overview');
      setFirePortfolioSubTab(state.firePortfolioSubTab ?? 'overview');
      setFireIncomeSubTab(state.fireIncomeSubTab ?? 'overview');
      setFireExpenseSubTab(state.fireExpenseSubTab ?? 'overview');
      setFirePeopleAccountsSubTab(state.firePeopleAccountsSubTab ?? 'people');
      setFireSettingsSubTab(state.fireSettingsSubTab ?? 'display');
      setReportSubTab(state.reportSubTab);
      setSettingsSubTab(state.settingsSubTab);
      if (state.reportYear) setReportYear((prev) => (prev === state.reportYear ? prev : state.reportYear!));
      if (state.reportPeriod) {
        const nextPeriod = state.reportPeriod;
        setReportPeriod((prev) =>
          prev.startYm === nextPeriod.startYm && prev.monthCount === nextPeriod.monthCount
            ? prev
            : nextPeriod
        );
      }
      setComparisonYear((prev) => (prev === state.compYear ? prev : state.compYear));
      setComparisonMode((prev) => (prev === state.compMode ? prev : state.compMode));
      setTxFilters((prev) => {
        const next = state.txFilters ?? {};
        if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        return next;
      });
      setDrillDown((prev) => {
        const next = state.drillDown ?? null;
        if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        return next;
      });
      setPopStateSeq((n) => n + 1);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  const handleComparisonSettingsChange = useCallback(
    (settings: { priorYear?: number; amountMode?: 'monthly' | 'annual' }) => {
      if (settings.priorYear !== undefined) {
        setComparisonYear((prev) => (prev === settings.priorYear ? prev : settings.priorYear));
      }
      if (settings.amountMode !== undefined) {
        setComparisonMode((prev) => (prev === settings.amountMode ? prev : settings.amountMode));
      }
    },
    []
  );

  const handleTxFiltersChange = useCallback((filters: TxUrlFilters) => {
    setTxFilters((prev) => {
      if (
        prev.search === filters.search &&
        prev.flowFilter === filters.flowFilter &&
        prev.categoryFilter === filters.categoryFilter &&
        prev.tagFilter === filters.tagFilter &&
        prev.startYm === filters.startYm &&
        prev.endYm === filters.endYm &&
        prev.accountFilter === filters.accountFilter &&
        prev.minAmount === filters.minAmount &&
        prev.maxAmount === filters.maxAmount &&
        prev.sortField === filters.sortField &&
        prev.sortAsc === filters.sortAsc &&
        prev.page === filters.page
      ) {
        return prev;
      }
      return filters;
    });
  }, []);

  const [autoCatPreviewState, setAutoCatPreviewState] = useState<{
    open: boolean;
    transactionIds?: string[] | null;
    filterLabel?: string | null;
  }>({ open: false });
  const [singleRuleApplyState, setSingleRuleApplyState] = useState<{
    tx: Transaction;
    matchingRules: CategorizationRule[];
  } | null>(null);

  // Confirmation Dialog State
  const [confirmClearStorageOpen, setConfirmClearStorageOpen] = useState(false);
  const [confirmLoadCashflowOpen, setConfirmLoadCashflowOpen] = useState(false);
  const [confirmLoadFireOpen, setConfirmLoadFireOpen] = useState(false);
  const pendingLoadCashflowOnLoadedRef = useRef<(() => void) | undefined>(undefined);
  const pendingLoadFireOnLoadedRef = useRef<(() => void) | undefined>(undefined);
  const [pendingBulkDeleteIds, setPendingBulkDeleteIds] = useState<string[] | null>(null);
  const [pendingConfigUpdate, setPendingConfigUpdate] = useState<{
    sourceLabel: string;
    categories: Category[];
    rules: CategorizationRule[];
  } | null>(null);

  const handleAfterClearStorage = useCallback(() => {
    setDrillDown(null);
    setActiveTab('report');
    setSettingsSubTab('categories');
    setReportPeriod(getDefaultReportPeriod());
    setDataFileModalOpen(false);
    setConfirmClearStorageOpen(false);
  }, []);

  const {
    isHydratingStorage,
    showWelcome,
    welcomeNotice,
    isDark,
    handleSetDarkMode,
    ledger,
    lastSavedLedger,
    unsavedChangesLog,
    undoStack,
    localFileInputRef,
    localFileHandle,
    localFileName,
    localFileSavedAt,
    hasUnsavedFileChanges,
    browserSavedAt,
    isFileBusy,
    storageError,
    clearStorageError,
    isClearingStorage,
    fileProgress,
    handleGetStarted,
    clearBrowserStorage,
    startOverFromScratch: startOverCashflowFromScratch,
    requestLoadFromFile,
    handleLocalFileInputChange,
    handleSaveToLocalFile,
    updateLedger,
    handleUndo,
  } = useLedgerPersistence({
    isActiveApp: suiteApp === 'cashflow',
    showToast,
    onAfterClearStorage: handleAfterClearStorage,
  });

  const {
    isHydratingFire,
    hasEnteredFire,
    fireDoc,
    lastSavedFireDoc,
    unsavedChangesLog: fireUnsavedChangesLog,
    undoStack: fireUndoStack,
    localFileInputRef: fireLocalFileInputRef,
    localFileHandle: fireLocalFileHandle,
    localFileName: fireLocalFileName,
    localFileSavedAt: fireLocalFileSavedAt,
    hasUnsavedFileChanges: fireHasUnsavedFileChanges,
    browserSavedAt: fireBrowserSavedAt,
    isFileBusy: fireIsFileBusy,
    storageError: fireStorageError,
    clearStorageError: clearFireStorageError,
    isClearingStorage: isClearingFireStorage,
    fileProgress: fireFileProgress,
    enterFireWorkspace,
    clearFireStorage,
    startOverFromScratch: startOverFireFromScratch,
    requestLoadFromFile: requestLoadFireFromFile,
    handleLocalFileInputChange: handleFireLocalFileInputChange,
    handleSaveToLocalFile: handleSaveFireToLocalFile,
    updateFireDoc,
    handleUndo: handleFireUndo,
  } = useFirePersistence({
    isActiveApp: suiteApp === 'fire',
    showToast,
    defaultCurrency: ledger.currency,
  });

  const closeFireDataFileModal = useCallback(() => {
    setFireDataFileModalOpen(false);
  }, []);

  const handleRequestLoadCashflowWithConfirm = useCallback(
    (onLoaded?: () => void) => {
      if (hasUnsavedFileChanges) {
        pendingLoadCashflowOnLoadedRef.current = onLoaded;
        setConfirmLoadCashflowOpen(true);
        return;
      }
      void requestLoadFromFile(onLoaded);
    },
    [hasUnsavedFileChanges, requestLoadFromFile]
  );

  const handleConfirmLoadCashflow = useCallback(() => {
    const onLoaded = pendingLoadCashflowOnLoadedRef.current;
    pendingLoadCashflowOnLoadedRef.current = undefined;
    setConfirmLoadCashflowOpen(false);
    void requestLoadFromFile(onLoaded);
  }, [requestLoadFromFile]);

  const handleRequestLoadFireWithConfirm = useCallback(
    (onLoaded?: () => void) => {
      if (fireHasUnsavedFileChanges) {
        pendingLoadFireOnLoadedRef.current = onLoaded;
        setConfirmLoadFireOpen(true);
        return;
      }
      void requestLoadFireFromFile(onLoaded);
    },
    [fireHasUnsavedFileChanges, requestLoadFireFromFile]
  );

  const handleConfirmLoadFire = useCallback(() => {
    const onLoaded = pendingLoadFireOnLoadedRef.current;
    pendingLoadFireOnLoadedRef.current = undefined;
    setConfirmLoadFireOpen(false);
    void requestLoadFireFromFile(onLoaded);
  }, [requestLoadFireFromFile]);

  const handleChangeExportSettings = useCallback(
    (next: TransactionExportSettings) => {
      updateLedger(
        (prev) => ({
          ...prev,
          exportSettings: next,
        }),
        'Update export settings'
      );
    },
    [updateLedger]
  );

  const handleOpenExportSettings = useCallback(() => {
    setActiveTab('settings');
    setSettingsSubTab('export');
  }, []);

  const handleUpdateFireAssumptions = useCallback(
    (updater: (prev: FireAssumptions) => FireAssumptions, label = 'Update FIRE assumptions') => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          assumptions: updater(prev.assumptions),
        }),
        label
      );
      if (/^(Apply |Reset )/.test(label)) {
        showToast(label, true);
      }
    },
    [showToast, updateFireDoc]
  );

  const handleUpdateFireModelingSettings = useCallback(
    (
      updater: (prev: FireModelingSettings) => FireModelingSettings,
      label = 'Update FIRE modeling settings'
    ) => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          modelingSettings: updater(prev.modelingSettings ?? DEFAULT_FIRE_MODELING_SETTINGS),
        }),
        label
      );
      if (/^(Apply |Reset )/.test(label)) {
        showToast(label, true);
      }
    },
    [showToast, updateFireDoc]
  );

  const handleUpdateFireYearOverride = useCallback(
    (year: number, override: FireYearOverride | null) => {
      updateFireDoc((prev) => {
        const nextOverrides = { ...prev.yearOverrides };
        if (override) {
          nextOverrides[year] = override;
        } else {
          delete nextOverrides[year];
        }
        return {
          ...prev,
          yearOverrides: nextOverrides,
        };
      }, override ? `Set year ${year} override` : `Clear year ${year} override`);
    },
    [updateFireDoc]
  );

  const handleUpdateFirePortfolio = useCallback(
    (updater: (prev: FirePortfolio) => FirePortfolio, label = 'Update portfolio') => {
      updateFireDoc((prev) => {
        const nextPortfolio = updater(prev.portfolio);
        const nextInstitutions = collectInstitutions(
          prev.institutions,
          prev.accounts,
          nextPortfolio.assets
        );
        return {
          ...prev,
          portfolio: nextPortfolio,
          institutions: nextInstitutions,
        };
      }, label);
    },
    [updateFireDoc]
  );

  const handleAddFireInstitution = useCallback(
    (rawName: string) => {
      const trimmed = rawName.trim();
      if (!trimmed) return;
      updateFireDoc((prev) => {
        const exists = prev.institutions.some(
          (inst) => inst.trim().toLowerCase() === trimmed.toLowerCase()
        );
        if (exists) return prev;
        return {
          ...prev,
          institutions: [...prev.institutions, trimmed].sort((a, b) => a.localeCompare(b)),
        };
      }, `Add institution "${trimmed}"`);
    },
    [updateFireDoc]
  );

  const handleRenameFireInstitution = useCallback(
    (previousName: string, nextRawName: string) => {
      const prevTrimmed = previousName.trim();
      const nextTrimmed = nextRawName.trim();
      if (!prevTrimmed || !nextTrimmed || prevTrimmed === nextTrimmed) return;
      const prevKey = getInstitutionKey(prevTrimmed);
      const nextKey = getInstitutionKey(nextTrimmed);
      updateFireDoc((prev) => {
        const nextAccounts = prev.accounts.map((acct) =>
          getInstitutionKey(acct.institution) === prevKey
            ? { ...acct, institution: nextTrimmed }
            : acct
        );
        const nextAssets = prev.portfolio.assets.map((asset) =>
          getInstitutionKey(asset.institution) === prevKey
            ? { ...asset, institution: nextTrimmed }
            : asset
        );
        const baseInstitutions = prev.institutions.map((inst) =>
          getInstitutionKey(inst) === prevKey ? nextTrimmed : inst
        );
        let nextRanges = prev.institutionActiveRanges;
        if (prev.institutionActiveRanges && prev.institutionActiveRanges[prevKey]) {
          nextRanges = { ...prev.institutionActiveRanges };
          const moved = nextRanges[prevKey];
          delete nextRanges[prevKey];
          if (nextKey) {
            nextRanges[nextKey] = moved;
          }
        }
        return {
          ...prev,
          accounts: nextAccounts,
          portfolio: { ...prev.portfolio, assets: nextAssets },
          institutions: collectInstitutions(baseInstitutions, nextAccounts, nextAssets),
          ...(nextRanges && Object.keys(nextRanges).length > 0
            ? { institutionActiveRanges: nextRanges }
            : { institutionActiveRanges: undefined }),
        };
      }, `Rename institution "${prevTrimmed}"`);
      showToast(`Renamed institution to "${nextTrimmed}"`, true);
    },
    [showToast, updateFireDoc]
  );

  const handleUpdateFireInstitutionRange = useCallback(
    (institutionName: string, range: FireActiveDateRange | null) => {
      const key = getInstitutionKey(institutionName);
      if (!key) return;
      const activeFrom = normalizeIsoDateOrNull(range?.activeFrom);
      const activeTo = normalizeIsoDateOrNull(range?.activeTo);
      updateFireDoc((prev) => {
        const nextRanges: Record<string, FireActiveDateRange> = {
          ...(prev.institutionActiveRanges ?? {}),
        };
        if (!activeFrom && !activeTo) {
          delete nextRanges[key];
        } else {
          nextRanges[key] = {
            ...(activeFrom ? { activeFrom } : {}),
            ...(activeTo ? { activeTo } : {}),
          };
        }
        return {
          ...prev,
          ...(Object.keys(nextRanges).length > 0
            ? { institutionActiveRanges: nextRanges }
            : { institutionActiveRanges: undefined }),
        };
      }, `Update active dates for "${institutionName.trim()}"`);
    },
    [updateFireDoc]
  );

  const handleDeleteFireInstitution = useCallback(
    (rawName: string) => {
      const targetKey = getInstitutionKey(rawName);
      if (!targetKey) return;
      updateFireDoc((prev) => {
        let nextRanges = prev.institutionActiveRanges;
        if (prev.institutionActiveRanges && prev.institutionActiveRanges[targetKey]) {
          nextRanges = { ...prev.institutionActiveRanges };
          delete nextRanges[targetKey];
        }
        return {
          ...prev,
          institutions: prev.institutions.filter(
            (inst) => getInstitutionKey(inst) !== targetKey
          ),
          ...(nextRanges && Object.keys(nextRanges).length > 0
            ? { institutionActiveRanges: nextRanges }
            : { institutionActiveRanges: undefined }),
        };
      }, `Remove institution "${rawName.trim()}"`);
      showToast(`Removed institution "${rawName.trim()}"`, true);
    },
    [showToast, updateFireDoc]
  );

  const handleUpdateFireAccounts = useCallback(
    (accounts: FireAccount[], label = 'Update FIRE accounts') => {
      updateFireDoc((prev) => {
        const nextAssets = syncAssetsWithAccounts(prev.portfolio.assets, accounts);
        return {
          ...prev,
          accounts,
          portfolio: { ...prev.portfolio, assets: nextAssets },
          institutions: collectInstitutions(prev.institutions, accounts, nextAssets),
        };
      }, label);
    },
    [updateFireDoc]
  );

  const handleUpdateFireExpenseWorksheet = useCallback(
    (
      updater: (prev: FireExpenseWorksheet) => FireExpenseWorksheet,
      label = 'Update expense worksheet'
    ) => {
      updateFireDoc((prev) => {
        const current: FireExpenseWorksheet = prev.expenseWorksheet ?? {
          annualItems: [],
          periodicItems: [],
        };
        const nextWorksheet = updater(current);
        const hasExpenseRows =
          nextWorksheet.annualItems.length > 0 || nextWorksheet.periodicItems.length > 0;
        const currentYear = new Date().getFullYear();
        const people = prev.incomeWorksheet?.people ?? [];
        const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
        const primaryAge = primaryPerson
          ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
          : prev.assumptions.currentAge;
        const lifespanYears = Math.max(
          1,
          Math.round(prev.assumptions.lifeExpectancyAge) - Math.round(primaryAge) + 1
        );
        const nextAnnualExpenses = hasExpenseRows
          ? Math.max(
              0,
              Math.round(
                summarizeExpenseWorksheet(nextWorksheet, {
                  currentYear,
                  lifespanYears,
                }).combinedAnnualExpenses
              )
            )
          : prev.assumptions.annualExpenses;
        return {
          ...prev,
          expenseWorksheet: nextWorksheet,
          assumptions:
            nextAnnualExpenses !== prev.assumptions.annualExpenses
              ? { ...prev.assumptions, annualExpenses: nextAnnualExpenses }
              : prev.assumptions,
        };
      }, label);
    },
    [updateFireDoc]
  );

  const handleUpdateFireIncomeWorksheet = useCallback(
    (
      updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
      label = 'Update income worksheet'
    ) => {
      updateFireDoc((prev) => {
        const current: FireIncomeWorksheet =
          prev.incomeWorksheet ??
          createEmptyIncomeWorksheet(
            prev.assumptions.currentAge,
            prev.assumptions.preRetirementReturnPct
          );
        return {
          ...prev,
          incomeWorksheet: updater(current),
        };
      }, label);
    },
    [updateFireDoc]
  );

  const handleToggleFireChecklistItem = useCallback(
    (item: FireChecklistItem) => {
      updateFireDoc((prev) => {
        const current = prev.setupChecklist ?? { checkedIds: [] };
        const checkedSet = new Set(current.checkedIds);
        const uncheckedAutoSet = new Set(current.uncheckedAutoIds ?? []);

        if (item.isAutoCompleted) {
          if (item.isChecked) {
            uncheckedAutoSet.add(item.id);
          } else {
            uncheckedAutoSet.delete(item.id);
          }
        } else {
          if (checkedSet.has(item.id)) {
            checkedSet.delete(item.id);
          } else {
            checkedSet.add(item.id);
          }
        }

        const nextUnchecked = Array.from(uncheckedAutoSet);
        return {
          ...prev,
          setupChecklist: {
            ...current,
            checkedIds: Array.from(checkedSet),
            ...(nextUnchecked.length > 0
              ? { uncheckedAutoIds: nextUnchecked }
              : { uncheckedAutoIds: undefined }),
          },
        };
      }, `${item.isChecked ? 'Uncheck' : 'Complete'} "${item.title}"`);
    },
    [updateFireDoc]
  );

  const handleResetFireChecklistChecks = useCallback(() => {
    updateFireDoc((prev) => {
      const bannerDismissed = prev.setupChecklist?.bannerDismissed;
      const buttonHidden = prev.setupChecklist?.buttonHidden;
      const buttonPosition = prev.setupChecklist?.buttonPosition;
      const useCase = prev.setupChecklist?.useCase;
      const hasPrefs = Boolean(bannerDismissed || buttonHidden || buttonPosition || useCase);
      return {
        ...prev,
        setupChecklist: hasPrefs
          ? {
              checkedIds: [],
              ...(bannerDismissed ? { bannerDismissed: true } : {}),
              ...(buttonHidden ? { buttonHidden: true } : {}),
              ...(buttonPosition ? { buttonPosition } : {}),
              ...(useCase ? { useCase } : {}),
            }
          : undefined,
      };
    }, 'Reset setup checklist checks');
    showToast('Reset manual checklist marks', true);
  }, [showToast, updateFireDoc]);

  const handleDismissFireChecklistBanner = useCallback(() => {
    updateFireDoc((prev) => ({
      ...prev,
      setupChecklist: {
        ...(prev.setupChecklist ?? { checkedIds: [] }),
        bannerDismissed: true,
      },
    }), 'Dismiss setup checklist banner');
  }, [updateFireDoc]);

  const handleSelectChecklistUseCase = useCallback(
    (useCase: ChecklistUseCase) => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            useCase,
          },
        }),
        'Update setup checklist focus'
      );
    },
    [updateFireDoc]
  );

  const handleCompleteUseCaseWelcome = useCallback(
    (useCase: ChecklistUseCase) => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            useCase,
          },
        }),
        `Select ${getChecklistUseCaseMeta(useCase).shortLabel}`
      );
      if (useCase === 'portfolio') {
        setFireTab('portfolio');
        setFirePortfolioSubTab('overview');
      } else {
        setFireTab('projection');
        setFireProjectionSubTab('overview');
      }
    },
    [updateFireDoc]
  );

  const handleSetChecklistButtonHidden = useCallback(
    (hidden: boolean, showInlineNotice = false) => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            buttonHidden: hidden,
          },
        }),
        hidden ? 'Hide setup checklist button' : 'Show setup checklist button'
      );
      if (hidden) {
        if (showInlineNotice) {
          setChecklistHiddenNoticeOpen(true);
        }
        showToast('Checklist button hidden. Bring it back anytime in Settings → Display.', true);
      } else {
        setChecklistHiddenNoticeOpen(false);
        showToast('Checklist button restored', true);
      }
    },
    [showToast, updateFireDoc]
  );

  const handleSetChecklistButtonPosition = useCallback(
    (buttonPosition: ChecklistButtonPosition) => {
      updateFireDoc(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            buttonPosition,
          },
        }),
        'Move setup checklist button'
      );
    },
    [updateFireDoc]
  );

  const checklistButtonPosition: ChecklistButtonPosition =
    fireDoc.setupChecklist?.buttonPosition ?? 'bottom-right';

  const checklistButtonPosClass =
    checklistButtonPosition === 'top-left'
      ? `top-14 left-3 lg:top-4 ${sidebarCollapsed ? 'lg:left-20' : 'lg:left-60'}`
      : checklistButtonPosition === 'bottom-right'
      ? 'bottom-[4.5rem] right-3 lg:bottom-5 lg:right-4'
      : checklistButtonPosition === 'bottom-left'
      ? `bottom-[4.5rem] left-3 lg:bottom-5 ${sidebarCollapsed ? 'lg:left-20' : 'lg:left-60'}`
      : 'top-14 right-3 lg:top-4 lg:right-4';

  const handleNavigateFireChecklistDestination = useCallback((dest: ChecklistDestination) => {
    if (dest.projectionSubTab) setFireProjectionSubTab(dest.projectionSubTab);
    if (dest.portfolioSubTab) setFirePortfolioSubTab(dest.portfolioSubTab);
    if (dest.incomeSubTab) setFireIncomeSubTab(dest.incomeSubTab);
    if (dest.expenseSubTab) setFireExpenseSubTab(dest.expenseSubTab);
    if (dest.peopleSubTab) setFirePeopleAccountsSubTab(dest.peopleSubTab);
    setFireChecklistModalOpen(false);
    setFireTab(dest.fireTab);
  }, []);

  const handleToggleCashflowChecklistItem = useCallback(
    (item: CashflowChecklistItem) => {
      updateLedger((prev) => {
        const current = prev.setupChecklist ?? { checkedIds: [] };
        const checkedSet = new Set(current.checkedIds);
        const uncheckedAutoSet = new Set(current.uncheckedAutoIds ?? []);

        if (item.isAutoCompleted) {
          if (item.isChecked) {
            uncheckedAutoSet.add(item.id);
          } else {
            uncheckedAutoSet.delete(item.id);
          }
        } else {
          if (checkedSet.has(item.id)) {
            checkedSet.delete(item.id);
          } else {
            checkedSet.add(item.id);
          }
        }

        const nextUnchecked = Array.from(uncheckedAutoSet);
        return {
          ...prev,
          setupChecklist: {
            ...current,
            checkedIds: Array.from(checkedSet),
            ...(nextUnchecked.length > 0
              ? { uncheckedAutoIds: nextUnchecked }
              : { uncheckedAutoIds: undefined }),
          },
        };
      }, `${item.isChecked ? 'Uncheck' : 'Complete'} "${item.title}"`);
    },
    [updateLedger]
  );

  const handleMarkCashflowStepDone = useCallback(
    (stepId: string, undoLabel: string, toastMessage?: string) => {
      updateLedger((prev) => {
        const current = prev.setupChecklist ?? { checkedIds: [] };
        const checkedSet = new Set(current.checkedIds);
        checkedSet.add(stepId);
        const uncheckedAutoSet = new Set(current.uncheckedAutoIds ?? []);
        uncheckedAutoSet.delete(stepId);
        const nextUnchecked = Array.from(uncheckedAutoSet);
        return {
          ...prev,
          setupChecklist: {
            ...current,
            checkedIds: Array.from(checkedSet),
            ...(nextUnchecked.length > 0
              ? { uncheckedAutoIds: nextUnchecked }
              : { uncheckedAutoIds: undefined }),
          },
        };
      }, undoLabel);
      if (toastMessage) {
        showToast(toastMessage, true);
      }
    },
    [showToast, updateLedger]
  );

  const handleResetCashflowChecklistChecks = useCallback(() => {
    updateLedger((prev) => {
      const bannerDismissed = prev.setupChecklist?.bannerDismissed;
      const buttonHidden = prev.setupChecklist?.buttonHidden;
      const buttonPosition = prev.setupChecklist?.buttonPosition;
      const useCase = prev.setupChecklist?.useCase;
      const hasPrefs = Boolean(bannerDismissed || buttonHidden || buttonPosition || useCase);
      return {
        ...prev,
        setupChecklist: hasPrefs
          ? {
              checkedIds: [],
              ...(bannerDismissed ? { bannerDismissed: true } : {}),
              ...(buttonHidden ? { buttonHidden: true } : {}),
              ...(buttonPosition ? { buttonPosition } : {}),
              ...(useCase ? { useCase } : {}),
            }
          : undefined,
      };
    }, 'Reset setup checklist checks');
    showToast('Reset manual checklist marks', true);
  }, [showToast, updateLedger]);

  const handleSelectCashflowChecklistUseCase = useCallback(
    (useCase: CashflowChecklistUseCase) => {
      updateLedger(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            useCase,
          },
        }),
        'Update setup checklist workflow'
      );
    },
    [updateLedger]
  );

  const handleCompleteCashflowUseCaseWelcome = useCallback(
    (useCase: CashflowChecklistUseCase) => {
      updateLedger(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            useCase,
          },
        }),
        `Select ${getCashflowUseCaseMeta(useCase).shortLabel}`
      );
      setSettingsSubTab('categories');
      setActiveTab('settings');
    },
    [updateLedger]
  );

  const handleSetCashflowChecklistButtonHidden = useCallback(
    (hidden: boolean, showInlineNotice = false) => {
      updateLedger(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            buttonHidden: hidden,
          },
        }),
        hidden ? 'Hide setup checklist button' : 'Show setup checklist button'
      );
      if (hidden) {
        if (showInlineNotice) {
          setCashflowChecklistHiddenNoticeOpen(true);
        }
        showToast('Checklist button hidden. Bring it back anytime in Settings → Display.', true);
      } else {
        setCashflowChecklistHiddenNoticeOpen(false);
        showToast('Checklist button restored', true);
      }
    },
    [showToast, updateLedger]
  );

  const handleSetCashflowChecklistButtonPosition = useCallback(
    (buttonPosition: ChecklistButtonPosition) => {
      updateLedger(
        (prev) => ({
          ...prev,
          setupChecklist: {
            ...(prev.setupChecklist ?? { checkedIds: [] }),
            buttonPosition,
          },
        }),
        'Move setup checklist button'
      );
    },
    [updateLedger]
  );

  const cashflowChecklistButtonPosition: ChecklistButtonPosition =
    ledger.setupChecklist?.buttonPosition ?? 'bottom-right';

  const cashflowChecklistButtonPosClass =
    cashflowChecklistButtonPosition === 'top-left'
      ? `top-14 left-3 lg:top-4 ${sidebarCollapsed ? 'lg:left-20' : 'lg:left-60'}`
      : cashflowChecklistButtonPosition === 'bottom-right'
      ? 'bottom-[4.5rem] right-3 lg:bottom-5 lg:right-4'
      : cashflowChecklistButtonPosition === 'bottom-left'
      ? `bottom-[4.5rem] left-3 lg:bottom-5 ${sidebarCollapsed ? 'lg:left-20' : 'lg:left-60'}`
      : 'top-14 right-3 lg:top-4 lg:right-4';

  const handleNavigateCashflowChecklistDestination = useCallback(
    (dest: CashflowChecklistDestination) => {
      if (dest.settingsSubTab) setSettingsSubTab(dest.settingsSubTab);
      if (dest.reportSubTab) setReportSubTab(dest.reportSubTab);
      setCashflowChecklistModalOpen(false);
      setActiveTab(dest.tab);
      if (dest.action === 'open-import') {
        setImportOpen(true);
      } else if (dest.action === 'open-add-tx') {
        setEditorState({ open: true, transaction: null, title: 'Add Transaction' });
      } else if (dest.action === 'filter-uncategorized') {
        setTxFilters((prev) => ({
          ...prev,
          flowFilter: 'uncategorized',
          page: 1,
        }));
      }
    },
    []
  );


  const handleConfirmClearFireStorage = useCallback(async () => {
    const cleared = await clearFireStorage();
    if (cleared) {
      setFireConfirmClearStorageOpen(false);
      setFireDataFileModalOpen(false);
      setFireTab('projection');
      setFireProjectionSubTab('overview');
      setFireSettingsSubTab('display');
    }
  }, [clearFireStorage]);

  const handleStartOverFireFromScratch = useCallback(async (): Promise<boolean> => {
    const reset = await startOverFireFromScratch();
    if (reset) {
      setFireDataFileModalOpen(false);
      setFireTab('projection');
      setFireProjectionSubTab('overview');
      setFireSettingsSubTab('display');
    }
    return reset;
  }, [startOverFireFromScratch]);

  const closeDataFileModal = useCallback(() => {
    setDataFileModalOpen(false);
  }, []);

  const handleConfirmClearBrowserStorage = async () => {
    const cleared = await clearBrowserStorage();
    if (!cleared) {
      setConfirmClearStorageOpen(false);
    }
  };

  // Import handler (chunked to keep UI responsive for 14k+ rows)
  const handleImportRows = async (
    rows: ParsedImportRow[],
    xhbConfig?: { categories: Category[]; rules: CategorizationRule[] },
    onProgress?: ImportProgressCallback
  ) => {
    const total = rows.length;
    const newTxs: Transaction[] = new Array(total);
    let sliceStart = performance.now();

    onProgress?.({
      phase: `Adding ${total.toLocaleString()} transactions to ledger…`,
      processed: 0,
      total,
      percent: 0,
    });

    for (let i = 0; i < total; i += 1) {
      const r = rows[i];
      newTxs[i] = {
        id: generateId('tx'),
        date: r.date,
        description: r.description,
        originalDescription: r.originalDescription,
        amount: r.amount,
        account: r.account,
        categoryId: r.suggestedCategoryId,
        notes: '',
        source: r.source,
        importHash: r.importHash,
        autoMatchedRuleId: r.matchedRuleId,
      };

      if ((i & 255) === 255 && performance.now() - sliceStart >= SLICE_BUDGET_MS) {
        onProgress?.({
          phase: `Adding ${total.toLocaleString()} transactions to ledger…`,
          processed: i + 1,
          total,
          percent: Math.min(95, Math.round(((i + 1) / total) * 95)),
        });
        await yieldToMain();
        sliceStart = performance.now();
      }
    }

    onProgress?.({
      phase: 'Finalizing ledger view…',
      processed: total,
      total,
      percent: 98,
    });
    await yieldToMain();

    updateLedger(
      (prev) => {
        const mergedCategories = xhbConfig?.categories?.length
          ? xhbConfig.categories
          : prev.categories;
        const mergedRules = xhbConfig?.rules?.length ? xhbConfig.rules : prev.rules;
        return {
          ...prev,
          categories: mergedCategories,
          rules: mergedRules,
          transactions:
            prev.transactions.length === 0 ? newTxs : newTxs.concat(prev.transactions),
        };
      },
      `Import ${newTxs.length.toLocaleString()} transaction${newTxs.length === 1 ? '' : 's'}`
    );

    onProgress?.({
      phase: 'Done',
      processed: total,
      total,
      percent: 100,
    });

    const extraMsg = xhbConfig?.categories?.length ? ' and synchronized categories' : '';
    showToast(`Imported ${newTxs.length.toLocaleString()} transaction(s)${extraMsg}`, true);
    setActiveTab('transactions');
  };

  // Transaction CRUD
  const handleQuickCategorize = (txId: string, categoryId: string | null) => {
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, categoryId, autoMatchedRuleId: undefined } : tx
        ),
      }),
      'Change transaction category'
    );
    showToast('Transaction category updated', true);
  };

  const handleBulkCategorize = (txIds: string[], categoryId: string | null) => {
    const idSet = new Set(txIds);
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          idSet.has(tx.id) ? { ...tx, categoryId, autoMatchedRuleId: undefined } : tx
        ),
      }),
      `Categorize ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
    );
    showToast(`Categorized ${txIds.length} transaction(s)`, true);
  };

  const handleBulkSetFlow = (txIds: string[], direction: 'income' | 'expense') => {
    const idSet = new Set(txIds);
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) => {
          if (!idSet.has(tx.id)) return tx;
          const absAmount = Math.abs(tx.amount);
          return {
            ...tx,
            amount: direction === 'income' ? absAmount : -absAmount,
          };
        }),
      }),
      `Mark ${txIds.length} transaction${txIds.length === 1 ? '' : 's'} as ${direction}`
    );
    showToast(`Updated ${txIds.length} transaction(s) to ${direction}`, true);
  };

  const handleBulkSetAccount = (txIds: string[], account: string) => {
    const trimmed = account.trim();
    if (!trimmed) return;
    const idSet = new Set(txIds);
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          idSet.has(tx.id) ? { ...tx, account: trimmed } : tx
        ),
      }),
      `Assign account to ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
    );
    showToast(`Updated account for ${txIds.length} transaction(s)`, true);
  };

  const handleBulkSetNote = (txIds: string[], note: string) => {
    const trimmed = note.trim();
    const idSet = new Set(txIds);
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          idSet.has(tx.id) ? { ...tx, notes: trimmed } : tx
        ),
      }),
      trimmed
        ? `Set note on ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
        : `Clear note on ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
    );
    showToast(
      trimmed
        ? `Updated note for ${txIds.length} transaction(s)`
        : `Cleared note for ${txIds.length} transaction(s)`,
      true
    );
  };

  const handleConfirmBulkDelete = () => {
    if (!pendingBulkDeleteIds) return;
    const idSet = new Set(pendingBulkDeleteIds);
    const count = pendingBulkDeleteIds.length;
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => !idSet.has(tx.id)),
      }),
      `Delete ${count} transaction${count === 1 ? '' : 's'}`
    );
    showToast(`Deleted ${count} transaction(s)`, true);
    setPendingBulkDeleteIds(null);
  };

  const handleSaveTransaction = (
    data: Omit<Transaction, 'id' | 'importHash' | 'source' | 'originalDescription'>,
    existingId?: string
  ) => {
    const cleanTagIds =
      data.tagIds && data.tagIds.length > 0
        ? Array.from(new Set(data.tagIds.map((id) => id.trim()).filter(Boolean)))
        : undefined;
    const normalizedData = {
      ...data,
      tagIds: cleanTagIds,
    };

    if (existingId) {
      updateLedger(
        (prev) => ({
          ...prev,
          transactions: prev.transactions.map((tx) => {
            if (tx.id !== existingId) return tx;
            const nextTx: Transaction = { ...tx, ...normalizedData };
            if (!cleanTagIds) delete nextTx.tagIds;
            return nextTx;
          }),
        }),
        'Update transaction'
      );
      showToast('Transaction updated', true);
    } else {
      const created: Transaction = {
        ...normalizedData,
        id: generateId('tx'),
        originalDescription: data.description,
        source: 'manual',
        importHash: createImportHash(data.date, data.amount, data.description),
      };
      if (!cleanTagIds) delete created.tagIds;
      updateLedger(
        (prev) => ({
          ...prev,
          transactions: [created, ...prev.transactions],
        }),
        'Add transaction'
      );
      showToast('Transaction added', true);
    }
  };

  const handleDeleteTransaction = (id: string) => {
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => tx.id !== id),
      }),
      'Delete transaction'
    );
    showToast('Transaction deleted', true);
  };

  const handleMarkNotDuplicates = (pairKeys: string[]) => {
    if (pairKeys.length === 0) return;
    updateLedger((prev) => {
      const existing = new Set(prev.ignoredDuplicatePairs ?? []);
      for (let i = 0; i < pairKeys.length; i += 1) {
        existing.add(pairKeys[i]);
      }
      return {
        ...prev,
        ignoredDuplicatePairs: Array.from(existing),
      };
    }, 'Mark transactions as not duplicates');
    showToast('Marked as not duplicates', true);
  };

  const handleUpdateTransactionNote = (txId: string, notes: string) => {
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, notes } : tx
        ),
      }),
      'Update transaction note'
    );
  };

  // Rules CRUD
  const handleAddRule = (rule: CategorizationRule) => {
    updateLedger((prev) => ({ ...prev, rules: [...prev.rules, rule] }), 'Add automation rule');
    showToast('Automation rule added', true);
  };

  const handleUpdateRule = (rule: CategorizationRule) => {
    updateLedger(
      (prev) => ({
        ...prev,
        rules: prev.rules.map((r) => (r.id === rule.id ? rule : r)),
      }),
      'Update automation rule'
    );
    showToast('Automation rule updated', true);
  };

  const handleDeleteRule = (ruleId: string) => {
    updateLedger(
      (prev) => ({
        ...prev,
        rules: prev.rules.filter((r) => r.id !== ruleId),
      }),
      'Delete automation rule'
    );
    showToast('Automation rule deleted', true);
  };

  const handleMoveRule = (ruleId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
    updateLedger((prev) => {
      const sorted = [...prev.rules].sort((a, b) => a.priority - b.priority);
      const idx = sorted.findIndex((r) => r.id === ruleId);
      if (idx < 0) return prev;

      if (direction === 'top') {
        if (idx === 0) return prev;
        const [item] = sorted.splice(idx, 1);
        sorted.unshift(item);
      } else if (direction === 'bottom') {
        if (idx === sorted.length - 1) return prev;
        const [item] = sorted.splice(idx, 1);
        sorted.push(item);
      } else {
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= sorted.length) return prev;
        [sorted[idx], sorted[targetIdx]] = [sorted[targetIdx], sorted[idx]];
      }

      return {
        ...prev,
        rules: sorted.map((r, i) => ({ ...r, priority: i + 1 })),
      };
    }, 'Reorder automation rules');
  };

  const handleMoveRuleBefore = (ruleId: string, targetRuleId: string) => {
    if (ruleId === targetRuleId) return;
    updateLedger((prev) => {
      const sorted = [...prev.rules].sort((a, b) => a.priority - b.priority);
      const fromIdx = sorted.findIndex((r) => r.id === ruleId);
      const targetIdx = sorted.findIndex((r) => r.id === targetRuleId);
      if (fromIdx < 0 || targetIdx < 0 || fromIdx <= targetIdx) return prev;

      const [moved] = sorted.splice(fromIdx, 1);
      const nextTargetIdx = sorted.findIndex((r) => r.id === targetRuleId);
      sorted.splice(nextTargetIdx, 0, moved);

      return {
        ...prev,
        rules: sorted.map((r, i) => ({ ...r, priority: i + 1 })),
      };
    }, 'Reorder automation rules');
    showToast('Automation rule priority updated', true);
  };

  const handleApplyRules = (overwriteExisting = false): number => {
    const res = applyRulesToTransactions(
      ledger.transactions,
      ledger.rules,
      ledger.categories,
      overwriteExisting
    );
    if (res.matchedCount > 0) {
      updateLedger(
        (prev) => ({
          ...prev,
          transactions: res.updated,
        }),
        `Auto-categorize ${res.matchedCount} transaction${res.matchedCount === 1 ? '' : 's'}`
      );
      showToast(`Auto-categorized ${res.matchedCount} transaction(s)`, true);
    } else {
      showToast('No uncategorized transactions matched active rules');
    }
    return res.matchedCount;
  };

  const handleConsolidateRules = (
    nextRules: CategorizationRule[],
    summary?: { mergedFrom: number; mergedInto: number }
  ) => {
    const label = summary
      ? `Consolidate ${summary.mergedFrom} rules into ${summary.mergedInto}`
      : 'Consolidate automation rules';
    updateLedger(
      (prev) => ({
        ...prev,
        rules: nextRules,
      }),
      label
    );
    showToast(
      summary
        ? `Consolidated ${summary.mergedFrom} rules into ${summary.mergedInto} multi-keyword rule${
            summary.mergedInto === 1 ? '' : 's'
          }`
        : 'Automation rules consolidated',
      true
    );
  };

  const handleCreateRuleFromTransaction = (
    keyword: string,
    categoryId: string,
    appliesTo: RuleAppliesTo,
    matchType: RuleMatchType = 'contains'
  ) => {
    const maxPriority = ledger.rules.reduce((m, r) => Math.max(m, r.priority), 0);
    const trimmed = keyword.trim();
    const rawKeywords =
      matchType === 'regex'
        ? [trimmed]
        : trimmed
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
    const keywords = rawKeywords.length > 0 ? rawKeywords : [trimmed];
    const newRule: CategorizationRule = {
      id: generateId('rule'),
      keyword: keywords.join(', '),
      keywords,
      matchType,
      appliesTo,
      categoryId,
      priority: maxPriority + 1,
      enabled: true,
    };
    const nextRules = [...ledger.rules, newRule];
    const applied = applyRulesToTransactions(
      ledger.transactions,
      nextRules,
      ledger.categories,
      false
    );
    updateLedger(
      (prev) => ({
        ...prev,
        rules: nextRules,
        transactions: applied.updated,
      }),
      'Create automation rule'
    );
    showToast(`Rule saved (${applied.matchedCount} additional matched)`, true);
  };

  // Categories CRUD
  const handleAddCategory = (category: Category) => {
    updateLedger(
      (prev) => ({ ...prev, categories: [...prev.categories, category] }),
      `Add category "${category.name}"`
    );
    showToast(`Added category "${category.name}"`, true);
  };

  const handleUpdateCategory = (category: Category) => {
    updateLedger(
      (prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === category.id ? category : c)),
      }),
      `Rename category "${category.name}"`
    );
    showToast(`Updated category "${category.name}"`, true);
  };

  const handleDeleteCategory = (categoryId: string, reassignToId: string | null) => {
    updateLedger((prev) => {
      const childIds = new Set(
        prev.categories.filter((c) => c.parentId === categoryId).map((c) => c.id)
      );
      return {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== categoryId && !childIds.has(c.id)),
        transactions: prev.transactions.map((tx) =>
          tx.categoryId === categoryId || (tx.categoryId && childIds.has(tx.categoryId))
            ? { ...tx, categoryId: reassignToId }
            : tx
        ),
        rules: prev.rules.filter(
          (r) => r.categoryId !== categoryId && !childIds.has(r.categoryId)
        ),
      };
    }, 'Delete category');
    showToast('Category removed', true);
  };

  // Tags CRUD & Bulk Tagging
  const handleCreateTagByName = (rawName: string): Tag => {
    const normalized = normalizeTagName(rawName);
    const existingList = ledger.tags ?? [];
    const existing = findTagByName(existingList, normalized);
    if (existing) return existing;

    const newTag: Tag = {
      id: generateId('tag'),
      name: normalized || 'Tag',
      color: pickNextTagColor(existingList),
      sortOrder: existingList.length,
    };

    updateLedger(
      (prev) => {
        const list = prev.tags ?? [];
        if (findTagByName(list, newTag.name)) return prev;
        return {
          ...prev,
          tags: [...list, newTag],
        };
      },
      `Create tag "${newTag.name}"`
    );
    return newTag;
  };

  const handleAddTag = (tag: Tag) => {
    updateLedger(
      (prev) => ({
        ...prev,
        tags: [...(prev.tags ?? []), tag],
      }),
      `Add tag "${tag.name}"`
    );
    showToast(`Added tag "${tag.name}"`, true);
  };

  const handleUpdateTag = (tag: Tag) => {
    updateLedger(
      (prev) => ({
        ...prev,
        tags: (prev.tags ?? []).map((t) => (t.id === tag.id ? tag : t)),
      }),
      `Update tag "${tag.name}"`
    );
    showToast(`Updated tag "${tag.name}"`, true);
  };

  const handleMergeTag = (sourceTagId: string, targetTagId: string) => {
    if (sourceTagId === targetTagId) return;
    const list = ledger.tags ?? [];
    const sourceTag = list.find((t) => t.id === sourceTagId);
    const targetTag = list.find((t) => t.id === targetTagId);

    updateLedger(
      (prev) => ({
        ...prev,
        tags: (prev.tags ?? []).filter((t) => t.id !== sourceTagId),
        transactions: prev.transactions.map((tx) => {
          if (!tx.tagIds?.includes(sourceTagId)) return tx;
          const nextIds = Array.from(
            new Set(tx.tagIds.map((id) => (id === sourceTagId ? targetTagId : id)))
          );
          return { ...tx, tagIds: nextIds };
        }),
      }),
      `Merge tag "${sourceTag?.name ?? sourceTagId}" into "${targetTag?.name ?? targetTagId}"`
    );
    showToast(
      `Merged "${sourceTag?.name ?? 'tag'}" into "${targetTag?.name ?? 'target tag'}"`,
      true
    );
  };

  const handleDeleteTag = (tagId: string) => {
    const existing = (ledger.tags ?? []).find((t) => t.id === tagId);
    updateLedger(
      (prev) => ({
        ...prev,
        tags: (prev.tags ?? []).filter((t) => t.id !== tagId),
        transactions: prev.transactions.map((tx) => {
          if (!tx.tagIds?.includes(tagId)) return tx;
          const nextIds = tx.tagIds.filter((id) => id !== tagId);
          if (nextIds.length === 0) {
            const copy = { ...tx };
            delete copy.tagIds;
            return copy;
          }
          return { ...tx, tagIds: nextIds };
        }),
      }),
      `Delete tag "${existing?.name ?? tagId}"`
    );
    showToast(`Removed tag "${existing?.name ?? 'tag'}"`, true);
  };

  const handleBulkUpdateTags = (
    txIds: string[],
    targetTagIds: string[],
    mode: 'add' | 'replace' | 'remove'
  ) => {
    const idSet = new Set(txIds);
    const targetSet = new Set(targetTagIds);
    updateLedger(
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) => {
          if (!idSet.has(tx.id)) return tx;
          const current = tx.tagIds ?? [];
          let nextIds: string[];
          if (mode === 'add') {
            nextIds = Array.from(new Set([...current, ...targetTagIds]));
          } else if (mode === 'replace') {
            nextIds = Array.from(new Set(targetTagIds));
          } else {
            nextIds = current.filter((id) => !targetSet.has(id));
          }
          if (nextIds.length === 0) {
            if (!tx.tagIds || tx.tagIds.length === 0) return tx;
            const copy = { ...tx };
            delete copy.tagIds;
            return copy;
          }
          return { ...tx, tagIds: nextIds };
        }),
      }),
      mode === 'add'
        ? `Add tags to ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
        : mode === 'replace'
        ? `Set tags on ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
        : `Remove tags from ${txIds.length} transaction${txIds.length === 1 ? '' : 's'}`
    );
    showToast(`Updated tags for ${txIds.length} transaction(s)`, true);
  };

  const handleRequestRestoreDefaults = () => {
    setPendingConfigUpdate({
      sourceLabel: 'built-in HomeBank defaults',
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      rules: DEFAULT_RULES.map((r) => ({ ...r })),
    });
  };

  const handleConfirmConfigUpdate = () => {
    if (!pendingConfigUpdate) return;
    const { categories: nextCategories, rules: nextRules, sourceLabel } = pendingConfigUpdate;
    const nextCatIds = new Set(nextCategories.map((c) => c.id));
    const nextCatByName = new Map(
      nextCategories.map((c) => [`${c.type}:${c.name.trim().toLowerCase()}`, c.id])
    );
    const nextCatByNormalizedName = new Map(
      nextCategories.map((c) => [
        `${c.type}:${normalizeCategorySortKey(c.name).toLowerCase()}`,
        c.id,
      ])
    );

    updateLedger((prev) => {
      const prevCatMap = new Map(prev.categories.map((c) => [c.id, c]));
      const remappedTransactions = prev.transactions.map((tx) => {
        if (!tx.categoryId || nextCatIds.has(tx.categoryId)) {
          return tx;
        }
        const oldCat = prevCatMap.get(tx.categoryId);
        const mappedId = oldCat
          ? nextCatByName.get(`${oldCat.type}:${oldCat.name.trim().toLowerCase()}`) ??
            nextCatByNormalizedName.get(
              `${oldCat.type}:${normalizeCategorySortKey(oldCat.name).toLowerCase()}`
            ) ??
            null
          : null;
        return { ...tx, categoryId: mappedId };
      });

      return {
        ...prev,
        categories: nextCategories,
        rules: nextRules,
        transactions: remappedTransactions,
      };
    }, `Load categories & rules from ${sourceLabel}`);

    setPendingConfigUpdate(null);
    showToast(
      `Loaded ${nextCategories.length} categories & ${nextRules.length} rules from ${sourceLabel}`,
      true
    );
  };

  const handleRenameAccount = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;

    let affectedCount = 0;
    updateLedger(
      (prev) => {
        const nextTxs = prev.transactions.map((tx) => {
          const acct = tx.account?.trim() || 'Uncategorized Account';
          if (acct === oldName) {
            affectedCount += 1;
            return { ...tx, account: trimmed };
          }
          return tx;
        });
        const nextClosed = (prev.closedAccounts ?? []).map((a) => (a === oldName ? trimmed : a));
        const dedupedClosed = Array.from(new Set(nextClosed));
        const nextTypes: Record<string, AccountType> = { ...(prev.accountTypes ?? {}) };
        if (nextTypes[oldName]) {
          if (!nextTypes[trimmed]) {
            nextTypes[trimmed] = nextTypes[oldName];
          }
          delete nextTypes[oldName];
        }
        const nextNumbers: Record<string, string> = { ...(prev.accountNumbers ?? {}) };
        if (nextNumbers[oldName]) {
          if (!nextNumbers[trimmed]) {
            nextNumbers[trimmed] = nextNumbers[oldName];
          }
          delete nextNumbers[oldName];
        }
        const nextCustom = (prev.customAccounts ?? []).map((a) => (a === oldName ? trimmed : a));
        const dedupedCustom = Array.from(new Set(nextCustom));
        return {
          ...prev,
          transactions: nextTxs,
          closedAccounts: dedupedClosed,
          accountTypes: nextTypes,
          accountNumbers: nextNumbers,
          customAccounts: dedupedCustom,
        };
      },
      `Rename account "${oldName}" to "${trimmed}"`
    );

    showToast(
      `Renamed account "${oldName}" to "${trimmed}" (${affectedCount.toLocaleString()} transaction${affectedCount === 1 ? '' : 's'} updated)`,
      true
    );
  };

  // Derived values
  const accountsList = useMemo(() => {
    const set = new Set<string>();
    for (const tx of ledger.transactions) {
      if (tx.account?.trim()) set.add(tx.account.trim());
    }
    for (const acct of ledger.customAccounts ?? []) {
      if (acct.trim()) set.add(acct.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [ledger.transactions, ledger.customAccounts]);

  const ledgerAccounts = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < ledger.transactions.length; i += 1) {
      const acct = ledger.transactions[i].account?.trim() || 'Uncategorized Account';
      set.add(acct);
    }
    for (const acct of ledger.customAccounts ?? []) {
      if (acct.trim()) set.add(acct.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [ledger.transactions, ledger.customAccounts]);

  const closedAccountsList = useMemo(() => ledger.closedAccounts ?? [], [ledger.closedAccounts]);
  const tagsList = useMemo(() => ledger.tags ?? [], [ledger.tags]);
  const ignoredDuplicatePairsList = useMemo(
    () => ledger.ignoredDuplicatePairs ?? [],
    [ledger.ignoredDuplicatePairs]
  );
  const pageSize = useMemo(() => normalizePageSize(ledger.pageSize), [ledger.pageSize]);

  const accountTypesMap = useMemo<Record<string, AccountType>>(
    () => ledger.accountTypes ?? {},
    [ledger.accountTypes]
  );

  const accountNumbersMap = useMemo<Record<string, string>>(
    () => ledger.accountNumbers ?? {},
    [ledger.accountNumbers]
  );

  const handleSetAccountType = (account: string, type: AccountType | null) => {
    const label = getAccountTypeLabel(type);
    updateLedger(
      (prev) => {
        const nextTypes: Record<string, AccountType> = { ...(prev.accountTypes ?? {}) };
        if (type) {
          nextTypes[account] = type;
        } else {
          delete nextTypes[account];
        }
        return {
          ...prev,
          accountTypes: nextTypes,
        };
      },
      label
        ? `Set account "${account}" type to ${label}`
        : `Clear account type for "${account}"`
    );

    showToast(
      label ? `Set "${account}" as ${label}` : `Cleared type for "${account}"`,
      true
    );
  };

  const handleToggleAccountClosed = (account: string) => {
    const isClosed = closedAccountsList.includes(account);
    const nextClosed = isClosed
      ? closedAccountsList.filter((a) => a !== account)
      : [...closedAccountsList, account];

    updateLedger(
      (prev) => ({
        ...prev,
        closedAccounts: nextClosed,
      }),
      isClosed ? `Reopen account "${account}"` : `Close account "${account}"`
    );

    showToast(
      isClosed ? `Reopened account "${account}"` : `Marked account "${account}" as closed`,
      true
    );
  };

  const handleAddAccount = (
    name: string,
    type: AccountType | null,
    closed = false,
    accountNumber?: string | null
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (ledgerAccounts.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      showToast(`An account named "${trimmed}" already exists`, true);
      return;
    }

    const trimmedNumber = accountNumber?.trim() || '';
    updateLedger((prev) => {
      const nextCustom = Array.from(new Set([...(prev.customAccounts ?? []), trimmed]));
      const nextTypes: Record<string, AccountType> = { ...(prev.accountTypes ?? {}) };
      if (type) {
        nextTypes[trimmed] = type;
      } else {
        delete nextTypes[trimmed];
      }
      const nextNumbers: Record<string, string> = { ...(prev.accountNumbers ?? {}) };
      if (trimmedNumber) {
        nextNumbers[trimmed] = trimmedNumber;
      } else {
        delete nextNumbers[trimmed];
      }
      const nextClosed = closed
        ? Array.from(new Set([...(prev.closedAccounts ?? []), trimmed]))
        : (prev.closedAccounts ?? []).filter((a) => a !== trimmed);
      return {
        ...prev,
        customAccounts: nextCustom,
        accountTypes: nextTypes,
        accountNumbers: nextNumbers,
        closedAccounts: nextClosed,
      };
    }, `Add account "${trimmed}"`);

    showToast(`Added account "${trimmed}"`, true);
  };

  const handleUpdateAccount = (
    oldName: string,
    updates: {
      name: string;
      type: AccountType | null;
      closed: boolean;
      accountNumber?: string | null;
    }
  ) => {
    const trimmed = updates.name.trim();
    if (!trimmed) return;
    const isRenaming = trimmed !== oldName;

    let affectedCount = 0;
    updateLedger(
      (prev) => {
        const nextTxs = isRenaming
          ? prev.transactions.map((tx) => {
              const acct = tx.account?.trim() || 'Uncategorized Account';
              if (acct === oldName) {
                affectedCount += 1;
                return { ...tx, account: trimmed };
              }
              return tx;
            })
          : prev.transactions;

        const nextCustomBase = (prev.customAccounts ?? []).map((a) =>
          a === oldName ? trimmed : a
        );
        const nextCustom = Array.from(new Set(nextCustomBase));

        const nextTypes: Record<string, AccountType> = { ...(prev.accountTypes ?? {}) };
        if (isRenaming) {
          delete nextTypes[oldName];
        }
        if (updates.type) {
          nextTypes[trimmed] = updates.type;
        } else {
          delete nextTypes[trimmed];
        }

        const nextNumbers: Record<string, string> = { ...(prev.accountNumbers ?? {}) };
        if (isRenaming) {
          delete nextNumbers[oldName];
        }
        if (updates.accountNumber !== undefined) {
          const trimmedNumber = updates.accountNumber?.trim() || '';
          if (trimmedNumber) {
            nextNumbers[trimmed] = trimmedNumber;
          } else {
            delete nextNumbers[trimmed];
          }
        }

        const closedSet = new Set(prev.closedAccounts ?? []);
        if (isRenaming) closedSet.delete(oldName);
        if (updates.closed) {
          closedSet.add(trimmed);
        } else {
          closedSet.delete(trimmed);
        }

        return {
          ...prev,
          transactions: nextTxs,
          customAccounts: nextCustom,
          accountTypes: nextTypes,
          accountNumbers: nextNumbers,
          closedAccounts: Array.from(closedSet),
        };
      },
      isRenaming ? `Update account "${oldName}" to "${trimmed}"` : `Update account "${oldName}"`
    );

    if (isRenaming) {
      showToast(
        `Updated account "${trimmed}" (${affectedCount.toLocaleString()} transaction${affectedCount === 1 ? '' : 's'} updated)`,
        true
      );
    } else {
      showToast(`Updated account "${trimmed}"`, true);
    }
  };

  const handleDeleteAccount = (account: string) => {
    const txCount = ledger.transactions.filter(
      (tx) => (tx.account?.trim() || 'Uncategorized Account') === account
    ).length;
    if (txCount > 0) {
      showToast(
        `"${account}" cannot be deleted because it has ${txCount.toLocaleString()} transaction${txCount === 1 ? '' : 's'}.`
      );
      return;
    }

    updateLedger((prev) => {
      const nextCustom = (prev.customAccounts ?? []).filter((a) => a !== account);
      const nextClosed = (prev.closedAccounts ?? []).filter((a) => a !== account);
      const nextTypes: Record<string, AccountType> = { ...(prev.accountTypes ?? {}) };
      delete nextTypes[account];
      const nextNumbers: Record<string, string> = { ...(prev.accountNumbers ?? {}) };
      delete nextNumbers[account];
      return {
        ...prev,
        customAccounts: nextCustom,
        closedAccounts: nextClosed,
        accountTypes: nextTypes,
        accountNumbers: nextNumbers,
      };
    }, `Delete account "${account}"`);

    showToast(`Deleted account "${account}"`, true);
  };

  const uncategorizedCount = useMemo(
    () => ledger.transactions.filter((t) => !t.categoryId).length,
    [ledger.transactions]
  );

  const ruleAnalysisSummary = useMemo(() => {
    const analysis = analyzeRulesOnTransactions(
      ledger.transactions,
      ledger.rules,
      ledger.categories
    );
    return {
      applicableCount: analysis.applicableCount,
      uncategorizedMatchCount: analysis.uncategorizedMatches.length,
    };
  }, [ledger.transactions, ledger.rules, ledger.categories]);

  const { availableYears, transactionsByYear } = useMemo(() => {
    const byYear = new Map<number, Transaction[]>();
    for (let i = 0; i < ledger.transactions.length; i += 1) {
      const tx = ledger.transactions[i];
      const y = Number(tx.date.slice(0, 4));
      if (Number.isNaN(y) || y <= 0) continue;
      let bucket = byYear.get(y);
      if (!bucket) {
        bucket = [];
        byYear.set(y, bucket);
      }
      bucket.push(tx);
    }
    const years = Array.from(byYear.keys()).sort((a, b) => b - a);
    if (years.length === 0) {
      years.push(new Date().getFullYear());
    }
    return { availableYears: years, transactionsByYear: byYear };
  }, [ledger.transactions]);

  const activeReportYear = availableYears.includes(reportYear) ? reportYear : availableYears[0];

  const activeYearTransactions = useMemo(
    () => transactionsByYear.get(activeReportYear) ?? [],
    [transactionsByYear, activeReportYear]
  );

  const activePeriodTransactions = useMemo(
    () => ledger.transactions.filter((tx) => isDateInPeriod(tx.date, reportPeriod)),
    [ledger.transactions, reportPeriod]
  );

  const drillDownTransactions = useMemo(
    () =>
      filterDrillDownTransactions(
        drillDown,
        ledger.transactions,
        ledger.categories,
        transactionsByYear
      ),
    [drillDown, ledger.transactions, ledger.categories, transactionsByYear]
  );

  const lastUndoLabel = undoStack.length > 0 ? undoStack[undoStack.length - 1].label : undefined;
  const lastFireUndoLabel =
    fireUndoStack.length > 0 ? fireUndoStack[fireUndoStack.length - 1].label : undefined;

  const firePortfolioSummary = useMemo(
    () =>
      summarizePortfolio(
        fireDoc.portfolio,
        fireDoc.incomeWorksheet?.people ?? [],
        fireDoc.accounts,
        fireDoc.institutionActiveRanges
      ),
    [fireDoc.accounts, fireDoc.incomeWorksheet?.people, fireDoc.institutionActiveRanges, fireDoc.portfolio]
  );

  const fireChecklistSummary = useMemo(
    () => buildFireChecklistSummary(fireDoc),
    [fireDoc]
  );

  const firePageTodos = useMemo(
    () => buildFirePageTodos(fireDoc),
    [fireDoc]
  );

  const needsFireUseCaseWelcome = useMemo(
    () =>
      suiteApp === 'fire' &&
      !isHydratingFire &&
      hasEnteredFire &&
      !fireDoc.setupChecklist?.useCase &&
      !hasFireUserData(fireDoc),
    [fireDoc, hasEnteredFire, isHydratingFire, suiteApp]
  );

  const cashflowChecklistSummary = useMemo(
    () => buildCashflowChecklistSummary(ledger, ledgerAccounts.length),
    [ledger, ledgerAccounts.length]
  );

  const cashflowPageTodos = useMemo(
    () => buildCashflowPageTodos(ledger, ledgerAccounts.length),
    [ledger, ledgerAccounts.length]
  );

  const needsCashflowUseCaseWelcome = useMemo(
    () =>
      suiteApp === 'cashflow' &&
      !isHydratingStorage &&
      !showWelcome &&
      !ledger.setupChecklist?.useCase &&
      !hasCashflowUserData(ledger),
    [isHydratingStorage, ledger, showWelcome, suiteApp]
  );

  const cashflowAnnualSummary = useMemo(() => {
    if (ledger.transactions.length === 0) return null;
    const catTypeMap = new Map(ledger.categories.map((c) => [c.id, c.type]));
    const targetYear = availableYears[0];
    const yearTxs = transactionsByYear.get(targetYear) ?? [];
    if (yearTxs.length === 0) return null;
    let income = 0;
    let expenses = 0;
    for (const tx of yearTxs) {
      const cType = tx.categoryId ? catTypeMap.get(tx.categoryId) : undefined;
      if (cType === 'excluded') continue;
      if (tx.amount >= 0) {
        income += tx.amount;
      } else {
        expenses += Math.abs(tx.amount);
      }
    }
    return {
      year: targetYear,
      income,
      expenses,
      txCount: yearTxs.length,
    };
  }, [availableYears, ledger.categories, ledger.transactions.length, transactionsByYear]);

  // Synchronize document title & browser URL (canonical URL rewriting)
  useEffect(() => {
    document.title = buildAppDocumentTitle({
      suiteApp,
      activeTab,
      reportSubTab,
      settingsSubTab,
      hasDrillDown: Boolean(drillDown),
      fireTab,
      fireProjectionSubTab,
      firePortfolioSubTab,
      fireIncomeSubTab,
      fireExpenseSubTab,
      firePeopleAccountsSubTab,
      fireSettingsSubTab,
    });
  }, [
    suiteApp,
    activeTab,
    reportSubTab,
    settingsSubTab,
    drillDown,
    fireTab,
    fireProjectionSubTab,
    firePortfolioSubTab,
    fireIncomeSubTab,
    fireExpenseSubTab,
    firePeopleAccountsSubTab,
    fireSettingsSubTab,
  ]);

  useEffect(() => {
    const currentYear = activeTab === 'report' ? activeReportYear : reportYear;
    const url = buildUrl({
      suiteApp,
      activeTab,
      reportSubTab,
      settingsSubTab,
      fireTab,
      fireProjectionSubTab,
      firePortfolioSubTab,
      fireIncomeSubTab,
      fireExpenseSubTab,
      firePeopleAccountsSubTab,
      fireSettingsSubTab,
      reportYear: currentYear,
      reportPeriod,
      compYear: comparisonYear,
      compMode: comparisonMode,
      txFilters,
      drillDown,
    });

    const periodKey =
      reportSubTab === 'comparison'
        ? String(currentYear)
        : `${reportPeriod.startYm}x${reportPeriod.monthCount}`;
    const majorNavKey = buildMajorNavKey({
      suiteApp,
      activeTab,
      reportSubTab,
      settingsSubTab,
      fireTab,
      fireProjectionSubTab,
      firePortfolioSubTab,
      fireIncomeSubTab,
      fireExpenseSubTab,
      firePeopleAccountsSubTab,
      fireSettingsSubTab,
      periodKey,
      hasDrillDown: Boolean(drillDown),
    });

    if (isPopStateNavRef.current) {
      isPopStateNavRef.current = false;
      lastMajorNavKeyRef.current = majorNavKey;
      return;
    }

    const isMajorChange =
      lastMajorNavKeyRef.current !== '' && lastMajorNavKeyRef.current !== majorNavKey;
    lastMajorNavKeyRef.current = majorNavKey;

    updateBrowserUrl(url, !isMajorChange);
  }, [
    suiteApp,
    activeTab,
    fireTab,
    fireProjectionSubTab,
    firePortfolioSubTab,
    fireIncomeSubTab,
    fireExpenseSubTab,
    firePeopleAccountsSubTab,
    fireSettingsSubTab,
    reportSubTab,
    settingsSubTab,
    activeReportYear,
    reportYear,
    reportPeriod,
    comparisonYear,
    comparisonMode,
    txFilters,
    drillDown,
    popStateSeq,
  ]);

  const activeToastUndoCount = suiteApp === 'fire' ? fireUndoStack.length : undoStack.length;
  const activeToastUndoFn = suiteApp === 'fire' ? handleFireUndo : handleUndo;

  return (
    <>
      <input
        ref={localFileInputRef}
        type="file"
        accept=".ccf.json,.json,application/json"
        className="hidden"
        onChange={(e) =>
          void handleLocalFileInputChange(e, () => {
            closeDataFileModal();
            setSuiteApp('cashflow');
          })
        }
      />
      <input
        ref={fireLocalFileInputRef}
        type="file"
        accept=".cfire.json,.json,application/json"
        className="hidden"
        onChange={(e) =>
          void handleFireLocalFileInputChange(e, () => {
            closeFireDataFileModal();
            setSuiteApp('fire');
          })
        }
      />

      {suiteApp === 'suite' ? (
        <SuiteSplashView
          isHydrating={isHydratingStorage || isHydratingFire}
          isDark={isDark}
          onSetDarkMode={handleSetDarkMode}
          hasCashflowStarted={!showWelcome}
          hasFireStarted={hasEnteredFire}
          onOpenCashflow={() => {
            if (showWelcome) {
              handleGetStarted();
            }
            setSuiteApp('cashflow');
          }}
          onOpenFire={() => {
            if (!hasEnteredFire) {
              enterFireWorkspace(createEmptyFireDocument(ledger.currency || 'CAD'));
            }
            setSuiteApp('fire');
          }}
          onLoadCashflowFile={() =>
            handleRequestLoadCashflowWithConfirm(() => {
              closeDataFileModal();
              setSuiteApp('cashflow');
            })
          }
          onLoadFireFile={() =>
            handleRequestLoadFireWithConfirm(() => {
              closeFireDataFileModal();
              setSuiteApp('fire');
            })
          }
        />
      ) : suiteApp === 'fire' ? (
        isHydratingFire || !hasEnteredFire ? (
          <FireWelcomeView
            isHydratingStorage={isHydratingFire}
            isLoadingFile={fireIsFileBusy}
            isDark={isDark}
            onSetDarkMode={handleSetDarkMode}
            onGetStarted={() => enterFireWorkspace(createEmptyFireDocument(ledger.currency || 'CAD'))}
            onStartWithChecklist={() => {
              enterFireWorkspace(createEmptyFireDocument(ledger.currency || 'CAD'));
              setFireChecklistModalOpen(true);
            }}
            onLoadFromFile={() => handleRequestLoadFireWithConfirm(closeFireDataFileModal)}
            onSwitchApp={setSuiteApp}
          />
        ) : (
          <div className="min-h-screen bg-[#F6F8F9] dark:bg-[#0D1114] text-slate-900 dark:text-slate-100 flex">
            <FireSidebar
              activeTab={fireTab}
              onSelectTab={setFireTab}
              collapsed={sidebarCollapsed}
              onToggleCollapse={handleToggleSidebarCollapsed}
              portfolioAssetCount={fireDoc.portfolio.assets.length}
              todoByTab={firePageTodos.byNavTab}
              undoCount={fireUndoStack.length}
              lastUndoLabel={lastFireUndoLabel}
              isFileBusy={fireIsFileBusy}
              localFileName={fireLocalFileName}
              hasUnsavedFileChanges={fireHasUnsavedFileChanges}
              onUndo={handleFireUndo}
              onRequestLoadFromFile={() => handleRequestLoadFireWithConfirm(closeFireDataFileModal)}
              onSaveToLocalFile={() => void handleSaveFireToLocalFile(undefined, false)}
              onOpenDataFileModal={() => setFireDataFileModalOpen(true)}
              onSwitchApp={setSuiteApp}
              isDark={isDark}
              onSetDarkMode={handleSetDarkMode}
              privacyMode={privacyMode}
              onTogglePrivacyMode={togglePrivacyMode}
            />

            <div
              className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
                sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-56'
              }`}
            >
              <FireMobileTopBar
                undoCount={fireUndoStack.length}
                lastUndoLabel={lastFireUndoLabel}
                localFileName={fireLocalFileName}
                hasUnsavedFileChanges={fireHasUnsavedFileChanges}
                onUndo={handleFireUndo}
                onOpenDataFileModal={() => setFireDataFileModalOpen(true)}
                onSwitchApp={setSuiteApp}
                isDark={isDark}
                onSetDarkMode={handleSetDarkMode}
                privacyMode={privacyMode}
                onTogglePrivacyMode={togglePrivacyMode}
              />

              <main
                className={`flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-5 py-3.5 pb-20 lg:pb-6 space-y-3.5 ${
                  !fireDoc.setupChecklist?.buttonHidden && checklistButtonPosition === 'top-right'
                    ? 'lg:pr-16'
                    : ''
                }`}
              >
                {fireStorageError && (
                  <div
                    role="alert"
                    className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300"
                  >
                    <span className="flex-1 min-w-[200px]">{fireStorageError}</span>
                    <button
                      type="button"
                      onClick={clearFireStorageError}
                      className="text-xs font-medium opacity-80 hover:opacity-100 shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {fireTab === 'projection' && (
                  <FireProjectionView
                    fireDoc={fireDoc}
                    portfolioBalance={firePortfolioSummary.totalBalance}
                    portfolioAsOfDate={fireDoc.portfolio.asOfDate}
                    cashflowAnnualSummary={cashflowAnnualSummary}
                    onUpdateAssumptions={handleUpdateFireAssumptions}
                    onUpdateModelingSettings={handleUpdateFireModelingSettings}
                    onUpdateIncomeWorksheet={handleUpdateFireIncomeWorksheet}
                    onUpdateYearOverride={handleUpdateFireYearOverride}
                    onGoToPortfolio={(subTab) => {
                      if (subTab) setFirePortfolioSubTab(subTab);
                      setFireTab('portfolio');
                    }}
                    onGoToPeopleAccounts={(subTab) => {
                      if (subTab) setFirePeopleAccountsSubTab(subTab);
                      setFireTab('people-accounts');
                    }}
                    onGoToExpenses={() => setFireTab('expenses')}
                    onGoToIncome={(subTab) => {
                      if (subTab) setFireIncomeSubTab(subTab);
                      setFireTab('income');
                    }}
                    checklistProgress={{
                      completed: fireChecklistSummary.completedCount,
                      total: fireChecklistSummary.totalCount,
                      isCoreComplete: fireChecklistSummary.isCoreComplete,
                      summaryText: fireChecklistSummary.useCaseMeta.bannerSummary,
                    }}
                    onOpenChecklist={() => setFireChecklistModalOpen(true)}
                    onDismissChecklistBanner={handleDismissFireChecklistBanner}
                    todoTargets={firePageTodos.targets}
                    onNavigateTodoTarget={(target) => {
                      if (target.portfolioSubTab) setFirePortfolioSubTab(target.portfolioSubTab);
                      if (target.incomeSubTab) setFireIncomeSubTab(target.incomeSubTab);
                      if (target.expenseSubTab) setFireExpenseSubTab(target.expenseSubTab);
                      setFireTab(target.fireTab);
                    }}
                    subTab={fireProjectionSubTab}
                    onSelectSubTab={setFireProjectionSubTab}
                  />
                )}

                {fireTab === 'portfolio' && (
                  <FirePortfolioView
                    fireDoc={fireDoc}
                    subTab={firePortfolioSubTab}
                    onSelectSubTab={setFirePortfolioSubTab}
                    onUpdatePortfolio={handleUpdateFirePortfolio}
                    onUpdateAccounts={handleUpdateFireAccounts}
                    onAddInstitution={handleAddFireInstitution}
                    onRenameInstitution={handleRenameFireInstitution}
                    onUpdateInstitutionRange={handleUpdateFireInstitutionRange}
                    onDeleteInstitution={handleDeleteFireInstitution}
                    onGoToPeopleAccounts={(subTab) => {
                      if (subTab) setFirePeopleAccountsSubTab(subTab);
                      setFireTab('people-accounts');
                    }}
                  />
                )}

                {fireTab === 'income' && (
                  <FireIncomeWorksheetView
                    fireDoc={fireDoc}
                    subTab={fireIncomeSubTab}
                    onSelectSubTab={setFireIncomeSubTab}
                    onUpdateWorksheet={handleUpdateFireIncomeWorksheet}
                    onGoToPeopleAccounts={(subTab) => {
                      if (subTab) setFirePeopleAccountsSubTab(subTab);
                      setFireTab('people-accounts');
                    }}
                  />
                )}

                {fireTab === 'expenses' && (
                  <FireExpenseWorksheetView
                    fireDoc={fireDoc}
                    subTab={fireExpenseSubTab}
                    onSelectSubTab={setFireExpenseSubTab}
                    cashflowTransactions={ledger.transactions}
                    cashflowCategories={ledger.categories}
                    onUpdateWorksheet={handleUpdateFireExpenseWorksheet}
                    onUpdateAssumptions={handleUpdateFireAssumptions}
                    onOpenCashflow={() => {
                      setActiveTab('transactions');
                      setSuiteApp('cashflow');
                    }}
                  />
                )}

                {fireTab === 'people-accounts' && (
                  <FirePeopleAccountsView
                    fireDoc={fireDoc}
                    onUpdateIncomeWorksheet={handleUpdateFireIncomeWorksheet}
                    onGoToIncome={(subTab) => {
                      if (subTab) setFireIncomeSubTab(subTab);
                      setFireTab('income');
                    }}
                    onGoToPortfolio={(subTab) => {
                      if (subTab) setFirePortfolioSubTab(subTab);
                      setFireTab('portfolio');
                    }}
                  />
                )}

                {fireTab === 'settings' && (
                  <FireSettingsView
                    fireDoc={fireDoc}
                    subTab={fireSettingsSubTab}
                    onSelectSubTab={setFireSettingsSubTab}
                    isDark={isDark}
                    onSetDarkMode={handleSetDarkMode}
                    checklistButtonHidden={Boolean(fireDoc.setupChecklist?.buttonHidden)}
                    onSetChecklistButtonHidden={handleSetChecklistButtonHidden}
                    checklistButtonPosition={checklistButtonPosition}
                    onSetChecklistButtonPosition={handleSetChecklistButtonPosition}
                    onOpenChecklist={() => setFireChecklistModalOpen(true)}
                    browserSavedAt={fireBrowserSavedAt}
                    isFileBusy={fireIsFileBusy}
                    onRequestClearBrowserStorage={() => setFireConfirmClearStorageOpen(true)}
                    onUpdateAssumptions={handleUpdateFireAssumptions}
                    onOpenCashflow={() => setSuiteApp('cashflow')}
                    onChangeCurrency={(nextCurrency) => {
                      updateFireDoc(
                        (prev) => ({ ...prev, currency: nextCurrency }),
                        `Change FIRE currency to ${nextCurrency}`
                      );
                      showToast(`ClearFIRE currency changed to ${nextCurrency}`, true);
                    }}
                  />
                )}
              </main>

              <FireMobileBottomNav
                activeTab={fireTab}
                onSelectTab={setFireTab}
                todoByTab={firePageTodos.byNavTab}
              />
            </div>

            {/* Floating Setup Checklist Button (Customizable Corner - Subtle & Compact) */}
            {!fireDoc.setupChecklist?.buttonHidden && (
              <div className={`fixed ${checklistButtonPosClass} z-40 group transition-[top,right,bottom,left] duration-200`}>
                <button
                  type="button"
                  onClick={() => setFireChecklistModalOpen(true)}
                  aria-label={`Open Setup Checklist (${fireChecklistSummary.completedCount} of ${fireChecklistSummary.totalCount} complete)`}
                  title={`Setup Checklist · ${fireChecklistSummary.useCaseMeta.shortLabel} (${fireChecklistSummary.completedCount}/${fireChecklistSummary.totalCount})`}
                  className="relative w-10 h-10 rounded-full bg-amber-100/95 hover:bg-amber-200/95 dark:bg-amber-950/75 dark:hover:bg-amber-900/75 text-amber-800 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/65 shadow-sm flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span
                    className={`absolute -bottom-1 -left-1 px-1 py-[1px] rounded-full text-[9px] font-mono tabular-nums font-semibold leading-none border ${
                      fireChecklistSummary.completedCount === fireChecklistSummary.totalCount
                        ? 'bg-emerald-600 text-white border-white dark:border-[#0D1114]'
                        : 'bg-amber-50 dark:bg-[#1B2329] text-amber-900 dark:text-amber-200 border-amber-300/90 dark:border-amber-700/80'
                    }`}
                  >
                    {fireChecklistSummary.completedCount}/{fireChecklistSummary.totalCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetChecklistButtonHidden(true, true)}
                  aria-label="Hide Setup Checklist button"
                  title="Hide button (restore in Settings → Display)"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 shadow-2xs flex items-center justify-center transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Clear Restore Notice When Floating Button Is Hidden */}
            {fireDoc.setupChecklist?.buttonHidden && checklistHiddenNoticeOpen && (
              <div
                role="status"
                aria-live="polite"
                className={`fixed ${checklistButtonPosClass} z-40 w-[290px] max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#161D22] border border-amber-200 dark:border-amber-800/70 rounded-2xl shadow-lg p-3.5 space-y-2.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Setup Checklist button hidden
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      To bring it back anytime, go to{' '}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Settings → Display → Setup Checklist Button
                      </span>{' '}
                      and switch it to <span className="font-medium text-slate-800 dark:text-slate-200">Shown</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChecklistHiddenNoticeOpen(false)}
                    aria-label="Dismiss notice"
                    className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSetChecklistButtonHidden(false)}
                    className="min-h-[28px] px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 border border-amber-300/80 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    Undo Hide
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChecklistHiddenNoticeOpen(false);
                      setFireSettingsSubTab('display');
                      setFireTab('settings');
                    }}
                    className="min-h-[28px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    Open Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setChecklistHiddenNoticeOpen(false)}
                    className="min-h-[28px] px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 text-[11px] font-medium transition-colors ml-auto cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            )}

            <FireUseCaseWelcomeModal
              open={needsFireUseCaseWelcome && !fireChecklistModalOpen && !fireDataFileModalOpen}
              isLoadingFile={fireIsFileBusy}
              onSelectUseCase={handleCompleteUseCaseWelcome}
              onLoadFromFile={() => handleRequestLoadFireWithConfirm(closeFireDataFileModal)}
            />

            <FireChecklistModal
              open={fireChecklistModalOpen}
              fireDoc={fireDoc}
              summary={fireChecklistSummary}
              hasCashflowTransactions={ledger.transactions.length > 0}
              isButtonHidden={Boolean(fireDoc.setupChecklist?.buttonHidden)}
              buttonPosition={checklistButtonPosition}
              onClose={() => setFireChecklistModalOpen(false)}
              onToggleButtonHidden={(hidden) => handleSetChecklistButtonHidden(hidden, false)}
              onChangeButtonPosition={handleSetChecklistButtonPosition}
              onSelectUseCase={handleSelectChecklistUseCase}
              onToggleItem={handleToggleFireChecklistItem}
              onResetManualChecks={handleResetFireChecklistChecks}
              onNavigateDestination={handleNavigateFireChecklistDestination}
              onGoToProjection={() => {
                setFireChecklistModalOpen(false);
                setFireTab('projection');
              }}
            />

            <FireDataFileModal
              open={fireDataFileModalOpen}
              localFileName={fireLocalFileName}
              localFileSavedAt={fireLocalFileSavedAt}
              hasLocalFileHandle={Boolean(fireLocalFileHandle)}
              hasUnsavedFileChanges={fireHasUnsavedFileChanges}
              isFileBusy={fireIsFileBusy}
              fireDoc={fireDoc}
              lastSavedFireDoc={lastSavedFireDoc}
              unsavedChangesLog={fireUnsavedChangesLog}
              onClose={closeFireDataFileModal}
              onLoadFromFile={() => handleRequestLoadFireWithConfirm(closeFireDataFileModal)}
              onSaveToFile={handleSaveFireToLocalFile}
              onStartOverFromScratch={handleStartOverFireFromScratch}
            />

            <ConfirmDialog
              open={fireConfirmClearStorageOpen}
              title="Clear ClearFIRE browser storage?"
              description="This removes your saved FIRE assumptions, portfolio assets, accounts, and institutions from this browser. Your ClearCashflow ledger and saved .cfire.json files remain untouched."
              details={[
                `${fireDoc.portfolio.assets.length} portfolio asset(s)`,
                `${fireDoc.accounts.length} account(s)`,
                `${fireDoc.institutions.length} institution(s)`,
              ]}
              confirmLabel="ClearFIRE Browser Storage"
              destructive
              isBusy={isClearingFireStorage}
              onConfirm={handleConfirmClearFireStorage}
              onCancel={() => setFireConfirmClearStorageOpen(false)}
            />
          </div>
        )
      ) : isHydratingStorage || showWelcome ? (
        <WelcomeView
          isHydratingStorage={isHydratingStorage}
          isLoadingFile={isFileBusy}
          isDark={isDark}
          onSetDarkMode={handleSetDarkMode}
          notice={welcomeNotice}
          onLoadFromFile={() => handleRequestLoadCashflowWithConfirm(closeDataFileModal)}
          onGetStarted={handleGetStarted}
          onStartWithChecklist={() => {
            handleGetStarted();
            setCashflowChecklistModalOpen(true);
          }}
          onSwitchApp={setSuiteApp}
        />
      ) : (
        <div className="min-h-screen bg-[#F6F8F9] dark:bg-[#0D1114] text-slate-900 dark:text-slate-100 flex">
          <AppSidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleSidebarCollapsed}
            uncategorizedCount={uncategorizedCount}
            transactionCount={ledger.transactions.length}
            todoByTab={cashflowPageTodos.byNavTab}
            undoCount={undoStack.length}
            lastUndoLabel={lastUndoLabel}
            isFileBusy={isFileBusy}
            localFileName={localFileName}
            hasUnsavedFileChanges={hasUnsavedFileChanges}
            onAddExpense={() => setEditorState({ open: true, transaction: null, title: 'Add Transaction' })}
            onOpenImport={() => setImportOpen(true)}
            onUndo={handleUndo}
            onRequestLoadFromFile={() => handleRequestLoadCashflowWithConfirm(closeDataFileModal)}
            onSaveToLocalFile={() => void handleSaveToLocalFile(undefined, false)}
            onOpenDataFileModal={() => setDataFileModalOpen(true)}
            onSwitchApp={setSuiteApp}
            isDark={isDark}
            onSetDarkMode={handleSetDarkMode}
            privacyMode={privacyMode}
            onTogglePrivacyMode={togglePrivacyMode}
          />

          <div
            className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
              sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-56'
            }`}
          >
            <MobileTopBar
              undoCount={undoStack.length}
              lastUndoLabel={lastUndoLabel}
              localFileName={localFileName}
              hasUnsavedFileChanges={hasUnsavedFileChanges}
              onUndo={handleUndo}
              onAddExpense={() => setEditorState({ open: true, transaction: null, title: 'Add Transaction' })}
              onOpenImport={() => setImportOpen(true)}
              onOpenDataFileModal={() => setDataFileModalOpen(true)}
              onSwitchApp={setSuiteApp}
              isDark={isDark}
              onSetDarkMode={handleSetDarkMode}
              privacyMode={privacyMode}
              onTogglePrivacyMode={togglePrivacyMode}
            />

            <main
              className={`flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-5 py-3.5 pb-20 lg:pb-6 space-y-3.5 ${
                !ledger.setupChecklist?.buttonHidden &&
                cashflowChecklistButtonPosition === 'top-right'
                  ? 'lg:pr-16'
                  : ''
              }`}
            >
              {storageError && (
                <div
                  role="alert"
                  className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300"
                >
                  <span className="flex-1 min-w-[200px]">{storageError}</span>
                  <button
                    type="button"
                    onClick={clearStorageError}
                    className="text-xs font-medium opacity-80 hover:opacity-100 shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {activeTab === 'report' && (
                <AnnualReportView
                  yearTransactions={activeYearTransactions}
                  periodTransactions={activePeriodTransactions}
                  transactionsByYear={transactionsByYear}
                  allAccounts={ledgerAccounts}
                  closedAccounts={closedAccountsList}
                  accountTypes={accountTypesMap}
                  hasTransactions={ledger.transactions.length > 0}
                  availableYears={availableYears}
                  selectedYear={activeReportYear}
                  onSelectYear={setReportYear}
                  reportPeriod={reportPeriod}
                  onChangeReportPeriod={setReportPeriod}
                  categories={ledger.categories}
                  tags={tagsList}
                  rules={ledger.rules}
                  currency={ledger.currency}
                  onDrillDown={setDrillDown}
                  onOpenImport={() => setImportOpen(true)}
                  onGoToUncategorized={() => setActiveTab('transactions')}
                  onGoToTagsSettings={() => {
                    setSettingsSubTab('tags');
                    setActiveTab('settings');
                  }}
                  onEditTransaction={(tx) => setEditorState({ open: true, transaction: tx })}
                  onQuickCategorize={handleQuickCategorize}
                  onOpenRuleModal={(tx, matchingRules) =>
                    setSingleRuleApplyState({ tx, matchingRules })
                  }
                  onApplyRuleForTransaction={(tx, rule) =>
                    setSingleRuleApplyState({ tx, matchingRules: [rule] })
                  }
                  reportSubTab={reportSubTab}
                  onSelectReportSubTab={setReportSubTab}
                  comparisonPriorYear={comparisonYear}
                  comparisonAmountMode={comparisonMode}
                  onComparisonSettingsChange={handleComparisonSettingsChange}
                  showInspectTodo={cashflowPageTodos.reports}
                  onMarkInspected={() =>
                    handleMarkCashflowStepDone(
                      'inspect_reports',
                      'Mark reports inspected',
                      'Reports marked as inspected'
                    )
                  }
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsView
                  transactions={ledger.transactions}
                  categories={ledger.categories}
                  tags={tagsList}
                  rules={ledger.rules}
                  accounts={accountsList}
                  accountTypes={accountTypesMap}
                  currency={ledger.currency}
                  pageSize={pageSize}
                  onQuickCategorize={handleQuickCategorize}
                  onBulkCategorize={handleBulkCategorize}
                  onBulkSetFlow={handleBulkSetFlow}
                  onBulkSetAccount={handleBulkSetAccount}
                  onBulkSetNote={handleBulkSetNote}
                  onBulkUpdateTags={handleBulkUpdateTags}
                  onCreateTag={handleCreateTagByName}
                  onBulkDelete={(ids) => setPendingBulkDeleteIds(ids)}
                  onEditTransaction={(tx) => setEditorState({ open: true, transaction: tx })}
                  onAddTransaction={() => setEditorState({ open: true, transaction: null })}
                  onOpenImport={() => setImportOpen(true)}
                  onRunAutoCategorize={(scope) =>
                    setAutoCatPreviewState({
                      open: true,
                      transactionIds: scope?.transactionIds ?? null,
                      filterLabel: scope?.label ?? null,
                    })
                  }
                  onOpenRuleModal={(tx, matchingRules) =>
                    setSingleRuleApplyState({ tx, matchingRules })
                  }
                  onApplyRuleForTransaction={(tx, rule) =>
                    setSingleRuleApplyState({ tx, matchingRules: [rule] })
                  }
                  applicableRuleCount={ruleAnalysisSummary.applicableCount}
                  uncategorizedRuleMatchCount={ruleAnalysisSummary.uncategorizedMatchCount}
                  ignoredDuplicatePairs={ignoredDuplicatePairsList}
                  onMarkNotDuplicates={handleMarkNotDuplicates}
                  onDeleteTransaction={handleDeleteTransaction}
                  onUpdateTransactionNote={handleUpdateTransactionNote}
                  exportSettings={ledger.exportSettings}
                  onOpenExportSettings={handleOpenExportSettings}
                  initialFilters={txFilters}
                  onFilterChange={handleTxFiltersChange}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  categories={ledger.categories}
                  tags={tagsList}
                  rules={ledger.rules}
                  transactions={ledger.transactions}
                  allAccounts={ledgerAccounts}
                  closedAccounts={closedAccountsList}
                  accountTypes={accountTypesMap}
                  accountNumbers={accountNumbersMap}
                  currency={ledger.currency}
                  ledger={ledger}
                  browserSavedAt={browserSavedAt}
                  isFileBusy={isFileBusy}
                  isDark={isDark}
                  onSetDarkMode={handleSetDarkMode}
                  onRequestClearBrowserStorage={() => setConfirmClearStorageOpen(true)}
                  onChangeCurrency={(currency) => {
                    updateLedger(
                      (prev) => ({ ...prev, currency }),
                      `Change currency to ${currency}`
                    );
                    showToast(`Currency changed to ${currency}`, true);
                  }}
                  pageSize={pageSize}
                  onChangePageSize={(nextSize) => {
                    const normalized = normalizePageSize(nextSize);
                    updateLedger(
                      (prev) => ({ ...prev, pageSize: normalized }),
                      `Set transactions per page to ${normalized}`
                    );
                    showToast(`Showing ${normalized} transactions per page`, true);
                  }}
                  onAddCategory={handleAddCategory}
                  onUpdateCategory={handleUpdateCategory}
                  onDeleteCategory={handleDeleteCategory}
                  onAddTag={handleAddTag}
                  onUpdateTag={handleUpdateTag}
                  onMergeTag={handleMergeTag}
                  onDeleteTag={handleDeleteTag}
                  onAddRule={handleAddRule}
                  onUpdateRule={handleUpdateRule}
                  onDeleteRule={handleDeleteRule}
                  onMoveRule={handleMoveRule}
                  onMoveRuleBefore={handleMoveRuleBefore}
                  onApplyRules={handleApplyRules}
                  onOpenAutoCategorize={() =>
                    setAutoCatPreviewState({ open: true, transactionIds: null, filterLabel: null })
                  }
                  applicableRuleCount={ruleAnalysisSummary.applicableCount}
                  uncategorizedRuleMatchCount={ruleAnalysisSummary.uncategorizedMatchCount}
                  onConsolidateRules={handleConsolidateRules}
                  onRestoreDefaults={handleRequestRestoreDefaults}
                  onAddAccount={handleAddAccount}
                  onUpdateAccount={handleUpdateAccount}
                  onDeleteAccount={handleDeleteAccount}
                  onRenameAccount={handleRenameAccount}
                  onSetAccountType={handleSetAccountType}
                  onToggleAccountClosed={handleToggleAccountClosed}
                  onDrillDown={setDrillDown}
                  exportSettings={ledger.exportSettings}
                  onChangeExportSettings={handleChangeExportSettings}
                  subTab={settingsSubTab}
                  onSelectSubTab={setSettingsSubTab}
                  todoSections={{
                    categories: cashflowPageTodos.categoriesReview,
                    accounts: cashflowPageTodos.accounts,
                    rules: cashflowPageTodos.rules,
                  }}
                  onMarkCategoriesReviewed={() =>
                    handleMarkCashflowStepDone(
                      'review_categories',
                      'Mark default categories reviewed',
                      'Categories marked as reviewed'
                    )
                  }
                  onMarkRulesReviewed={() =>
                    handleMarkCashflowStepDone(
                      'setup_rules',
                      'Mark starter rules reviewed',
                      'Automation rules marked as reviewed'
                    )
                  }
                  checklistButtonHidden={Boolean(ledger.setupChecklist?.buttonHidden)}
                  checklistButtonPosition={cashflowChecklistButtonPosition}
                  onSetChecklistButtonHidden={(hidden) =>
                    handleSetCashflowChecklistButtonHidden(hidden, false)
                  }
                  onSetChecklistButtonPosition={handleSetCashflowChecklistButtonPosition}
                  onOpenChecklist={() => setCashflowChecklistModalOpen(true)}
                  onViewAccountTransactions={(account) => {
                    setActiveTab('transactions');
                    setDrillDown({
                      title: account,
                      subtitle: 'All Transactions',
                      year: 'all',
                      month: null,
                      account,
                      categoryId: null,
                    });
                  }}
                />
              )}
            </main>

            <MobileBottomNav
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              showTransactionsTodo={ledger.transactions.length === 0 || uncategorizedCount > 0}
              todoByTab={cashflowPageTodos.byNavTab}
            />
          </div>

          {/* Floating Setup Checklist Button (Customizable Corner - Subtle & Compact) */}
          {!ledger.setupChecklist?.buttonHidden && (
            <div
              className={`fixed ${cashflowChecklistButtonPosClass} z-40 group transition-[top,right,bottom,left] duration-200`}
            >
              <button
                type="button"
                onClick={() => setCashflowChecklistModalOpen(true)}
                aria-label={`Open Setup Checklist (${cashflowChecklistSummary.completedCount} of ${cashflowChecklistSummary.totalCount} core steps complete)`}
                title={`Setup Checklist · ${cashflowChecklistSummary.useCaseMeta.shortLabel} (${cashflowChecklistSummary.completedCount}/${cashflowChecklistSummary.totalCount})`}
                className="relative w-10 h-10 rounded-full bg-amber-100/95 hover:bg-amber-200/95 dark:bg-amber-950/75 dark:hover:bg-amber-900/75 text-amber-800 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/65 shadow-sm flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span
                  className={`absolute -bottom-1 -left-1 px-1 py-[1px] rounded-full text-[9px] font-mono tabular-nums font-semibold leading-none border ${
                    cashflowChecklistSummary.completedCount === cashflowChecklistSummary.totalCount
                      ? 'bg-emerald-600 text-white border-white dark:border-[#0D1114]'
                      : 'bg-amber-50 dark:bg-[#1B2329] text-amber-900 dark:text-amber-200 border-amber-300/90 dark:border-amber-700/80'
                  }`}
                >
                  {cashflowChecklistSummary.completedCount}/{cashflowChecklistSummary.totalCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSetCashflowChecklistButtonHidden(true, true)}
                aria-label="Hide Setup Checklist button"
                title="Hide button (restore in Settings → Display)"
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 shadow-2xs flex items-center justify-center transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Clear Restore Notice When Floating Button Is Hidden */}
          {ledger.setupChecklist?.buttonHidden && cashflowChecklistHiddenNoticeOpen && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed ${cashflowChecklistButtonPosClass} z-40 w-[290px] max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#161D22] border border-amber-200 dark:border-amber-800/70 rounded-2xl shadow-lg p-3.5 space-y-2.5`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Setup Checklist button hidden
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    To bring it back anytime, go to{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Settings → Display → Setup Checklist Button
                    </span>{' '}
                    and switch it to{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">Shown</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCashflowChecklistHiddenNoticeOpen(false)}
                  aria-label="Dismiss notice"
                  className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetCashflowChecklistButtonHidden(false)}
                  className="min-h-[28px] px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 border border-amber-300/80 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 text-[11px] font-medium transition-colors cursor-pointer"
                >
                  Undo Hide
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCashflowChecklistHiddenNoticeOpen(false);
                    setSettingsSubTab('display');
                    setActiveTab('settings');
                  }}
                  className="min-h-[28px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
                >
                  Open Settings
                </button>
                <button
                  type="button"
                  onClick={() => setCashflowChecklistHiddenNoticeOpen(false)}
                  className="min-h-[28px] px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 text-[11px] font-medium transition-colors ml-auto cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          )}

          {/* Modals & Drawers */}
          <CashflowUseCaseWelcomeModal
            open={needsCashflowUseCaseWelcome && !cashflowChecklistModalOpen && !dataFileModalOpen}
            isLoadingFile={isFileBusy}
            onSelectUseCase={handleCompleteCashflowUseCaseWelcome}
            onLoadFromFile={() => handleRequestLoadCashflowWithConfirm(closeDataFileModal)}
          />

          <CashflowChecklistModal
            open={cashflowChecklistModalOpen}
            summary={cashflowChecklistSummary}
            isButtonHidden={Boolean(ledger.setupChecklist?.buttonHidden)}
            buttonPosition={cashflowChecklistButtonPosition}
            onClose={() => setCashflowChecklistModalOpen(false)}
            onToggleButtonHidden={(hidden) => handleSetCashflowChecklistButtonHidden(hidden, false)}
            onChangeButtonPosition={handleSetCashflowChecklistButtonPosition}
            onSelectUseCase={handleSelectCashflowChecklistUseCase}
            onToggleItem={handleToggleCashflowChecklistItem}
            onResetManualChecks={handleResetCashflowChecklistChecks}
            onNavigateDestination={handleNavigateCashflowChecklistDestination}
            onGoToReports={() => {
              setCashflowChecklistModalOpen(false);
              setActiveTab('report');
            }}
          />
          <ImportModal
            open={importOpen}
            currency={ledger.currency}
            categories={ledger.categories}
            rules={ledger.rules}
            existingTransactions={ledger.transactions}
            onClose={() => setImportOpen(false)}
            onImport={handleImportRows}
          />

          <TransactionEditorModal
            open={editorState.open}
            transaction={editorState.transaction}
            title={editorState.title}
            categories={ledger.categories}
            tags={tagsList}
            accounts={accountsList}
            transactions={ledger.transactions}
            onClose={() => setEditorState({ open: false, transaction: null })}
            onSave={handleSaveTransaction}
            onDelete={handleDeleteTransaction}
            onCreateTag={handleCreateTagByName}
            onCreateRuleFromTransaction={handleCreateRuleFromTransaction}
          />

          <DrillDownSheet
            context={drillDown}
            transactions={drillDownTransactions}
            categories={ledger.categories}
            tags={tagsList}
            rules={ledger.rules}
            accountTypes={accountTypesMap}
            currency={ledger.currency}
            pageSize={pageSize}
            onClose={() => setDrillDown(null)}
            onQuickCategorize={handleQuickCategorize}
            onEditTransaction={(tx) => setEditorState({ open: true, transaction: tx })}
            onOpenRuleModal={(tx, matchingRules) =>
              setSingleRuleApplyState({ tx, matchingRules })
            }
            onApplyRuleForTransaction={(tx, rule) =>
              setSingleRuleApplyState({ tx, matchingRules: [rule] })
            }
          />

          <AutoCategorizeConfirmModal
            open={autoCatPreviewState.open}
            transactions={ledger.transactions}
            scopedTransactionIds={autoCatPreviewState.transactionIds}
            scopeLabel={autoCatPreviewState.filterLabel}
            rules={ledger.rules}
            categories={ledger.categories}
            currency={ledger.currency}
            onClose={() => setAutoCatPreviewState({ open: false })}
            onUpdateRule={handleUpdateRule}
            onConfirm={(updatedTransactions, matchedCount, options) => {
              updateLedger(
                (prev) => ({
                  ...prev,
                  transactions: updatedTransactions,
                }),
                options?.actionLabel ??
                  `Auto-categorize ${matchedCount} transaction${matchedCount === 1 ? '' : 's'}`
              );
              if (!options?.keepOpen) {
                setAutoCatPreviewState({ open: false });
              }
              showToast(
                `Updated ${matchedCount} transaction${matchedCount === 1 ? '' : 's'} from rules`,
                true
              );
            }}
          />

          <SingleRuleApplyModal
            open={singleRuleApplyState !== null}
            transaction={singleRuleApplyState?.tx ?? null}
            matchingRules={singleRuleApplyState?.matchingRules ?? []}
            categories={ledger.categories}
            currency={ledger.currency}
            onClose={() => setSingleRuleApplyState(null)}
            onUpdateRule={handleUpdateRule}
            onConfirm={(tx, rule) => {
              const ruleLabel = getRuleKeywords(rule).join(', ');
              const categoryNames = buildCategoryDisplayNameMap(ledger.categories);
              const targetCategoryName =
                categoryNames.get(rule.categoryId) ?? 'selected category';
              updateLedger(
                (prev) => ({
                  ...prev,
                  transactions: prev.transactions.map((item) =>
                    item.id === tx.id
                      ? { ...item, categoryId: rule.categoryId, autoMatchedRuleId: rule.id }
                      : item
                  ),
                }),
                `Apply rule "${ruleLabel}"`
              );
              setSingleRuleApplyState(null);
              showToast(`Applied rule to set category to "${targetCategoryName}"`, true);
            }}
          />

          <DataFileModal
            open={dataFileModalOpen}
            localFileName={localFileName}
            localFileSavedAt={localFileSavedAt}
            hasLocalFileHandle={Boolean(localFileHandle)}
            hasUnsavedFileChanges={hasUnsavedFileChanges}
            isFileBusy={isFileBusy}
            ledger={ledger}
            lastSavedLedger={lastSavedLedger}
            unsavedChangesLog={unsavedChangesLog}
            onClose={closeDataFileModal}
            onLoadFromFile={() => handleRequestLoadCashflowWithConfirm(closeDataFileModal)}
            onSaveToFile={handleSaveToLocalFile}
            onExportTransactions={(format: TransactionExportFormat) =>
              exportTransactions(
                ledger.transactions,
                {
                  categories: ledger.categories,
                  tags: tagsList,
                  currency: ledger.currency,
                  accountTypes: accountTypesMap,
                  exportSettings: ledger.exportSettings,
                },
                format
              )
            }
            onOpenExportSettings={handleOpenExportSettings}
            onStartOverFromScratch={startOverCashflowFromScratch}
          />

          <ConfirmDialog
            open={confirmClearStorageOpen}
            title="Clear all browser storage?"
            description="This removes your saved ledger, categories, automation rules, and preferences from this browser. Any Ledger Backups (.ccf.json) saved on your computer will remain untouched."
            details={[
              `${ledger.transactions.length.toLocaleString()} transaction(s) in browser`,
              `${ledger.categories.length} category entries`,
              `${ledger.rules.length} automation rule(s)`,
            ]}
            confirmLabel="Clear Browser Storage"
            destructive
            isBusy={isClearingStorage}
            onConfirm={handleConfirmClearBrowserStorage}
            onCancel={() => setConfirmClearStorageOpen(false)}
          />

          <ConfirmDialog
            open={pendingBulkDeleteIds !== null}
            title={`Delete ${pendingBulkDeleteIds?.length ?? 0} transaction(s)?`}
            description="These transactions will be removed from your ledger. You can undo right away or restore from a saved Ledger Backup (.ccf.json)."
            confirmLabel="Delete Transactions"
            destructive
            onConfirm={handleConfirmBulkDelete}
            onCancel={() => setPendingBulkDeleteIds(null)}
          />

          <ConfirmDialog
            open={pendingConfigUpdate !== null}
            title={`Replace categories & rules from ${pendingConfigUpdate?.sourceLabel ?? 'file'}?`}
            description="This updates your categories and auto-categorization rules while keeping your transactions intact. Matching category names will stay linked, and changes save automatically in your browser."
            details={
              pendingConfigUpdate
                ? [
                    `${pendingConfigUpdate.categories.length} category entries`,
                    `${pendingConfigUpdate.rules.length} automation rules`,
                    `${ledger.transactions.length} existing transaction(s) preserved`,
                  ]
                : undefined
            }
            confirmLabel="Apply Categories & Rules"
            onConfirm={handleConfirmConfigUpdate}
            onCancel={() => setPendingConfigUpdate(null)}
          />
        </div>
      )}

      <ConfirmDialog
        open={confirmLoadCashflowOpen}
        title="Discard unsaved changes and load backup?"
        description="You have unsaved changes in ClearCashflow. Selecting a new JSON backup will clear the current browser storage first and replace it with the loaded data."
        confirmLabel="Discard & Load"
        destructive
        onConfirm={handleConfirmLoadCashflow}
        onCancel={() => {
          pendingLoadCashflowOnLoadedRef.current = undefined;
          setConfirmLoadCashflowOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmLoadFireOpen}
        title="Discard unsaved changes and load backup?"
        description="You have unsaved changes in ClearFIRE. Selecting a new JSON backup will clear the current browser storage first and replace it with the loaded data."
        confirmLabel="Discard & Load"
        destructive
        onConfirm={handleConfirmLoadFire}
        onCancel={() => {
          pendingLoadFireOnLoadedRef.current = undefined;
          setConfirmLoadFireOpen(false);
        }}
      />

      <TaskProgressOverlay progress={fileProgress ?? fireFileProgress} />

      {/* Subtle Transient Toast with Optional Undo */}
      {toastState && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium pl-4 pr-3 py-2.5 rounded-xl shadow-lg flex items-center gap-3"
        >
          <span>{toastState.message}</span>
          {toastState.canUndo && activeToastUndoCount > 0 && (
            <button
              type="button"
              onClick={activeToastUndoFn}
              className="px-2 py-0.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-3 h-3" />
              Undo
            </button>
          )}
        </div>
      )}
    </>
  );
}
