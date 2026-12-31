import { Check, FolderInput, Pencil, Sparkles, Trash2, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useState } from "react";
import type {
  CategorizationRule,
  Category,
  DrillDownContext,
  FlowType,
  Transaction,
} from "../types/finance";
import {
  compareCategoriesByName,
  groupCategoriesByFlow,
} from "../utils/categories";
import { generateId } from "../utils/defaults";
import { ConfirmDialog } from "./ConfirmDialog";
import { TodoBadge } from "./TodoMarker";

interface CategoriesSettingsPanelProps {
  categories: Category[];
  rules: CategorizationRule[];
  transactions: Transaction[];
  onAddCategory: (category: Category) => void;
  onUpdateCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string, reassignToId: string | null) => void;
  onOpenRulesForCategory: (catId: string, filter?: boolean) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
  showReviewTodo?: boolean;
  onMarkReviewed?: () => void;
}

interface CategoryFlowGroupProps {
  type: FlowType;
  title: string;
  subtitle?: string;
  categories: Category[];
  txCountByCat: Map<string, number>;
  ruleCountByCat: Map<string, number>;
  editingId: string | null;
  editingName: string;
  onChangeEditingName: (val: string) => void;
  onStartEdit: (cat: Category) => void;
  onSaveEdit: (cat: Category) => void;
  onCancelEdit: () => void;
  onStartMove: (cat: Category) => void;
  onRequestDelete: (cat: Category) => void;
  onOpenRulesForCategory: (catId: string, filter?: boolean) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
}

