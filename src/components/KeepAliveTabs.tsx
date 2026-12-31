import type React from "react";
import { memo, useEffect, useRef, useState } from "react";

const FrozenPane = memo(
  ({
    isActive: _isActive,
    render,
  }: {
    isActive: boolean;
    render: () => React.ReactNode;
  }) => <>{render()}</>,
  (_prev, next) => !next.isActive,
);

export function KeepAliveTabs<T extends string>({
  active,
  renderers,
  className = "",
}: {
  active: T;
  renderers: Record<T, () => React.ReactNode>;
  className?: string;
}) {
  const [visitedTabs, setVisitedTabs] = useState<T[]>(() => [active]);
  const prevActiveRef = useRef<T>(active);
  const directionRef = useRef<"none" | "left" | "right">("none");

  const tabKeys = Object.keys(renderers) as T[];

  if (prevActiveRef.current !== active) {
    const prevIdx = tabKeys.indexOf(prevActiveRef.current);
    const nextIdx = tabKeys.indexOf(active);
    directionRef.current =
      prevIdx !== -1 && nextIdx !== -1 && nextIdx < prevIdx ? "left" : "right";
    prevActiveRef.current = active;
  }

  useEffect(() => {
    setVisitedTabs((prev) =>
      prev.includes(active) ? prev : [...prev, active],
    );
  }, [active]);

  const activeSlideClass =
    directionRef.current === "left"
      ? "animate-tab-slide-left"
      : directionRef.current === "right"
        ? "animate-tab-slide-right"
        : "";

  return (
    <div className={`overflow-x-clip ${className}`.trim()}>
      {tabKeys.map((tab) => {
        const isActive = tab === active;
        if (!isActive && !visitedTabs.includes(tab)) {
          return null;
        }
        return (
          <div
            key={tab}
            hidden={!isActive}
            aria-hidden={!isActive}
            className={isActive ? activeSlideClass : undefined}
          >
            <FrozenPane isActive={isActive} render={renderers[tab]} />
          </div>
        );
      })}
    </div>
  );
}
