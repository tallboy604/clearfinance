export type NormalCurveKey =
  "mc-retirement" | "mc-horizon" | "hist-retirement" | "hist-horizon";

export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

export interface MilestoneCurveData {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  baseY: number;
  degenerate: boolean;
  v10: number;
  v25: number;
  v50: number;
  v75: number;
  v90: number;
  fullOutline: string;
  areaLeftTail: string;
  areaOuterBand: string;
  areaInnerBand: string;
  areaRightTail: string;
  xTicks: Array<{ val: number; x: number }>;
  markers: Array<{
    key: "p10" | "p25" | "p50" | "p75" | "p90";
    label: string;
    val: number;
    x: number;
    y: number;
  }>;
  fiTargetX: number | null;
  highlightX: number | null;
  highlightY: number | null;
  evalAtRatio: (ratio: number) => {
    val: number;
    x: number;
    y: number;
    approxPct: number;
  };
}

export function buildMilestoneCurveData(
  p10: number,
  p25: number,
  p50: number,
  p75: number,
  p90: number,
  fiTarget: number | null,
  highlightValue: number | null = null,
): MilestoneCurveData {
  const width = 460;
  const height = 168;
  const padL = 16;
  const padR = 16;
  const padT = 26;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = padT + plotH;

  const v10 = Math.max(0, p10);
  const v25 = Math.max(v10, p25);
  const v50 = Math.max(v25, p50);
  const v75 = Math.max(v50, p75);
  const v90 = Math.max(v75, p90);

  const spread = v90 - v10;
  if (spread <= 1) {
    const xPos = padL + plotW * 0.5;
    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      baseY,
      degenerate: true,
      v10,
      v25,
      v50,
      v75,
      v90,
      fullOutline: `M ${padL} ${baseY} L ${width - padR} ${baseY}`,
      areaLeftTail: "",
      areaOuterBand: "",
      areaInnerBand: "",
      areaRightTail: "",
      xTicks: [{ val: v50, x: xPos }],
      markers: [
        { key: "p10", label: "P10", val: v10, x: xPos, y: baseY },
        { key: "p25", label: "P25", val: v25, x: xPos, y: baseY },
        { key: "p50", label: "P50", val: v50, x: xPos, y: baseY - 24 },
        { key: "p75", label: "P75", val: v75, x: xPos, y: baseY },
        { key: "p90", label: "P90", val: v90, x: xPos, y: baseY },
      ],
      fiTargetX: null,
      highlightX: null,
      highlightY: null,
      evalAtRatio: () => ({
        val: v50,
        x: xPos,
        y: baseY - 24,
        approxPct: 50,
      }),
    };
  }

  // Asymmetric split-normal fit anchored directly to the simulated percentiles
  const fallbackSigma = spread / 2.5632;
  const rawSigmaL = (v50 - v10) / 1.2816;
  const rawSigmaR = (v90 - v50) / 1.2816;
  const sigmaL = rawSigmaL > 0 ? rawSigmaL : fallbackSigma * 0.25;
  const sigmaR = rawSigmaR > 0 ? rawSigmaR : fallbackSigma * 0.45;

  const xMin = Math.max(0, Math.min(v10 - sigmaL * 0.9, v50 - sigmaL * 2.2));
  const xMax = Math.max(v90 + sigmaR * 0.9, v50 + sigmaR * 2.2, xMin + 1);
  const domainSpan = Math.max(1, xMax - xMin);

  const toX = (val: number) => padL + ((val - xMin) / domainSpan) * plotW;
  const pdf = (val: number) => {
    const s = val <= v50 ? Math.max(sigmaL, 1e-6) : Math.max(sigmaR, 1e-6);
    const z = (val - v50) / s;
    return Math.exp(-0.5 * z * z);
  };
  const toY = (val: number) => baseY - pdf(val) * (plotH - 4);

  const buildArea = (a: number, b: number, steps = 28) => {
    const start = Math.max(xMin, Math.min(xMax, a));
    const end = Math.max(start, Math.min(xMax, b));
    if (end - start <= 1e-6) return "";
    let d = `M ${toX(start).toFixed(1)} ${baseY.toFixed(1)}`;
    for (let i = 0; i <= steps; i += 1) {
      const xVal = start + ((end - start) * i) / steps;
      d += ` L ${toX(xVal).toFixed(1)} ${toY(xVal).toFixed(1)}`;
    }
    d += ` L ${toX(end).toFixed(1)} ${baseY.toFixed(1)} Z`;
    return d;
  };

  const outlineSteps = 96;
  let fullOutline = "";
  for (let i = 0; i <= outlineSteps; i += 1) {
    const xVal = xMin + (domainSpan * i) / outlineSteps;
    fullOutline += `${i === 0 ? "M" : " L"} ${toX(xVal).toFixed(1)} ${toY(xVal).toFixed(1)}`;
  }

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = xMin + domainSpan * t;
    return { val, x: toX(val) };
  });

  const markers: MilestoneCurveData["markers"] = [
    { key: "p10", label: "P10", val: v10, x: toX(v10), y: toY(v10) },
    { key: "p25", label: "P25", val: v25, x: toX(v25), y: toY(v25) },
    { key: "p50", label: "P50", val: v50, x: toX(v50), y: toY(v50) },
    { key: "p75", label: "P75", val: v75, x: toX(v75), y: toY(v75) },
    { key: "p90", label: "P90", val: v90, x: toX(v90), y: toY(v90) },
  ];

  const fiTargetX =
    fiTarget !== null && fiTarget >= xMin && fiTarget <= xMax
      ? toX(fiTarget)
      : null;
  const clampedHighlight =
    highlightValue !== null && Number.isFinite(highlightValue)
      ? Math.max(xMin, Math.min(xMax, Math.max(0, highlightValue)))
      : null;
  const highlightX = clampedHighlight !== null ? toX(clampedHighlight) : null;
  const highlightY = clampedHighlight !== null ? toY(clampedHighlight) : null;

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    plotW,
    baseY,
    degenerate: false,
    v10,
    v25,
    v50,
    v75,
    v90,
    fullOutline,
    areaLeftTail: buildArea(xMin, v10, 18),
    areaOuterBand:
      `${buildArea(v10, v25, 16)} ${buildArea(v75, v90, 16)}`.trim(),
    areaInnerBand: buildArea(v25, v75, 36),
    areaRightTail: buildArea(v90, xMax, 18),
    xTicks,
    markers,
    fiTargetX,
    highlightX,
    highlightY,
    evalAtRatio: (ratio: number) => {
      const clampedRatio = Math.max(0, Math.min(1, ratio));
      const val = xMin + clampedRatio * domainSpan;
      const s = val <= v50 ? Math.max(sigmaL, 1e-6) : Math.max(sigmaR, 1e-6);
      const z = (val - v50) / s;
      const approxPct = Math.max(0.5, Math.min(99.5, normalCdf(z) * 100));
      return {
        val,
        x: toX(val),
        y: toY(val),
        approxPct,
      };
    },
  };
}
