import { FileUp, PenLine } from "lucide-react";
import { useMemo } from "react";
import type { CashflowChecklistUseCase } from "../types/finance";
import { CHECKLIST_USE_CASES } from "../utils/cashflowChecklist";
import { ClearCashflowLogo } from "./SuiteAppSwitcher";
import { UseCaseWelcomeModal } from "./UseCaseWelcomeModal";

interface CashflowUseCaseWelcomeModalProps {
  open: boolean;
  isLoadingFile?: boolean;
  onSelectUseCase: (useCase: CashflowChecklistUseCase) => void;
  onLoadFromFile?: () => void;
}

function getUseCaseIcon(id: CashflowChecklistUseCase) {
  if (id === "manual_tracking") return PenLine;
  return FileUp;
}

export function CashflowUseCaseWelcomeModal({
  open,
  isLoadingFile = false,
  onSelectUseCase,
  onLoadFromFile,
}: CashflowUseCaseWelcomeModalProps) {
  const options = useMemo(
    () =>
      CHECKLIST_USE_CASES.map((option) => ({
        ...option,
        icon: getUseCaseIcon(option.id),
      })),
    [],
  );

  return (
    <UseCaseWelcomeModal
      open={open}
      titleId="cashflow-welcome-usecase-modal-title"
      radioGroupName="cashflow-usecase"
      logo={<ClearCashflowLogo className="w-9 h-9 shrink-0" />}
      title="Welcome to ClearCashflow"
      subtitle="Select how you plan to track your finances to tailor your setup checklist."
      options={options}
      loadFileLabel="Load .ccf.json file"
      isLoadingFile={isLoadingFile}
      onSelectUseCase={onSelectUseCase}
      onLoadFromFile={onLoadFromFile}
    />
  );
}
