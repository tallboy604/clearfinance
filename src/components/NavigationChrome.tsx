import {
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  type LucideIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  Sun,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";
import { type MarkerTone, TodoDot } from "./TodoMarker";

export interface BackupButtonCopy {
  loadLabel: string;
  loadTitle: string;
  saveFilePrefix: string;
  saveNewTitle: string;
  saveNewAriaLabel: string;
  defaultBackupLabel: string;
  backupTitlePrefix: string;
  backupTitleFallback: string;
  backupAriaLabel: string;
}

export function SidebarFrame({
  collapsed,
  topContent,
  bottomContent,
}: {
  collapsed: boolean;
  topContent: ReactNode;
  bottomContent: ReactNode;
}) {
  return (
    <aside
      className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#13191D] border-r border-slate-200 dark:border-slate-800 py-3.5 justify-between z-20 transition-[width,padding] duration-200 ${
        collapsed ? "lg:w-16 px-2" : "lg:w-56 px-3"
      }`}
    >
      <div className="space-y-4">{topContent}</div>
      {bottomContent}
    </aside>
  );
}

export function SidebarBrandRow({
  collapsed,
  onToggleCollapse,
  collapsedBrand,
  expandedBrand,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  collapsedBrand: ReactNode;
  expandedBrand: ReactNode;
}) {
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        {collapsedBrand}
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
    );
  }

  return (
    <div className="pl-1 flex items-center justify-between gap-1">
      {expandedBrand}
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
  );
}

export function SidebarNavButton({
  icon: Icon,
  label,
  active,
  collapsed,
  title,
  ariaLabel,
  showCollapsedDot,
  collapsedDotTone = "amber",
  expandedTrailing,
  truncateLabel = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  collapsed: boolean;
  title?: string;
  ariaLabel: string;
  showCollapsedDot?: boolean;
  collapsedDotTone?: MarkerTone;
  expandedTrailing?: ReactNode;
  truncateLabel?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={`relative w-full min-h-[38px] py-2 rounded-xl text-xs font-medium flex items-center transition-colors cursor-pointer ${
        collapsed ? "px-0 justify-center" : "px-3 justify-between"
      } ${
        active
          ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
      }`}
    >
      {collapsed ? (
        <>
          <Icon className="w-4 h-4 shrink-0" />
          {showCollapsedDot && (
            <TodoDot
              tone={collapsedDotTone}
              className="absolute top-1.5 right-2"
            />
          )}
        </>
      ) : (
        <>
          <span
            className={`flex items-center gap-2.5 ${truncateLabel ? "min-w-0" : ""}`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span
              className={
                truncateLabel
                  ? "whitespace-nowrap truncate"
                  : "whitespace-nowrap"
              }
            >
              {label}
            </span>
          </span>
          {expandedTrailing}
        </>
      )}
    </button>
  );
}

function SidebarUndoButton({
  collapsed,
  undoCount,
  lastUndoLabel,
  onUndo,
}: {
  collapsed: boolean;
  undoCount: number;
  lastUndoLabel?: string;
  onUndo: () => void;
}) {
  const hasUndo = undoCount > 0 && Boolean(lastUndoLabel);
  const undoTitle = hasUndo
    ? `Undo: ${lastUndoLabel} (Ctrl+Z)`
    : "Nothing to undo";
  const undoAriaLabel = hasUndo ? `Undo ${lastUndoLabel}` : "Nothing to undo";

  return (
    <button
      type="button"
      disabled={undoCount === 0}
      onClick={onUndo}
      title={undoTitle}
      aria-label={undoAriaLabel}
      className={`relative w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
        collapsed ? "px-0 justify-center" : "px-3 justify-between"
      }`}
    >
      {collapsed ? (
        <Undo2 className="w-4 h-4 shrink-0" />
      ) : (
        <>
          <span className="flex items-center gap-2 min-w-0">
            <Undo2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {undoCount > 0 ? `Undo (${undoCount})` : "Undo"}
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
  );
}

function SidebarBackupControls({
  collapsed,
  isFileBusy,
  localFileName,
  hasUnsavedFileChanges,
  iconSize,
  backupCopy,
  onRequestLoadFromFile,
  onSaveToLocalFile,
  onOpenDataFileModal,
}: {
  collapsed: boolean;
  isFileBusy: boolean;
  localFileName: string | null;
  hasUnsavedFileChanges: boolean;
  iconSize: string;
  backupCopy: BackupButtonCopy;
  onRequestLoadFromFile: () => void;
  onSaveToLocalFile: () => void;
  onOpenDataFileModal: () => void;
}) {
  return (
    <>
      <div
        className={`grid gap-1.5 ${collapsed ? "grid-cols-1" : "grid-cols-2"}`}
      >
        <button
          type="button"
          disabled={isFileBusy}
          onClick={onRequestLoadFromFile}
          title={backupCopy.loadTitle}
          aria-label={backupCopy.loadTitle}
          className={`min-h-[34px] py-1.5 rounded-xl text-xs font-medium flex items-center justify-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer ${
            collapsed ? "px-0" : "px-2.5 gap-1.5"
          }`}
        >
          <FolderOpen className={iconSize} />
          {!collapsed && <span>{backupCopy.loadLabel}</span>}
        </button>
        <button
          type="button"
          disabled={isFileBusy}
          onClick={onSaveToLocalFile}
          title={
            localFileName
              ? `${backupCopy.saveFilePrefix} ${localFileName}`
              : backupCopy.saveNewTitle
          }
          aria-label={
            localFileName
              ? `${backupCopy.saveFilePrefix} ${localFileName}`
              : backupCopy.saveNewAriaLabel
          }
          className={`min-h-[34px] py-1.5 rounded-xl text-xs font-medium flex items-center justify-center transition-colors border disabled:opacity-40 cursor-pointer ${
            collapsed ? "px-0" : "px-2.5 gap-1.5"
          } ${
            hasUnsavedFileChanges
              ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100/70"
              : "bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Save className={iconSize} />
          {!collapsed && <span>Save</span>}
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenDataFileModal}
        title={
          localFileName
            ? `${backupCopy.backupTitlePrefix} ${localFileName}`
            : backupCopy.backupTitleFallback
        }
        aria-label={backupCopy.backupAriaLabel}
        className={`relative w-full min-h-[34px] py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center transition-colors cursor-pointer ${
          collapsed ? "px-0 justify-center" : "px-2.5 gap-2 truncate"
        }`}
      >
        <Database className={iconSize} />
        {!collapsed && (
          <span className="truncate">
            {localFileName ?? backupCopy.defaultBackupLabel}
          </span>
        )}
        {collapsed && hasUnsavedFileChanges && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-amber-500"
          />
        )}
      </button>
    </>
  );
}

