import { ArrowRight, Check, FileUp, FolderOpen, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import type { CashflowChecklistUseCase } from "../types/finance";
import { CHECKLIST_USE_CASES } from "../utils/cashflowChecklist";
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from "./modalStyles";
import { ClearCashflowLogo } from "./SuiteAppSwitcher";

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
  const [selectedUseCase, setSelectedUseCase] =
    useState<CashflowChecklistUseCase | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedUseCase(null);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={MODAL_BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cashflow-welcome-usecase-modal-title"
    >
      <div className={`${MODAL_PANEL_BASE} max-w-2xl`}>
        {/* Header */}
        <div className={MODAL_HEADER}>
          <div className="flex items-center gap-3 min-w-0">
            <ClearCashflowLogo className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <h2
                id="cashflow-welcome-usecase-modal-title"
                className={MODAL_TITLE}
              >
                Welcome to ClearCashflow
              </h2>
              <p className={MODAL_SUBTITLE}>
                Select how you plan to track your finances to tailor your setup
                checklist.
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className={`${MODAL_BODY} space-y-3`}>
          <fieldset
            aria-labelledby="cashflow-welcome-usecase-modal-title"
            className="space-y-2.5 border-0 p-0 m-0"
          >
            {CHECKLIST_USE_CASES.map((option) => {
              const Icon = getUseCaseIcon(option.id);
              const isSelected = selectedUseCase === option.id;
              return (
                <label
                  key={option.id}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 focus-within:ring-2 focus-within:ring-blue-500 ${
                    isSelected
                      ? "bg-blue-50/75 dark:bg-blue-950/35 border-blue-500 dark:border-blue-500 ring-1 ring-blue-500/20"
                      : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="cashflow-usecase"
                    value={option.id}
                    checked={isSelected}
                    onChange={() => setSelectedUseCase(option.id)}
                    className="sr-only"
                  />
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display font-semibold text-sm text-slate-900 dark:text-slate-50 leading-snug">
                      {option.label}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {option.welcomeDescription}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "bg-white dark:bg-[#1B2329] border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[2.75]" />}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
            You can switch your focus anytime from the Setup Checklist.
          </p>
        </div>

        {/* Footer */}
        <div className={MODAL_FOOTER}>
          <div>
            {onLoadFromFile && (
              <button
                type="button"
                disabled={isLoadingFile}
                onClick={onLoadFromFile}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>
                  {isLoadingFile ? "Loading file…" : "Load .ccf.json file"}
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedUseCase}
            onClick={() => {
              if (selectedUseCase) {
                onSelectUseCase(selectedUseCase);
              }
            }}
            className={`${MODAL_PRIMARY_BTN} min-h-[40px] px-5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
