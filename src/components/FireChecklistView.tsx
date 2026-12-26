import { useEffect } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ChecklistButtonPosition, ChecklistUseCase, FireDocument } from '../types/fire';
import {
  CHECKLIST_USE_CASES,
  ChecklistDestination,
  FireChecklistItem,
  FireChecklistSummary,
} from '../utils/fireChecklist';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_AMBER,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
  MODAL_TITLE,
} from './modalStyles';

interface FireChecklistModalProps {
  open: boolean;
  fireDoc: FireDocument;
  summary: FireChecklistSummary;
  hasCashflowTransactions: boolean;
  isButtonHidden: boolean;
  buttonPosition: ChecklistButtonPosition;
  onClose: () => void;
  onToggleButtonHidden: (hidden: boolean) => void;
  onChangeButtonPosition: (position: ChecklistButtonPosition) => void;
  onSelectUseCase: (useCase: ChecklistUseCase) => void;
  onToggleItem: (item: FireChecklistItem) => void;
  onResetManualChecks: () => void;
  onNavigateDestination: (dest: ChecklistDestination) => void;
  onOpenCashflowImport: () => void;
  onLoadSamplePortfolio: () => void;
  onGoToProjection: () => void;
}

export function FireChecklistModal({
  open,
  fireDoc,
  summary,
  hasCashflowTransactions,
  isButtonHidden,
  buttonPosition,
  onClose,
  onToggleButtonHidden,
  onChangeButtonPosition,
  onSelectUseCase,
  onToggleItem,
  onResetManualChecks,
  onNavigateDestination,
  onOpenCashflowImport,
  onLoadSamplePortfolio,
  onGoToProjection,
}: FireChecklistModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isPortfolioEmpty = fireDoc.portfolio.assets.length === 0;

  const renderChecklistRow = (item: FireChecklistItem) => {
    const isAutoAndChecked = item.isAutoCompleted && item.isChecked;

    return (
      <div
        key={item.id}
        className={`px-4 py-3.5 transition-colors ${
          item.isChecked
            ? 'bg-emerald-50/25 dark:bg-emerald-950/10'
            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start gap-3">
          {/* Interactive Checkbox + Content */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.isChecked}
              aria-label={`Mark "${item.title}" as ${item.isChecked ? 'incomplete' : 'complete'}`}
              onClick={() => onToggleItem(item)}
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                item.isChecked
                  ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                  : 'bg-white dark:bg-[#1B2329] border-slate-300 dark:border-slate-600 hover:border-blue-500 dark:hover:border-blue-400'
              }`}
            >
              {item.isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-400 dark:text-slate-500">
                  {item.stepNumber}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleItem(item)}
                  className={`text-left font-semibold text-sm transition-colors cursor-pointer ${
                    item.isChecked
                      ? 'text-slate-500 dark:text-slate-400 line-through decoration-slate-300 dark:decoration-slate-600'
                      : 'text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400'
                  }`}
                >
                  {item.title}
                </button>
                {item.optional && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                    · Optional
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                    item.isChecked
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.isChecked ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <Circle className="w-3 h-3 shrink-0 text-slate-300 dark:text-slate-600" />
                  )}
                  <span>{item.statusDetail}</span>
                  {isAutoAndChecked && (
                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                      · Auto-detected
                    </span>
                  )}
                </span>

                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>

                <span className="text-slate-500 dark:text-slate-400">
                  {item.tip}
                </span>
              </div>
            </div>
          </div>

          {/* Direct Entry Links (Stage 2) */}
          {item.destination && (
            <div className="pl-8 sm:pl-0 flex flex-wrap sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateDestination(item.destination!)}
                className={`min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  item.isChecked
                    ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                <span>{item.destination.label}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>

              {item.secondaryDestinations && item.secondaryDestinations.length > 0 && (
                <div className="flex flex-wrap items-center justify-end gap-2 text-[11px]">
                  {item.secondaryDestinations.map((sec, idx) => (
                    <span key={sec.label} className="inline-flex items-center gap-2">
                      {idx > 0 && (
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigateDestination(sec)}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>{sec.label}</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-checklist-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${MODAL_PANEL_BASE} max-w-4xl`}>
        {/* Modal Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={MODAL_ICON_AMBER}>
              <ClipboardCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="setup-checklist-modal-title" className={MODAL_TITLE}>
                Retirement Setup Checklist
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Setup Checklist"
            className={MODAL_CLOSE_BTN}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className={`${MODAL_BODY} space-y-4`}>
          {/* Use Case / Focus Selector */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Customize checklist based on your use case
            </p>

            <div
              role="group"
              aria-label="Checklist use case"
              className="grid grid-cols-1 sm:grid-cols-3 gap-1.5"
            >
              {CHECKLIST_USE_CASES.map((option) => {
                const active = summary.useCase === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onSelectUseCase(option.id)}
                    aria-pressed={active}
                    className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-amber-50 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700/80 text-slate-900 dark:text-slate-50 shadow-2xs'
                        : 'bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight truncate">
                      {option.label}
                    </span>
                    {active && (
                      <Check className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

      {/* Unified Progress Summary Strip */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="px-4 py-3 space-y-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Overall Readiness</p>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50">
                {summary.completedCount} / {summary.totalCount} steps
              </p>
              <span
                className={`font-mono tabular-nums text-xs font-semibold ${
                  summary.completionPct === 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {summary.completionPct}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  summary.completionPct === 100
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-blue-600 dark:bg-blue-500'
                }`}
                style={{ width: `${summary.completionPct}%` }}
              />
            </div>
          </div>

          <div className="px-4 py-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Stage 1 · Collect Data
            </p>
            <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50">
              {summary.collectCompletedCount} / {summary.collectTotalCount} gathered
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.useCaseMeta.planningDepth === 'quick'
                ? 'Quick ballpark numbers only'
                : summary.useCaseMeta.planningDepth === 'none'
                ? 'Current & optional past statements'
                : 'T4s, account balances & spending'}
            </p>
          </div>

          <div className="px-4 py-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Stage 2 · Enter Into ClearFIRE
            </p>
            <p className="font-mono tabular-nums font-bold text-lg text-slate-900 dark:text-slate-50">
              {summary.enterCompletedCount} / {summary.enterTotalCount} entered
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.isCoreComplete
                ? `Core steps complete for ${summary.useCaseMeta.shortLabel}`
                : 'Auto-updates as you add data in each section'}
            </p>
          </div>
        </div>
      </div>

      {/* Stage 1: Collect Required Data */}
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Stage 1 · Collect Your Documents &amp; Figures
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {summary.useCaseMeta.collectHint}
              </p>
            </div>
          </div>

          <span className="font-mono tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
            {summary.collectCompletedCount}/{summary.collectTotalCount}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {summary.collectItems.map(renderChecklistRow)}
        </div>

        {/* Optional Cashflow shortcut footer (relevant when planning) */}
        {summary.useCaseMeta.planningDepth !== 'none' && (
          <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              {hasCashflowTransactions
                ? 'ClearCashflow transactions are already loaded—you can populate your Expense Worksheet and import account names directly.'
                : 'Prefer full transaction tracking or already have a monthly budget spreadsheet?'}
            </p>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {hasCashflowTransactions && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateDestination({
                      label: 'Populate Expenses',
                      fireTab: 'expenses',
                      expenseSubTab: 'regular',
                    })
                  }
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Populate from ClearCashflow</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCashflowImport}
                className="text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Import Cashflow Sheet</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Stage 2: Enter Data Into ClearFIRE */}
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                Stage 2 · Enter Data Into ClearFIRE
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Follow each link to enter your data. Steps update automatically as you save records in each worksheet.
              </p>
            </div>
          </div>

          <span className="font-mono tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
            {summary.enterCompletedCount}/{summary.enterTotalCount}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {summary.enterItems.map(renderChecklistRow)}
        </div>
      </section>
        </div>

        {/* Modal Footer */}
        <div className={`${MODAL_FOOTER} px-3 py-2 sm:px-5 sm:py-3 gap-1.5 sm:gap-2`}>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onToggleButtonHidden(!isButtonHidden)}
              className={`${MODAL_SECONDARY_BTN} min-h-[30px] sm:min-h-[34px] px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs inline-flex items-center gap-1 sm:gap-1.5`}
            >
              {isButtonHidden ? (
                <>
                  <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">Show</span>
                  <span className="hidden sm:inline">Show Button</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">Hide</span>
                  <span className="hidden sm:inline">Hide Button</span>
                </>
              )}
            </button>
            {!isButtonHidden ? (
              <select
                aria-label="Floating button corner position"
                value={buttonPosition}
                onChange={(e) =>
                  onChangeButtonPosition(e.target.value as ChecklistButtonPosition)
                }
                title="Move floating checklist button"
                className="min-h-[30px] sm:min-h-[34px] px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
              </select>
            ) : (
              <span className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Restore in <span className="font-medium text-slate-700 dark:text-slate-200">Settings → Display</span>
              </span>
            )}

            {summary.hasAnyManualChecks && (
              <button
                type="button"
                onClick={onResetManualChecks}
                className={`${MODAL_SECONDARY_BTN} min-h-[30px] sm:min-h-[34px] px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs inline-flex items-center gap-1 sm:gap-1.5`}
              >
                <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="sm:hidden">Reset</span>
                <span className="hidden sm:inline">Reset Checks</span>
              </button>
            )}

            {isPortfolioEmpty && (
              <button
                type="button"
                onClick={onLoadSamplePortfolio}
                className="min-h-[30px] sm:min-h-[34px] px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="sm:hidden">Sample</span>
                <span className="hidden sm:inline">Load Sample Plan</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <button
              type="button"
              onClick={onGoToProjection}
              className={`${MODAL_SECONDARY_BTN} min-h-[30px] sm:min-h-[34px] px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs inline-flex items-center gap-1 sm:gap-1.5`}
            >
              <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="sm:hidden">Projection</span>
              <span className="hidden sm:inline">View Projection</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`${MODAL_PRIMARY_BTN} min-h-[30px] sm:min-h-[34px] px-3 py-1 sm:px-4 sm:py-1.5 text-[11px] sm:text-xs`}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
