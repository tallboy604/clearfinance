import { Briefcase, Gem, Landmark, Pencil, ShieldCheck } from "lucide-react";
import type {
  FireCustomPensionItem,
  FireEmploymentIncomeItem,
  FireIncomeWorksheet,
  FirePensionPlan,
  FirePerson,
  FireWindfallIncomeItem,
} from "../types/fire";
import {
  type buildAnnualIncomeTimeline,
  ensureAdultPensions,
} from "../utils/fireIncomeWorksheet";
import type { FireIncomeSubTab } from "../utils/urlRouting";
import { FireSidePanel } from "./FireSidePanel";

export type IncomeDrilldownCategory =
  | "total"
  | "employment"
  | "pensions"
  | "cpp"
  | "oas"
  | "otherPension"
  | "windfall";

type IncomeTimelinePoint = ReturnType<typeof buildAnnualIncomeTimeline>[number];
type IncomeTimelineItem = IncomeTimelinePoint["items"][number];
type DrilldownSectionId =
  "employment" | "cpp" | "oas" | "otherPension" | "windfall";

interface DrilldownSectionConfig {
  id: DrilldownSectionId;
  title: string;
  total: number;
  manageTab: FireIncomeSubTab;
  icon: typeof Briefcase;
  emptyText: string;
}

function buildDrilldownSections(
  point: IncomeTimelinePoint,
): DrilldownSectionConfig[] {
  return [
    {
      id: "employment",
      title: "Employment",
      total: point.employmentTotal,
      manageTab: "employment",
      icon: Briefcase,
      emptyText: "No employment income active in this year.",
    },
    {
      id: "cpp",
      title: "CPP",
      total: point.cppTotal,
      manageTab: "pensions",
      icon: Landmark,
      emptyText: "No CPP income active in this year.",
    },
    {
      id: "oas",
      title: "OAS",
      total: point.oasTotal,
      manageTab: "pensions",
      icon: ShieldCheck,
      emptyText: "No OAS income active in this year.",
    },
    {
      id: "otherPension",
      title: "Other Pensions",
      total: point.otherPensionTotal,
      manageTab: "pensions",
      icon: Landmark,
      emptyText: "No other pension income active in this year.",
    },
    {
      id: "windfall",
      title: "Windfalls",
      total: point.windfallTotal,
      manageTab: "windfalls",
      icon: Gem,
      emptyText: "No windfall income scheduled in this year.",
    },
  ];
}

function filterVisibleSections(
  sections: DrilldownSectionConfig[],
  filterCat: IncomeDrilldownCategory,
  items: IncomeTimelineItem[],
): DrilldownSectionConfig[] {
  const hasActivity = (s: DrilldownSectionConfig) =>
    s.total > 0 || items.some((i) => i.category === s.id);
  if (filterCat === "total") {
    return sections.filter(hasActivity);
  }
  if (filterCat === "pensions") {
    return sections.filter(
      (s) =>
        (s.id === "cpp" || s.id === "oas" || s.id === "otherPension") &&
        hasActivity(s),
    );
  }
  return sections.filter((s) => s.id === filterCat);
}

function isItemEditable(item: IncomeTimelineItem): boolean {
  if (item.category === "cpp" || item.category === "oas") {
    return Boolean(item.personId);
  }
  return Boolean(item.id);
}

function buildKeyedItems(items: IncomeTimelineItem[]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const baseKey = `${item.category}-${item.id ?? item.personId ?? item.name}`;
    const count = (seen.get(baseKey) ?? 0) + 1;
    seen.set(baseKey, count);
    return {
      key: count === 1 ? baseKey : `${baseKey}#${count}`,
      item,
      canEdit: isItemEditable(item),
    };
  });
}

function getNeighborYears(timeline: IncomeTimelinePoint[], year: number) {
  const idx = timeline.findIndex((pt) => pt.year === year);
  return {
    prevYear: idx > 0 ? timeline[idx - 1].year : null,
    nextYear:
      idx >= 0 && idx < timeline.length - 1 ? timeline[idx + 1].year : null,
  };
}

interface FireIncomeDrilldownPanelProps {
  drilldown: { year: number; category: IncomeDrilldownCategory };
  point: IncomeTimelinePoint;
  timeline: IncomeTimelinePoint[];
  worksheet: FireIncomeWorksheet;
  customPensions: FireCustomPensionItem[];
  windfallItems: FireWindfallIncomeItem[];
  ageTooltip: string;
  ageLabel: string;
  fmt: (n: number) => string;
  onClose: () => void;
  onSelectCategory: (category: IncomeDrilldownCategory) => void;
  onSelectYear: (year: number) => void;
  onManageTab: (tab: FireIncomeSubTab) => void;
  onEditEmployment: (item: FireEmploymentIncomeItem) => void;
  onEditGovPension: (
    person: FirePerson,
    plan: FirePensionPlan,
    type: "cpp" | "oas",
  ) => void;
  onEditCustomPension: (item: FireCustomPensionItem) => void;
  onEditWindfall: (item: FireWindfallIncomeItem) => void;
}

