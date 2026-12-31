import { ArrowRight, ClipboardList, FileText, TrendingUp } from "lucide-react";
import type {
  ChecklistButtonPosition,
  ChecklistUseCase,
  FireDocument,
} from "../types/fire";
import {
  CHECKLIST_USE_CASES,
  type ChecklistDestination,
  type FireChecklistItem,
  type FireChecklistSummary,
} from "../utils/fireChecklist";
import { SetupChecklistModal } from "./SetupChecklistModal";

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
  onGoToProjection: () => void;
}

export function FireChecklistModal({
  open,
  fireDoc: _fireDoc,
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
  onGoToProjection,
}: FireChecklistModalProps) {
  let stage1SummaryHint = "T4s, account balances & spending";
  if (summary.useCaseMeta.planningDepth === "quick") {
    stage1SummaryHint = "Quick ballpark numbers only";
  } else if (summary.useCaseMeta.planningDepth === "none") {
    stage1SummaryHint = "Current & optional past statements";
  }

  const stage1FooterSlot =
    summary.useCaseMeta.planningDepth !== "none" && hasCashflowTransactions ? (
      <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-slate-600 dark:text-slate-300">
          ClearCashflow transactions are already loaded—you can populate your
          Expense Worksheet directly.
        </p>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() =>
              onNavigateDestination({
                label: "Populate Expenses",
                fireTab: "expenses",
                expenseSubTab: "regular",
              })
            }
            className="text-blue-600 dark:text-blue-400 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Populate from ClearCashflow</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    ) : undefined;

  return (
    <SetupChecklistModal
      open={open}
      titleId="setup-checklist-modal-title"
      title="Retirement Setup Checklist"
      onClose={onClose}
      useCasePrompt="Customize checklist based on your use case"
      useCaseAriaLabel="Checklist use case"
      useCaseColsClass="sm:grid-cols-3"
      useCaseOptions={CHECKLIST_USE_CASES}
      selectedUseCase={summary.useCase}
      onSelectUseCase={onSelectUseCase}
      completedCount={summary.completedCount}
      totalCount={summary.totalCount}
      stepsCountUnit="steps"
      completionPct={summary.completionPct}
      stage1={{
        summaryLabel: "Stage 1 · Collect Data",
        summaryCountText: `${summary.collectCompletedCount} / ${summary.collectTotalCount} gathered`,
        summaryHint: stage1SummaryHint,
        sectionIcon: (
          <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        ),
        sectionTitle: "Stage 1 · Collect Your Documents & Figures",
        sectionHint: summary.useCaseMeta.collectHint,
        completedCount: summary.collectCompletedCount,
        totalCount: summary.collectTotalCount,
        items: summary.collectItems,
        footerSlot: stage1FooterSlot,
      }}
      stage2={{
        summaryLabel: "Stage 2 · Enter Into ClearFIRE",
        summaryCountText: `${summary.enterCompletedCount} / ${summary.enterTotalCount} entered`,
        summaryHint: summary.isCoreComplete
          ? `Core steps complete for ${summary.useCaseMeta.shortLabel}`
          : "Auto-updates as you add data in each section",
        sectionIcon: (
          <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ),
        sectionTitle: "Stage 2 · Enter Data Into ClearFIRE",
        sectionHint:
          "Follow each link to enter your data. Steps update automatically as you save records in each worksheet.",
        completedCount: summary.enterCompletedCount,
        totalCount: summary.enterTotalCount,
        items: summary.enterItems,
      }}
      isButtonHidden={isButtonHidden}
      buttonPosition={buttonPosition}
      hasAnyManualChecks={summary.hasAnyManualChecks}
      onToggleButtonHidden={onToggleButtonHidden}
      onChangeButtonPosition={onChangeButtonPosition}
      onResetManualChecks={onResetManualChecks}
      onToggleItem={onToggleItem}
      onNavigateDestination={onNavigateDestination}
      footerAction={{
        icon: <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />,
        mobileLabel: "Projection",
        desktopLabel: "View Projection",
        onClick: onGoToProjection,
      }}
    />
  );
}
