import { Loader2 } from "lucide-react";
import type React from "react";

export interface TaskProgressUpdate {
  phase: string;
  /** Progress percentage from 0 to 100. Omit for an indeterminate progress bar. */
  percent?: number;
  processed?: number;
  total?: number;
}

export interface TaskProgressState extends TaskProgressUpdate {
  title: string;
}

export type TaskProgressCallback = (update: TaskProgressUpdate) => void;

interface ProgressBarProps extends TaskProgressUpdate {
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  phase,
  percent,
  processed,
  total,
  className = "",
}) => {
  const isIndeterminate = typeof percent !== "number" || Number.isNaN(percent);
  const clampedPercent = isIndeterminate
    ? 0
    : Math.min(100, Math.max(0, Math.round(percent)));
  const hasCounts =
    typeof processed === "number" && typeof total === "number" && total > 0;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 min-w-0 truncate">
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
          <span className="truncate">{phase}</span>
        </span>
        {!isIndeterminate && (
          <span className="shrink-0 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {hasCounts
              ? `${processed.toLocaleString()} / ${total.toLocaleString()} (${clampedPercent}%)`
              : `${clampedPercent}%`}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={phase}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isIndeterminate ? undefined : clampedPercent}
        className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
      >
        {isIndeterminate ? (
          <div className="h-full w-1/3 rounded-full bg-blue-600 dark:bg-blue-500 animate-pulse" />
        ) : (
          <div
            className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-[width] duration-150 ease-out"
            style={{ width: `${clampedPercent}%` }}
          />
        )}
      </div>
    </div>
  );
};

interface TaskProgressOverlayProps {
  progress: TaskProgressState | null;
}

export const TaskProgressOverlay: React.FC<TaskProgressOverlayProps> = ({
  progress,
}) => {
  if (!progress) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={progress.title}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 truncate">
            {progress.title}
          </div>
        </div>
        <div className="p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A]">
          <ProgressBar
            phase={progress.phase}
            percent={progress.percent}
            processed={progress.processed}
            total={progress.total}
          />
        </div>
      </div>
    </div>
  );
};