function CategoryFlowGroup({
  type,
  title,
  subtitle,
  categories,
  txCountByCat,
  ruleCountByCat,
  editingId,
  editingName,
  onChangeEditingName,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onStartMove,
  onRequestDelete,
  onOpenRulesForCategory,
  onDrillDown,
}: CategoryFlowGroupProps) {
  const { parents, childrenByParent } = useMemo(
    () => groupCategoriesByFlow(categories, type),
    [categories, type],
  );

  const sectionCount = useMemo(
    () => categories.filter((c) => c.type === type).length,
    [categories, type],
  );

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {sectionCount}
        </span>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {parents.map((parent) => {
          const children = childrenByParent.get(parent.id) ?? [];
          const parentCount = txCountByCat.get(parent.id) ?? 0;
          const totalRulesForParent =
            (ruleCountByCat.get(parent.id) ?? 0) +
            children.reduce(
              (sum, c) => sum + (ruleCountByCat.get(c.id) ?? 0),
              0,
            );

          return (
            <div
              key={parent.id}
              className="divide-y divide-slate-100/70 dark:divide-slate-800/50"
            >
              <div className="px-4 py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {editingId === parent.id ? (
                    <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => onChangeEditingName(e.target.value)}
                        autoFocus
                        className="flex-1 min-h-[32px] bg-slate-50 dark:bg-[#1B2329] border border-blue-600 rounded-lg px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => onSaveEdit(parent)}
                        aria-label="Save category name"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-blue-600 text-white"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onCancelEdit}
                        aria-label="Cancel rename"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-medium text-xs text-slate-900 dark:text-slate-100 truncate">
                        {parent.name}
                      </span>
                      {parentCount > 0 && onDrillDown ? (
                        <button
                          type="button"
                          onClick={() =>
                            onDrillDown({
                              title: parent.name,
                              subtitle: "All Years",
                              year: "all",
                              month: null,
                              categoryId: parent.id,
                              includeChildren: false,
                              includeExcluded: true,
                            })
                          }
                          title={`View ${parentCount.toLocaleString()} transaction${parentCount === 1 ? "" : "s"} in "${parent.name}"`}
                          className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline font-mono tabular-nums cursor-pointer"
                        >
                          ({parentCount.toLocaleString()})
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          ({parentCount})
                        </span>
                      )}
                      {totalRulesForParent > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenRulesForCategory(parent.id)}
                          title={`${totalRulesForParent} automation rule(s) assigned. Click to view.`}
                          className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>{totalRulesForParent}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onStartMove(parent)}
                    title={`Move "${parent.name}"`}
                    className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRulesForCategory(parent.id, false)}
                    title={`Add automation rule for "${parent.name}"`}
                    className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartEdit(parent)}
                    aria-label={`Rename ${parent.name}`}
                    className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(parent)}
                    aria-label={`Delete ${parent.name}`}
                    className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {children.map((child) => {
                const childCount = txCountByCat.get(child.id) ?? 0;
                const childRulesCount = ruleCountByCat.get(child.id) ?? 0;

                return (
                  <div
                    key={child.id}
                    className="px-4 py-1 pl-8 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-900/30"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-slate-300 dark:text-slate-700">
                        └
                      </span>
                      {editingId === child.id ? (
                        <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) =>
                              onChangeEditingName(e.target.value)
                            }
                            autoFocus
                            className="flex-1 min-h-[30px] bg-slate-50 dark:bg-[#1B2329] border border-blue-600 rounded-lg px-2.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => onSaveEdit(child)}
                            aria-label="Save category name"
                            className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg bg-blue-600 text-white"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={onCancelEdit}
                            aria-label="Cancel rename"
                            className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                            {child.name}
                          </span>
                          {childCount > 0 && onDrillDown ? (
                            <button
                              type="button"
                              onClick={() =>
                                onDrillDown({
                                  title: child.name,
                                  subtitle: "All Years",
                                  year: "all",
                                  month: null,
                                  categoryId: child.id,
                                  includeChildren: false,
                                  includeExcluded: true,
                                })
                              }
                              title={`View ${childCount.toLocaleString()} transaction${childCount === 1 ? "" : "s"} in "${child.name}"`}
                              className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline font-mono tabular-nums cursor-pointer"
                            >
                              ({childCount.toLocaleString()})
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              ({childCount})
                            </span>
                          )}
                          {childRulesCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenRulesForCategory(child.id)}
                              title={`${childRulesCount} automation rule(s) assigned. Click to view.`}
                              className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                              <span>{childRulesCount}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartMove(child)}
                        title={`Move "${child.name}"`}
                        className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FolderInput className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenRulesForCategory(child.id, false)}
                        title={`Add automation rule for "${child.name}"`}
                        className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Sparkles className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartEdit(child)}
                        aria-label={`Rename ${child.name}`}
                        className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(child)}
                        aria-label={`Delete ${child.name}`}
                        className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function buildCategoryDeleteDialogCopy(
  pendingDelete: {
    category: Category;
    txCount: number;
    childCount: number;
    ruleCount: number;
  } | null,
): { title: string; description: string; details: string[] | undefined } {
  if (!pendingDelete) {
    return { title: "Delete Category?", description: "", details: undefined };
  }
  const { category, txCount, childCount, ruleCount } = pendingDelete;
  const txWord = txCount === 1 ? "transaction" : "transactions";
  const verbPhrase = txCount === 1 ? " is" : "s are";
  const targetPhrase =
    childCount > 0 ? "this category and its sub-categories" : "this category";
  const thatPhrase = txCount === 1 ? "that transaction" : "those transactions";

  const details = [
    `${txCount.toLocaleString()} ${txWord} will become Uncategorized`,
  ];
  if (childCount > 0) {
    details.push(
      `${childCount} sub-categor${childCount === 1 ? "y" : "ies"} will also be deleted`,
    );
  }
  if (ruleCount > 0) {
    details.push(
      `${ruleCount} linked automation rule${ruleCount === 1 ? "" : "s"} will be removed`,
    );
  }

  return {
    title: `Delete "${category.name}"?`,
    description: `${txCount.toLocaleString()} transaction${verbPhrase} currently assigned to ${targetPhrase}. Deleting it will reassign ${thatPhrase} to Uncategorized.`,
    details,
  };
}

