import { BarChart3, ClipboardList, FolderTree } from "lucide-react";
import type {
  CashflowChecklistUseCase,
  ChecklistButtonPosition,
} from "../types/finance";
import {
  type CashflowChecklistDestination,
  type CashflowChecklistItem,
  type CashflowChecklistSummary,
  CHECKLIST_USE_CASES,
} from "../utils/cashflowChecklist";
import { SetupChecklistModal } from "./SetupChecklistModal";

interface CashflowChecklistModalProps {
  open: boolean;
  summary: CashflowChecklistSummary;
  isButtonHidden: boolean;
  buttonPosition: ChecklistButtonPosition;
  onClose: () => void;
  onToggleButtonHidden: (hidden: boolean) => void;
  onChangeButtonPosition: (position: ChecklistButtonPosition) => void;
  onSelectUseCase: (useCase: CashflowChecklistUseCase) => void;
  onToggleItem: (item: CashflowChecklistItem) => void;
  onResetManualChecks: () => void;
  onNavigateDestination: (dest: CashflowChecklistDestination) => void;
  onGoToReports: () => void;
}

export function CashflowChecklistModal({
  open,
  summary,
  isButtonHidden,
  buttonPosition,
  onClose,
  onToggleButtonHidden,
  onChangeButtonPosition,
  onSelectUseCase,
  onToggleItem,
  onResetManualChecks,
  onNavigateDestination,
  onGoToReports,
}: CashflowChecklistModalProps) {
  let stage2SummaryHint = "Auto-updates as you progress";
  if (summary.optionalTotalCount > 0) {
    stage2SummaryHint =
      summary.optionalCompletedCount > 0
        ? `${summary.optionalCompletedCount}/${summary.optionalTotalCount} optional tag step done`
        : "Optional tags excluded from core steps";
  } else if (summary.isCoreComplete) {
    stage2SummaryHint = `Core steps complete for ${summary.useCaseMeta.shortLabel}`;
  }

  return (
    <SetupChecklistModal
      open={open}
      titleId="cashflow-setup-checklist-modal-title"
      title="Cashflow Setup Checklist"
      onClose={onClose}
      useCasePrompt="Customize checklist based on your workflow"
      useCaseAriaLabel="Checklist workflow"
      useCaseColsClass="sm:grid-cols-2"
      useCaseOptions={CHECKLIST_USE_CASES}
      selectedUseCase={summary.useCase}
      onSelectUseCase={onSelectUseCase}
      completedCount={summary.completedCount}
      totalCount={summary.totalCount}
      stepsCountUnit="core steps"
      completionPct={summary.completionPct}
      stage1={{
        summaryLabel: "Stage 1 · Categories & Accounts",
        summaryCountText: `${summary.prepareCompletedCount} / ${summary.prepareTotalCount} ready`,
        summaryHint: "Review categories & add accounts",
        sectionIcon: (
          <FolderTree className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        ),
        sectionTitle: "Stage 1 · Prepare Categories & Accounts",
        sectionHint: summary.useCaseMeta.prepareHint,
        completedCount: summary.prepareCompletedCount,
        totalCount: summary.prepareTotalCount,
        items: summary.prepareItems,
      }}
      stage2={{
        summaryLabel: "Stage 2 · Transactions & Reports",
        summaryCountText: `${summary.trackCompletedCount} / ${summary.trackTotalCount} complete`,
        summaryHint: stage2SummaryHint,
        sectionIcon: (
          <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ),
        sectionTitle:
          summary.useCase === "import_history"
            ? "Stage 2 · Import, Categorize & Review Reports"
            : "Stage 2 · Track Activity & Review Reports",
        sectionHint: summary.useCaseMeta.trackHint,
        completedCount: summary.trackCompletedCount,
        totalCount: summary.trackTotalCount,
        items: summary.trackItems,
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
        icon: <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />,
        mobileLabel: "Reports",
        desktopLabel: "View Reports",
        onClick: onGoToReports,
      }}
    />
  );
}
