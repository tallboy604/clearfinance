import { ReactNode, useMemo } from 'react';
import { Bug, Calendar, Sparkles } from 'lucide-react';
import cashflowChangelogRaw from '../changelogs/cashflow.md?raw';
import fireChangelogRaw from '../changelogs/fire.md?raw';

interface ChangelogEntry {
  text: string;
}

interface ChangelogSection {
  heading: string;
  items: ChangelogEntry[];
  paragraphs: string[];
}

interface ChangelogDay {
  date: string;
  sections: ChangelogSection[];
}

interface ParsedChangelog {
  title: string;
  days: ChangelogDay[];
}

function parseChangelogMarkdown(raw: string): ParsedChangelog {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  let title = 'Change Log';
  const days: ChangelogDay[] = [];
  let currentDay: ChangelogDay | null = null;
  let currentSection: ChangelogSection | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      title = line.slice(2).trim();
      continue;
    }

    if (line.startsWith('## ')) {
      currentDay = { date: line.slice(3).trim(), sections: [] };
      days.push(currentDay);
      currentSection = null;
      continue;
    }

    if (line.startsWith('### ')) {
      if (!currentDay) {
        currentDay = { date: 'Unreleased', sections: [] };
        days.push(currentDay);
      }
      currentSection = { heading: line.slice(4).trim(), items: [], paragraphs: [] };
      currentDay.sections.push(currentSection);
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!currentDay) {
        currentDay = { date: 'Unreleased', sections: [] };
        days.push(currentDay);
      }
      if (!currentSection) {
        currentSection = { heading: 'Changes', items: [], paragraphs: [] };
        currentDay.sections.push(currentSection);
      }
      currentSection.items.push({ text: line.slice(2).trim() });
      continue;
    }

    if (!currentDay) {
      currentDay = { date: 'Unreleased', sections: [] };
      days.push(currentDay);
    }
    if (!currentSection) {
      currentSection = { heading: 'Notes', items: [], paragraphs: [] };
      currentDay.sections.push(currentSection);
    }
    currentSection.paragraphs.push(line);
  }

  return { title, days };
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={match.index}
          className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={match.index} className="font-semibold text-slate-900 dark:text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={match.index}>{token.slice(1, -1)}</em>);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function getSectionMeta(heading: string) {
  const normalized = heading.toLowerCase();
  if (normalized.includes('bug') || normalized.includes('fix')) {
    return {
      icon: Bug,
      headingClass: 'text-rose-700 dark:text-rose-400',
      bulletClass: 'bg-rose-500 dark:bg-rose-400',
    };
  }
  return {
    icon: Sparkles,
    headingClass: 'text-blue-700 dark:text-blue-400',
    bulletClass: 'bg-blue-500 dark:bg-blue-400',
  };
}

interface AboutChangelogPanelProps {
  app: 'cashflow' | 'fire';
}

const APP_ABOUT_META = {
  cashflow: {
    name: 'ClearCashflow',
    tagline: 'Private personal cashflow ledger, categorization rules, and reporting.',
    markdown: cashflowChangelogRaw,
  },
  fire: {
    name: 'ClearFIRE',
    tagline: 'Private financial independence projections, portfolio tracking, and expense planning.',
    markdown: fireChangelogRaw,
  },
} as const;

export function AboutChangelogPanel({ app }: AboutChangelogPanelProps) {
  const meta = APP_ABOUT_META[app];
  const parsed = useMemo(() => parseChangelogMarkdown(meta.markdown), [meta.markdown]);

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
                    <div key={`${day.date}-${section.heading}`} className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${sMeta.headingClass}`} />
                        <h5 className={`text-xs font-semibold uppercase tracking-wide ${sMeta.headingClass}`}>
                          {section.heading}
                        </h5>
                        {section.items.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            ({section.items.length})
                          </span>
                        )}
                      </div>

                      {section.paragraphs.map((p, idx) => (
                        <p
                          key={idx}
                          className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 pl-5"
                        >
                          {renderInlineMarkdown(p)}
                        </p>
                      ))}

                      {section.items.length > 0 && (
                        <ul className="space-y-1.5 pl-5">
                          {section.items.map((item, idx) => (
                            <li
                              key={idx}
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
