import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface FiCelebrationProps {
  active: boolean;
  triggerKey?: number;
  onComplete?: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  vRot: number;
  wobble: number;
  wobbleSpeed: number;
  gravity: number;
  drag: number;
  shape: "rect" | "circle";
}

const COLORS = [
  "#059669", // emerald
  "#10b981", // bright emerald
  "#f59e0b", // gold/amber
  "#f97316", // flame orange
  "#2563eb", // blue
  "#0ea5e9", // sky
  "#e11d48", // rose
  "#8b5cf6", // violet
];

const DURATION_MS = 3200;

export function FiCelebration({
  active,
  triggerKey = 0,
  onComplete,
}: FiCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    void triggerKey;
    if (!active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onCompleteRef.current?.();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const particles: ConfettiParticle[] = [];

    const spawnBurst = (
      originX: number,
      originY: number,
      baseAngle: number,
      count: number,
    ) => {
      for (let i = 0; i < count; i += 1) {
        const spread = (Math.random() - 0.5) * 0.9;
        const angle = baseAngle + spread;
        const speed = 7 + Math.random() * 10;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 5 + Math.random() * 5,
          aspect: 0.45 + Math.random() * 0.4,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.24,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.08 + Math.random() * 0.1,
          gravity: 0.22 + Math.random() * 0.08,
          drag: 0.985,
          shape: Math.random() > 0.2 ? "rect" : "circle",
        });
      }
    };

    // Dual celebratory bursts framing the top KPI card
    spawnBurst(w * 0.18, h * 0.22, -Math.PI * 0.34, 48);
    spawnBurst(w * 0.82, h * 0.22, -Math.PI * 0.66, 48);
    spawnBurst(w * 0.5, h * 0.14, -Math.PI * 0.5, 28);

    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / DURATION_MS);
      const fadeAlpha =
        progress < 0.72 ? 1 : Math.max(0, 1 - (progress - 0.72) / 0.28);

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.globalAlpha = fadeAlpha;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx + Math.sin(p.wobble) * 0.65;
        p.y += p.vy;
        p.wobble += p.wobbleSpeed;
        p.rotation += p.vRot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flutter = 0.35 + 0.65 * Math.abs(Math.cos(p.wobble));
          ctx.fillRect(
            -p.size * 0.5,
            -p.size * p.aspect * 0.5 * flutter,
            p.size,
            p.size * p.aspect * flutter,
          );
        }
        ctx.restore();
      }

      if (elapsed < DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        onCompleteRef.current?.();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, triggerKey]);

  if (!active) return null;

  const canvasNode = (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-50 w-full h-full"
    />
  );

  return typeof document !== "undefined"
    ? createPortal(canvasNode, document.body)
    : canvasNode;
}
