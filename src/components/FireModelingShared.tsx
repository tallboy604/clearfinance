import { ChevronDown, ChevronUp, Info, Pencil } from "lucide-react";
import { formatCompactAxis } from "../utils/chartHelpers";
import {
  buildMilestoneCurveData,
  type MilestoneCurveData,
  type NormalCurveKey,
} from "../utils/fireMilestoneCurve";
import type {
  DerivedPortfolioMix,
  HistoricalBacktestSummary,
  HistoricalCohortResult,
  MonteCarloSummary,
} from "../utils/fireModeling";
import {
  getHoveredPercentileZone,
  resolveFiTargetForMilestone,
  successToneClass,
} from "../utils/fireModelingCharts";
import type { ModelingInfoTopic } from "./FireModelingInfoModals";

export interface PercentileRowBase {
  age: number;
  year: number;
  yearIndex: number;
  p10Real: number;
  p10Nominal: number;
  p25Real: number;
  p25Nominal: number;
  p50Real: number;
  p50Nominal: number;
  p75Real: number;
  p75Nominal: number;
  p90Real: number;
  p90Nominal: number;
  survivalPct: number;
}

export function ParamChip({
  value,
  title,
  onClick,
}: {
  value: string;
  title: string;
  onClick?: () => void;
}) {
  if (!onClick) {
    return (
      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
        {value}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="inline-flex items-center gap-1 px-1.5 py-0 mx-0.5 rounded-md bg-blue-50/90 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 font-mono tabular-nums font-medium text-[11px] leading-snug align-baseline transition-colors cursor-pointer"
    >
      <span>{value}</span>
      <Pencil className="w-2.5 h-2.5 opacity-75 shrink-0" />
    </button>
  );
}

function resolveMarkerVisuals(
  key: string,
  accent: "indigo" | "teal",
): { color: string; isMedian: boolean; showLabel: boolean; textClass: string } {
  const isMedian = key === "p50";
  const isDownside = key === "p10";
  const isUpside = key === "p90";
  if (isMedian) {
    return {
      color: accent === "indigo" ? "#4f46e5" : "#0f766e",
      isMedian: true,
      showLabel: true,
      textClass:
        accent === "indigo"
          ? "fill-indigo-600 dark:fill-indigo-400"
          : "fill-teal-700 dark:fill-teal-400",
    };
  }
  if (isDownside) {
    return {
      color: "#e11d48",
      isMedian: false,
      showLabel: true,
      textClass: "fill-rose-600 dark:fill-rose-400",
    };
  }
  if (isUpside) {
    return {
      color: "#059669",
      isMedian: false,
      showLabel: true,
      textClass: "fill-emerald-600 dark:fill-emerald-400",
    };
  }
  return {
    color: accent === "indigo" ? "#6366f1" : "#14b8a6",
    isMedian: false,
    showLabel: false,
    textClass: "",
  };
}

function PercentileCurveMarkers({
  curve,
  accent,
}: {
  curve: MilestoneCurveData;
  accent: "indigo" | "teal";
}) {
  return (
    <>
      {curve.markers.map((m) => {
        const v = resolveMarkerVisuals(m.key, accent);
        const anchor =
          m.x < curve.padL + 22
            ? "start"
            : m.x > curve.width - curve.padR - 22
              ? "end"
              : "middle";
        return (
          <g key={m.key}>
            <line
              x1={m.x}
              x2={m.x}
              y1={m.y}
              y2={curve.baseY}
              stroke={v.color}
              strokeWidth={v.isMedian ? 1.5 : 1}
              strokeDasharray={v.isMedian ? undefined : "2.5 2.5"}
              strokeOpacity={v.isMedian ? 0.95 : 0.7}
            />
            <circle
              cx={m.x}
              cy={m.y}
              r={v.isMedian ? 3 : 2.25}
              fill={v.color}
              stroke="white"
              strokeWidth="1.1"
            />
            {v.showLabel && (
              <text
                x={m.x}
                y={Math.max(15, m.y - 6)}
                textAnchor={anchor}
                className={`text-[9.5px] font-mono font-semibold ${v.textClass}`}
              >
                {m.label}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

function CurveHoverOverlay({
  curve,
  hoveredPoint,
  accentHex,
  fmt,
}: {
  curve: MilestoneCurveData;
  hoveredPoint: ReturnType<MilestoneCurveData["evalAtRatio"]>;
  accentHex: string;
  fmt: (val: number) => string;
}) {
  const approxLabel = `~P${Math.max(
    1,
    Math.min(99, Math.round(hoveredPoint.approxPct)),
  )}`;
  const pillText = `${fmt(hoveredPoint.val)} · ${approxLabel}`;
  const pillW = Math.max(82, pillText.length * 5.6 + 14);
  const pillX = Math.max(
    curve.padL,
    Math.min(curve.width - curve.padR - pillW, hoveredPoint.x - pillW / 2),
  );
  return (
    <g className="pointer-events-none">
      <line
        x1={hoveredPoint.x}
        x2={hoveredPoint.x}
        y1={20}
        y2={curve.baseY}
        stroke={accentHex}
        strokeWidth="1.2"
        strokeOpacity="0.8"
      />
      <circle
        cx={hoveredPoint.x}
        cy={hoveredPoint.y}
        r="3.75"
        fill={accentHex}
        stroke="white"
        strokeWidth="1.35"
      />
      <rect
        x={pillX}
        y={2}
        width={pillW}
        height={17}
        rx={4}
        className="fill-slate-900 dark:fill-slate-100"
      />
      <text
        x={pillX + pillW / 2}
        y={13.5}
        textAnchor="middle"
        className="fill-white dark:fill-slate-900 text-[9.5px] font-mono font-semibold tabular-nums privacy-blur"
      >
        {pillText}
      </text>
    </g>
  );
}

export function MilestoneCurveCard({
  curveKey,
  title,
  subtitle,
  row,
  infoTopic,
  selectedVal,
  activeSelectedCohort,
  accent,
  isReal,
  isEmptyPlan,
  currency,
  fiTargetToday,
  inflationRatePct,
  curveHover,
  fmt,
  onSelectInfoTopic,
  onCurvePointer,
  onSetCurveHover,
}: {
  curveKey: NormalCurveKey;
  title: string;
  subtitle: string;
  row: PercentileRowBase;
  infoTopic?: ModelingInfoTopic;
  selectedVal?: number | null;
  activeSelectedCohort?: HistoricalCohortResult | null;
  accent: "indigo" | "teal";
  isReal: boolean;
  isEmptyPlan: boolean;
  currency: string;
  fiTargetToday: number;
  inflationRatePct: number;
  curveHover: { key: NormalCurveKey; ratio: number } | null;
  fmt: (val: number) => string;
  onSelectInfoTopic?: (topic: ModelingInfoTopic) => void;
  onCurvePointer: (
    key: NormalCurveKey,
    clientX: number,
    el: HTMLElement | SVGSVGElement,
    curve: MilestoneCurveData,
  ) => void;
  onSetCurveHover: React.Dispatch<
    React.SetStateAction<{ key: NormalCurveKey; ratio: number } | null>
  >;
}) {
  const accentHex = accent === "indigo" ? "#4f46e5" : "#0f766e";
  const p10 = isReal ? row.p10Real : row.p10Nominal;
  const p25 = isReal ? row.p25Real : row.p25Nominal;
  const p50 = isReal ? row.p50Real : row.p50Nominal;
  const p75 = isReal ? row.p75Real : row.p75Nominal;
  const p90 = isReal ? row.p90Real : row.p90Nominal;
  const fiTarget = resolveFiTargetForMilestone(
    fiTargetToday,
    isReal,
    inflationRatePct,
    row.yearIndex,
  );
  const curve = buildMilestoneCurveData(
    p10,
    p25,
    p50,
    p75,
    p90,
    fiTarget,
    selectedVal,
  );
  const hoveredPoint =
    curveHover?.key === curveKey ? curve.evalAtRatio(curveHover.ratio) : null;
  const hoveredZone = hoveredPoint
    ? getHoveredPercentileZone(curve, hoveredPoint.val)
    : null;
  const ariaLabel =
    accent === "indigo"
      ? `${title} portfolio outcome distribution curve showing 10th to 90th percentile balances`
      : `${title} historical backtest distribution curve showing 10th to 90th percentile balances`;

  const medianTone =
    accent === "indigo"
      ? "text-indigo-600 dark:text-indigo-400 font-bold"
      : "text-teal-700 dark:text-teal-400 font-bold";
  const medianBoxClass =
    accent === "indigo"
      ? "col-span-2 sm:col-span-1 bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-900/70"
      : "col-span-2 sm:col-span-1 bg-teal-50/70 dark:bg-teal-950/35 border-teal-200 dark:border-teal-900/70";
  const hoverTextTone =
    accent === "indigo"
      ? "text-indigo-700 dark:text-indigo-300"
      : "text-teal-700 dark:text-teal-300";

  const percentileCells = [
    { label: "10th Pct", val: p10, tone: "text-rose-700 dark:text-rose-400" },
    { label: "25th Pct", val: p25, tone: "text-slate-700 dark:text-slate-300" },
    { label: "Median (50th)", val: p50, tone: medianTone, highlight: true },
    { label: "75th Pct", val: p75, tone: "text-slate-700 dark:text-slate-300" },
    {
      label: "90th Pct",
      val: p90,
      tone: "text-emerald-700 dark:text-emerald-400",
    },
  ];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "Enter" ||
      e.key === " "
    ) {
      e.preventDefault();
      const step =
        e.key === "ArrowLeft" ? -0.05 : e.key === "ArrowRight" ? 0.05 : 0;
      onSetCurveHover((prev) => {
        const current = prev?.key === curveKey ? prev.ratio : 0.5;
        return {
          key: curveKey,
          ratio: Math.max(0, Math.min(1, current + step)),
        };
      });
    } else if (e.key === "Escape") {
      onSetCurveHover((prev) => (prev?.key === curveKey ? null : prev));
    }
  };

  return (
    <div className="p-4 space-y-3 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h4>
            {infoTopic && onSelectInfoTopic && (
              <button
                type="button"
                onClick={() => onSelectInfoTopic(infoTopic)}
                aria-label={`Explain the ${title} milestone`}
                title={`Explain ${title}`}
                className="p-0.5 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {subtitle}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Funded Odds
          </p>
          <p
            className={`text-sm font-mono font-semibold tabular-nums ${
              isEmptyPlan
                ? "text-slate-400 dark:text-slate-500"
                : successToneClass(row.survivalPct)
            }`}
          >
            {isEmptyPlan ? "-" : `${row.survivalPct.toFixed(1)}%`}
          </p>
        </div>
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(
          (curveHover?.key === curveKey ? curveHover.ratio : 0.5) * 100,
        )}
        className="bg-slate-50/70 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 space-y-1.5 select-none cursor-crosshair focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        onMouseMove={(e) =>
          onCurvePointer(curveKey, e.clientX, e.currentTarget, curve)
        }
        onMouseLeave={() =>
          onSetCurveHover((prev) => (prev?.key === curveKey ? null : prev))
        }
        onClick={(e) =>
          onCurvePointer(curveKey, e.clientX, e.currentTarget, curve)
        }
        onKeyDown={handleKeyDown}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (touch) {
            onCurvePointer(curveKey, touch.clientX, e.currentTarget, curve);
          }
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (touch) {
            onCurvePointer(curveKey, touch.clientX, e.currentTarget, curve);
          }
        }}
      >
        <MilestoneCurveSvg
          curve={curve}
          ariaLabel={ariaLabel}
          accent={accent}
          accentHex={accentHex}
          activeSelectedCohort={activeSelectedCohort}
          currency={currency}
          hoveredPoint={hoveredPoint}
          fmt={fmt}
        />

        <div className="flex items-center justify-between gap-2 px-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/80 text-[10.5px] font-mono tabular-nums min-h-[20px]">
          {hoveredPoint ? (
            <>
              <span
                className={`${hoverTextTone} font-semibold truncate privacy-blur`}
              >
                {fmt(hoveredPoint.val)}
              </span>
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                ~{Math.round(hoveredPoint.approxPct)}th pct · {hoveredZone}
              </span>
            </>
          ) : (
            <span className="text-slate-400 dark:text-slate-500 font-sans">
              Hover or tap along the curve to inspect balance
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {percentileCells.map((cell) => (
          <div
            key={cell.label}
            className={`px-2 py-1.5 rounded-lg border text-center min-w-0 ${
              cell.highlight
                ? medianBoxClass
                : "bg-slate-50/60 dark:bg-[#13191D]/60 border-slate-100 dark:border-slate-800/80"
            }`}
          >
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {cell.label}
            </p>
            <p
              className={`text-[11px] font-mono tabular-nums font-semibold truncate privacy-blur mt-0.5 ${cell.tone}`}
            >
              {fmt(cell.val)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function MilestoneCurveSvg({
  curve,
  ariaLabel,
  accent,
  accentHex,
  activeSelectedCohort,
  currency,
  hoveredPoint,
  fmt,
}: {
  curve: MilestoneCurveData;
  ariaLabel: string;
  accent: "indigo" | "teal";
  accentHex: string;
  activeSelectedCohort?: HistoricalCohortResult | null;
  currency: string;
  hoveredPoint: ReturnType<MilestoneCurveData["evalAtRatio"]> | null;
  fmt: (val: number) => string;
}) {
  return (
    <svg
      viewBox={`0 0 ${curve.width} ${curve.height}`}
      className="w-full h-auto block pointer-events-none"
      role="img"
      aria-label={ariaLabel}
    >
      {!curve.degenerate && (
        <>
          {curve.areaLeftTail && (
            <path d={curve.areaLeftTail} fill="#f43f5e" fillOpacity="0.14" />
          )}
          {curve.areaOuterBand && (
            <path d={curve.areaOuterBand} fill={accentHex} fillOpacity="0.14" />
          )}
          {curve.areaInnerBand && (
            <path d={curve.areaInnerBand} fill={accentHex} fillOpacity="0.28" />
          )}
          {curve.areaRightTail && (
            <path d={curve.areaRightTail} fill="#10b981" fillOpacity="0.16" />
          )}
        </>
      )}

      {curve.fiTargetX !== null && (
        <g>
          <line
            x1={curve.fiTargetX}
            x2={curve.fiTargetX}
            y1={curve.padT - 6}
            y2={curve.baseY}
            stroke="#10b981"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <text
            x={curve.fiTargetX}
            y={curve.padT - 10}
            textAnchor={
              curve.fiTargetX < curve.padL + 42
                ? "start"
                : curve.fiTargetX > curve.width - curve.padR - 42
                  ? "end"
                  : "middle"
            }
            className="fill-emerald-600 dark:fill-emerald-400 text-[9.5px] font-semibold"
          >
            FI Target
          </text>
        </g>
      )}

      <line
        x1={curve.padL}
        x2={curve.width - curve.padR}
        y1={curve.baseY}
        y2={curve.baseY}
        stroke="currentColor"
        className="text-slate-300 dark:text-slate-700"
        strokeWidth="1"
      />

      <path
        d={curve.fullOutline}
        fill="none"
        stroke={accentHex}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      <PercentileCurveMarkers curve={curve} accent={accent} />

      {activeSelectedCohort &&
        curve.highlightX !== null &&
        curve.highlightY !== null && (
          <g>
            <line
              x1={curve.highlightX}
              x2={curve.highlightX}
              y1={curve.padT - 2}
              y2={curve.baseY}
              stroke={activeSelectedCohort.survived ? "#d97706" : "#e11d48"}
              strokeWidth="1.25"
            />
            <circle
              cx={curve.highlightX}
              cy={curve.highlightY}
              r="3.5"
              fill={activeSelectedCohort.survived ? "#d97706" : "#e11d48"}
              stroke="white"
              strokeWidth="1.25"
            />
          </g>
        )}

      {curve.xTicks.map((tick, idx) => (
        <text
          key={`${tick.val}-${tick.x}`}
          x={tick.x}
          y={curve.height - 8}
          textAnchor={
            idx === 0
              ? "start"
              : idx === curve.xTicks.length - 1
                ? "end"
                : "middle"
          }
          className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums privacy-blur"
        >
          {formatCompactAxis(tick.val, currency)}
        </text>
      ))}

      {hoveredPoint && (
        <CurveHoverOverlay
          curve={curve}
          hoveredPoint={hoveredPoint}
          accentHex={accentHex}
          fmt={fmt}
        />
      )}
    </svg>
  );
}

export function ModelingIntroCard({
  mode,
  monteCarlo,
  historical,
  effectiveWeights,
  inflationStdDevPct,
  wrapHistoricalPeriods,
  isExpanded,
  onToggleExpanded,
  onScrollToControls,
  onScrollToWrapToggle,
  onOpenProjectionParameters,
}: {
  mode: "montecarlo" | "backtesting";
  monteCarlo: MonteCarloSummary;
  historical: HistoricalBacktestSummary;
  effectiveWeights: Pick<
    DerivedPortfolioMix,
    "equityPct" | "bondPct" | "cashPct"
  >;
  inflationStdDevPct: number;
  wrapHistoricalPeriods: boolean;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onScrollToControls: () => void;
  onScrollToWrapToggle: () => void;
  onOpenProjectionParameters?: () => void;
}) {
  const mixLabel = `${effectiveWeights.equityPct.toFixed(0)}% / ${effectiveWeights.bondPct.toFixed(0)}% / ${effectiveWeights.cashPct.toFixed(0)}%`;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 space-y-3">
      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        {mode === "montecarlo" ? (
          <>
            Monte Carlo runs
            <ParamChip
              value={monteCarlo.trialCount.toLocaleString()}
              title="Edit number of trials in Market Conditions & Trials"
              onClick={onScrollToControls}
            />
            randomized market &amp; inflation sequences around your asset mix (
            <ParamChip
              value={mixLabel}
              title="Edit Asset Mix in Projection Parameters"
              onClick={onOpenProjectionParameters}
            />
            ) to capture sequence-of-returns risk rather than assuming a flat
            return every year. Use the percentile cone to judge both your
            likelihood of staying funded through age
            <ParamChip
              value={`${monteCarlo.horizonAge}`}
              title="Edit Horizon Age in Projection Parameters"
              onClick={onOpenProjectionParameters}
            />
            and the likely range of outcomes in tough vs. favorable markets.{" "}
          </>
        ) : (
          <>
            Back Test replays your exact income, spending, and tax schedule
            sequentially through every rolling historical market era since 1928
            ({historical.totalCohorts} cohorts over
            <ParamChip
              value={`${historical.horizonYears} yrs`}
              title="Edit Horizon Age in Projection Parameters"
              onClick={onOpenProjectionParameters}
            />
            , cycle wrap
            <ParamChip
              value={wrapHistoricalPeriods ? "On" : "Off"}
              title="Toggle rolling wrap mode (2024 → 1928)"
              onClick={onScrollToWrapToggle}
            />
            ). Unlike synthetic simulations, it stress-tests your plan against
            real-world crashes, stagflation, and multi-decade recoveries using
            your asset weights (
            <ParamChip
              value={mixLabel}
              title="Edit Asset Mix in Projection Parameters"
              onClick={onOpenProjectionParameters}
            />
            ).{" "}
          </>
        )}
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-0.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer align-baseline whitespace-nowrap"
        >
          <span>{isExpanded ? "Hide methodology" : "Methodology"}</span>
          {isExpanded ? (
            <ChevronUp className="w-3 h-3" />
          ) : (
            <ChevronDown className="w-3 h-3" />
          )}
        </button>
      </p>

      {isExpanded && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {mode === "montecarlo" ? (
            <MonteCarloMethodologyGrid
              monteCarlo={monteCarlo}
              mixLabel={mixLabel}
              inflationStdDevPct={inflationStdDevPct}
              onScrollToControls={onScrollToControls}
              onOpenProjectionParameters={onOpenProjectionParameters}
            />
          ) : (
            <HistoricalMethodologyGrid
              historical={historical}
              mixLabel={mixLabel}
              wrapHistoricalPeriods={wrapHistoricalPeriods}
              onScrollToWrapToggle={onScrollToWrapToggle}
              onOpenProjectionParameters={onOpenProjectionParameters}
            />
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Horizon Age{" "}
            {mode === "montecarlo"
              ? monteCarlo.horizonAge
              : historical.horizonAge}{" "}
            · Today&apos;s Dollars basis controls inflation display
          </p>
        </div>
      )}
    </div>
  );
}

function MonteCarloMethodologyGrid({
  monteCarlo,
  mixLabel,
  inflationStdDevPct,
  onScrollToControls,
  onOpenProjectionParameters,
}: {
  monteCarlo: MonteCarloSummary;
  mixLabel: string;
  inflationStdDevPct: number;
  onScrollToControls: () => void;
  onOpenProjectionParameters?: () => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          1. Randomized Annual Return &amp; Inflation Trials
        </h4>
        <p>
          Instead of applying a single smooth return every year, the simulator
          runs
          <ParamChip
            value={monteCarlo.trialCount.toLocaleString()}
            title="Edit number of trials"
            onClick={onScrollToControls}
          />
          independent lifetimes through Horizon Age
          <ParamChip
            value={`${monteCarlo.horizonAge}`}
            title="Edit Horizon Age in Projection Parameters"
            onClick={onOpenProjectionParameters}
          />
          . Each year draws correlated log-normal returns for Equities, Bonds,
          and Cash plus stochastic CPI inflation (σ
          <ParamChip
            value={`${inflationStdDevPct.toFixed(1)}%`}
            title="Edit inflation volatility"
            onClick={onScrollToControls}
          />
          ) around your configured regime.
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          2. Portfolio Asset Mix &amp; Correlations
        </h4>
        <p>
          Your Equities, Bonds, and Cash weights (
          <ParamChip
            value={mixLabel}
            title="Edit Asset Mix in Projection Parameters"
            onClick={onOpenProjectionParameters}
          />
          ) set the blended expected return (
          <ParamChip
            value={`${monteCarlo.expectedNominalReturnPct.toFixed(1)}% nom`}
            title="Edit return assumptions in Market Conditions & Trials"
            onClick={onScrollToControls}
          />
          ) and volatility (σ
          <ParamChip
            value={`${monteCarlo.estimatedPortfolioVolPct.toFixed(1)}%`}
            title="Edit volatility assumptions in Market Conditions & Trials"
            onClick={onScrollToControls}
          />
          ). Equities carry the largest swings, bonds cushion downturns with
          partial correlation, and inflation shocks pressure real bond yields.
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          3. Year-by-Year Cashflow &amp; Sequence Risk
        </h4>
        <p>
          Every trial applies your actual employment streams, CPP/OAS or
          pensions, life events, expenses, retirement tax assumptions, and
          custom year overrides. When negative returns strike just before or
          right after retirement, withdrawals lock in losses — creating
          sequence-of-returns risk even if long-term average returns look
          healthy.
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          4. Reading Percentiles &amp; Success Rate
        </h4>
        <p>
          Success Rate is the share of simulated lifetimes that stay above zero
          all the way to Age
          <ParamChip
            value={`${monteCarlo.horizonAge}`}
            title="Edit Horizon Age in Projection Parameters"
            onClick={onOpenProjectionParameters}
          />
          . P10 represents the 10th percentile (90% of scenarios finished
          higher), P50 is the median path, and P90 represents strong favorable
          markets. Fixed-nominal pensions are discounted by each trial&apos;s
          cumulative CPI inflation.
        </p>
      </div>
    </div>
  );
}

function HistoricalMethodologyGrid({
  historical,
  mixLabel,
  wrapHistoricalPeriods,
  onScrollToWrapToggle,
  onOpenProjectionParameters,
}: {
  historical: HistoricalBacktestSummary;
  mixLabel: string;
  wrapHistoricalPeriods: boolean;
  onScrollToWrapToggle: () => void;
  onOpenProjectionParameters?: () => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          1. Rolling Historical Market Cohorts (1928–2024)
        </h4>
        <p>
          Every starting year in our 97-year historical dataset launches a
          complete
          <ParamChip
            value={`${historical.horizonYears}-year`}
            title="Edit Horizon Age in Projection Parameters"
            onClick={onOpenProjectionParameters}
          />
          cohort ({historical.totalCohorts} cohorts total). Each cohort applies
          actual year-by-year S&amp;P 500 equity total returns, US Treasury bond
          returns, 3-month T-bill cash yields, and CPI-U inflation in exact
          chronological order weighted by your Equities / Bonds / Cash split (
          <ParamChip
            value={mixLabel}
            title="Edit Asset Mix in Projection Parameters"
            onClick={onOpenProjectionParameters}
          />
          ).
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          2. Inflation-Aware Cashflow Replay
        </h4>
        <p>
          Living expenses and inflation-indexed pensions adjust alongside each
          historical year&apos;s CPI-U inflation, while fixed-nominal pensions
          lose purchasing power during high-inflation decades such as the 1970s.
          Because real market cycles show autocorrelation and fat tails,
          historical backtesting captures multi-year recessions and inflation
          spikes more realistically than independent coin flips.
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          3. Historical Stress Scenarios
        </h4>
        <p>
          Click any cohort row in the table (such as 1929 Great Depression, 1966
          Stagflation, 1973 Oil Shock, 2000 Dot-Com Bust, or 2008 Global
          Financial Crisis) to trace its exact trajectory against the P10–P90
          envelope.
        </p>
      </div>
      <div className="bg-slate-50/70 dark:bg-[#11161A]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1">
        <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
          4. Rolling Wrap Mode (2024 → 1928)
        </h4>
        <p>
          For horizons longer than the remaining years after a recent start year
          (for example starting in 2000 with a 50-year horizon), enabling
          wrapping (currently
          <ParamChip
            value={wrapHistoricalPeriods ? "On" : "Off"}
            title="Toggle rolling wrap mode"
            onClick={onScrollToWrapToggle}
          />
          ) seamlessly continues from 2024 into 1928 so recent start dates still
          receive full-length tests. Turn wrapping off to inspect only
          uninterrupted historical periods.
        </p>
      </div>
    </div>
  );
}

export function EmptyPlanBanner({
  onGoToPortfolio,
  onGoToIncome,
  onGoToExpenses,
}: {
  onGoToPortfolio: () => void;
  onGoToIncome?: () => void;
  onGoToExpenses?: () => void;
}) {
  return (
    <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
      <div className="flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          Add portfolio balances, income, and annual expenses to generate
          meaningful sequence-of-returns probabilities.
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onGoToPortfolio}
          className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
        >
          Manage Portfolio
        </button>
        {onGoToIncome && (
          <button
            type="button"
            onClick={onGoToIncome}
            className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage Income
          </button>
        )}
        {onGoToExpenses && (
          <button
            type="button"
            onClick={onGoToExpenses}
            className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage Expenses
          </button>
        )}
      </div>
    </div>
  );
}
