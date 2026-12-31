import React, { useMemo } from "react";
import type { Category, FlowType } from "../types/finance";
import { groupCategoriesByFlow } from "../utils/categories";

interface CategorySelectProps {
  id?: string;
  categories: Category[];
  value: string | null;
  onChange: (categoryId: string | null) => void;
  includeAllOption?: boolean;
  allLabel?: string;
  includeUncategorized?: boolean;
  highlightUncategorized?: boolean;
  className?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  compact?: boolean;
}

interface GroupedFlowSection {
  type: FlowType;
  label: string;
  items: Array<{ id: string; label: string }>;
}

const FLOW_SECTIONS: Array<{ type: FlowType; label: string }> = [
  { type: "expense", label: "Expenses" },
  { type: "income", label: "Income" },
  { type: "excluded", label: "Excluded / Transfers" },
];

export const CategorySelect = React.memo(function CategorySelect({
  id,
  categories,
  value,
  onChange,
  includeAllOption = false,
  allLabel = "All categories",
  includeUncategorized = true,
  highlightUncategorized = false,
  className = "",
  ariaLabel = "Select category",
  autoFocus = false,
  compact = false,
}: CategorySelectProps) {
  const groupedSections = useMemo<GroupedFlowSection[]>(() => {
    return FLOW_SECTIONS.map((sec) => {
      const { parents, childrenByParent } = groupCategoriesByFlow(
        categories,
        sec.type,
      );
      const items: Array<{ id: string; label: string }> = [];
      for (const parent of parents) {
        items.push({ id: parent.id, label: parent.name });
        for (const child of childrenByParent.get(parent.id) ?? []) {
          items.push({
            id: child.id,
            label: `\u00A0\u00A0\u00A0↳ ${child.name}`,
          });
        }
      }
      return {
        type: sec.type,
        label: sec.label,
        items,
      };
    }).filter((sec) => sec.items.length > 0);
  }, [categories]);

  const isUncategorizedSelected =
    highlightUncategorized && (value === null || value === "");

  return (
    <select
      id={id}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
      className={`border bg-white dark:bg-[#1B2329] border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 dark:focus:border-blue-400 transition-colors ${
        compact
          ? "rounded-lg px-2 py-0.5 text-xs leading-tight"
          : "rounded-xl px-3 py-2 text-sm"
      } ${
        isUncategorizedSelected
          ? "text-orange-600 dark:text-orange-400 font-semibold"
          : "text-slate-900 dark:text-slate-100"
      } ${className}`}
    >
      {includeAllOption && (
        <option
          value="__ALL__"
          className="bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 font-normal"
        >
          {allLabel}
        </option>
      )}
      {includeUncategorized && (
        <option
          value=""
          className={`bg-white dark:bg-[#1B2329] ${
            highlightUncategorized
              ? "text-orange-600 dark:text-orange-400 font-semibold"
              : "text-slate-900 dark:text-slate-100 font-normal"
          }`}
        >
          Uncategorized
        </option>
      )}
      {groupedSections.map((sec) => (
        <optgroup
          key={sec.type}
          label={sec.label}
          className="bg-white dark:bg-[#1B2329] text-slate-500 dark:text-slate-400 font-semibold"
        >
          {sec.items.map((item) => (
            <option
              key={item.id}
              value={item.id}
              className="bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 font-normal"
            >
              {item.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
});
