import {
  Database,
  Download,
  FolderTree,
  Info,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Tags,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  AccountType,
  CategorizationRule,
  Category,
  ChecklistButtonPosition,
  DrillDownContext,
  LedgerDocument,
  Tag,
  Transaction,
  TransactionExportSettings,
} from "../types/finance";
import type { SettingsSubTab } from "../utils/urlRouting";
import { AboutChangelogPanel } from "./AboutChangelogPanel";
import { AccountsSettingsPanel } from "./AccountsSettingsPanel";
import { CategoriesSettingsPanel } from "./CategoriesSettingsPanel";
import { DisplaySettingsPanel } from "./DisplaySettingsPanel";
import { ExportSettingsPanel } from "./ExportSettingsPanel";
import { RulesView } from "./RulesView";
import { StorageSettingsPanel } from "./StorageSettingsPanel";
import { SubpageTabs } from "./SubpageTabs";
import { TagsSettingsPanel } from "./TagsSettingsPanel";

export type { SettingsSubTab };

const SETTINGS_TABS: Array<{
  id: SettingsSubTab;
  label: string;
  shortLabel?: string;
  description: string;
  icon: typeof Tags;
}> = [
  {
    id: "categories",
    label: "Categories",
    description: "Organize expense, income, and excluded transfer categories",
    icon: FolderTree,
  },
  {
    id: "tags",
    label: "Tags",
    description: "Create and manage custom tags across transactions",
    icon: Tags,
  },
  {
    id: "rules",
    label: "Automation Rules",
    shortLabel: "Rules",
    description:
      "Automate categorization of your transactions using your own customized matching rules. Rules are evaluated top to bottom.",
    icon: Sparkles,
  },
  {
    id: "accounts",
    label: "Accounts",
    description: "Manage account classifications, renames, and closed accounts",
    icon: Wallet,
  },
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
  rules: CategorizationRule[];
  transactions: Transaction[];
  allAccounts: string[];
  closedAccounts?: string[];
  accountTypes?: Record<string, AccountType>;
  accountNumbers?: Record<string, string>;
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
  onAddCategory: (category: Category) => void;
  onUpdateCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string, reassignToId: string | null) => void;
  onAddTag?: (tag: Tag) => void;
  onUpdateTag?: (tag: Tag) => void;
  onMergeTag?: (sourceTagId: string, targetTagId: string) => void;
  onDeleteTag?: (tagId: string) => void;
  onAddRule: (rule: CategorizationRule) => void;
  onUpdateRule: (rule: CategorizationRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (
    ruleId: string,
    direction: "up" | "down" | "top" | "bottom",
  ) => void;
  onMoveRuleBefore?: (ruleId: string, targetRuleId: string) => void;
  onApplyRules: (overwriteExisting: boolean) => number;
  onOpenAutoCategorize?: () => void;
  applicableRuleCount?: number;
  uncategorizedRuleMatchCount?: number;
  onConsolidateRules?: (
    nextRules: CategorizationRule[],
    summary?: { mergedFrom: number; mergedInto: number },
  ) => void;
  onRestoreDefaults: () => void;
  onAddAccount?: (
    name: string,
    type: AccountType | null,
    closed?: boolean,
    accountNumber?: string | null,
  ) => void;
  onUpdateAccount?: (
    oldName: string,
    updates: {
      name: string;
      type: AccountType | null;
      closed: boolean;
      accountNumber?: string | null;
    },
  ) => void;
  onDeleteAccount?: (account: string) => void;
  onRenameAccount: (oldName: string, newName: string) => void;
  onSetAccountType?: (account: string, type: AccountType | null) => void;
  onToggleAccountClosed?: (account: string) => void;
  onViewAccountTransactions?: (account: string) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
  exportSettings?: TransactionExportSettings;
  onChangeExportSettings?: (next: TransactionExportSettings) => void;
  subTab?: SettingsSubTab;
  onSelectSubTab?: (tab: SettingsSubTab) => void;
  todoSections?: {
    categories?: boolean;
    accounts?: boolean;
    rules?: boolean;
  };
  onMarkCategoriesReviewed?: () => void;
  onMarkRulesReviewed?: () => void;
  checklistButtonHidden?: boolean;
  checklistButtonPosition?: ChecklistButtonPosition;
  onSetChecklistButtonHidden?: (hidden: boolean) => void;
  onSetChecklistButtonPosition?: (pos: ChecklistButtonPosition) => void;
  onOpenChecklist?: () => void;
}

