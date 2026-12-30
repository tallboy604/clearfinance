import type { ReactNode } from 'react';
import { FileInput } from 'lucide-react';

interface ReportEmptyStateProps {
  heading: string;
  subheading: string;
  promptTitle: string;
  promptDescription: ReactNode;
  ctaLabel: string;
  onOpenImport: () => void;
}

export function ReportEmptyState({
  heading,
  subheading,
  promptTitle,
  promptDescription,
  ctaLabel,
  onOpenImport,
}: ReportEmptyStateProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-slate-50 tracking-tight">
          {heading}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {subheading}
        </p>
      </div>
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-4">
        <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
          {promptTitle}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {promptDescription}
        </p>
        <button
          type="button"
          onClick={onOpenImport}
          className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-2 transition-colors"
        >
          <FileInput className="w-4 h-4" />
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}
