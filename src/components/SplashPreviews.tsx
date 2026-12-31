import {
  Banknote,
  ChevronDown,
  CreditCard,
  Download,
  Landmark,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import { getAssetUrl } from "../utils/urlRouting";

function PreviewChrome({
  title,
  subtitle,
  rightSlot,
  children,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
      {/* Subtle App Bar */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={getAssetUrl("assets/clear-cashflow-logo.png")}
            alt=""
            referrerPolicy="no-referrer"
            className="w-5 h-5 object-contain shrink-0"
          />
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
              {title}
            </span>
            {subtitle && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        {rightSlot}
      </div>
      <div className="p-3.5 sm:p-4">{children}</div>
    </div>
  );
}

const OVERVIEW_MONTHS = [
  { id: "Jan", m: "J", inc: 7800, exp: 5400 },
  { id: "Feb", m: "F", inc: 7800, exp: 4950 },
  { id: "Mar", m: "M", inc: 8400, exp: 5620 },
  { id: "Apr", m: "A", inc: 7900, exp: 5300 },
  { id: "May", m: "M", inc: 7900, exp: 5890 },
  { id: "Jun", m: "J", inc: 8250, exp: 6150 },
  { id: "Jul", m: "J", inc: 7900, exp: 6420 },
  { id: "Aug", m: "A", inc: 7900, exp: 5750 },
  { id: "Sep", m: "S", inc: 8150, exp: 5480 },
  { id: "Oct", m: "O", inc: 7900, exp: 5310 },
  { id: "Nov", m: "N", inc: 7980, exp: 5640 },
  { id: "Dec", m: "D", inc: 8600, exp: 6010 },
];

const TOP_CATEGORIES = [
  { name: "Housing", amount: "$28,800", pct: 42, color: "#2563eb" },
  { name: "Groceries", amount: "$11,280", pct: 17, color: "#e11d48" },
  { name: "Transportation", amount: "$7,560", pct: 11, color: "#d97706" },
  { name: "Utilities", amount: "$5,040", pct: 7, color: "#7c3aed" },
  { name: "Dining Out", amount: "$4,320", pct: 6, color: "#0891b2" },
];

export function OverviewPreview() {
  const maxVal = 9000;
  return (
    <PreviewChrome
      title="Annual Overview · 2025"
      subtitle="Sample household data"
      rightSlot={
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 shrink-0">
          <Download className="w-3 h-3" />
          <span>Export PDF</span>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* 3-Column KPI Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
              Total Income
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-lg font-bold text-emerald-700 dark:text-emerald-400">
              $96,480
            </p>
            <p className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
              $8,040/mo
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
              Total Expenses
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-lg font-bold text-rose-700 dark:text-rose-400">
              $67,920
            </p>
            <p className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
              $5,660/mo
            </p>
          </div>
          <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 rounded-xl p-2.5 sm:p-3">
            <p className="text-[10px] sm:text-[11px] text-blue-700 dark:text-blue-300">
              Net Cashflow
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-lg font-bold text-blue-700 dark:text-blue-300">
              +$28,560
            </p>
            <p className="font-mono tabular-nums text-[10px] text-blue-600/80 dark:text-blue-400">
              29.6% saved
            </p>
          </div>
        </div>

        {/* Income vs Expenses Monthly Bars */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Monthly Income vs Expenses
            </span>
            <div className="flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-sky-600" />
                Income
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-rose-500" />
                Expenses
              </span>
            </div>
          </div>

          <div className="relative h-28 sm:h-32 flex items-end gap-1 sm:gap-2 pt-2 border-b border-slate-200 dark:border-slate-700">
            <div className="pointer-events-none absolute inset-x-0 top-2 bottom-0 flex flex-col justify-between">
              <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800" />
              <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800" />
              <div className="border-t border-transparent" />
            </div>
            {OVERVIEW_MONTHS.map((col) => (
              <div
                key={col.id}
                className="relative z-10 flex-1 h-full flex items-end justify-center gap-[1px] sm:gap-[2px]"
              >
                <div
                  style={{ height: `${(col.inc / maxVal) * 100}%` }}
                  className="flex-1 max-w-[10px] bg-sky-600 dark:bg-sky-500 rounded-t-xs"
                />
                <div
                  style={{ height: `${(col.exp / maxVal) * 100}%` }}
                  className="flex-1 max-w-[10px] bg-rose-500 dark:bg-rose-400 rounded-t-xs"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 sm:gap-2 text-[9px] font-mono text-slate-400">
            {OVERVIEW_MONTHS.map((col) => (
              <span key={col.id} className="flex-1 text-center">
                {col.m}
              </span>
            ))}
          </div>
        </div>

        {/* Top Categories */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Top Expense Categories
            </span>
            <span className="text-slate-400 font-mono text-[10px]">
              Share of spend
            </span>
          </div>
          {TOP_CATEGORIES.map((cat) => (
            <div
              key={cat.name}
              className="flex items-center gap-2.5 text-[11px]"
            >
              <span className="w-24 text-slate-700 dark:text-slate-300 truncate shrink-0">
                {cat.name}
              </span>
              <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${cat.pct * 2}%`,
                    backgroundColor: cat.color,
                  }}
                  className="h-full rounded-full"
                />
              </div>
              <span className="w-14 text-right font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                {cat.amount}
              </span>
              <span className="w-8 text-right font-mono tabular-nums text-[10px] text-slate-400 shrink-0">
                {cat.pct}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </PreviewChrome>
  );
}

const CAT_MONTH_GROUPS = [
  {
    month: "January",
    total: "$4,390",
    bars: [
      { name: "Housing", amount: "$2,400", pct: 80, color: "#2563eb" },
      { name: "Groceries", amount: "$910", pct: 30, color: "#e11d48" },
      { name: "Transportation", amount: "$640", pct: 21, color: "#d97706" },
      { name: "Utilities", amount: "$440", pct: 15, color: "#7c3aed" },
    ],
  },
  {
    month: "February",
    total: "$4,280",
    bars: [
      { name: "Housing", amount: "$2,400", pct: 80, color: "#2563eb" },
      { name: "Groceries", amount: "$980", pct: 33, color: "#e11d48" },
      { name: "Transportation", amount: "$510", pct: 17, color: "#d97706" },
      { name: "Utilities", amount: "$390", pct: 13, color: "#7c3aed" },
    ],
  },
];

const DRILLDOWN_SAMPLE_TXS = [
  {
    desc: "Save-On-Foods",
    note: "Weekly produce & pantry restock",
    date: "2025-02-22",
    acct: "Everyday Visa",
    cat: "Groceries",
    amt: "-$184.60",
  },
  {
    desc: "Costco Wholesale",
    note: "Bulk household supplies",
    date: "2025-02-14",
    acct: "Everyday Visa",
    cat: "Groceries",
    amt: "-$268.40",
  },
  {
    desc: "Kin's Farm Market",
    note: "Fresh fruit & veggies",
    date: "2025-02-07",
    acct: "Wallet Cash",
    cat: "Groceries",
    amt: "-$42.15",
  },
];

export function CategoryMonthPreview() {
  return (
    <PreviewChrome
      title="Categories by Month (2025)"
      subtitle="Horizontal unstacked bars + drill-down"
    >
      <div className="space-y-3">
        {/* Mock Category Filter Bar */}
        <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300">
              <SlidersHorizontal className="w-3 h-3" />
            </span>
            <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
              Category Filter
            </span>
            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              4 top-level selected
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            {[
              { name: "Housing", color: "#2563eb" },
              { name: "Groceries", color: "#e11d48" },
              { name: "Utilities", color: "#7c3aed" },
            ].map((chip) => (
              <span
                key={chip.name}
                className="px-1.5 py-0.5 rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium inline-flex items-center gap-1"
              >
                <span
                  className="w-1.5 h-1.5 rounded-xs"
                  style={{ backgroundColor: chip.color }}
                />
                {chip.name}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Grouped Horizontal Bar Chart */}
          <div className="md:col-span-7 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[9px] font-mono text-slate-400">
              <span className="w-[82px] sm:w-[96px] shrink-0 font-sans font-semibold text-[10px] text-slate-600 dark:text-slate-300">
                Category
              </span>
              <div className="flex-1 flex justify-between">
                <span>$0</span>
                <span>$1.5k</span>
                <span>$3k</span>
              </div>
              <span className="w-12 text-right font-sans font-semibold text-[10px] text-slate-600 dark:text-slate-300 shrink-0">
                Amount
              </span>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {CAT_MONTH_GROUPS.map((group) => (
                <div key={group.month} className="px-2.5 py-2 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {group.month}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      {group.total}
                    </span>
                  </div>
                  {group.bars.map((bar) => (
                    <div
                      key={bar.name}
                      className="flex items-center gap-2 text-[10px]"
                    >
                      <div className="w-[82px] sm:w-[96px] shrink-0 flex items-center gap-1 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-xs shrink-0"
                          style={{ backgroundColor: bar.color }}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {bar.name}
                        </span>
                      </div>
                      <div className="flex-1 h-2.5 flex items-center relative">
                        <div className="pointer-events-none absolute inset-0 flex justify-between">
                          <span className="border-l border-slate-200 dark:border-slate-700" />
                          <span className="border-l border-dashed border-slate-200 dark:border-slate-800" />
                          <span className="border-l border-dashed border-slate-200 dark:border-slate-800" />
                        </div>
                        <div
                          style={{
                            width: `${bar.pct}%`,
                            backgroundColor: bar.color,
                          }}
                          className="relative z-10 h-2.5 rounded-r-xs"
                        />
                      </div>
                      <span className="w-12 text-right font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                        {bar.amount}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Drill-Down Drawer Snippet */}
          <div className="md:col-span-5 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#161D22]">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Groceries · Feb 2025
                </p>
                <p className="text-[9px] font-mono text-slate-500 dark:text-slate-400">
                  3 shown · -$495.15
                </p>
              </div>
              <span className="text-[9px] text-blue-600 dark:text-blue-400 font-medium">
                Drill-down
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {DRILLDOWN_SAMPLE_TXS.map((tx) => (
                <div key={tx.desc} className="px-3 py-2 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.desc}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 italic truncate">
                        {tx.note}
                      </p>
                      <p className="text-[9px] text-slate-400 font-mono mt-0.5">
                        {tx.date} ·{" "}
                        <span className="text-blue-600 dark:text-blue-400 font-sans font-medium">
                          {tx.acct}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {tx.amt}
                    </span>
                  </div>
                  <div className="inline-flex items-center justify-between gap-2 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[10px] text-slate-700 dark:text-slate-300">
                    <span>{tx.cat}</span>
                    <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PreviewChrome>
  );
}

const SAMPLE_ACCOUNTS = [
  {
    name: "Main Chequing",
    type: "Chequing/Savings",
    icon: (
      <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
    ),
    cr: "$8,040",
    dr: "$5,180",
    net: "+$2,860",
    netPos: true,
  },
  {
    name: "Everyday Visa",
    type: "Credit",
    icon: (
      <CreditCard className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
    ),
    cr: "$2,450",
    dr: "$2,610",
    net: "-$160",
    netPos: false,
  },
  {
    name: "TFSA Portfolio",
    type: "Investment",
    icon: (
      <TrendingUp className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
    ),
    cr: "$1,200",
    dr: "$0",
    net: "+$1,200",
    netPos: true,
  },
  {
    name: "Wallet Cash",
    type: "Physical Cash",
    icon: (
      <Banknote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
    ),
    cr: "$200",
    dr: "$165",
    net: "+$35",
    netPos: true,
  },
];

const CHEQUING_BARS = [
  { id: "Jan", m: "J", cr: 78, dr: 54 },
  { id: "Feb", m: "F", cr: 78, dr: 48 },
  { id: "Mar", m: "M", cr: 84, dr: 56 },
  { id: "Apr", m: "A", cr: 79, dr: 51 },
  { id: "May", m: "M", cr: 79, dr: 59 },
  { id: "Jun", m: "J", cr: 83, dr: 62 },
  { id: "Jul", m: "J", cr: 79, dr: 64 },
  { id: "Aug", m: "A", cr: 79, dr: 55 },
  { id: "Sep", m: "S", cr: 82, dr: 52 },
  { id: "Oct", m: "O", cr: 79, dr: 50 },
  { id: "Nov", m: "N", cr: 80, dr: 56 },
  { id: "Dec", m: "D", cr: 86, dr: 61 },
];

export function AccountCashflowPreview() {
  return (
    <PreviewChrome
      title="Account Cashflow (2025)"
      subtitle="Typed accounts + Credit vs Debit charts"
    >
      <div className="space-y-3">
        {/* Accounts Summary Table */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="grid grid-cols-12 px-3 py-1.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="col-span-5">Account</span>
            <span className="col-span-2 text-right">Cr</span>
            <span className="col-span-2 text-right">Dr</span>
            <span className="col-span-3 text-right">Net / mo</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {SAMPLE_ACCOUNTS.map((acct) => (
              <div
                key={acct.name}
                className="grid grid-cols-12 items-center px-3 py-2 text-[11px]"
              >
                <div className="col-span-5 flex items-center gap-2 min-w-0">
                  {acct.icon}
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {acct.name}
                    </p>
                    <p className="text-[9px] text-slate-400 truncate">
                      {acct.type}
                    </p>
                  </div>
                </div>
                <span className="col-span-2 text-right font-mono tabular-nums text-[10px] text-emerald-700 dark:text-emerald-400">
                  {acct.cr}
                </span>
                <span className="col-span-2 text-right font-mono tabular-nums text-[10px] text-rose-700 dark:text-rose-400">
                  {acct.dr}
                </span>
                <span
                  className={`col-span-3 text-right font-mono tabular-nums text-[11px] font-semibold ${
                    acct.netPos
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {acct.net}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Grouped Credit vs Debit Chart Card */}
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
              <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Main Chequing</span>
            </div>
            <div className="flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-600" />
                Credit
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-rose-600" />
                Debit
              </span>
            </div>
          </div>

          <div className="h-24 flex items-end gap-1 sm:gap-1.5 border-b border-slate-200 dark:border-slate-700 pt-1">
            {CHEQUING_BARS.map((b) => (
              <div
                key={b.id}
                className="flex-1 h-full flex items-end justify-center gap-[1px] sm:gap-[2px]"
              >
                <div
                  style={{ height: `${b.cr}%` }}
                  className="flex-1 max-w-[10px] bg-emerald-600 dark:bg-emerald-500 rounded-t-xs"
                />
                <div
                  style={{ height: `${b.dr}%` }}
                  className="flex-1 max-w-[10px] bg-rose-600 dark:bg-rose-500 rounded-t-xs"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 text-[9px] font-mono text-slate-400">
            {CHEQUING_BARS.map((b) => (
              <span key={b.id} className="flex-1 text-center">
                {b.m}
              </span>
            ))}
          </div>
        </div>
      </div>
    </PreviewChrome>
  );
}

const YOY_ROWS = [
  {
    name: "Housing",
    y25: "$2,400",
    y24: "$2,350",
    y23: "$2,250",
    diff: "+$50",
    pct: "+2.1%",
    higher: true,
  },
  {
    name: "Groceries",
    y25: "$940",
    y24: "$880",
    y23: "$815",
    diff: "+$60",
    pct: "+6.8%",
    higher: true,
  },
  {
    name: "Transportation",
    y25: "$630",
    y24: "$680",
    y23: "$640",
    diff: "-$50",
    pct: "-7.4%",
    higher: false,
  },
  {
    name: "Utilities",
    y25: "$420",
    y24: "$395",
    y23: "$370",
    diff: "+$25",
    pct: "+6.3%",
    higher: true,
  },
  {
    name: "Dining Out",
    y25: "$360",
    y24: "$410",
    y23: "$385",
    diff: "-$50",
    pct: "-12.2%",
    higher: false,
  },
  {
    name: "Travel",
    y25: "$450",
    y24: "$390",
    y23: "$320",
    diff: "+$60",
    pct: "+15.4%",
    higher: true,
  },
];

export function YoyComparisonPreview() {
  return (
    <PreviewChrome
      title="YoY Monthly Averages · 2025 vs 2024 & 2023"
      rightSlot={
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 shrink-0">
          <Download className="w-3 h-3" />
          <span>Export PDF</span>
        </div>
      }
    >
      <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="grid grid-cols-12 px-3 py-2 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="col-span-4">Category</span>
          <span className="col-span-2 text-right font-mono">2025</span>
          <span className="col-span-2 text-right font-mono hidden sm:inline">
            2024
          </span>
          <span className="col-span-2 text-right font-mono hidden sm:inline">
            2023
          </span>
          <span className="col-span-4 sm:col-span-2 text-right">vs 2024</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {YOY_ROWS.map((row) => (
            <div
              key={row.name}
              className="grid grid-cols-12 items-center px-3 py-2 text-[11px]"
            >
              <span className="col-span-4 font-medium text-slate-900 dark:text-slate-100 truncate">
                {row.name}
              </span>
              <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {row.y25}
              </span>
              <span className="col-span-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:inline">
                {row.y24}
              </span>
              <span className="col-span-2 text-right font-mono tabular-nums text-slate-400 hidden sm:inline">
                {row.y23}
              </span>
              <div className="col-span-4 sm:col-span-2 text-right font-mono tabular-nums leading-tight">
                <div
                  className={`text-[10px] font-semibold ${
                    row.higher
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {row.diff}
                </div>
                <div className="text-[9px] text-slate-400">{row.pct}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PreviewChrome>
  );
}
