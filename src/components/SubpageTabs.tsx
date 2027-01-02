import type { LucideIcon } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { type MarkerTone, TodoBadge, TodoDot } from "./TodoMarker";

export interface SubpageTabAlert {
  tone: MarkerTone;
  label: string;
}

export interface SubpageTabItem<T extends string> {
  id: T;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  todo?: boolean;
  todoLabel?: string;
  alert?: SubpageTabAlert;
}

interface SubpageTabsProps<T extends string> {
  ariaLabel: string;
  tabs: ReadonlyArray<SubpageTabItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
}

interface IndicatorState {
  left: number;
  width: number;
  ready: boolean;
}

export function SubpageTabs<T extends string>({
  ariaLabel,
  tabs,
  activeId,
  onSelect,
}: SubpageTabsProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<IndicatorState>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureActiveTab = useCallback(() => {
    const activeEl = tabRefs.current[activeId];
    if (!activeEl || activeEl.offsetWidth === 0) return;
    setIndicator({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    measureActiveTab();
  }, [measureActiveTab]);

  useLayoutEffect(() => {
    const listEl = listRef.current;
    if (!listEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureActiveTab);
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [measureActiveTab]);

  return (
    <div className="relative border-b border-slate-200 dark:border-slate-800 -mx-3 px-3 sm:mx-0 sm:px-0">
      <div
        ref={listRef}
        aria-label={ariaLabel}
        role="tablist"
        className="relative flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar pr-6 sm:pr-0"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeId === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onSelect(tab.id)}
              className={`min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-2 border-b-2 text-xs sm:text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? indicator.ready
                    ? "border-transparent text-blue-600 dark:text-blue-400 font-semibold"
                    : "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-semibold"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline-block" />
              {tab.shortLabel ? (
                <>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </>
              ) : (
                <span>{tab.label}</span>
              )}
              {tab.todo && (
                <TodoBadge title={tab.todoLabel ?? "Needs data input"} />
              )}
              {!tab.todo && tab.alert && (
                <TodoDot
                  tone={tab.alert.tone}
                  ring={false}
                  title={tab.alert.label}
                />
              )}
            </button>
          );
        })}
        {indicator.ready && (
          <span
            aria-hidden="true"
            className="tab-indicator-slide pointer-events-none absolute bottom-0 left-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`,
            }}
          />
        )}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none sm:hidden absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#F6F8F9] dark:from-[#0D1114] to-transparent"
      />
    </div>
  );
}
