import { Check, ChevronDown, Home } from "lucide-react";
import { useRef, useState } from "react";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { getAssetUrl, type SuiteApp } from "../utils/urlRouting";

export type { SuiteApp };

export function ClearCashflowLogo({
  className = "w-8 h-8",
}: {
  className?: string;
}) {
  return (
    <img
      src={getAssetUrl("assets/clear-cashflow-logo.png")}
      alt="ClearCashflow logo"
      referrerPolicy="no-referrer"
      className={`${className} object-contain`}
    />
  );
}

export function ClearFireLogo({
  className = "w-8 h-8",
}: {
  className?: string;
}) {
  return (
    <img
      src={getAssetUrl("assets/clear-fire-logo.png")}
      alt="ClearFIRE logo"
      referrerPolicy="no-referrer"
      className={`${className} object-contain`}
    />
  );
}

export type SuiteAppSwitcherVariant =
  "sidebar" | "sidebar-collapsed" | "mobile" | "header";

interface SuiteAppSwitcherProps {
  activeApp: SuiteApp;
  onSwitchApp: (app: SuiteApp) => void;
  variant?: SuiteAppSwitcherVariant;
  align?: "left" | "right";
}

export const SUITE_APP_SUBTITLES: Record<Exclude<SuiteApp, "suite">, string> = {
  cashflow: "Inspect the past.",
  fire: "Plan the future. Retire early.",
};

const SUITE_APPS: Array<{
  id: Exclude<SuiteApp, "suite">;
  name: string;
  subtitle: string;
}> = [
  {
    id: "cashflow",
    name: "ClearCashflow",
    subtitle: SUITE_APP_SUBTITLES.cashflow,
  },
  {
    id: "fire",
    name: "ClearFIRE",
    subtitle: SUITE_APP_SUBTITLES.fire,
  },
];

export function SuiteAppSwitcher({
  activeApp,
  onSwitchApp,
  variant = "sidebar",
  align = "left",
}: SuiteAppSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useClickOutside(containerRef, open, () => setOpen(false));
  useEscapeKey(open, () => setOpen(false));

  const activeAppKey: Exclude<SuiteApp, "suite"> =
    activeApp === "fire" ? "fire" : "cashflow";
  const activeName = activeAppKey === "fire" ? "ClearFIRE" : "ClearCashflow";
  const activeSubtitle = SUITE_APP_SUBTITLES[activeAppKey];
  const isCollapsed = variant === "sidebar-collapsed";

  const renderLogo = (sizeClass: string) =>
    activeApp === "fire" ? (
      <ClearFireLogo className={`${sizeClass} shrink-0`} />
    ) : (
      <img
        src={getAssetUrl("assets/clear-cashflow-logo.png")}
        alt={`${activeName} logo`}
        referrerPolicy="no-referrer"
        className={`${sizeClass} object-contain shrink-0`}
      />
    );

  const triggerClass =
    variant === "sidebar-collapsed"
      ? "w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer relative"
      : variant === "header"
        ? "flex items-center gap-2 px-2 py-1 -ml-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors cursor-pointer min-w-0"
        : "flex items-center gap-1.5 px-1.5 py-1 -ml-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer min-w-0";

  const logoSizeClass =
    variant === "header"
      ? "w-8 h-8"
      : variant === "sidebar-collapsed"
        ? "w-8 h-8"
        : "w-7 h-7";

  const labelClass =
    variant === "header"
      ? "font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate"
      : variant === "mobile"
        ? "font-display font-semibold text-sm text-slate-900 dark:text-slate-100 whitespace-nowrap truncate"
        : "font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate";

  return (
    <div
      ref={containerRef}
      className={isCollapsed ? "relative" : "relative min-w-0"}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${activeName} — ${activeSubtitle} (switch app)`}
        title={`${activeName} — ${activeSubtitle}`}
        className={triggerClass}
      >
        {renderLogo(logoSizeClass)}
        {!isCollapsed && (
          <>
            <span className={labelClass}>{activeName}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-150 ${
                open ? "rotate-180" : ""
              }`}
            />
          </>
        )}
        {isCollapsed && (
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white dark:bg-[#13191D] border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-2xs"
          >
            <ChevronDown className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="ClearFinance Suite"
          className={`absolute top-full mt-2 w-72 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2 z-50 space-y-1 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            ClearFinance Suite
          </p>
          {SUITE_APPS.map((app) => {
            const isCurrent = app.id === activeApp;
            return (
              <button
                key={app.id}
                type="button"
                role="menuitemradio"
                aria-checked={isCurrent}
                onClick={() => {
                  onSwitchApp(app.id);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  isCurrent
                    ? "bg-blue-50/80 dark:bg-blue-950/50 text-slate-900 dark:text-slate-100"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200"
                }`}
              >
                {app.id === "cashflow" ? (
                  <img
                    src={getAssetUrl("assets/clear-cashflow-logo.png")}
                    alt="ClearCashflow"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 object-contain shrink-0"
                  />
                ) : (
                  <ClearFireLogo className="w-7 h-7 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{app.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug truncate">
                    {app.subtitle}
                  </p>
                </div>
                {isCurrent && (
                  <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
              </button>
            );
          })}
          <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSwitchApp("suite");
                setOpen(false);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl flex items-center gap-2 text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>ClearFinance Suite Home</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
