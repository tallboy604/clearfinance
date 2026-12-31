export function getCurrencySymbol(currency: string): string {
  if (currency === "EUR") return "€";
  if (currency === "GBP") return "£";
  return "$";
}

export function formatCompactAxis(val: number, currency: string): string {
  const sym = getCurrencySymbol(currency);
  if (val === 0) return `${sym}0`;
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}${sym}${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${sym}${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${sign}${sym}${Math.round(abs)}`;
}

export function niceCeiling(rawMax: number): number {
  if (rawMax <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(rawMax));
  const fraction = rawMax / magnitude;
  let niceFraction: number;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 1.2) niceFraction = 1.2;
  else if (fraction <= 1.5) niceFraction = 1.5;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 3) niceFraction = 3;
  else if (fraction <= 4) niceFraction = 4;
  else if (fraction <= 5) niceFraction = 5;
  else if (fraction <= 6) niceFraction = 6;
  else if (fraction <= 8) niceFraction = 8;
  else niceFraction = 10;
  return niceFraction * magnitude;
}

export const PRESET_HORIZONS = [10, 15, 20, 30] as const;
export type HorizonChoice = "full" | (typeof PRESET_HORIZONS)[number];

export function resolveHorizonOptions(
  fullHorizonYears: number,
): HorizonChoice[] {
  const resolved = Math.max(1, Math.round(fullHorizonYears));
  return [...PRESET_HORIZONS.filter((yr) => yr < resolved), "full"];
}

export function getTimelineLabelStep(length: number): number {
  if (length > 45) return 5;
  if (length > 25) return 4;
  if (length > 16) return 3;
  if (length > 10) return 2;
  return 1;
}

export function describePieSlicePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const startRad = ((startAngleDeg - 90) * Math.PI) / 180;
  const endRad = ((endAngleDeg - 90) * Math.PI) / 180;

  const x1 = cx + outerR * Math.cos(startRad);
  const y1 = cy + outerR * Math.sin(startRad);
  const x2 = cx + outerR * Math.cos(endRad);
  const y2 = cy + outerR * Math.sin(endRad);

  const x3 = cx + innerR * Math.cos(endRad);
  const y3 = cy + innerR * Math.sin(endRad);
  const x4 = cx + innerR * Math.cos(startRad);
  const y4 = cy + innerR * Math.sin(startRad);

  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ");
}