export function SidebarFooterUtilities({
  collapsed,
  isDark,
  privacyMode,
  undoCount,
  lastUndoLabel,
  isFileBusy,
  localFileName,
  hasUnsavedFileChanges,
  backupCopy,
  onSetDarkMode,
  onTogglePrivacyMode,
  onUndo,
  onRequestLoadFromFile,
  onSaveToLocalFile,
  onOpenDataFileModal,
}: {
  collapsed: boolean;
  isDark: boolean;
  privacyMode: boolean;
  undoCount: number;
  lastUndoLabel?: string;
  isFileBusy: boolean;
  localFileName: string | null;
  hasUnsavedFileChanges: boolean;
  backupCopy: BackupButtonCopy;
  onSetDarkMode: (isDark: boolean) => void;
  onTogglePrivacyMode: () => void;
  onUndo: () => void;
  onRequestLoadFromFile: () => void;
  onSaveToLocalFile: () => void;
  onOpenDataFileModal: () => void;
}) {
  const iconSize = collapsed ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0";

  return (
    <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={() => onSetDarkMode(!isDark)}
        title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        className={`w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
          collapsed ? "px-0 justify-center" : "px-3 gap-2"
        }`}
      >
        {isDark ? <Sun className={iconSize} /> : <Moon className={iconSize} />}
        {!collapsed && <span>{isDark ? "Light Mode" : "Dark Mode"}</span>}
      </button>

      <button
        type="button"
        onClick={onTogglePrivacyMode}
        aria-pressed={privacyMode}
        title={
          privacyMode
            ? "Show values (turn off Privacy Mode)"
            : "Blur values (Privacy Mode)"
        }
        aria-label={privacyMode ? "Show values" : "Blur values for privacy"}
        className={`w-full min-h-[36px] py-1.5 rounded-xl text-xs font-medium flex items-center transition-colors border cursor-pointer ${
          collapsed ? "px-0 justify-center" : "px-3 gap-2"
        } ${
          privacyMode
            ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70"
            : "bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        }`}
      >
        {privacyMode ? (
          <EyeOff className={iconSize} />
        ) : (
          <Eye className={iconSize} />
        )}
        {!collapsed && (
          <span>{privacyMode ? "Show Values" : "Hide Values"}</span>
        )}
      </button>

      <SidebarUndoButton
        collapsed={collapsed}
        undoCount={undoCount}
        lastUndoLabel={lastUndoLabel}
        onUndo={onUndo}
      />

      <SidebarBackupControls
        collapsed={collapsed}
        isFileBusy={isFileBusy}
        localFileName={localFileName}
        hasUnsavedFileChanges={hasUnsavedFileChanges}
        iconSize={iconSize}
        backupCopy={backupCopy}
        onRequestLoadFromFile={onRequestLoadFromFile}
        onSaveToLocalFile={onSaveToLocalFile}
        onOpenDataFileModal={onOpenDataFileModal}
      />
    </div>
  );
}

