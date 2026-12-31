import { Database, Download, Info, Palette } from "lucide-react";
import { useState } from "react";
import type {
  AccountType,
  Category,
  ChecklistButtonPosition,
  LedgerDocument,
  Tag,
  Transaction,
  TransactionExportSettings,
} from "../types/finance";
import type { SettingsSubTab } from "../utils/urlRouting";
import { AboutChangelogPanel } from "./AboutChangelogPanel";
import { DisplaySettingsPanel } from "./DisplaySettingsPanel";
import { ExportSettingsPanel } from "./ExportSettingsPanel";
import { StorageSettingsPanel } from "./StorageSettingsPanel";
import { SubpageTabs } from "./SubpageTabs";

export type { SettingsSubTab };

const SETTINGS_TABS: Array<{
  id: SettingsSubTab;
  label: string;
  shortLabel?: string;
  description: string;
  icon: typeof Palette;
}> = [
  {
    id: "display",
    label: "Display",
    description: "Choose light or dark mode, display currency, and pagination",
    icon: Palette,
  },
  {
    id: "export",
    label: "Export",
    description:
      "Customize CSV and Excel (.xlsx) column mapping, order, and date format",
    icon: Download,
  },
  {
    id: "storage",
    label: "Storage",
    description: "Manage automatic browser storage on this device",
    icon: Database,
  },
  {
    id: "about",
    label: "About",
    description: "Release notes and changelog for ClearCashflow",
    icon: Info,
  },
];

export interface SettingsViewProps {
  categories: Category[];
  tags?: Tag[];
  transactions: Transaction[];
  accountTypes?: Record<string, AccountType>;
  currency: string;
  ledger: LedgerDocument;
  browserSavedAt: string | null;
  isFileBusy: boolean;
  isDark: boolean;
  onSetDarkMode: (isDark: boolean) => void;
  onRequestClearBrowserStorage: () => void;
  onChangeCurrency: (currency: string) => void;
  pageSize: number;
  onChangePageSize: (pageSize: number) => void;
  exportSettings?: TransactionExportSettings;
  onChangeExportSettings?: (next: TransactionExportSettings) => void;
  subTab?: SettingsSubTab;
  onSelectSubTab?: (tab: SettingsSubTab) => void;
  checklistButtonHidden?: boolean;
  checklistButtonPosition?: ChecklistButtonPosition;
  onSetChecklistButtonHidden?: (hidden: boolean) => void;
  onSetChecklistButtonPosition?: (pos: ChecklistButtonPosition) => void;
  onOpenChecklist?: () => void;
}

export function SettingsView({
  categories,
  tags = [],
  transactions,
  accountTypes = {},
  currency,
  ledger,
  browserSavedAt,
  isFileBusy,
  isDark,
  onSetDarkMode,
  onRequestClearBrowserStorage,
  onChangeCurrency,
  pageSize,
  onChangePageSize,
  exportSettings,
  onChangeExportSettings,
  subTab: controlledSubTab,
  onSelectSubTab,
  checklistButtonHidden = false,
  checklistButtonPosition = "bottom-right",
  onSetChecklistButtonHidden,
  onSetChecklistButtonPosition,
  onOpenChecklist,
}: SettingsViewProps) {
  const [internalSubTab, setInternalSubTab] =
    useState<SettingsSubTab>("display");

  const currentSubTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (tab: SettingsSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };

  const activeTabMeta =
    SETTINGS_TABS.find((t) => t.id === currentSubTab) ?? SETTINGS_TABS[0];

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Settings
        </h1>
        <SubpageTabs
          ariaLabel="Select settings section"
          tabs={SETTINGS_TABS}
          activeId={currentSubTab}
          onSelect={setSubTab}
        />
      </div>

      {/* Active Settings Section Name & Description */}
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
          {activeTabMeta.label}
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {activeTabMeta.description}
        </span>
      </div>

      {currentSubTab === "display" && (
        <DisplaySettingsPanel
          isDark={isDark}
          currency={currency}
          pageSize={pageSize}
          onSetDarkMode={onSetDarkMode}
          onChangeCurrency={onChangeCurrency}
          onChangePageSize={onChangePageSize}
          checklistButtonHidden={checklistButtonHidden}
          checklistButtonPosition={checklistButtonPosition}
          onSetChecklistButtonHidden={onSetChecklistButtonHidden}
          onSetChecklistButtonPosition={onSetChecklistButtonPosition}
          onOpenChecklist={onOpenChecklist}
        />
      )}

      {currentSubTab === "export" && (
        <ExportSettingsPanel
          exportSettings={exportSettings}
          transactions={transactions}
          categories={categories}
          tags={tags}
          accountTypes={accountTypes}
          currency={currency}
          onChangeSettings={onChangeExportSettings ?? (() => {})}
        />
      )}

      {currentSubTab === "storage" && (
        <StorageSettingsPanel
          browserSavedAt={browserSavedAt}
          isFileBusy={isFileBusy}
          ledger={ledger}
          onRequestClearBrowserStorage={onRequestClearBrowserStorage}
        />
      )}

      {currentSubTab === "about" && <AboutChangelogPanel app="cashflow" />}
    </div>
  );
}
