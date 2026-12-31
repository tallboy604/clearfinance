import {
  Check,
  GitMerge,
  Pencil,
  Plus,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DrillDownContext, Tag, Transaction } from "../types/finance";
import { generateId } from "../utils/defaults";
import {
  compareTagsByName,
  findTagByName,
  getTagColor,
  getTransactionTagIds,
  normalizeTagName,
  pickNextTagColor,
  TAG_COLOR_PALETTE,
} from "../utils/tags";
import { ConfirmDialog } from "./ConfirmDialog";

interface TagsSettingsPanelProps {
  tags: Tag[];
  transactions: Transaction[];
  onAddTag: (tag: Tag) => void;
  onUpdateTag: (tag: Tag) => void;
  onMergeTag?: (sourceTagId: string, targetTagId: string) => void;
  onDeleteTag: (tagId: string) => void;
  onDrillDown?: (ctx: DrillDownContext) => void;
  isAddModalOpen?: boolean;
  onOpenAddModal?: () => void;
  onCloseAddModal?: () => void;
}

export function TagsSettingsPanel({
  tags,
  transactions,
  onAddTag,
  onUpdateTag,
  onMergeTag,
  onDeleteTag,
  onDrillDown,
  isAddModalOpen = false,
  onOpenAddModal,
  onCloseAddModal,
}: TagsSettingsPanelProps) {
  const addTagNameId = useId();
  const mergeTargetTagId = useId();
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<string>(() =>
    pickNextTagColor(tags),
  );
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingColor, setEditingColor] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [mergingTag, setMergingTag] = useState<Tag | null>(null);
  const [targetMergeTagId, setTargetMergeTagId] = useState<string>("");
  const [pendingDelete, setPendingDelete] = useState<{
    tag: Tag;
    txCount: number;
  } | null>(null);

  const tagsRef = useRef(tags);
  tagsRef.current = tags;

  useEffect(() => {
    if (!isAddModalOpen) return;
    setNewName("");
    setNewColor(pickNextTagColor(tagsRef.current));
    setAddError(null);
  }, [isAddModalOpen]);

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseAddModal?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddModalOpen, onCloseAddModal]);

  const txCountByTag = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < transactions.length; i += 1) {
      const ids = getTransactionTagIds(transactions[i]);
      for (let j = 0; j < ids.length; j += 1) {
        map.set(ids[j], (map.get(ids[j]) ?? 0) + 1);
      }
    }
    return map;
  }, [transactions]);

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);

  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedTags;
    return sortedTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [sortedTags, search]);

  const mergeCandidates = useMemo(() => {
    if (!mergingTag) return [];
    return sortedTags.filter((t) => t.id !== mergingTag.id);
  }, [sortedTags, mergingTag]);

  const closeAddModal = () => {
    setNewName("");
    setAddError(null);
    onCloseAddModal?.();
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = normalizeTagName(newName);
    if (!cleanName) return;
    if (findTagByName(tags, cleanName)) {
      setAddError(`A tag named "${cleanName}" already exists.`);
      return;
    }
    const maxOrder = tags.reduce((m, t) => Math.max(m, t.sortOrder), 0);
    onAddTag({
      id: generateId("tag"),
      name: cleanName,
      color: newColor,
      sortOrder: maxOrder + 1,
    });
    closeAddModal();
  };

  const handleStartEdit = (tag: Tag, idx: number) => {
    setEditingId(tag.id);
    setEditingName(tag.name);
    setEditingColor(getTagColor(tag, idx));
    setEditError(null);
  };

  const handleSaveEdit = (tag: Tag) => {
    const cleanName = normalizeTagName(editingName);
    if (!cleanName) return;
    const conflict = findTagByName(tags, cleanName);
    if (conflict && conflict.id !== tag.id) {
      setEditError(`Tag "${cleanName}" already exists.`);
      return;
    }
    onUpdateTag({
      ...tag,
      name: cleanName,
      color: editingColor || tag.color,
    });
    setEditingId(null);
    setEditError(null);
  };

  const handleStartMerge = (tag: Tag) => {
    setMergingTag(tag);
    const firstOther = sortedTags.find((t) => t.id !== tag.id);
    setTargetMergeTagId(firstOther?.id ?? "");
  };

  const handleConfirmMerge = () => {
    if (!mergingTag || !targetMergeTagId || !onMergeTag) return;
    onMergeTag(mergingTag.id, targetMergeTagId);
    setMergingTag(null);
    setTargetMergeTagId("");
  };

  const handleRequestDelete = (tag: Tag) => {
    const txCount = txCountByTag.get(tag.id) ?? 0;
    if (txCount > 0) {
      setPendingDelete({ tag, txCount });
      return;
    }
    onDeleteTag(tag.id);
  };

  return (
    <>
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              All Tags
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({tags.length})
            </span>
          </div>

          {tags.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter tags…"
                aria-label="Filter tags"
                className="w-full min-h-[32px] pl-8 pr-2.5 py-1 bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          )}
        </div>

        {tags.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <TagIcon className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No tags created yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Create tags to cross-cut spending across categories (for
                example, &quot;Vacation&quot;, &quot;Tax Deductible&quot;, or
                &quot;Reimbursable&quot;). You can also create tags directly
                while editing transactions.
              </p>
            </div>
            {onOpenAddModal && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Tag</span>
              </button>
            )}
          </div>
        ) : filteredTags.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No tags match &quot;{search.trim()}&quot;.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredTags.map((tag, idx) => {
              const count = txCountByTag.get(tag.id) ?? 0;
              const dotColor = getTagColor(tag, idx);
              const isEditing = editingId === tag.id;

              return (
                <div
                  key={tag.id}
                  className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/20 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex flex-col gap-1 flex-1 max-w-md">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => {
                              setEditingName(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveEdit(tag);
                              } else if (e.key === "Escape") {
                                setEditingId(null);
                                setEditError(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 min-h-[32px] bg-slate-50 dark:bg-[#1B2329] border border-blue-600 rounded-lg px-2.5 text-xs text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center gap-1">
                            {TAG_COLOR_PALETTE.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setEditingColor(c)}
                                aria-label={`Select tag color ${c}`}
                                className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                                  editingColor === c
                                    ? "ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110"
                                    : "opacity-70 hover:opacity-100"
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(tag)}
                            aria-label="Save tag"
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-blue-600 text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditError(null);
                            }}
                            aria-label="Cancel edit tag"
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {editError && (
                          <span className="text-[11px] text-rose-600 dark:text-rose-400">
                            {editError}
                          </span>
                        )}
                      </div>
                    ) : (
                      <>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span className="font-medium text-xs text-slate-900 dark:text-slate-100 truncate">
                          {tag.name}
                        </span>
                        {count > 0 && onDrillDown ? (
                          <button
                            type="button"
                            onClick={() =>
                              onDrillDown({
                                title: `#${tag.name}`,
                                subtitle: "All Years",
                                year: "all",
                                month: null,
                                tagId: tag.id,
                                includeExcluded: true,
                              })
                            }
                            title={`View ${count.toLocaleString()} transaction${count === 1 ? "" : "s"} tagged "${tag.name}"`}
                            className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline font-mono tabular-nums cursor-pointer"
                          >
                            ({count.toLocaleString()})
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            ({count})
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1">
                      {onMergeTag && tags.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleStartMerge(tag)}
                          title={`Merge "${tag.name}" into another tag`}
                          aria-label={`Merge ${tag.name}`}
                          className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStartEdit(tag, idx)}
                        aria-label={`Rename ${tag.name}`}
                        title={`Edit "${tag.name}"`}
                        className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(tag)}
                        aria-label={`Delete ${tag.name}`}
                        title={`Delete "${tag.name}"`}
                        className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-tag-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") closeAddModal();
          }}
        >
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <TagIcon className="w-4 h-4" />
                </span>
                <h2
                  id="add-tag-title"
                  className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate"
                >
                  Add Tag
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAddModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleAdd}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
                <div>
                  <label
                    htmlFor={addTagNameId}
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Tag Name
                  </label>
                  <input
                    id={addTagNameId}
                    type="text"
                    required
                    autoFocus
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder="e.g. Vacation, Tax Deductible, Reimbursable"
                    className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  {addError && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      {addError}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Color
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {TAG_COLOR_PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        aria-label={`Select color ${c}`}
                        className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                          newColor === c
                            ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#161D22] scale-110"
                            : "opacity-80 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
                <button
                  type="button"
                  onClick={closeAddModal}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!normalizeTagName(newName)}
                  className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  Add Tag
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mergingTag && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Merge Tag"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMergingTag(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setMergingTag(null);
          }}
        >
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <GitMerge className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                    Merge Tag
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Move all transactions from &quot;{mergingTag.name}&quot;
                    into another tag and delete &quot;{mergingTag.name}&quot;.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMergingTag(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-2">
              <label
                htmlFor={mergeTargetTagId}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Target Tag
              </label>
              <select
                id={mergeTargetTagId}
                value={targetMergeTagId}
                onChange={(e) => setTargetMergeTagId(e.target.value)}
                className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {mergeCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({(txCountByTag.get(t.id) ?? 0).toLocaleString()}{" "}
                    tx)
                  </option>
                ))}
              </select>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-white dark:bg-[#161D22] shrink-0">
              <button
                type="button"
                onClick={() => setMergingTag(null)}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!targetMergeTagId}
                onClick={handleConfirmMerge}
                className="min-h-[34px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Merge Tags</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        destructive
        title={
          pendingDelete ? `Delete "${pendingDelete.tag.name}"?` : "Delete Tag?"
        }
        description={
          pendingDelete
            ? `${pendingDelete.txCount.toLocaleString()} transaction${
                pendingDelete.txCount === 1 ? " is" : "s are"
              } currently tagged with "${pendingDelete.tag.name}". Deleting it will remove this tag from ${
                pendingDelete.txCount === 1
                  ? "that transaction"
                  : "those transactions"
              }.`
            : ""
        }
        confirmLabel="Delete Tag"
        onConfirm={() => {
          if (!pendingDelete) return;
          onDeleteTag(pendingDelete.tag.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
