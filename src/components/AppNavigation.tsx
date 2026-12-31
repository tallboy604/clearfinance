import {
  BarChart3,
  FileUp,
  FolderCog,
  LayoutList,
  Plus,
  Settings,
} from "lucide-react";
import { getAssetUrl, type NavTab } from "../utils/urlRouting";
import {
  type BackupButtonCopy,
  MobileBottomNavBar,
  MobileTopHeader,
  SidebarBrandRow,
  SidebarFooterUtilities,
  SidebarFrame,
  SidebarNavButton,
} from "./NavigationChrome";
import { type SuiteApp, SuiteAppSwitcher } from "./SuiteAppSwitcher";
import { TodoBadge } from "./TodoMarker";

export type { NavTab };

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: typeof BarChart3;
}> = [
  { id: "report", label: "Reports", shortLabel: "Reports", icon: BarChart3 },
  {
    id: "transactions",
    label: "Transactions",
    shortLabel: "Transactions",
    icon: LayoutList,
  },
  { id: "manage", label: "Manage", shortLabel: "Manage", icon: FolderCog },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

const CASHFLOW_BACKUP_COPY: BackupButtonCopy = {
  loadLabel: "Load",
  loadTitle: "Load Ledger Backup (.ccf.json)",
  saveFilePrefix: "Save to",
  saveNewTitle: "Save Ledger Backup (.ccf.json)",
  saveNewAriaLabel: "Save Ledger Backup",
  defaultBackupLabel: "Ledger Backup",
  backupTitlePrefix: "Ledger Backup:",
  backupTitleFallback: "Open or save Ledger Backup (.ccf.json)",
  backupAriaLabel: "Open or save Ledger Backup",
};

interface AppSidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  uncategorizedCount: number;
  transactionCount?: number;
  undoCount: number;
  lastUndoLabel?: string;
  isFileBusy: boolean;
  localFileName: string | null;
  hasUnsavedFileChanges: boolean;
  onAddExpense: () => void;
  onOpenImport: () => void;
  onUndo: () => void;
  onRequestLoadFromFile: () => void;
  onSaveToLocalFile: () => void;
  onOpenDataFileModal: () => void;
  onSwitchApp?: (app: SuiteApp) => void;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
  todoByTab?: Partial<Record<NavTab, string>>;
}

function getNavItemTooltip(
  label: string,
  showEmptyTodo: boolean,
  showUncategorized: boolean,
  uncategorizedCount: number,
  extraTodoTitle?: string,
): string {
  if (showEmptyTodo) return `${label} (Todo: Import or add transactions)`;
  if (showUncategorized)
    return `${label} (${uncategorizedCount} uncategorized)`;
  if (extraTodoTitle) return `${label} (Todo: ${extraTodoTitle})`;
  return label;
}

export function AppSidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  uncategorizedCount,
  transactionCount = 0,
  undoCount,
  lastUndoLabel,
  isFileBusy,
  localFileName,
  hasUnsavedFileChanges,
  onAddExpense,
  onOpenImport,
  onUndo,
  onRequestLoadFromFile,
  onSaveToLocalFile,
  onOpenDataFileModal,
  onSwitchApp,
  isDark,
  onSetDarkMode,
  privacyMode,
  onTogglePrivacyMode,
  todoByTab,
}: AppSidebarProps) {
  return (
    <SidebarFrame
      collapsed={collapsed}
      topContent={
        <>
          <SidebarBrandRow
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            collapsedBrand={
              onSwitchApp ? (
                <SuiteAppSwitcher
                  activeApp="cashflow"
                  onSwitchApp={onSwitchApp}
                  variant="sidebar-collapsed"
                />
              ) : (
                <img
                  src={getAssetUrl("assets/clear-cashflow-logo.png")}
                  alt="ClearCashflow logo"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0"
                />
              )
            }
            expandedBrand={
              onSwitchApp ? (
                <SuiteAppSwitcher
                  activeApp="cashflow"
                  onSwitchApp={onSwitchApp}
                  variant="sidebar"
                />
              ) : (
                <div className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={getAssetUrl("assets/clear-cashflow-logo.png")}
                    alt="ClearCashflow logo"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 object-contain shrink-0"
                  />
                  <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                    ClearCashflow
                  </span>
                </div>
              )
            }
          />

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onAddExpense}
              title="Add Transaction"
              aria-label="Add Transaction"
              className={`w-full min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center justify-center transition-colors shadow-xs whitespace-nowrap cursor-pointer ${
                collapsed ? "px-0 py-2" : "px-3 py-2 gap-1.5"
              }`}
            >
              <Plus className={collapsed ? "w-4 h-4" : "w-3.5 h-3.5"} />
              {!collapsed && <span>Add Transaction</span>}
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              title="Import Statement"
              aria-label="Import Statement"
              className={`w-full min-h-[36px] rounded-xl bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer ${
                collapsed ? "px-0 py-1.5" : "px-3 py-1.5 gap-1.5"
              }`}
            >
              <FileUp className={collapsed ? "w-4 h-4" : "w-3.5 h-3.5"} />
              {!collapsed && <span>Import Statement</span>}
            </button>
          </div>

          <nav className="space-y-0.5" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const extraTodoTitle =
                item.id !== "transactions" ? todoByTab?.[item.id] : undefined;
              const showEmptyTodo =
                item.id === "transactions" && transactionCount === 0;
              const showUncategorized =
                item.id === "transactions" &&
                transactionCount > 0 &&
                uncategorizedCount > 0;
              const showExtraTodo = Boolean(extraTodoTitle);
              const tooltip = getNavItemTooltip(
                item.label,
                showEmptyTodo,
                showUncategorized,
                uncategorizedCount,
                extraTodoTitle,
              );
              const expandedTitle = showEmptyTodo
                ? "Import or add transactions"
                : extraTodoTitle;

              return (
                <SidebarNavButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  active={activeTab === item.id}
                  collapsed={collapsed}
                  title={collapsed ? tooltip : expandedTitle}
                  ariaLabel={tooltip}
                  showCollapsedDot={
                    showEmptyTodo || showUncategorized || showExtraTodo
                  }
                  expandedTrailing={
                    <>
                      {showEmptyTodo && (
                        <TodoBadge title="Import or add transactions" />
                      )}
                      {showUncategorized && (
                        <span className="font-mono tabular-nums text-xs text-amber-700 dark:text-amber-400">
                          {uncategorizedCount}
                        </span>
                      )}
                      {showExtraTodo && <TodoBadge title={extraTodoTitle} />}
                    </>
                  }
                  onClick={() => onSelectTab(item.id)}
                />
              );
            })}
          </nav>
        </>
      }
      bottomContent={
        <SidebarFooterUtilities
          collapsed={collapsed}
          isDark={isDark}
          privacyMode={privacyMode}
          undoCount={undoCount}
          lastUndoLabel={lastUndoLabel}
          isFileBusy={isFileBusy}
          localFileName={localFileName}
          hasUnsavedFileChanges={hasUnsavedFileChanges}
          backupCopy={CASHFLOW_BACKUP_COPY}
          onSetDarkMode={onSetDarkMode}
          onTogglePrivacyMode={onTogglePrivacyMode}
          onUndo={onUndo}
          onRequestLoadFromFile={onRequestLoadFromFile}
          onSaveToLocalFile={onSaveToLocalFile}
          onOpenDataFileModal={onOpenDataFileModal}
        />
      }
    />
  );
}