export function MobileTopHeader({
  leftSlot,
  undoCount,
  lastUndoLabel,
  localFileName,
  hasUnsavedFileChanges,
  isDark,
  privacyMode,
  backupAriaLabel,
  backupTitle,
  middleActions,
  onSetDarkMode,
  onTogglePrivacyMode,
  onUndo,
  onOpenDataFileModal,
}: {
  leftSlot: ReactNode;
  undoCount: number;
  lastUndoLabel?: string;
  localFileName?: string | null;
  hasUnsavedFileChanges: boolean;
  isDark: boolean;
  privacyMode: boolean;
  backupAriaLabel: string;
  backupTitle: string;
  middleActions?: ReactNode;
  onSetDarkMode: (isDark: boolean) => void;
  onTogglePrivacyMode: () => void;
  onUndo: () => void;
  onOpenDataFileModal: () => void;
}) {
  return (
    <header className="lg:hidden sticky top-0 z-30 h-12 px-3 bg-white/90 dark:bg-[#13191D]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
      {leftSlot}

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onSetDarkMode(!isDark)}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl transition-colors text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onTogglePrivacyMode}
          aria-pressed={privacyMode}
          title={privacyMode ? "Show values" : "Hide values"}
          aria-label={privacyMode ? "Show values" : "Blur values for privacy"}
          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
            privacyMode
              ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          {privacyMode ? (
            <EyeOff className="w-4 h-4" />
          ) : (
            <Eye className="w-4 h-4" />
          )}
        </button>
        <button
          type="button"
          disabled={undoCount === 0}
          onClick={onUndo}
          title={
            undoCount > 0 && lastUndoLabel
              ? `Undo: ${lastUndoLabel}`
              : "Nothing to undo"
          }
          aria-label={
            undoCount > 0 && lastUndoLabel
              ? `Undo ${lastUndoLabel}`
              : "Undo last change"
          }
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        {middleActions}

        <button
          type="button"
          onClick={onOpenDataFileModal}
          aria-label={backupAriaLabel}
          title={backupTitle}
          className={`relative min-w-[36px] min-h-[36px] px-2 flex items-center justify-center gap-1.5 rounded-xl transition-colors cursor-pointer ${
            hasUnsavedFileChanges
              ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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

export interface MobileBottomNavItemConfig<TTab extends string> {
  id: TTab;
  shortLabel: string;
  icon: LucideIcon;
  title?: string;
  ariaLabel?: string;
  showDot?: boolean;
  dotTone?: MarkerTone;
}

export function MobileBottomNavBar<TTab extends string>({
  ariaLabel,
  gridColsClass,
  activeTab,
  items,
  onSelectTab,
}: {
  ariaLabel: string;
  gridColsClass: string;
  activeTab: TTab;
  items: readonly MobileBottomNavItemConfig<TTab>[];
  onSelectTab: (tab: TTab) => void;
}) {
  return (
    <nav
      aria-label={ariaLabel}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#13191D]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
    >
      <div className={`grid ${gridColsClass} h-14`}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={item.title}
              aria-label={item.ariaLabel}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-2.5 h-0.5 rounded-b-full bg-blue-600 dark:bg-blue-400"
                />
              )}
              <span className="relative inline-flex">
                <Icon className="w-4 h-4" />
                {item.showDot && (
                  <TodoDot
                    tone={item.dotTone}
                    className="absolute -top-0.5 -right-1.5"
                  />
                )}
              </span>
              <span
                className={`text-[10px] sm:text-[11px] tracking-tight truncate max-w-full px-0.5 ${
                  active ? "font-semibold" : "font-medium"
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
