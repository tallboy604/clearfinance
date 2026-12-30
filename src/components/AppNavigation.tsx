import {
  BarChart3,
  Database,
  Eye,
  EyeOff,
  FileInput,
  FolderOpen,
  LayoutList,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Save,
  Settings,
  Sun,
  Undo2,
} from 'lucide-react';
import { getAssetUrl } from '../utils/urlRouting';
import { SuiteApp, SuiteAppSwitcher } from './SuiteAppSwitcher';
import { TodoBadge, TodoDot } from './TodoMarker';

export type NavTab = 'report' | 'transactions' | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: typeof BarChart3;
}> = [
  { id: 'report', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Transactions', icon: LayoutList },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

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
    <aside
      className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#13191D] border-r border-slate-200 dark:border-slate-800 py-3.5 justify-between z-20 transition-[width,padding] duration-200 ${
        collapsed ? 'lg:w-16 px-2' : 'lg:w-56 px-3'
      }`}
    >
      <div className="space-y-4">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            {onSwitchApp ? (
              <SuiteAppSwitcher
                activeApp="cashflow"
                onSwitchApp={onSwitchApp}
                variant="sidebar-collapsed"
              />
            ) : (
              <img
                src={getAssetUrl('assets/clear-cashflow-logo.png')}
                alt="ClearCashflow logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-contain shrink-0"
              />
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              aria-expanded={false}
              className="w-full min-h-[34px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="pl-1 flex items-center justify-between gap-1">
            {onSwitchApp ? (
              <SuiteAppSwitcher activeApp="cashflow" onSwitchApp={onSwitchApp} variant="sidebar" />
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <img
                  src={getAssetUrl('assets/clear-cashflow-logo.png')}
                  alt="ClearCashflow logo"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                  ClearCashflow
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              aria-expanded={true}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onAddExpense}
            title="Add Transaction"
            aria-label="Add Transaction"
            className={`w-full min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center justify-center transition-colors shadow-xs whitespace-nowrap cursor-pointer ${
              collapsed ? 'px-0 py-2' : 'px-3 py-2 gap-1.5'
            }`}
          >
            <Plus className={collapsed ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            {!collapsed && <span>Add Transaction</span>}
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            title="Import Statement"
            aria-label="Import Statement"
            className={`w-full min-h-[36px] rounded-xl bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer ${
              collapsed ? 'px-0 py-1.5' : 'px-3 py-1.5 gap-1.5'
            }`}
          >
            <FileInput className={collapsed ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            {!collapsed && <span>Import Statement</span>}
          </button>
        </div>

        <nav className="space-y-0.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showEmptyTodo = item.id === 'transactions' && transactionCount === 0;
            const showUncategorized =
              item.id === 'transactions' && transactionCount > 0 && uncategorizedCount > 0;
            const extraTodoTitle = item.id !== 'transactions' ? todoByTab?.[item.id] : undefined;
            const showExtraTodo = Boolean(extraTodoTitle);
            const tooltip = showEmptyTodo
              ? `${item.label} (Todo: Import or add transactions)`
              : showUncategorized
              ? `${item.label} (${uncategorizedCount} uncategorized)`
              : showExtraTodo
              ? `${item.label} (Todo: ${extraTodoTitle})`
              : item.label;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={
                  collapsed
                    ? tooltip
                    : showEmptyTodo
                    ? 'Import or add transactions'
                    : showExtraTodo
                    ? extraTodoTitle
                    : undefined
                }
                aria-label={tooltip}
                className={`relative w-full min-h-[38px] py-2 rounded-xl text-xs font-medium flex items-center transition-colors cursor-pointer ${
                  collapsed ? 'px-0 justify-center' : 'px-3 justify-between'
                } ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {collapsed ? (
                  <>
                    <Icon className="w-4 h-4 shrink-0" />
                    {(showEmptyTodo || showUncategorized || showExtraTodo) && (
                      <TodoDot className="absolute top-1.5 right-2" />
                    )}
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </span>
                    {showEmptyTodo && <TodoBadge title="Import or add transactions" />}
                    {showUncategorized && (
                      <span className="font-mono tabular-nums text-xs text-amber-700 dark:text-amber-400">
                        {uncategorizedCount}
                      </span>
                    )}
                    {showExtraTodo && <TodoBadge title={extraTodoTitle} />}
                  </>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Storage & Ledger Backup Controls */}
      <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onSetDarkMode(!isDark)}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className={`w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
            collapsed ? 'px-0 justify-center' : 'px-3 gap-2'
          }`}
        >
          {isDark ? (
            <Sun className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          ) : (
            <Moon className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          )}
          {!collapsed && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
        </button>

        <button
          type="button"
          onClick={onTogglePrivacyMode}
          aria-pressed={privacyMode}
          title={privacyMode ? 'Show values (turn off Privacy Mode)' : 'Blur values (Privacy Mode)'}
          aria-label={privacyMode ? 'Show values' : 'Blur values for privacy'}
          className={`w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border cursor-pointer ${
            collapsed ? 'px-0 justify-center' : 'px-3 gap-2'
          } ${
            privacyMode
              ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70'
              : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {privacyMode ? (
            <EyeOff className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          ) : (
            <Eye className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          )}
          {!collapsed && <span>{privacyMode ? 'Show Values' : 'Hide Values'}</span>}
        </button>

        <button
          type="button"
          disabled={undoCount === 0}
          onClick={onUndo}
          title={
            undoCount > 0 && lastUndoLabel
              ? `Undo: ${lastUndoLabel} (Ctrl+Z)`
              : 'Nothing to undo'
          }
          aria-label={
            undoCount > 0 && lastUndoLabel
              ? `Undo ${lastUndoLabel}`
              : 'Nothing to undo'
          }
          className={`relative w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
            collapsed ? 'px-0 justify-center' : 'px-3 justify-between'
          }`}
        >
          {collapsed ? (
            <Undo2 className="w-4 h-4 shrink-0" />
          ) : (
            <>
              <span className="flex items-center gap-2 min-w-0">
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {undoCount > 0 ? `Undo (${undoCount})` : 'Undo'}
                </span>
              </span>
              {undoCount > 0 && (
                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                  ⌘Z
                </span>
              )}
            </>
          )}
        </button>

        <div className={`grid gap-1.5 ${collapsed ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <button
            type="button"
            disabled={isFileBusy}
            onClick={onRequestLoadFromFile}
            title="Load Ledger Backup (.ccf.json)"
            aria-label="Load Ledger Backup (.ccf.json)"
            className={`min-h-[34px] py-1.5 rounded-xl text-xs font-medium flex items-center justify-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer ${
              collapsed ? 'px-0' : 'px-2.5 gap-1.5'
            }`}
          >
            <FolderOpen className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
            {!collapsed && <span>Load</span>}
          </button>
          <button
            type="button"
            disabled={isFileBusy}
            onClick={onSaveToLocalFile}
            title={localFileName ? `Save to ${localFileName}` : 'Save Ledger Backup (.ccf.json)'}
            aria-label={localFileName ? `Save to ${localFileName}` : 'Save Ledger Backup'}
            className={`min-h-[34px] py-1.5 rounded-xl text-xs font-medium flex items-center justify-center transition-colors border disabled:opacity-40 cursor-pointer ${
              collapsed ? 'px-0' : 'px-2.5 gap-1.5'
            } ${
              hasUnsavedFileChanges
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100/70'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Save className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
            {!collapsed && <span>Save File</span>}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenDataFileModal}
          title={localFileName ? `Ledger Backup: ${localFileName}` : 'Open or save Ledger Backup (.ccf.json)'}
          aria-label="Open or save Ledger Backup"
          className={`relative w-full min-h-[34px] py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center transition-colors cursor-pointer ${
            collapsed ? 'px-0 justify-center' : 'px-2.5 gap-2 truncate'
          }`}
        >
          <Database className={collapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          {!collapsed && <span className="truncate">{localFileName ?? 'Ledger Backup'}</span>}
          {collapsed && hasUnsavedFileChanges && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-amber-500"
            />
          )}
        </button>
      </div>
    </aside>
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
    <header className="lg:hidden sticky top-0 z-30 h-12 px-3 bg-white/90 dark:bg-[#13191D]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
      {onSwitchApp ? (
        <SuiteAppSwitcher activeApp="cashflow" onSwitchApp={onSwitchApp} variant="mobile" />
      ) : (
        <div className="flex items-center gap-1.5 min-w-0">
          <img
            src={getAssetUrl('assets/clear-cashflow-logo.png')}
            alt="ClearCashflow logo"
            referrerPolicy="no-referrer"
            className="w-7 h-7 object-contain shrink-0"
          />
          <span className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
            ClearCashflow
          </span>
        </div>
      )}

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onSetDarkMode(!isDark)}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl transition-colors text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onTogglePrivacyMode}
          aria-pressed={privacyMode}
          title={privacyMode ? 'Show values' : 'Hide values'}
          aria-label={privacyMode ? 'Show values' : 'Blur values for privacy'}
          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
            privacyMode
              ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
        <button
          type="button"
          disabled={undoCount === 0}
          onClick={onUndo}
          title={
            undoCount > 0 && lastUndoLabel ? `Undo: ${lastUndoLabel}` : 'Nothing to undo'
          }
          aria-label={
            undoCount > 0 && lastUndoLabel
              ? `Undo ${lastUndoLabel}`
              : 'Undo last change'
          }
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Undo2 className="w-4 h-4" />
        </button>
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
          <FileInput className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenDataFileModal}
          aria-label="Open or save Ledger Backup"
          title={localFileName ? `Ledger Backup: ${localFileName}` : 'Open or save Ledger Backup (.ccf.json)'}
          className={`relative min-w-[36px] min-h-[36px] px-2 flex items-center justify-center gap-1.5 rounded-xl transition-colors cursor-pointer ${
            hasUnsavedFileChanges
              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4 shrink-0" />
          {localFileName && (
            <span className="hidden sm:inline max-w-[120px] truncate text-xs font-medium">
              {localFileName}
            </span>
          )}
          {hasUnsavedFileChanges && (
            <span
              aria-hidden="true"
              className="sm:hidden absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-500"
            />
          )}
        </button>
      </div>
    </header>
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
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#13191D]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
    >
      <div className="grid grid-cols-3 h-14">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const extraTodo = item.id !== 'transactions' ? todoByTab?.[item.id] : undefined;
          const showDot =
            (item.id === 'transactions' && showTransactionsTodo) || Boolean(extraTodo);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={extraTodo ?? (item.id === 'transactions' && showTransactionsTodo ? 'Add or categorize transactions' : undefined)}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="w-4 h-4" />
                {showDot && <TodoDot className="absolute -top-0.5 -right-1.5" />}
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium tracking-tight truncate max-w-full px-0.5">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
