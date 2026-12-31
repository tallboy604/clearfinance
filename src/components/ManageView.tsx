import {
  FolderTree,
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
  DrillDownContext,
  Tag,
  Transaction,
} from "../types/finance";
import type { ManageSubTab } from "../utils/urlRouting";
import { AccountsSettingsPanel } from "./AccountsSettingsPanel";
import { CategoriesSettingsPanel } from "./CategoriesSettingsPanel";
import { KeepAliveTabs } from "./KeepAliveTabs";
import { RulesView } from "./RulesView";
import { SubpageTabs } from "./SubpageTabs";
import { TagsSettingsPanel } from "./TagsSettingsPanel";

export type { ManageSubTab };

const MANAGE_TABS: Array<{
  id: ManageSubTab;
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
];

function ManageHeaderActions({
  currentSubTab,
  onRestoreDefaults,
  onOpenAddCategory,
  onOpenAddTag,
  onOpenAddAccount,
}: {
  currentSubTab: ManageSubTab;
  onRestoreDefaults: () => void;
  onOpenAddCategory: () => void;
  onOpenAddTag: () => void;
  onOpenAddAccount: () => void;
}) {
  if (currentSubTab === "categories") {
    return (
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
          onClick={onOpenAddCategory}
          aria-label="Add Category"
          className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ml-0.5"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Category</span>
        </button>
      </fieldset>
    );
  }
  if (currentSubTab === "tags") {
    return (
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
          onClick={onOpenAddTag}
          aria-label="Add Tag"
          className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Tag</span>
        </button>
      </fieldset>
    );
  }
  if (currentSubTab === "accounts") {
    return (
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
          onClick={onOpenAddAccount}
          aria-label="Add Account"
          className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Account</span>
        </button>
      </fieldset>
    );
  }
  return null;
}

export interface ManageViewProps {
  categories: Category[];
  tags?: Tag[];
  rules: CategorizationRule[];
  transactions: Transaction[];
  allAccounts: string[];
  closedAccounts?: string[];
  accountTypes?: Record<string, AccountType>;
  accountNumbers?: Record<string, string>;
  currency: string;
  onAddCategory: (category: Category) => void;
  onUpdateCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string, reassignToId: string | null) => void;
  onAddTag?: (tag: Tag) => void;
  onCreateTag?: (name: string) => Tag;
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
  onDrillDown?: (ctx: DrillDownContext) => void;
  subTab?: ManageSubTab;
  onSelectSubTab?: (tab: ManageSubTab) => void;
  todoSections?: {
    categories?: boolean;
    accounts?: boolean;
    rules?: boolean;
  };
  onMarkCategoriesReviewed?: () => void;
  onMarkRulesReviewed?: () => void;
}

export function ManageView({
  categories,
  tags = [],
  rules,
  transactions,
  allAccounts,
  closedAccounts = [],
  accountTypes = {},
  accountNumbers = {},
  currency,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddTag,
  onCreateTag,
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
  onDrillDown,
  subTab: controlledSubTab,
  onSelectSubTab,
  todoSections,
  onMarkCategoriesReviewed,
  onMarkRulesReviewed,
}: ManageViewProps) {
  const [internalSubTab, setInternalSubTab] =
    useState<ManageSubTab>("categories");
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
  const setSubTab = (tab: ManageSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };

  const tabsWithTodos = useMemo(
    () =>
      MANAGE_TABS.map((t) => ({
        ...t,
        todo:
          (t.id === "categories" && Boolean(todoSections?.categories)) ||
          (t.id === "accounts" && Boolean(todoSections?.accounts)) ||
          (t.id === "rules" && Boolean(todoSections?.rules)),
      })),
    [todoSections],
  );

  const activeTabMeta =
    MANAGE_TABS.find((t) => t.id === currentSubTab) ?? MANAGE_TABS[0];

  const openRulesForCategory = (catId: string, filter = true) => {
    setRuleFilterCategoryId(filter ? catId : null);
    setRulePrefillCategoryId(catId);
    setSubTab("rules");
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Manage
        </h1>
        <SubpageTabs
          ariaLabel="Select manage section"
          tabs={tabsWithTodos}
          activeId={currentSubTab}
          onSelect={setSubTab}
        />
      </div>

      {/* Active Manage Section Name & Description */}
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

        <ManageHeaderActions
          currentSubTab={currentSubTab}
          onRestoreDefaults={onRestoreDefaults}
          onOpenAddCategory={() => setIsAddCategoryOpen(true)}
          onOpenAddTag={() => setIsAddTagOpen(true)}
          onOpenAddAccount={() => setIsAddAccountOpen(true)}
        />
      </div>

      <KeepAliveTabs
        active={currentSubTab}
        renderers={{
          categories: () => (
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
          ),
          tags: () => (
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
          ),
          rules: () => (
            <RulesView
              embedded
              rules={rules}
              categories={categories}
              tags={tags}
              transactions={transactions}
              currency={currency}
              onCreateTag={onCreateTag}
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
          ),
          accounts: () => (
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
          ),
        }}
      />
    </div>
  );
}