export function SettingsView({
  categories,
  tags = [],
  rules,
  transactions,
  allAccounts,
  closedAccounts = [],
  accountTypes = {},
  accountNumbers = {},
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
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddTag,
  onUpdateTag,
  onMergeTag,
  onDeleteTag,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  onMoveRule,
  onMoveRuleBefore,
  onApplyRules,
  onOpenAutoCategorize,
  applicableRuleCount,
  uncategorizedRuleMatchCount,
  onConsolidateRules,
  onRestoreDefaults,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onRenameAccount,
  onSetAccountType,
  onToggleAccountClosed,
  onViewAccountTransactions: _onViewAccountTransactions,
  onDrillDown,
  exportSettings,
  onChangeExportSettings,
  subTab: controlledSubTab,
  onSelectSubTab,
  todoSections,
  onMarkCategoriesReviewed,
  onMarkRulesReviewed,
  checklistButtonHidden = false,
  checklistButtonPosition = "bottom-right",
  onSetChecklistButtonHidden,
  onSetChecklistButtonPosition,
  onOpenChecklist,
}: SettingsViewProps) {
  const [internalSubTab, setInternalSubTab] =
    useState<SettingsSubTab>("categories");
  const [ruleFilterCategoryId, setRuleFilterCategoryId] = useState<
    string | null
  >(null);
  const [rulePrefillCategoryId, setRulePrefillCategoryId] = useState<
    string | null
  >(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [isAddTagOpen, setIsAddTagOpen] = useState(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);

  const currentSubTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (tab: SettingsSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };

  const tabsWithTodos = useMemo(
    () =>
      SETTINGS_TABS.map((t) => ({
        ...t,
        todo:
          (t.id === "categories" && Boolean(todoSections?.categories)) ||
          (t.id === "accounts" && Boolean(todoSections?.accounts)) ||
          (t.id === "rules" && Boolean(todoSections?.rules)),
      })),
    [todoSections],
  );

  const activeTabMeta =
    SETTINGS_TABS.find((t) => t.id === currentSubTab) ?? SETTINGS_TABS[0];

  const openRulesForCategory = (catId: string, filter = true) => {
    setRuleFilterCategoryId(filter ? catId : null);
    setRulePrefillCategoryId(catId);
    setSubTab("rules");
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Settings
        </h1>
        <SubpageTabs
          ariaLabel="Select settings section"
          tabs={tabsWithTodos}
          activeId={currentSubTab}
          onSelect={setSubTab}
        />
      </div>

      {/* Active Settings Section Name & Description */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-50 tracking-tight">
            {activeTabMeta.label}
          </h2>
          {currentSubTab !== "accounts" && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeTabMeta.description}
            </span>
          )}
        </div>

        {currentSubTab === "categories" && (
          <fieldset
            aria-label="Category actions"
            className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0 m-0"
          >
            <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
              Actions
            </span>
            <span
              aria-hidden="true"
              className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
            />
            <button
              type="button"
              onClick={onRestoreDefaults}
              aria-label="Load Defaults"
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="sm:hidden">Defaults</span>
              <span className="hidden sm:inline">Load Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddCategoryOpen(true)}
              aria-label="Add Category"
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Category</span>
            </button>
          </fieldset>
        )}
        {currentSubTab === "tags" && (
          <fieldset
            aria-label="Tag actions"
            className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0 m-0"
          >
            <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
              Actions
            </span>
            <span
              aria-hidden="true"
              className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
            />
            <button
              type="button"
              onClick={() => setIsAddTagOpen(true)}
              aria-label="Add Tag"
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Tag</span>
            </button>
          </fieldset>
        )}
        {currentSubTab === "accounts" && (
          <fieldset
            aria-label="Account actions"
            className="inline-flex flex-nowrap items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0 m-0"
          >
            <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
              Actions
            </span>
            <span
              aria-hidden="true"
              className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
            />
            <button
              type="button"
              onClick={() => setIsAddAccountOpen(true)}
              aria-label="Add Account"
              className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Account</span>
            </button>
          </fieldset>
        )}
      </div>

      {currentSubTab === "rules" && (
        <RulesView
          embedded
          rules={rules}
          categories={categories}
          transactions={transactions}
          currency={currency}
          onAddRule={onAddRule}
          onUpdateRule={onUpdateRule}
          onDeleteRule={onDeleteRule}
          onMoveRule={onMoveRule}
          onMoveRuleBefore={onMoveRuleBefore}
          onApplyRules={onApplyRules}
          onOpenAutoCategorize={onOpenAutoCategorize}
          applicableRuleCount={applicableRuleCount}
          uncategorizedRuleMatchCount={uncategorizedRuleMatchCount}
          onConsolidateRules={onConsolidateRules}
          onRestoreDefaults={onRestoreDefaults}
          prefillCategoryId={rulePrefillCategoryId}
          filterCategoryId={ruleFilterCategoryId}
          onClearCategoryFilter={() => setRuleFilterCategoryId(null)}
          showReviewTodo={Boolean(todoSections?.rules)}
          onMarkReviewed={onMarkRulesReviewed}
        />
      )}

      {currentSubTab === "accounts" && (
        <AccountsSettingsPanel
          allAccounts={allAccounts}
          transactions={transactions}
          closedAccounts={closedAccounts}
          accountTypes={accountTypes}
          accountNumbers={accountNumbers}
          onAddAccount={onAddAccount}
          onUpdateAccount={onUpdateAccount}
          onDeleteAccount={onDeleteAccount}
          onRenameAccount={onRenameAccount}
          onSetAccountType={onSetAccountType}
          onToggleAccountClosed={onToggleAccountClosed}
          onDrillDown={onDrillDown}
          isAddModalOpen={isAddAccountOpen}
          onOpenAddModal={() => setIsAddAccountOpen(true)}
          onCloseAddModal={() => setIsAddAccountOpen(false)}
          showAddAccountTodo={Boolean(todoSections?.accounts)}
        />
      )}

      {currentSubTab === "categories" && (
        <CategoriesSettingsPanel
          categories={categories}
          rules={rules}
          transactions={transactions}
          onAddCategory={onAddCategory}
          onUpdateCategory={onUpdateCategory}
          onDeleteCategory={onDeleteCategory}
          onOpenRulesForCategory={openRulesForCategory}
          onDrillDown={onDrillDown}
          isAddModalOpen={isAddCategoryOpen}
          onCloseAddModal={() => setIsAddCategoryOpen(false)}
          showReviewTodo={Boolean(todoSections?.categories)}
          onMarkReviewed={onMarkCategoriesReviewed}
        />
      )}

      {currentSubTab === "tags" && (
        <TagsSettingsPanel
          tags={tags}
          transactions={transactions}
          onAddTag={onAddTag ?? (() => {})}
          onUpdateTag={onUpdateTag ?? (() => {})}
          onMergeTag={onMergeTag}
          onDeleteTag={onDeleteTag ?? (() => {})}
          onDrillDown={onDrillDown}
          isAddModalOpen={isAddTagOpen}
          onOpenAddModal={() => setIsAddTagOpen(true)}
          onCloseAddModal={() => setIsAddTagOpen(false)}
        />
      )}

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
