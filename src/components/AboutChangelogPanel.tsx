import { Bug, Calendar, Sparkles } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import cashflowChangelogRaw from "../changelogs/cashflow.md?raw";
import fireChangelogRaw from "../changelogs/fire.md?raw";

interface ChangelogEntry {
  id: string;
  text: string;
}

interface ChangelogParagraph {
  id: string;
  text: string;
}

interface ChangelogSection {
  heading: string;
  items: ChangelogEntry[];
  paragraphs: ChangelogParagraph[];
}

interface ChangelogDay {
  date: string;
  sections: ChangelogSection[];
}

interface ParsedChangelog {
  title: string;
  days: ChangelogDay[];
}

function ensureChangelogDay(
  days: ChangelogDay[],
  currentDay: ChangelogDay | null,
): ChangelogDay {
  if (currentDay) return currentDay;
  const created: ChangelogDay = { date: "Unreleased", sections: [] };
  days.push(created);
  return created;
}

function appendChangelogEntry(
  day: ChangelogDay,
  currentSection: ChangelogSection | null,
  heading: string,
  kind: "item" | "paragraph",
  id: string,
  text: string,
): ChangelogSection {
  let section = currentSection;
  if (!section) {
    section = { heading, items: [], paragraphs: [] };
    day.sections.push(section);
  }
  if (kind === "item") {
    section.items.push({ id, text });
  } else {
    section.paragraphs.push({ id, text });
  }
  return section;
}

interface ChangelogParseState {
  title: string;
  days: ChangelogDay[];
  currentDay: ChangelogDay | null;
  currentSection: ChangelogSection | null;
  seq: number;
}

function processChangelogLine(state: ChangelogParseState, line: string): void {
  if (line.startsWith("# ")) {
    state.title = line.slice(2).trim();
    return;
  }
  if (line.startsWith("## ")) {
    state.currentDay = { date: line.slice(3).trim(), sections: [] };
    state.days.push(state.currentDay);
    state.currentSection = null;
    return;
  }
  if (line.startsWith("### ")) {
    state.currentDay = ensureChangelogDay(state.days, state.currentDay);
    state.currentSection = {
      heading: line.slice(4).trim(),
      items: [],
      paragraphs: [],
    };
    state.currentDay.sections.push(state.currentSection);
    return;
  }
  state.currentDay = ensureChangelogDay(state.days, state.currentDay);
  state.seq += 1;
  const isBullet = line.startsWith("- ") || line.startsWith("* ");
  state.currentSection = appendChangelogEntry(
    state.currentDay,
    state.currentSection,
    isBullet ? "Changes" : "Notes",
    isBullet ? "item" : "paragraph",
    `${isBullet ? "item" : "para"}-${state.seq}`,
    isBullet ? line.slice(2).trim() : line,
  );
}

function parseChangelogMarkdown(raw: string): ParsedChangelog {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const state: ChangelogParseState = {
    title: "Change Log",
    days: [],
    currentDay: null,
    currentSection: null,
    seq: 0,
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line) processChangelogLine(state, line);
  }

  return { title: state.title, days: state.days };
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={matchIndex}
          className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong
          key={matchIndex}
          className="font-semibold text-slate-900 dark:text-slate-100"
        >
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={matchIndex}>{token.slice(1, -1)}</em>);
    }
    lastIndex = matchIndex + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function getSectionMeta(heading: string) {
  const normalized = heading.toLowerCase();
  if (normalized.includes("bug") || normalized.includes("fix")) {
    return {
      icon: Bug,
      headingClass: "text-rose-700 dark:text-rose-400",
      bulletClass: "bg-rose-500 dark:bg-rose-400",
    };
  }
  return {
    icon: Sparkles,
    headingClass: "text-blue-700 dark:text-blue-400",
    bulletClass: "bg-blue-500 dark:bg-blue-400",
  };
}

interface AboutChangelogPanelProps {
  app: "cashflow" | "fire";
}

const APP_ABOUT_META = {
  cashflow: {
    name: "ClearCashflow",
    tagline:
      "Private personal cashflow ledger, categorization rules, and reporting.",
    markdown: cashflowChangelogRaw,
  },
  fire: {
    name: "ClearFIRE",
    tagline:
      "Private financial independence projections, portfolio tracking, and expense planning.",
    markdown: fireChangelogRaw,
  },
} as const;

export function AboutChangelogPanel({ app }: AboutChangelogPanelProps) {
  const meta = APP_ABOUT_META[app];
  const parsed = useMemo(
    () => parseChangelogMarkdown(meta.markdown),
    [meta.markdown],
  );

  return (
    <div className="space-y-3">
      {/* App Summary Card */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50">
          {meta.name}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {meta.tagline}
        </p>
      </div>

      {/* Change Log Card */}
      <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {parsed.title}
          </h3>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {parsed.days.map((day) => (
            <article key={day.date} className="p-4 space-y-3">
              <header className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                <h4 className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-50 tabular-nums">
                  {day.date}
                </h4>
              </header>

              <div className="space-y-3 pl-0.5">
                {day.sections.map((section) => {
                  const sMeta = getSectionMeta(section.heading);
                  const Icon = sMeta.icon;
                  return (
                    <div
                      key={`${day.date}-${section.heading}`}
                      className="space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${sMeta.headingClass}`}
                        />
                        <h5
                          className={`text-xs font-semibold uppercase tracking-wide ${sMeta.headingClass}`}
                        >
                          {section.heading}
                        </h5>
                        {section.items.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            ({section.items.length})
                          </span>
                        )}
                      </div>

                      {section.paragraphs.map((p) => (
                        <p
                          key={p.id}
                          className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 pl-5"
                        >
                          {renderInlineMarkdown(p.text)}
                        </p>
                      ))}

                      {section.items.length > 0 && (
                        <ul className="space-y-1.5 pl-5">
                          {section.items.map((item) => (
                            <li
                              key={item.id}
                              className="relative text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                            >
                              <span
                                aria-hidden="true"
                                className={`absolute -left-3 top-[0.55em] w-1.5 h-1.5 rounded-full ${sMeta.bulletClass}`}
                              />
                              {renderInlineMarkdown(item.text)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
