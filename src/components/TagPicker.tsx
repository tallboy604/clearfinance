import { Check, Plus, Tag as TagIcon, X } from "lucide-react";
import type React from "react";
import { useMemo, useRef, useState } from "react";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeKey } from "../hooks/useEscapeKey";
import type { Tag } from "../types/finance";
import {
  compareTagsByName,
  findTagByName,
  getTagColor,
  normalizeTagName,
} from "../utils/tags";

interface TagPickerProps {
  id?: string;
  tags: Tag[];
  selectedTagIds: string[];
  onChange: (nextTagIds: string[]) => void;
  onCreateTag?: (name: string) => Tag;
  placeholder?: string;
  compact?: boolean;
  ariaLabel?: string;
}

export function TagPicker({
  id,
  tags,
  selectedTagIds,
  onChange,
  onCreateTag,
  placeholder = "Select or create tags…",
  compact = false,
  ariaLabel = "Transaction tags",
}: TagPickerProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useClickOutside(containerRef, isOpen, () => setIsOpen(false));
  useEscapeKey(isOpen, () => setIsOpen(false));

  const sortedTags = useMemo(() => [...tags].sort(compareTagsByName), [tags]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const selectedTags = useMemo(() => {
    const list: Tag[] = [];
    for (const id of selectedTagIds) {
      const t = tagMap.get(id);
      if (t) list.push(t);
    }
    return list;
  }, [selectedTagIds, tagMap]);

  const selectedSet = useMemo(() => new Set(selectedTagIds), [selectedTagIds]);

  const normalizedQuery = normalizeTagName(query);
  const filteredTags = useMemo(() => {
    const q = normalizedQuery.toLowerCase();
    if (!q) return sortedTags;
    return sortedTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [sortedTags, normalizedQuery]);

  const exactMatch = useMemo(
    () => (normalizedQuery ? findTagByName(tags, normalizedQuery) : undefined),
    [tags, normalizedQuery],
  );

  const canCreate = Boolean(
    onCreateTag && normalizedQuery.length > 0 && !exactMatch,
  );

  const toggleTag = (tagId: string) => {
    if (selectedSet.has(tagId)) {
      onChange(selectedTagIds.filter((id) => id !== tagId));
    } else {
      onChange([...selectedTagIds, tagId]);
    }
  };

  const handleCreateAndSelect = () => {
    if (!canCreate || !onCreateTag) return;
    const created = onCreateTag(normalizedQuery);
    if (!selectedSet.has(created.id)) {
      onChange([...selectedTagIds, created.id]);
    }
    setQuery("");
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (canCreate) {
        handleCreateAndSelect();
      } else if (exactMatch && !selectedSet.has(exactMatch.id)) {
        onChange([...selectedTagIds, exactMatch.id]);
        setQuery("");
      } else if (filteredTags.length === 1 && normalizedQuery.length > 0) {
        toggleTag(filteredTags[0].id);
        setQuery("");
      }
    } else if (
      e.key === "Backspace" &&
      query === "" &&
      selectedTagIds.length > 0
    ) {
      onChange(selectedTagIds.slice(0, -1));
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        tabIndex={-1}
        onClick={() => {
          setIsOpen(true);
          inputRef.current?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            setIsOpen(true);
            inputRef.current?.focus();
          }
        }}
        className={`w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1 flex flex-wrap items-center gap-1 cursor-text focus-within:ring-2 focus-within:ring-blue-600/30 ${
          compact ? "min-h-[36px]" : "min-h-[38px]"
        }`}
      >
        {selectedTags.map((tag, idx) => {
          const dotColor = getTagColor(tag, idx);
          return (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200 max-w-full"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: dotColor }}
              />
              <span className="truncate max-w-[140px]">{tag.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTag(tag.id);
                }}
                aria-label={`Remove tag ${tag.name}`}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 rounded transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}

        <input
          id={id}
          ref={inputRef}
          type="text"
          value={query}
          aria-label={ariaLabel}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={selectedTags.length === 0 ? placeholder : "Add tag…"}
          className={`flex-1 min-w-[110px] bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none py-0.5 px-1 ${
            compact ? "text-xs" : "text-sm"
          }`}
        />
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-40 max-h-52 overflow-y-auto thin-scrollbar py-1">
          {canCreate && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCreateAndSelect}
              className="w-full px-3 py-1.5 text-left text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Create tag &quot;{normalizedQuery}&quot;
              </span>
            </button>
          )}

          {filteredTags.length === 0 && !canCreate ? (
            <div className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <TagIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {sortedTags.length === 0
                  ? "Type a name to create your first tag"
                  : "No matching tags"}
              </span>
            </div>
          ) : (
            filteredTags.map((tag, idx) => {
              const isSelected = selectedSet.has(tag.id);
              const dotColor = getTagColor(tag, idx);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleTag(tag.id)}
                  className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-medium"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="truncate">{tag.name}</span>
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
