interface CoinSpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CoinSpinnerProps["size"]>, string> = {
  sm: "w-4 h-4",
  md: "w-6 h-6",
  lg: "w-12 h-12",
};

const PIXEL_PALETTE: Record<string, string> = {
  O: "#78350F",
  D: "#B45309",
  M: "#F59E0B",
  G: "#FBBF24",
  H: "#FEF08A",
  W: "#FEFCE8",
  S: "#92400E",
};

const PIXEL_COIN_ROWS = [
  ".....OOOOO.....",
  "...OOHHHHHOO...",
  "..OHHGGGGGMMO..",
  ".OHGWGGSGGGMDO.",
  ".OHGGSSSSSGMDO.",
  "OHGGGSGSGGGGMDO",
  "OHGGGSGSGGGGMDO",
  "OHGGGGSSSGGGMDO",
  "OHGGGGGSGSGGMDO",
  "OHGGGGGSGSGGMDO",
  ".OMGGSSSSSGMDO.",
  ".OMGGGGSGGGMDO.",
  "..OMMGGGGGMMO..",
  "...OODDDDDOO...",
  ".....OOOOO.....",
] as const;

interface PixelRun {
  x: number;
  y: number;
  width: number;
  fill: string;
}

// Precompute contiguous horizontal runs once so the SVG stays tiny and seam-free.
const PIXEL_COIN_RUNS: PixelRun[] = PIXEL_COIN_ROWS.flatMap((row, y) => {
  const runs: PixelRun[] = [];
  let x = 0;
  while (x < row.length) {
    const ch = row[x];
    const fill = PIXEL_PALETTE[ch];
    if (!fill) {
      x += 1;
      continue;
    }
    let end = x + 1;
    while (end < row.length && row[end] === ch) {
      end += 1;
    }
    runs.push({ x, y, width: end - x, fill });
    x = end;
  }
  return runs;
});

export function CoinSpinner({ size = "md", className = "" }: CoinSpinnerProps) {
  return (
    <span
      aria-hidden="true"
      className={`animate-coin-spin shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 15 15"
        aria-hidden="true"
        shapeRendering="crispEdges"
        className="w-full h-full [image-rendering:pixelated]"
        fill="none"
      >
        {PIXEL_COIN_RUNS.map((run) => (
          <rect
            key={`${run.x}-${run.y}`}
            x={run.x}
            y={run.y}
            width={run.width}
            height={1}
            fill={run.fill}
          />
        ))}
      </svg>
    </span>
  );
}
