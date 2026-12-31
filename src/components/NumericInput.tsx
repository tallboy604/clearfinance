import type React from "react";
import { useEffect, useState } from "react";
import { evaluateBasicArithmetic } from "../utils/mathEval";

export interface NumericInputProps {
  value: number | null | undefined;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number | string;
  unit?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  fallbackValue?: number;
  /** When true, clearing the field commits empty via onEmpty instead of reverting to fallbackValue */
  allowEmpty?: boolean;
  onEmpty?: () => void;
  required?: boolean;
  autoFocus?: boolean;
  /** Disable privacy blur mask (e.g. ages, birth years, percentages) */
  noPrivacy?: boolean;
  onBlurCallback?: () => void;
}

function clampAndRound(
  raw: number,
  min?: number,
  max?: number,
  step?: number | string,
): number {
  let next = raw;
  if (min !== undefined && next < min) next = min;
  if (max !== undefined && next > max) next = max;

  if (step !== undefined && step !== "any") {
    const stepNum = typeof step === "number" ? step : Number(step);
    if (Number.isFinite(stepNum) && stepNum > 0 && stepNum < 1) {
      const decimals = (String(stepNum).split(".")[1] || "").length;
      const factor = 10 ** Math.min(6, decimals);
      next = Math.round(next * factor) / factor;
    } else if (stepNum === 1 || step === 1) {
      // Preserve clean arithmetic precision without introducing 0.00000001 artifacts
      next = Math.round(next * 1e6) / 1e6;
    }
  } else {
    next = Math.round(next * 1e6) / 1e6;
  }
  return Object.is(next, -0) ? 0 : next;
}

type CommitResolution =
  | { kind: "empty" }
  | { kind: "fallback"; fallback: number }
  | { kind: "value"; parsed: number };

function resolveFallbackValue(
  value: number | null | undefined,
  fallbackValue: number,
): number {
  return value !== null && value !== undefined && Number.isFinite(value)
    ? value
    : fallbackValue;
}

function resolveNumericCommit(
  textToCommit: string,
  opts: {
    value: number | null | undefined;
    fallbackValue: number;
    allowEmpty: boolean;
    min?: number;
    max?: number;
    step: number | string;
  },
): CommitResolution {
  const trimmed = textToCommit.trim();
  if (trimmed === "") {
    if (opts.allowEmpty) return { kind: "empty" };
    return {
      kind: "fallback",
      fallback: resolveFallbackValue(opts.value, opts.fallbackValue),
    };
  }

  const res = evaluateBasicArithmetic(trimmed);
  if (
    res.hasUnsupportedSyntax ||
    res.value === null ||
    !Number.isFinite(res.value)
  ) {
    if (opts.allowEmpty && (opts.value === null || opts.value === undefined)) {
      return { kind: "empty" };
    }
    return {
      kind: "fallback",
      fallback: resolveFallbackValue(opts.value, opts.fallbackValue),
    };
  }

  return {
    kind: "value",
    parsed: clampAndRound(res.value, opts.min, opts.max, opts.step),
  };
}

/**
 * Keyboard-friendly numeric input with built-in basic calculator support (+, -, *, /; no parentheses).
 * Live-evaluates arithmetic expressions into a floating preview and commits only the evaluated number on blur.
 */
export function NumericInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  disabled = false,
  className = "",
  inputClassName = "",
  placeholder,
  id,
  ariaLabel,
  fallbackValue = 0,
  allowEmpty = false,
  onEmpty,
  required = false,
  autoFocus = false,
  noPrivacy = false,
  onBlurCallback,
}: NumericInputProps) {
  const [localText, setLocalText] = useState<string>(() => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return "";
    }
    return String(value);
  });
  const [isFocused, setIsFocused] = useState(false);

  // Sync from props only when not actively typing/focused
  useEffect(() => {
    if (!isFocused) {
      if (value === null || value === undefined || !Number.isFinite(value)) {
        setLocalText("");
      } else {
        setLocalText(String(value));
      }
    }
  }, [value, isFocused]);

  const evalResult = isFocused ? evaluateBasicArithmetic(localText) : null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalText(raw);

    const trimmed = raw.trim();
    if (trimmed === "") {
      if (allowEmpty) onEmpty?.();
      return;
    }
    if (
      trimmed === "-" ||
      trimmed === "+" ||
      trimmed.endsWith(".") ||
      trimmed === "-."
    ) {
      return;
    }

    const res = evaluateBasicArithmetic(trimmed);
    // For plain numbers (not arithmetic expressions), propagate immediately so reactive modals stay crisp.
    // For arithmetic expressions, hold off committing until blur (or Enter) so only the final evaluated value is saved.
    if (!res.isExpression && res.value !== null && Number.isFinite(res.value)) {
      onChange(res.value);
    }
  };

  const commitValue = (textToCommit: string) => {
    const resolution = resolveNumericCommit(textToCommit, {
      value,
      fallbackValue,
      allowEmpty,
      min,
      max,
      step,
    });
    if (resolution.kind === "empty") {
      setLocalText("");
      onEmpty?.();
      return;
    }
    if (resolution.kind === "fallback") {
      setLocalText(String(resolution.fallback));
      onChange(resolution.fallback);
      return;
    }
    onChange(resolution.parsed);
    setLocalText(String(resolution.parsed));
  };

  const handleBlur = () => {
    setIsFocused(false);
    commitValue(localText);
    onBlurCallback?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const currentEval = evaluateBasicArithmetic(localText);
      if (currentEval.isExpression) {
        e.preventDefault();
        commitValue(localText);
        return;
      }
      e.currentTarget.blur();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const evalCurrent = evaluateBasicArithmetic(localText);
      const baseNum =
        evalCurrent.value !== null && Number.isFinite(evalCurrent.value)
          ? evalCurrent.value
          : (value ?? fallbackValue);
      const stepNum = typeof step === "number" ? step : Number(step) || 1;
      const delta = e.key === "ArrowUp" ? stepNum : -stepNum;
      const next = clampAndRound(baseNum + delta, min, max, step);
      onChange(next);
      setLocalText(String(next));
    }
  };

  const showExpressionPreview = Boolean(isFocused && evalResult?.isExpression);
  const previewValue =
    evalResult && evalResult.value !== null && Number.isFinite(evalResult.value)
      ? clampAndRound(evalResult.value, min, max, step)
      : null;

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        required={required}
        autoFocus={autoFocus}
        data-no-privacy={noPrivacy ? "1" : undefined}
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={localText}
        onFocus={() => setIsFocused(true)}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`w-full min-h-[30px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
          disabled
            ? "opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800"
            : ""
        } ${inputClassName}`}
      />
      {unit && (
        <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono shrink-0 select-none">
          {unit}
        </span>
      )}

      {showExpressionPreview && (
        <div
          aria-live="polite"
          className={`absolute right-0 top-full mt-1 z-30 pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums shadow-md border ${
            evalResult?.hasUnsupportedSyntax
              ? "bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
              : previewValue !== null
                ? `bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900 ${
                    noPrivacy ? "" : "privacy-blur"
                  }`
                : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          }`}
        >
          {evalResult?.hasUnsupportedSyntax
            ? "Use + - * / only"
            : previewValue !== null
              ? `= ${previewValue.toLocaleString(undefined, { maximumFractionDigits: 4 })}`
              : "…"}
        </div>
      )}
    </div>
  );
}