interface MobileTopBarProps {
  undoCount: number;
  lastUndoLabel?: string;
  localFileName?: string | null;
  hasUnsavedFileChanges: boolean;
  onUndo: () => void;
  onAddExpense: () => void;
  onOpenImport: () => void;
  onOpenDataFileModal: () => void;
  onSwitchApp?: (app: SuiteApp) => void;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
}

export function MobileTopBar({
  undoCount,
  lastUndoLabel,
  localFileName,
  hasUnsavedFileChanges,
  onUndo,
  onAddExpense,
  onOpenImport,
  onOpenDataFileModal,
  onSwitchApp,
  isDark,
  onSetDarkMode,
  privacyMode,
  onTogglePrivacyMode,
}: MobileTopBarProps) {
  return (
    <MobileTopHeader
      leftSlot={
        onSwitchApp ? (
          <SuiteAppSwitcher
            activeApp="cashflow"
            onSwitchApp={onSwitchApp}
            variant="mobile"
          />
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={getAssetUrl("assets/clear-cashflow-logo.png")}
              alt="ClearCashflow logo"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
              ClearCashflow
            </span>
          </div>
        )
      }
      undoCount={undoCount}
      lastUndoLabel={lastUndoLabel}
      localFileName={localFileName}
      hasUnsavedFileChanges={hasUnsavedFileChanges}
      isDark={isDark}
      privacyMode={privacyMode}
      backupAriaLabel="Open or save Ledger Backup"
      backupTitle={
        localFileName
          ? `Ledger Backup: ${localFileName}`
          : "Open or save Ledger Backup (.ccf.json)"
      }
      middleActions={
        <>
          <button
            type="button"
            onClick={onAddExpense}
            aria-label="Add transaction"
            title="Add transaction"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            aria-label="Import statement"
            title="Import statement"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileUp className="w-4 h-4" />
          </button>
        </>
      }
      onSetDarkMode={onSetDarkMode}
      onTogglePrivacyMode={onTogglePrivacyMode}
      onUndo={onUndo}
      onOpenDataFileModal={onOpenDataFileModal}
    />
  );
}

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  showTransactionsTodo?: boolean;
  todoByTab?: Partial<Record<NavTab, string>>;
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  showTransactionsTodo = false,
  todoByTab,
}: MobileBottomNavProps) {
  return (
    <MobileBottomNavBar
      ariaLabel="Mobile navigation"
      gridColsClass="grid-cols-4"
      activeTab={activeTab}
      onSelectTab={onSelectTab}
      items={NAV_ITEMS.map((item) => {
        const extraTodo =
          item.id !== "transactions" ? todoByTab?.[item.id] : undefined;
        return {
          id: item.id,
          shortLabel: item.shortLabel,
          icon: item.icon,
          title:
            extraTodo ??
            (item.id === "transactions" && showTransactionsTodo
              ? "Add or categorize transactions"
              : undefined),
          showDot:
            (item.id === "transactions" && showTransactionsTodo) ||
            Boolean(extraTodo),
        };
      })}
    />
  );
}