export function FireIncomeDrilldownPanel({
  drilldown,
  point,
  timeline,
  worksheet,
  customPensions,
  windfallItems,
  ageTooltip,
  ageLabel,
  fmt,
  onClose,
  onSelectCategory,
  onSelectYear,
  onManageTab,
  onEditEmployment,
  onEditGovPension,
  onEditCustomPension,
  onEditWindfall,
}: FireIncomeDrilldownPanelProps) {
  const { prevYear, nextYear } = getNeighborYears(timeline, point.year);
  const filterCat = drilldown.category;
  const visibleSections = filterVisibleSections(
    buildDrilldownSections(point),
    filterCat,
    point.items,
  );

  const handleEditItem = (item: IncomeTimelineItem) => {
    if (item.category === "cpp" || item.category === "oas") {
      if (!item.personId) return;
      const person = worksheet.people.find((p) => p.id === item.personId);
      const plan = ensureAdultPensions(worksheet).find(
        (p) => p.personId === item.personId,
      );
      if (person && plan) {
        onClose();
        onEditGovPension(person, plan, item.category);
      }
      return;
    }
    if (!item.id) return;
    const handlers: Record<string, () => boolean> = {
      employment: () => {
        const target = worksheet.employmentItems.find((e) => e.id === item.id);
        if (target) onEditEmployment(target);
        return Boolean(target);
      },
      otherPension: () => {
        const target = customPensions.find((cp) => cp.id === item.id);
        if (target) onEditCustomPension(target);
        return Boolean(target);
      },
      windfall: () => {
        const target = windfallItems.find((wf) => wf.id === item.id);
        if (target) onEditWindfall(target);
        return Boolean(target);
      },
    };
    if (handlers[item.category]?.()) {
      onClose();
    }
  };

  const pensionTotal =
    point.cppTotal + point.oasTotal + point.otherPensionTotal;
  const tabs: ReadonlyArray<{ id: IncomeDrilldownCategory; label: string }> = [
    { id: "total", label: `Annual Total (${fmt(point.totalIncome)})` },
    { id: "employment", label: `Employment (${fmt(point.employmentTotal)})` },
    { id: "pensions", label: `Pensions (${fmt(pensionTotal)})` },
    { id: "windfall", label: `Windfalls (${fmt(point.windfallTotal)})` },
  ];

  const emptyMessage =
    filterCat === "pensions"
      ? `No pension income active in ${point.year}.`
      : `No income sources active in ${point.year}.`;

  return (
    <FireSidePanel
      open={true}
      titleId="fire-income-drilldown-title"
      title={
        <>
          {point.year} Income Details{" "}
          <span
            title={ageTooltip}
            className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            ({ageLabel})
          </span>
        </>
      }
      subtitle="Itemized income sources breakdown in today's dollars"
      onClose={onClose}
      closeLabel="Close income details"
      stepControls={{
        canPrev: prevYear !== null,
        canNext: nextYear !== null,
        onPrev: () => prevYear !== null && onSelectYear(prevYear),
        onNext: () => nextYear !== null && onSelectYear(nextYear),
        prevLabel: "Previous year",
        nextLabel: "Next year",
      }}
      summaryStrip={
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = drilldown.category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectCategory(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer font-mono tabular-nums ${
                  active
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white dark:bg-[#1B2329] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      }
      bodyClassName="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-4"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total:{" "}
            <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
              {fmt(point.totalIncome)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      {visibleSections.length === 0 ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {emptyMessage}
        </div>
      ) : (
        visibleSections.map((section) => {
          const SectionIcon = section.icon;
          const keyedItems = buildKeyedItems(
            point.items.filter((i) => i.category === section.id),
          );
          return (
            <div
              key={section.id}
              className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
                <div className="flex items-center gap-1.5">
                  <SectionIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {section.title} ({keyedItems.length})
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {fmt(section.total)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onManageTab(section.manageTab);
                    }}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              </div>
              {keyedItems.length === 0 ? (
                <div className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  {section.emptyText}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {keyedItems.map(({ key, item, canEdit }) => (
                    <div
                      key={key}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100">
                          {fmt(item.amount)}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleEditItem(item)}
                            aria-label={`Edit ${item.name}`}
                            title={`Edit ${item.name}`}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </FireSidePanel>
  );
}
