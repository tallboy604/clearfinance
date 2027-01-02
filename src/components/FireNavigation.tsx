import {
  Banknote,
  PieChart,
  ReceiptText,
  Settings,
  TrendingUp,
  Users,
} from "lucide-react";
import type { FireNavTab } from "../utils/urlRouting";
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
import { type MarkerTone, TodoBadge, TodoDot } from "./TodoMarker";

const FIRE_NAV_ITEMS: Array<{
  id: FireNavTab;
  label: string;
  shortLabel: string;
  icon: typeof TrendingUp;
}> = [
  {
    id: "projection",
    label: "Future Forecast",
    shortLabel: "Forecast",
    icon: TrendingUp,
  },
  {
    id: "portfolio",
    label: "Portfolio",
    shortLabel: "Portfolio",
    icon: PieChart,
  },
  {
    id: "income",
    label: "Income Worksheet",
    shortLabel: "Income",
    icon: Banknote,
  },
  {
    id: "expenses",
    label: "Expense Worksheet",
    shortLabel: "Expenses",
    icon: ReceiptText,
  },
  { id: "people-accounts", label: "People", shortLabel: "People", icon: Users },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

const FIRE_BACKUP_COPY: BackupButtonCopy = {
  loadLabel: "Load",
  loadTitle: "Load Data File (.cfire.json)",
  saveFilePrefix: "Save to",
  saveNewTitle: "Save Data File (.cfire.json)",
  saveNewAriaLabel: "Save Data File",
  defaultBackupLabel: "Data File",
  backupTitlePrefix: "Data File:",
  backupTitleFallback: "Open or save Data File (.cfire.json)",
  backupAriaLabel: "Open or save Data File",
};

interface FireSidebarProps {
  activeTab: FireNavTab;
  onSelectTab: (tab: FireNavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  portfolioAssetCount: number;
  todoByTab?: Partial<Record<FireNavTab, string>>;
  attentionByTab?: Partial<
    Record<FireNavTab, { tone: MarkerTone; label: string }>
  >;
  undoCount: number;
  lastUndoLabel?: string;
  isFileBusy: boolean;
  localFileName: string | null;
  hasUnsavedFileChanges: boolean;
  onUndo: () => void;
  onRequestLoadFromFile: () => void;
  onSaveToLocalFile: () => void;
  onOpenDataFileModal: () => void;
  onSwitchApp: (app: SuiteApp) => void;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
}

export function FireSidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  portfolioAssetCount,
  todoByTab,
  attentionByTab,
  undoCount,
  lastUndoLabel,
  isFileBusy,
  localFileName,
  hasUnsavedFileChanges,
  onUndo,
  onRequestLoadFromFile,
  onSaveToLocalFile,
  onOpenDataFileModal,
  onSwitchApp,
  isDark,
  onSetDarkMode,
  privacyMode,
  onTogglePrivacyMode,
}: FireSidebarProps) {
  return (
    <SidebarFrame
      collapsed={collapsed}
      topContent={
        <>
          <SidebarBrandRow
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            collapsedBrand={
              <SuiteAppSwitcher
                activeApp="fire"
                onSwitchApp={onSwitchApp}
                variant="sidebar-collapsed"
              />
            }
            expandedBrand={
              <SuiteAppSwitcher
                activeApp="fire"
                onSwitchApp={onSwitchApp}
                variant="sidebar"
              />
            }
          />

          <nav className="space-y-0.5" aria-label="ClearFIRE navigation">
            {FIRE_NAV_ITEMS.map((item) => {
              const todoReason = todoByTab?.[item.id];
              const showTodo = Boolean(todoReason);
              const attention = !showTodo
                ? attentionByTab?.[item.id]
                : undefined;
              const showCount =
                item.id === "portfolio" && portfolioAssetCount > 0 && !showTodo;
              let tooltip = item.label;
              if (showTodo) {
                tooltip = `${item.label} (Todo: ${todoReason})`;
              } else if (showCount && attention) {
                tooltip = `${item.label} (${portfolioAssetCount} · ${attention.label})`;
              } else if (attention) {
                tooltip = `${item.label} (${attention.label})`;
              } else if (showCount) {
                tooltip = `${item.label} (${portfolioAssetCount})`;
              }

              return (
                <SidebarNavButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  active={activeTab === item.id}
                  collapsed={collapsed}
                  title={collapsed ? tooltip : (todoReason ?? attention?.label)}
                  ariaLabel={tooltip}
                  showCollapsedDot={showTodo || Boolean(attention)}
                  collapsedDotTone={attention?.tone ?? "amber"}
                  truncateLabel
                  expandedTrailing={
                    <>
                      {showTodo && <TodoBadge title={todoReason} />}
                      {attention && (
                        <TodoDot
                          tone={attention.tone}
                          ring={false}
                          title={attention.label}
                        />
                      )}
                      {showCount && (
                        <span className="font-mono tabular-nums text-xs text-slate-400 dark:text-slate-500">
                          {portfolioAssetCount}
                        </span>
                      )}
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
          backupCopy={FIRE_BACKUP_COPY}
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

interface FireMobileTopBarProps {
  undoCount: number;
  lastUndoLabel?: string;
  localFileName?: string | null;
  hasUnsavedFileChanges: boolean;
  onUndo: () => void;
  onOpenDataFileModal: () => void;
  onSwitchApp: (app: SuiteApp) => void;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
}

export function FireMobileTopBar({
  undoCount,
  lastUndoLabel,
  localFileName,
  hasUnsavedFileChanges,
  onUndo,
  onOpenDataFileModal,
  onSwitchApp,
  isDark,
  onSetDarkMode,
  privacyMode,
  onTogglePrivacyMode,
}: FireMobileTopBarProps) {
  return (
    <MobileTopHeader
      leftSlot={
        <SuiteAppSwitcher
          activeApp="fire"
          onSwitchApp={onSwitchApp}
          variant="mobile"
        />
      }
      undoCount={undoCount}
      lastUndoLabel={lastUndoLabel}
      localFileName={localFileName}
      hasUnsavedFileChanges={hasUnsavedFileChanges}
      isDark={isDark}
      privacyMode={privacyMode}
      backupAriaLabel="Open or save Data File"
      backupTitle={
        localFileName
          ? `Data File: ${localFileName}`
          : "Open or save Data File (.cfire.json)"
      }
      onSetDarkMode={onSetDarkMode}
      onTogglePrivacyMode={onTogglePrivacyMode}
      onUndo={onUndo}
      onOpenDataFileModal={onOpenDataFileModal}
    />
  );
}

interface FireMobileBottomNavProps {
  activeTab: FireNavTab;
  onSelectTab: (tab: FireNavTab) => void;
  todoByTab?: Partial<Record<FireNavTab, string>>;
  attentionByTab?: Partial<
    Record<FireNavTab, { tone: MarkerTone; label: string }>
  >;
}

export function FireMobileBottomNav({
  activeTab,
  onSelectTab,
  todoByTab,
  attentionByTab,
}: FireMobileBottomNavProps) {
  return (
    <MobileBottomNavBar
      ariaLabel="Mobile ClearFIRE navigation"
      gridColsClass="grid-cols-6"
      activeTab={activeTab}
      onSelectTab={onSelectTab}
      items={FIRE_NAV_ITEMS.map((item) => {
        const todoReason = todoByTab?.[item.id];
        const attention = !todoReason ? attentionByTab?.[item.id] : undefined;
        const tooltip = todoReason
          ? `${item.label} (Todo: ${todoReason})`
          : attention
            ? `${item.label} (${attention.label})`
            : item.label;
        return {
          id: item.id,
          shortLabel: item.shortLabel,
          icon: item.icon,
          title: tooltip,
          ariaLabel: tooltip,
          showDot: Boolean(todoReason) || Boolean(attention),
          dotTone: attention?.tone ?? "amber",
        };
      })}
    />
  );
}
