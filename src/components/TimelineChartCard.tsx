import type React from "react";
import {
  formatCompactAxis,
  type HorizonChoice,
  resolveHorizonOptions,
} from "../utils/chartHelpers";
import { SURFACE_CARD } from "./modalStyles";

export const TIMELINE_CHART_GEOMETRY = {
  width: 920,
  height: 276,
  pad: { top: 20, right: 16, bottom: 38, left: 60 },
  plotW: 920 - 60 - 16,
  plotH: 276 - 20 - 38,
  baseY: 20 + (276 - 20 - 38),
  yTicks: [0, 0.25, 0.5, 0.75, 1] as const,
};

export function useHorizonOptions(fullHorizonYears: number) {
  const resolvedFullHorizon = Math.max(1, Math.round(fullHorizonYears));
  const horizonOptions = resolveHorizonOptions(resolvedFullHorizon);
  return { resolvedFullHorizon, horizonOptions };
}

export function TimelineChartSection({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <section className={`${SURFACE_CARD} overflow-hidden shadow-xs`}>
      {children}
    </section>
  );
}

export function TimelineChartHeader({
  icon,
  title,
  subtitle,
  horizonAriaLabel,
  horizonOptions,
  horizonChoice,
  resolvedFullHorizon,
  onSelectHorizon,
  rightControls,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  horizonAriaLabel: string;
  horizonOptions: HorizonChoice[];
  horizonChoice: HorizonChoice;
  resolvedFullHorizon: number;
  onSelectHorizon: (choice: HorizonChoice) => void;
  rightControls?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon}
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {rightControls}

        <fieldset
          aria-label={horizonAriaLabel}
          className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 m-0"
        >
          {horizonOptions.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={horizonChoice === opt}
              onClick={() => onSelectHorizon(opt)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                horizonChoice === opt
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {opt === "full"
                ? `Full (${resolvedFullHorizon} yr)`
                : `${opt} yr`}
            </button>
          ))}
        </fieldset>
      </div>
    </div>
  );
}

export function TimelineChartSvgFrame({
  pointsCount,
  maxVal,
  currency,
  ariaLabel,
  onMouseLeave,
  children,
}: {
  pointsCount: number;
  maxVal: number;
  currency: string;
  ariaLabel: string;
  onMouseLeave: () => void;
  children: React.ReactNode;
}) {
  const { width, height, pad, plotH, yTicks } = TIMELINE_CHART_GEOMETRY;
  const yOf = (val: number) =>
    pad.top + plotH - (maxVal > 0 ? (val / maxVal) * plotH : 0);

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full h-auto select-none ${
          pointsCount > 30 ? "min-w-[600px]" : "min-w-[540px]"
        }`}
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={onMouseLeave}
      >
        {yTicks.map((t) => {
          const val = maxVal * t;
          const y = yOf(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeWidth={t === 0 ? 0.75 : 0.6}
                strokeDasharray={t === 0 ? undefined : "3 3"}
                className={
                  t === 0
                    ? "text-slate-300 dark:text-slate-700"
                    : "text-slate-200 dark:text-slate-800"
                }
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
              >
                {formatCompactAxis(val, currency)}
              </text>
            </g>
          );
        })}

        {children}
      </svg>
    </div>
  );
}

export function TimelineBarSlot({
  year,
  idx,
  totalCount,
  slotW,
  labelStep,
  isActive,
  isDimmed,
  ariaLabel,
  onHover,
  onActivate,
  children,
}: {
  year: number;
  idx: number;
  totalCount: number;
  slotW: number;
  labelStep: number;
  isActive: boolean;
  isDimmed: boolean;
  ariaLabel: string;
  onHover: (year: number) => void;
  onActivate: (year: number) => void;
  children: React.ReactNode;
}) {
  const { pad, plotH, baseY } = TIMELINE_CHART_GEOMETRY;
  const cx = pad.left + slotW * idx + slotW / 2;
  const isLast = idx === totalCount - 1;
  const distFromLastTick = idx % labelStep;
  const showLabel =
    distFromLastTick === 0 ||
    (isLast && distFromLastTick >= Math.ceil(labelStep / 2));

  return (
    <g
      role="menuitem"
      tabIndex={0}
      aria-label={ariaLabel}
      className="cursor-pointer focus:outline-none"
      onMouseEnter={() => onHover(year)}
      onClick={() => onActivate(year)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onActivate(year);
        }
      }}
      style={{
        opacity: isDimmed ? 0.55 : 1,
        transition: "opacity 120ms ease",
      }}
    >
      {isActive && (
        <rect
          x={pad.left + slotW * idx + 1}
          y={pad.top}
          width={Math.max(0, slotW - 2)}
          height={plotH}
          rx={4}
          className="fill-slate-100/80 dark:fill-slate-800/45"
        />
      )}

      <rect
        x={pad.left + slotW * idx}
        y={pad.top}
        width={slotW}
        height={plotH + pad.bottom}
        fill="transparent"
      />

      {children}

      {showLabel && (
        <text
          x={cx}
          y={baseY + 15}
          textAnchor="middle"
          className={`text-[9px] font-mono ${
            isActive
              ? "fill-slate-900 dark:fill-slate-50 font-bold"
              : "fill-slate-500 dark:fill-slate-400"
          }`}
        >
          {year}
        </text>
      )}
    </g>
  );
}

export function TimelineLegendFooter({
  items,
  extraLegend,
  rightText,
}: {
  items: Array<{ color: string; label: string }>;
  extraLegend?: React.ReactNode;
  rightText?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {items.map((entry) => (
          <span key={entry.label} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: entry.color }}
            />
            {entry.label}
          </span>
        ))}
        {extraLegend}
      </div>

      {rightText && (
        <span className="font-mono tabular-nums text-[10px]">{rightText}</span>
      )}
    </div>
  );
}
