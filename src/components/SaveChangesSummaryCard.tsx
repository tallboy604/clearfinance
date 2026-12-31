import { History } from "lucide-react";
import { useState } from "react";
import type {
  SaveChangeSummaryItem,
  SaveChangeSummaryResult,
} from "../utils/saveChangeSummary";

interface SaveChangesSummaryCardProps {
  summary: SaveChangeSummaryResult;
}

function getToneDotClass(tone?: SaveChangeSummaryItem["tone"]): string {
  if (tone === "add") return "bg-emerald-500 dark:bg-emerald-400";
  if (tone === "remove") return "bg-rose-500 dark:bg-rose-400";
  if (tone === "edit") return "bg-amber-500 dark:bg-amber-400";
  return "bg-slate-400 dark:bg-slate-500";
}

export function SaveChangesSummaryCard({
  summary,
}: SaveChangesSummaryCardProps) {
  const [viewMode, setViewMode] = useState<"summary" | "edits">("summary");

  const canToggleEdits =
    summary.source === "diff" &&
    summary.recentEdits.length > 0 &&
    summary.items.length > 0;
  const activeItems =
    viewMode === "edits" && canToggleEdits
      ? summary.recentEdits
      : summary.items;

  if (activeItems.length === 0) return null;

  return (
    <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/90 dark:border-amber-900/60 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <History className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
          <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 truncate">
            Changes since last save
          </span>
        </div>

        {canToggleEdits ? (
          <button
            type="button"
            onClick={() =>
              setViewMode((m) => (m === "summary" ? "edits" : "summary"))
            }
            className="text-[10px] font-medium text-amber-800 dark:text-amber-300 hover:underline shrink-0 cursor-pointer"
          >
            {viewMode === "summary"
              ? `Edit log (${summary.editCount})`
              : "Net summary"}
          </button>
        ) : summary.source === "log" && summary.editCount > 0 ? (
          <span className="text-[10px] font-mono tabular-nums text-amber-800/80 dark:text-amber-300/80 shrink-0">
            {summary.editCount} edit{summary.editCount === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      <ul className="max-h-36 overflow-y-auto thin-scrollbar space-y-1.5 pr-0.5">
        {activeItems.map((item) => (
          <li
            key={item.key}
            className="flex items-baseline justify-between gap-2 text-[11px] leading-snug"
          >
            <span className="flex items-baseline gap-1.5 min-w-0 text-slate-700 dark:text-slate-200">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 translate-y-[-1px] ${getToneDotClass(
                  item.tone,
                )}`}
              />
              <span className="font-medium truncate">{item.label}</span>
            </span>
            {item.detail && (
              <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right shrink-0">
                {item.detail}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