function AddCategoryModal({
  open,
  parentSelectId,
  nameInputId,
  newType,
  newParentId,
  newName,
  parentCandidates,
  onSelectType,
  onChangeParentId,
  onChangeName,
  onSubmit,
  onClose,
}: {
  open: boolean;
  parentSelectId: string;
  nameInputId: string;
  newType: FlowType;
  newParentId: string;
  newName: string;
  parentCandidates: Category[];
  onSelectType: (type: FlowType) => void;
  onChangeParentId: (id: string) => void;
  onChangeName: (name: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-category-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FolderInput className="w-4 h-4" />
            </span>
            <h2
              id="add-category-title"
              className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
            >
              Add Category
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2.5">
            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-xl">
              {(["expense", "income", "excluded"] as const).map((flowType) => {
                const isSelected = newType === flowType;
                const activeText =
                  flowType === "income"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-900 dark:text-slate-100";
                return (
                  <button
                    key={flowType}
                    type="button"
                    onClick={() => onSelectType(flowType)}
                    className={`min-h-[34px] rounded-lg text-xs sm:text-sm font-medium capitalize transition-colors cursor-pointer ${
                      isSelected
                        ? `bg-white dark:bg-[#1B2329] ${activeText} shadow-xs`
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    {flowType}
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor={parentSelectId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Parent Category (optional)
              </label>
              <select
                id={parentSelectId}
                value={newParentId}
                onChange={(e) => onChangeParentId(e.target.value)}
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                <option value="">None (Top-level category)</option>
                {parentCandidates.map((p) => (
                  <option key={p.id} value={p.id}>
                    Inside: {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={nameInputId}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Name
              </label>
              <input
                id={nameInputId}
                type="text"
                required
                autoFocus
                value={newName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder={
                  newParentId ? "Sub-category name" : "Category name"
                }
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              Add Category
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MoveCategoryModal({
  movingCategory,
  moveParentSelectId,
  targetParentId,
  moveParentCandidates,
  onChangeTargetParentId,
  onCancel,
  onSave,
}: {
  movingCategory: Category | null;
  moveParentSelectId: string;
  targetParentId: string;
  moveParentCandidates: Category[];
  onChangeTargetParentId: (id: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  if (!movingCategory) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Move Category"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FolderInput className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                Move Category
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Reassign &quot;{movingCategory.name}&quot; to a new parent or
                top-level.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2">
          <label
            htmlFor={moveParentSelectId}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Parent Category
          </label>
          <select
            id={moveParentSelectId}
            value={targetParentId}
            onChange={(e) => onChangeTargetParentId(e.target.value)}
            className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            <option value="">None (Top-level category)</option>
            {moveParentCandidates.map((p) => (
              <option key={p.id} value={p.id}>
                Under: {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            className="min-h-[34px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Location</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function CategoriesSettingsPanel({
  categories,
  rules,
  transactions,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onOpenRulesForCategory,
  onDrillDown,
  isAddModalOpen = false,
  onCloseAddModal,
  showReviewTodo = false,
  onMarkReviewed,
}: CategoriesSettingsPanelProps) {
  const parentSelectId = useId();
  const nameInputId = useId();
  const moveParentSelectId = useId();
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<FlowType>("expense");
  const [newParentId, setNewParentId] = useState<string>("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [movingCategory, setMovingCategory] = useState<Category | null>(null);
  const [targetParentId, setTargetParentId] = useState<string>("");
  const [pendingDelete, setPendingDelete] = useState<{
    category: Category;
    txCount: number;
    childCount: number;
    ruleCount: number;
  } | null>(null);

  const closeAddModal = () => {
    setNewName("");
    setNewParentId("");
    onCloseAddModal?.();
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    setNewName("");
    setNewParentId("");
  }, [isAddModalOpen]);

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNewName("");
        setNewParentId("");
        onCloseAddModal?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddModalOpen, onCloseAddModal]);

  const txCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.categoryId) {
        map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [transactions]);

  const ruleCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rules) {
      map.set(r.categoryId, (map.get(r.categoryId) ?? 0) + 1);
    }
    return map;
  }, [rules]);

  const parentCandidates = useMemo(
    () =>
      categories
        .filter((c) => c.type === newType && !c.parentId)
        .sort(compareCategoriesByName),
    [categories, newType],
  );

  const moveParentCandidates = useMemo(() => {
    if (!movingCategory) return [];
    return categories
      .filter(
        (c) =>
          c.type === movingCategory.type &&
          !c.parentId &&
          c.id !== movingCategory.id,
      )
      .sort(compareCategoriesByName);
  }, [categories, movingCategory]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);
    onAddCategory({
      id: generateId("cat"),
      name: newName.trim(),
      type: newType,
      parentId: newParentId || null,
      sortOrder: maxOrder + 1,
    });
    closeAddModal();
  };

  const handleStartEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditingName(cat.name);
  };

  const handleSaveEdit = (cat: Category) => {
    if (editingName.trim()) {
      onUpdateCategory({ ...cat, name: editingName.trim() });
    }
    setEditingId(null);
  };

  const startMoveCategory = (cat: Category) => {
    setMovingCategory(cat);
    setTargetParentId(cat.parentId ?? "");
  };

  const cancelMoveCategory = () => {
    setMovingCategory(null);
    setTargetParentId("");
  };

  const saveMoveCategory = () => {
    if (!movingCategory) return;
    const nextParentId = targetParentId || null;
    if (nextParentId !== movingCategory.id) {
      onUpdateCategory({
        ...movingCategory,
        parentId: nextParentId,
      });
    }
    cancelMoveCategory();
  };

  const handleRequestDelete = (cat: Category) => {
    const childIds = categories
      .filter((c) => c.parentId === cat.id)
      .map((c) => c.id);
    const txCount =
      (txCountByCat.get(cat.id) ?? 0) +
      childIds.reduce((sum, id) => sum + (txCountByCat.get(id) ?? 0), 0);
    const ruleCount =
      (ruleCountByCat.get(cat.id) ?? 0) +
      childIds.reduce((sum, id) => sum + (ruleCountByCat.get(id) ?? 0), 0);

    if (txCount > 0) {
      setPendingDelete({
        category: cat,
        txCount,
        childCount: childIds.length,
        ruleCount,
      });
      return;
    }

    onDeleteCategory(cat.id, null);
  };

  const sharedGroupProps = {
    categories,
    txCountByCat,
    ruleCountByCat,
    editingId,
    editingName,
    onChangeEditingName: setEditingName,
    onStartEdit: handleStartEdit,
    onSaveEdit: handleSaveEdit,
    onCancelEdit: () => setEditingId(null),
    onStartMove: startMoveCategory,
    onRequestDelete: handleRequestDelete,
    onOpenRulesForCategory,
    onDrillDown,
  };

  const deleteDialogCopy = buildCategoryDeleteDialogCopy(pendingDelete);

  return (
    <>
      {showReviewTodo && onMarkReviewed && (
        <div className="bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <TodoBadge label="Todo" title="Review default categories" />
            <p className="text-xs text-slate-700 dark:text-slate-200">
              Review the default categories below—add, rename, or remove items
              to fit your spending, or keep defaults as-is.
            </p>
          </div>
          <button
            type="button"
            onClick={onMarkReviewed}
            className="min-h-[30px] px-3 py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-amber-300/80 dark:border-amber-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Keep defaults &amp; mark done</span>
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        <div className="xl:col-span-7">
          <CategoryFlowGroup
            {...sharedGroupProps}
            type="expense"
            title="Expenses"
          />
        </div>
        <div className="xl:col-span-5 space-y-3.5">
          <CategoryFlowGroup
            {...sharedGroupProps}
            type="income"
            title="Income"
          />
          <CategoryFlowGroup
            {...sharedGroupProps}
            type="excluded"
            title="Excluded"
            subtitle="Excluded from reports and totals (e.g., internal transfers, card payments)."
          />
        </div>
      </div>

      <AddCategoryModal
        open={isAddModalOpen}
        parentSelectId={parentSelectId}
        nameInputId={nameInputId}
        newType={newType}
        newParentId={newParentId}
        newName={newName}
        parentCandidates={parentCandidates}
        onSelectType={(type) => {
          setNewType(type);
          setNewParentId("");
        }}
        onChangeParentId={setNewParentId}
        onChangeName={setNewName}
        onSubmit={handleAdd}
        onClose={closeAddModal}
      />

      <MoveCategoryModal
        movingCategory={movingCategory}
        moveParentSelectId={moveParentSelectId}
        targetParentId={targetParentId}
        moveParentCandidates={moveParentCandidates}
        onChangeTargetParentId={setTargetParentId}
        onCancel={cancelMoveCategory}
        onSave={saveMoveCategory}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        destructive
        title={deleteDialogCopy.title}
        description={deleteDialogCopy.description}
        details={deleteDialogCopy.details}
        confirmLabel="Delete Category"
        onConfirm={() => {
          if (!pendingDelete) return;
          onDeleteCategory(pendingDelete.category.id, null);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
