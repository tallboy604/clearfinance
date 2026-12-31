import { useEffect, useState } from "react";

export interface YearInputProps {
  id?: string;
  ariaLabel?: string;
  value: number | null;
  min: number;
  max: number;
  allowEmpty?: boolean;
  defaultStepYear?: number;
  placeholder?: string;
  className?: string;
  onChange: (next: number | null) => void;
}

export function YearInput({
  id,
  ariaLabel,
  value,
  min,
  max,
  allowEmpty = false,
  defaultStepYear,
  placeholder,
  className,
  onChange,
}: YearInputProps) {
  const [draft, setDraft] = useState<string>(
    value !== null ? String(value) : "",
  );
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value !== null ? String(value) : "");
    }
  }, [isFocused, value]);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      if (allowEmpty) {
        onChange(null);
        setDraft("");
      } else {
        setDraft(value !== null ? String(value) : "");
      }
      return;
    }

    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
      onChange(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(value !== null ? String(value) : "");
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      maxLength={4}
      data-no-privacy="true"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => {
        const nextRaw = e.target.value;
        if (!/^\d{0,4}$/.test(nextRaw)) return;
        setDraft(nextRaw);

        if (nextRaw === "") {
          if (allowEmpty) onChange(null);
          return;
        }

        if (nextRaw.length === 4) {
          const parsed = Number(nextRaw);
          if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onChange(parsed);
          }
        }
      }}
      onBlur={(e) => {
        setIsFocused(false);
        commitDraft(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
          return;
        }
        if (e.key === "Escape") {
          setDraft(value !== null ? String(value) : "");
          setIsFocused(false);
          e.currentTarget.blur();
          return;
        }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const delta = e.key === "ArrowUp" ? 1 : -1;
          const base =
            /^\d{1,4}$/.test(draft) && Number(draft) > 0
              ? Number(draft)
              : (value ?? defaultStepYear ?? new Date().getFullYear());
          const next = Math.min(max, Math.max(min, Math.round(base + delta)));
          setDraft(String(next));
          onChange(next);
        }
      }}
      className={className}
    />
  );
}
