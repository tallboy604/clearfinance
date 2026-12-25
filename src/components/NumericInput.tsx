import React, { useEffect, useState } from 'react';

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
}

/**
 * A keyboard-friendly numerical input that avoids the cursor-jumping,
 * decimal-erasing, and premature zero-resetting bugs of uncontrolled/controlled <input type="number">.
 * Supports smooth keyboard entry on desktop and mobile, backspace to empty, decimal point in-progress,
 * and up/down arrow steppers.
 */
export function NumericInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  disabled = false,
  className = '',
  inputClassName = '',
  placeholder,
  id,
  ariaLabel,
  fallbackValue = 0,
}: NumericInputProps) {
  const [localText, setLocalText] = useState<string>(() => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '';
    }
    return String(value);
  });
  const [isFocused, setIsFocused] = useState(false);

  // Sync from props only when not actively typing/focused
  useEffect(() => {
    if (!isFocused) {
      if (value === null || value === undefined || !Number.isFinite(value)) {
        setLocalText('');
      } else {
        setLocalText(String(value));
      }
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalText(raw);

    const trimmed = raw.trim();
    // Allow user to keep typing during in-progress states: empty, solo minus, or trailing decimal
    if (trimmed === '' || trimmed === '-' || trimmed.endsWith('.') || trimmed === '-.') {
      return;
    }

    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
  };

  const commitValue = (textToCommit: string) => {
    const trimmed = textToCommit.trim();
    if (trimmed === '' || !Number.isFinite(Number(trimmed))) {
      const fallback = value !== null && value !== undefined && Number.isFinite(value) ? value : fallbackValue;
      setLocalText(fallback !== null && fallback !== undefined ? String(fallback) : '');
      if (fallback !== null && fallback !== undefined) {
        onChange(fallback);
      }
      return;
    }

    let parsed = Number(trimmed);
    if (min !== undefined && parsed < min) parsed = min;
    if (max !== undefined && parsed > max) parsed = max;

    // Round according to step precision if practical
    const stepNum = typeof step === 'number' ? step : Number(step);
    if (Number.isFinite(stepNum) && stepNum < 1) {
      const decimals = (String(stepNum).split('.')[1] || '').length;
      const factor = Math.pow(10, Math.min(6, decimals));
      parsed = Math.round(parsed * factor) / factor;
    }

    onChange(parsed);
    setLocalText(String(parsed));
  };

  const handleBlur = () => {
    setIsFocused(false);
    commitValue(localText);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const current = Number.isFinite(Number(localText))
        ? Number(localText)
        : (value ?? fallbackValue);
      const stepNum = typeof step === 'number' ? step : (Number(step) || 1);
      const delta = e.key === 'ArrowUp' ? stepNum : -stepNum;
      let next = Math.round((current + delta) * 1000) / 1000;
      if (min !== undefined && next < min) next = min;
      if (max !== undefined && next > max) next = max;
      onChange(next);
      setLocalText(String(next));
    }
  };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={localText}
        onFocus={() => setIsFocused(true)}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`w-full min-h-[30px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${
          disabled ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800' : ''
        } ${inputClassName}`}
      />
      {unit && (
        <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono shrink-0 select-none">
          {unit}
        </span>
      )}
    </div>
  );
}
