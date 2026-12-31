import { Calculator, PieChart, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import type { ChecklistUseCase } from "../types/fire";
import { CHECKLIST_USE_CASES } from "../utils/fireChecklist";
import { ClearFireLogo } from "./SuiteAppSwitcher";
import { UseCaseWelcomeModal } from "./UseCaseWelcomeModal";

interface FireUseCaseWelcomeModalProps {
  open: boolean;
  isLoadingFile?: boolean;
  onSelectUseCase: (useCase: ChecklistUseCase) => void;
  onLoadFromFile?: () => void;
}

function getUseCaseIcon(id: ChecklistUseCase) {
  if (id === "portfolio") return PieChart;
  if (id === "quick_planning") return Calculator;
  return TrendingUp;
}

export function FireUseCaseWelcomeModal({
  open,
  isLoadingFile = false,
  onSelectUseCase,
  onLoadFromFile,
}: FireUseCaseWelcomeModalProps) {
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
      titleId="welcome-usecase-modal-title"
      radioGroupName="fire-usecase"
      logo={<ClearFireLogo className="w-9 h-9 shrink-0" />}
      title="Welcome to ClearFIRE"
      subtitle="Select how you plan to use ClearFIRE to tailor your workspace and setup checklist."
      options={options}
      loadFileLabel="Load .cfire.json file"
      isLoadingFile={isLoadingFile}
      onSelectUseCase={onSelectUseCase}
      onLoadFromFile={onLoadFromFile}
    />
  );
}
