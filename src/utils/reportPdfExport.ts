import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Transaction } from "../types/finance";
import type { MatrixRow } from "./cashflowMatrix";
import { normalizeCategorySortKey } from "./categories";
import type {
  CategoryComparisonRow,
  MultiYearComparisonSummary,
} from "./categoryComparison";
import type { MonthSlot } from "./dateRange";
import { FULL_MONTH_NAMES, formatCurrency, MONTH_NAMES } from "./defaults";

type TableCell =
  | string
  | {
      content: string;
      rowSpan?: number;
      colSpan?: number;
      styles?: Record<string, unknown>;
    };

interface OverviewPdfData {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  currency: string;
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  activeMonthCount: number;
  selectedMonths: Set<number>;
  selectedCategoryIds: Set<string>;
  totalCategoryCount: number;
  selectedCategoryNames: string[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  netMonthTotals: number[];
  topIncomeCategories: Array<{ name: string; total: number }>;
  topExpenseCategories: Array<{ name: string; total: number }>;
  largestIncomeTxs: Transaction[];
  largestExpenseTxs: Transaction[];
  minAmount: number;
  includeExcludedLarge: boolean;
  categoryNameMap: Map<string, string>;
}

interface CashflowMatrixPdfData {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  currency: string;
  displayedIncomeRows: MatrixRow[];
  displayedExpenseRows: MatrixRow[];
  incomeMonthTotals: number[];
  expenseMonthTotals: number[];
  netMonthTotals: number[];
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  activeMonthCount: number;
  hideInactive: boolean;
  collapsedSubcategoryCount: number;
}

interface AccountMatrixPdfRow {
  account: string;
  months: number[];
  monthCredits: number[];
  monthDebits: number[];
  monthCounts: number[];
  yearTotal: number;
  txCount: number;
  inflows: number;
  outflows: number;
}

interface AccountSummaryPdfData {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  currency: string;
  accountRows: AccountMatrixPdfRow[];
  monthTotals: number[];
  monthCredits: number[];
  monthDebits: number[];
  monthCounts: number[];
  grandTotal: number;
  totalInflows: number;
  totalOutflows: number;
  totalTxCount: number;
  hideInactive: boolean;
  searchQuery: string;
}

interface YoYComparisonPdfData {
  focusYear: number;
  currency: string;
  summary: MultiYearComparisonSummary;
  activeComparedYears: number[];
  immediatePrior: number | null;
  flowFilter: "expense" | "income" | "all";
  calcBasis: "active" | "calendar";
  amountMode?: "monthly" | "annual";
  displayedExpenseRows: CategoryComparisonRow[];
  displayedIncomeRows: CategoryComparisonRow[];
  selectedCategoryCount: number;
  totalCategoryCount: number;
  searchQuery: string;
  showInactive: boolean;
}

const PDF_MARGIN = { top: 16, left: 14, right: 14, bottom: 16 } as const;
const DARK_HEAD_STYLE = {
  fillColor: [30, 41, 59] as [number, number, number],
  textColor: [255, 255, 255] as [number, number, number],
  fontSize: 7.5,
  fontStyle: "bold" as const,
  halign: "center" as const,
};
const SECTION_HEADER_STYLE = {
  fontStyle: "bold" as const,
  fillColor: [241, 245, 249] as [number, number, number],
  textColor: [15, 23, 42] as [number, number, number],
};
const NET_ROW_FILL: [number, number, number] = [239, 246, 255];

function getLastAutoTableFinalY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
    .finalY;
}

function createPdfFormatter(currency: string) {
  return (v: number, showPlus = false) =>
    formatCurrency(v, currency, { wholeDollars: true, showPlus });
}

function resolvePdfMonthSlots(
  year: number,
  monthSlots?: MonthSlot[],
): MonthSlot[] {
  if (monthSlots && monthSlots.length > 0) return monthSlots;
  return MONTH_NAMES.map((shortName, idx) => ({
    ym: `${year}-${String(idx + 1).padStart(2, "0")}`,
    year,
    monthIdx: idx,
    shortLabel: shortName,
    compactLabel: shortName[0],
    fullLabel: `${FULL_MONTH_NAMES[idx]} ${year}`,
  }));
}

function slugifyPeriodLabel(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "period"
  );
}

function buildMatrixColumnStyles(
  slotCount: number,
  leadWidth: number,
  avgWidth: number,
  totalWidth: number,
): Record<
  number,
  { cellWidth: number; halign: "left" | "right"; fontStyle?: "bold" }
> {
  const availableForMonths = 269 - leadWidth - avgWidth - totalWidth;
  const monthWidth = availableForMonths / Math.max(1, slotCount);
  const styles: Record<
    number,
    { cellWidth: number; halign: "left" | "right"; fontStyle?: "bold" }
  > = {
    0: { cellWidth: leadWidth, halign: "left" },
  };
  for (let i = 0; i < slotCount; i += 1) {
    styles[i + 1] = { cellWidth: monthWidth, halign: "right" };
  }
  styles[slotCount + 1] = { cellWidth: avgWidth, halign: "right" };
  styles[slotCount + 2] = {
    cellWidth: totalWidth,
    halign: "right",
    fontStyle: "bold",
  };
  return styles;
}

function buildAccountColumnStyles(
  slotCount: number,
): Record<
  number,
  { cellWidth: number; halign: "left" | "center" | "right"; fontStyle?: "bold" }
> {
  const leadWidth = 42;
  const metricWidth = 15;
  const totalWidth = 20;
  const monthWidth =
    (269 - leadWidth - metricWidth - totalWidth) / Math.max(1, slotCount);
  const styles: Record<
    number,
    {
      cellWidth: number;
      halign: "left" | "center" | "right";
      fontStyle?: "bold";
    }
  > = {
    0: { cellWidth: leadWidth, halign: "left" },
    1: { cellWidth: metricWidth, halign: "center" },
  };
  for (let i = 0; i < slotCount; i += 1) {
    styles[i + 2] = { cellWidth: monthWidth, halign: "right" };
  }
  styles[slotCount + 2] = {
    cellWidth: totalWidth,
    halign: "right",
    fontStyle: "bold",
  };
  return styles;
}

function getFilterBoxBottomY(filterLines: string[]): number {
  if (filterLines.length === 0) return 36;
  const boxTop = 31;
  const boxHeight = 6 + filterLines.length * 4.5;
  return boxTop + boxHeight + 4;
}

function addPdfHeaderAndFooter(
  doc: jsPDF,
  title: string,
  subtitle: string,
  filterLines: string[],
) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);

    // Running Header (Page 2+)
    if (i > 1) {
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(`ClearCashflow — ${title}`, 14, 9);
      doc.setDrawColor(226, 232, 240);
      doc.line(14, 11, pageWidth - 14, 11);
    }

    // Running Footer (All pages)
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(148, 163, 184);
    const dateStr = new Date().toLocaleDateString("en-CA", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    doc.text(`Generated on ${dateStr} · ClearCashflow`, 14, pageHeight - 8);
    const pageLabel = `Page ${i} of ${pageCount}`;
    const pageLabelWidth = doc.getTextWidth(pageLabel);
    doc.text(pageLabel, pageWidth - 14 - pageLabelWidth, pageHeight - 8);
  }

  // Cover / Page 1 Title and Filter Meta Header
  doc.setPage(1);
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.text("ClearCashflow", 14, 16);

  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");
  doc.text(title, 14, 23);

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 29);

  // Filters callout box
  if (filterLines.length > 0) {
    const y = 35;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    const boxHeight = 6 + filterLines.length * 4.5;
    doc.roundedRect(14, y - 4, pageWidth - 28, boxHeight, 2, 2, "FD");

    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(100, 116, 139);
    doc.text("APPLIED FILTERS:", 18, y + 0.5);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    let lineY = y;
    const maxLineWidth = pageWidth - 68;
    for (let f = 0; f < filterLines.length; f += 1) {
      const xPos = f === 0 ? 50 : 18;
      const lineMaxW = f === 0 ? maxLineWidth : pageWidth - 36;
      const clipped =
        doc.splitTextToSize(filterLines[f], lineMaxW)[0] ?? filterLines[f];
      doc.text(clipped, xPos, lineY + 0.5);
      lineY += 4.5;
    }
  }
}

function formatOverviewMonthFilterLabel(
  selectedMonths: Set<number>,
  slots: ReturnType<typeof resolvePdfMonthSlots>,
): string {
  const slotCount = slots.length;
  if (selectedMonths.size >= slotCount) {
    return `All ${slotCount} Month${slotCount === 1 ? "" : "s"}`;
  }
  if (selectedMonths.size === 0) return "None selected";
  return Array.from(selectedMonths)
    .filter((m) => m >= 0 && m < slotCount)
    .sort((a, b) => a - b)
    .map((m) => slots[m].shortLabel)
    .join(", ");
}

function formatOverviewCategoryFilterLabel(
  selectedCategoryCount: number,
  totalCategoryCount: number,
  selectedCategoryNames: string[],
): string {
  if (selectedCategoryCount >= totalCategoryCount) return "All Categories";
  if (selectedCategoryNames.length === 0) return "None selected";
  if (selectedCategoryNames.length <= 4) {
    return selectedCategoryNames.map(normalizeCategorySortKey).join(", ");
  }
  return `${selectedCategoryNames
    .slice(0, 3)
    .map(normalizeCategorySortKey)
    .join(", ")} (+${selectedCategoryNames.length - 3} more)`;
}

function buildOverviewMonthlyRows(
  data: OverviewPdfData,
  slots: ReturnType<typeof resolvePdfMonthSlots>,
  fmt: ReturnType<typeof createPdfFormatter>,
): string[][] {
  const monthlyRows: string[][] = [];
  for (let m = 0; m < slots.length; m += 1) {
    if (data.selectedMonths.has(m)) {
      monthlyRows.push([
        slots[m].fullLabel,
        fmt(data.incomeMonthTotals[m] ?? 0),
        fmt(data.expenseMonthTotals[m] ?? 0),
        fmt(data.netMonthTotals[m] ?? 0, true),
      ]);
    }
  }
  monthlyRows.push([
    "Period Total",
    fmt(data.totalIncome),
    fmt(data.totalExpenses),
    fmt(data.netCashflow, true),
  ]);
  return monthlyRows;
}

function buildOverviewTopCatsBody(
  data: OverviewPdfData,
  fmt: ReturnType<typeof createPdfFormatter>,
): string[][] {
  const topCatsBody: string[][] = [];
  const maxRows = Math.max(
    data.topIncomeCategories.length,
    data.topExpenseCategories.length,
    1,
  );
  for (let i = 0; i < Math.min(maxRows, 10); i += 1) {
    const inc = data.topIncomeCategories[i];
    const exp = data.topExpenseCategories[i];
    topCatsBody.push([
      inc ? normalizeCategorySortKey(inc.name) : "—",
      inc ? fmt(inc.total) : "",
      exp ? normalizeCategorySortKey(exp.name) : "—",
      exp ? fmt(exp.total) : "",
    ]);
  }
  return topCatsBody;
}

function renderOverviewLargestTxTable(
  doc: jsPDF,
  data: OverviewPdfData,
  fmt: ReturnType<typeof createPdfFormatter>,
  startY: number,
): void {
  const allLargest = [
    ...data.largestIncomeTxs.map((t) => ({ ...t, flow: "Income" })),
    ...data.largestExpenseTxs.map((t) => ({ ...t, flow: "Expense" })),
  ].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  if (allLargest.length === 0) return;

  const txRows = allLargest.map((t) => {
    const catLabel = data.categoryNameMap.get(t.categoryId ?? "");
    return [
      t.date,
      t.flow,
      t.description,
      catLabel ? normalizeCategorySortKey(catLabel) : "Uncategorized",
      t.notes || "—",
      fmt(Math.abs(t.amount)),
    ];
  });

  autoTable(doc, {
    startY,
    head: [["Date", "Type", "Description", "Category", "Notes", "Amount"]],
    body: txRows,
    theme: "striped",
    headStyles: {
      fillColor: [71, 85, 105],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: "bold",
    },
    bodyStyles: {
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 18 },
      2: { cellWidth: 50 },
      3: { cellWidth: 35 },
      4: { cellWidth: 35 },
      5: { halign: "right", cellWidth: 22, fontStyle: "bold" },
    },
    margin: PDF_MARGIN,
  });
}

export function exportOverviewPdf(data: OverviewPdfData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fmt = createPdfFormatter(data.currency);

  const label = data.periodLabel ?? String(data.year);
  const slots = resolvePdfMonthSlots(data.year, data.monthSlots);

  const monthFilterLabel = formatOverviewMonthFilterLabel(
    data.selectedMonths,
    slots,
  );
  const catFilterLabel = formatOverviewCategoryFilterLabel(
    data.selectedCategoryIds.size,
    data.totalCategoryCount,
    data.selectedCategoryNames,
  );

  const filterLines = [
    `Period: ${label} (${monthFilterLabel})`,
    `Categories: ${catFilterLabel}`,
    `Largest transactions: > $${data.minAmount.toLocaleString()}${
      data.includeExcludedLarge ? " · Including excluded" : ""
    }`,
  ];

  const startY = getFilterBoxBottomY(filterLines);

  // 1. KPI Summary Cards Table
  autoTable(doc, {
    startY,
    head: [["Total Income", "Total Expenses", "Combined Net Cashflow"]],
    body: [
      [
        fmt(data.totalIncome),
        fmt(data.totalExpenses),
        fmt(data.netCashflow, true),
      ],
      [
        `${fmt(data.totalIncome / Math.max(1, data.activeMonthCount))} / mo avg`,
        `${fmt(data.totalExpenses / Math.max(1, data.activeMonthCount))} / mo avg`,
        `${fmt(data.netCashflow / Math.max(1, data.activeMonthCount), true)} / mo avg`,
      ],
    ],
    theme: "plain",
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [71, 85, 105],
      fontStyle: "bold",
      fontSize: 9,
      halign: "center",
    },
    bodyStyles: {
      fontSize: 11,
      halign: "center",
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fontSize: 8,
      fontStyle: "normal",
      textColor: [100, 116, 139],
    },
    margin: PDF_MARGIN,
  });

  const afterKpiY = getLastAutoTableFinalY(doc) + 6;

  // 2. Monthly Summary Table
  autoTable(doc, {
    startY: afterKpiY,
    head: [["Month", "Income", "Expenses", "Net Cashflow"]],
    body: buildOverviewMonthlyRows(data, slots, fmt),
    theme: "striped",
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: "bold",
    },
    bodyStyles: {
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 52 },
      1: { halign: "right", cellWidth: 42 },
      2: { halign: "right", cellWidth: 42 },
      3: { halign: "right", cellWidth: 46, fontStyle: "bold" },
    },
    margin: PDF_MARGIN,
  });

  // 3. Top Categories Breakdown (Two columns: Income and Expenses)
  const afterMonthlyY = getLastAutoTableFinalY(doc) + 6;
  autoTable(doc, {
    startY: afterMonthlyY,
    head: [["Top Income Category", "Amount", "Top Expense Category", "Amount"]],
    body: buildOverviewTopCatsBody(data, fmt),
    theme: "grid",
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontSize: 8,
      fontStyle: "bold",
    },
    bodyStyles: {
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 61 },
      1: { halign: "right", cellWidth: 30 },
      2: { cellWidth: 61 },
      3: { halign: "right", cellWidth: 30 },
    },
    margin: PDF_MARGIN,
  });

  // 4. Largest Transactions
  renderOverviewLargestTxTable(doc, data, fmt, getLastAutoTableFinalY(doc) + 6);

  addPdfHeaderAndFooter(
    doc,
    `Overview Report (${label})`,
    "Summary KPIs, monthly cashflow, and largest transactions",
    filterLines,
  );

  doc.save(`clear-cashflow-overview-${slugifyPeriodLabel(label)}.pdf`);
}

export function exportCashflowByCategoryPdf(data: CashflowMatrixPdfData) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const fmt = createPdfFormatter(data.currency);

  const label = data.periodLabel ?? String(data.year);
  const slots = resolvePdfMonthSlots(data.year, data.monthSlots);
  const slotCount = slots.length;
  const divisor = Math.max(1, data.activeMonthCount);
  const filterLines = [
    `Period: ${label} · Inactive Categories: ${data.hideInactive ? "Hidden" : "Visible"} · Avg Divisor: ${divisor} active month${divisor === 1 ? "" : "s"}${
      data.collapsedSubcategoryCount > 0
        ? ` · ${data.collapsedSubcategoryCount} sub-categories collapsed`
        : ""
    }`,
  ];

  const tableHead = [
    ["Category", ...slots.map((s) => s.shortLabel), "Mo Avg", "Total"],
  ];
  const tableBody: TableCell[][] = [];

  const appendFlowSection = (
    sectionLabel: string,
    rows: MatrixRow[],
    totalLabel: string,
    monthTotals: number[],
    flowTotal: number,
    totalFill: [number, number, number],
  ) => {
    tableBody.push([
      {
        content: `${sectionLabel} (${rows.length} categories)`,
        colSpan: slotCount + 3,
        styles: SECTION_HEADER_STYLE,
      },
    ]);

    for (const r of rows) {
      const indent = r.isChild ? "    " : "";
      tableBody.push([
        {
          content: `${indent}${normalizeCategorySortKey(r.name)}`,
          styles: { fontStyle: r.isChild ? "normal" : "bold" },
        },
        ...r.months
          .slice(0, slotCount)
          .map((m) => (Math.abs(m) > 0.004 ? fmt(m) : "—")),
        Math.abs(r.yearTotal) > 0.004 ? fmt(r.yearTotal / divisor) : "—",
        Math.abs(r.yearTotal) > 0.004 ? fmt(r.yearTotal) : "—",
      ]);
    }

    tableBody.push([
      {
        content: totalLabel,
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
      ...monthTotals.slice(0, slotCount).map((m) => ({
        content: Math.abs(m) > 0.004 ? fmt(m) : "—",
        styles: { fontStyle: "bold", fillColor: totalFill },
      })),
      {
        content: fmt(flowTotal / divisor),
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
      {
        content: fmt(flowTotal),
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
    ]);
  };

  appendFlowSection(
    "INCOME",
    data.displayedIncomeRows,
    "Total Income",
    data.incomeMonthTotals,
    data.totalIncome,
    [236, 253, 245],
  );

  appendFlowSection(
    "EXPENSES",
    data.displayedExpenseRows,
    "Total Expenses",
    data.expenseMonthTotals,
    data.totalExpenses,
    [248, 250, 252],
  );

  // Net Monthly Cashflow Row
  tableBody.push([
    {
      content: "Net Monthly Cashflow",
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
    ...data.netMonthTotals.slice(0, slotCount).map((m) => ({
      content: Math.abs(m) > 0.004 ? fmt(m, true) : "—",
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    })),
    {
      content: fmt(data.netCashflow / divisor, true),
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
    {
      content: fmt(data.netCashflow, true),
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
  ]);

  autoTable(doc, {
    startY: getFilterBoxBottomY(filterLines),
    head: tableHead,
    body: tableBody,
    theme: "grid",
    headStyles: DARK_HEAD_STYLE,
    bodyStyles: {
      fontSize: 7,
    },
    columnStyles: buildMatrixColumnStyles(slotCount, 45, 18, 20),
    margin: PDF_MARGIN,
  });

  addPdfHeaderAndFooter(
    doc,
    `Category Cashflow (${label})`,
    `${slotCount}-month category cashflow matrix with monthly averages and totals`,
    filterLines,
  );

  doc.save(`clear-cashflow-category-${slugifyPeriodLabel(label)}.pdf`);
}

export function exportCashflowByTagPdf(data: CashflowMatrixPdfData) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const fmt = createPdfFormatter(data.currency);

  const label = data.periodLabel ?? String(data.year);
  const slots = resolvePdfMonthSlots(data.year, data.monthSlots);
  const slotCount = slots.length;
  const divisor = Math.max(1, data.activeMonthCount);
  const filterLines = [
    `Period: ${label} · Inactive Tags: ${data.hideInactive ? "Hidden" : "Visible"} · Avg Divisor: ${divisor} active month${divisor === 1 ? "" : "s"}${
      data.collapsedSubcategoryCount > 0
        ? ` · ${data.collapsedSubcategoryCount} category breakdowns collapsed`
        : ""
    }`,
  ];

  const tableHead = [
    ["Tag", ...slots.map((s) => s.shortLabel), "Mo Avg", "Total"],
  ];
  const tableBody: TableCell[][] = [];

  const appendFlowSection = (
    sectionLabel: string,
    rows: MatrixRow[],
    totalLabel: string,
    monthTotals: number[],
    flowTotal: number,
    totalFill: [number, number, number],
  ) => {
    tableBody.push([
      {
        content: `${sectionLabel} (${rows.filter((r) => !r.isChild).length} tags)`,
        colSpan: slotCount + 3,
        styles: SECTION_HEADER_STYLE,
      },
    ]);

    for (const r of rows) {
      const indent = r.isChild ? "    " : "";
      tableBody.push([
        {
          content: `${indent}${normalizeCategorySortKey(r.name)}`,
          styles: { fontStyle: r.isChild ? "normal" : "bold" },
        },
        ...r.months
          .slice(0, slotCount)
          .map((m) => (Math.abs(m) > 0.004 ? fmt(m) : "—")),
        Math.abs(r.yearTotal) > 0.004 ? fmt(r.yearTotal / divisor) : "—",
        Math.abs(r.yearTotal) > 0.004 ? fmt(r.yearTotal) : "—",
      ]);
    }

    tableBody.push([
      {
        content: totalLabel,
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
      ...monthTotals.slice(0, slotCount).map((m) => ({
        content: Math.abs(m) > 0.004 ? fmt(m) : "—",
        styles: { fontStyle: "bold", fillColor: totalFill },
      })),
      {
        content: fmt(flowTotal / divisor),
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
      {
        content: fmt(flowTotal),
        styles: { fontStyle: "bold", fillColor: totalFill },
      },
    ]);
  };

  appendFlowSection(
    "INCOME",
    data.displayedIncomeRows,
    "Total Income",
    data.incomeMonthTotals,
    data.totalIncome,
    [236, 253, 245],
  );

  appendFlowSection(
    "EXPENSES",
    data.displayedExpenseRows,
    "Total Expenses",
    data.expenseMonthTotals,
    data.totalExpenses,
    [248, 250, 252],
  );

  tableBody.push([
    {
      content: "Net Monthly Cashflow",
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
    ...data.netMonthTotals.slice(0, slotCount).map((m) => ({
      content: Math.abs(m) > 0.004 ? fmt(m, true) : "—",
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    })),
    {
      content: fmt(data.netCashflow / divisor, true),
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
    {
      content: fmt(data.netCashflow, true),
      styles: { fontStyle: "bold", fillColor: NET_ROW_FILL },
    },
  ]);

  autoTable(doc, {
    startY: getFilterBoxBottomY(filterLines),
    head: tableHead,
    body: tableBody,
    theme: "grid",
    headStyles: DARK_HEAD_STYLE,
    bodyStyles: {
      fontSize: 7,
    },
    columnStyles: buildMatrixColumnStyles(slotCount, 45, 18, 20),
    margin: PDF_MARGIN,
  });

  addPdfHeaderAndFooter(
    doc,
    `Tags Cashflow (${label})`,
    `${slotCount}-month tag cashflow matrix with monthly averages and totals`,
    filterLines,
  );

  doc.save(`clear-cashflow-tags-${slugifyPeriodLabel(label)}.pdf`);
}

export function exportCashflowByAccountPdf(data: AccountSummaryPdfData) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const fmt = createPdfFormatter(data.currency);

  const label = data.periodLabel ?? String(data.year);
  const slots = resolvePdfMonthSlots(data.year, data.monthSlots);
  const slotCount = slots.length;
  const trimmedSearch = data.searchQuery.trim();
  const filterLines = [
    `Period: ${label} · Inactive Accounts: ${data.hideInactive ? "Hidden" : "Visible"} · Showing ${data.accountRows.length} account${data.accountRows.length === 1 ? "" : "s"}`,
    trimmedSearch ? `Account search filter: "${trimmedSearch}"` : "",
  ].filter(Boolean);

  const tableHead = [
    ["Account", "Metric", ...slots.map((s) => s.shortLabel), "Total"],
  ];

  const tableBody: TableCell[][] = [];

  for (const r of data.accountRows) {
    tableBody.push([
      {
        content: r.account,
        rowSpan: 4,
        styles: { fontStyle: "bold", valign: "middle" },
      },
      { content: "Cr", styles: { textColor: [4, 120, 87] } },
      ...r.monthCredits
        .slice(0, slotCount)
        .map((c) => (c > 0.004 ? fmt(c) : "—")),
      fmt(r.inflows),
    ]);
    tableBody.push([
      { content: "Dr", styles: { textColor: [225, 29, 72] } },
      ...r.monthDebits
        .slice(0, slotCount)
        .map((d) => (d > 0.004 ? fmt(d) : "—")),
      fmt(r.outflows),
    ]);
    tableBody.push([
      { content: "Net", styles: { fontStyle: "bold" } },
      ...r.months
        .slice(0, slotCount)
        .map((m, idx) => (r.monthCounts[idx] > 0 ? fmt(m, true) : "—")),
      { content: fmt(r.yearTotal, true), styles: { fontStyle: "bold" } },
    ]);
    tableBody.push([
      { content: "Tx", styles: { textColor: [100, 116, 139] } },
      ...r.monthCounts
        .slice(0, slotCount)
        .map((cnt) => (cnt > 0 ? String(cnt) : "—")),
      String(r.txCount),
    ]);
  }

  // Summary row (Filtered Accounts when search filter is active, otherwise All Accounts)
  const summaryLabel = trimmedSearch ? "Filtered Accounts" : "All Accounts";
  const sumMonthCredits = trimmedSearch
    ? Array.from({ length: slotCount }, (_, m) =>
        data.accountRows.reduce((s, r) => s + (r.monthCredits[m] ?? 0), 0),
      )
    : data.monthCredits.slice(0, slotCount);
  const sumMonthDebits = trimmedSearch
    ? Array.from({ length: slotCount }, (_, m) =>
        data.accountRows.reduce((s, r) => s + (r.monthDebits[m] ?? 0), 0),
      )
    : data.monthDebits.slice(0, slotCount);
  const sumMonthTotals = trimmedSearch
    ? Array.from({ length: slotCount }, (_, m) =>
        data.accountRows.reduce((s, r) => s + (r.months[m] ?? 0), 0),
      )
    : data.monthTotals.slice(0, slotCount);
  const sumMonthCounts = trimmedSearch
    ? Array.from({ length: slotCount }, (_, m) =>
        data.accountRows.reduce((s, r) => s + (r.monthCounts[m] ?? 0), 0),
      )
    : data.monthCounts.slice(0, slotCount);
  const sumInflows = trimmedSearch
    ? data.accountRows.reduce((s, r) => s + r.inflows, 0)
    : data.totalInflows;
  const sumOutflows = trimmedSearch
    ? data.accountRows.reduce((s, r) => s + r.outflows, 0)
    : data.totalOutflows;
  const sumNet = trimmedSearch
    ? data.accountRows.reduce((s, r) => s + r.yearTotal, 0)
    : data.grandTotal;
  const sumTxCount = trimmedSearch
    ? data.accountRows.reduce((s, r) => s + r.txCount, 0)
    : data.totalTxCount;

  tableBody.push([
    {
      content: summaryLabel,
      rowSpan: 4,
      styles: {
        fontStyle: "bold",
        fillColor: [239, 246, 255],
        valign: "middle",
      },
    },
    {
      content: "Cr",
      styles: {
        textColor: [4, 120, 87],
        fillColor: [239, 246, 255],
        fontStyle: "bold",
      },
    },
    ...sumMonthCredits.map((c) => ({
      content: c > 0.004 ? fmt(c) : "—",
      styles: { fillColor: [239, 246, 255] },
    })),
    {
      content: fmt(sumInflows),
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    },
  ]);
  tableBody.push([
    {
      content: "Dr",
      styles: {
        textColor: [225, 29, 72],
        fillColor: [239, 246, 255],
        fontStyle: "bold",
      },
    },
    ...sumMonthDebits.map((d) => ({
      content: d > 0.004 ? fmt(d) : "—",
      styles: { fillColor: [239, 246, 255] },
    })),
    {
      content: fmt(sumOutflows),
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    },
  ]);
  tableBody.push([
    {
      content: "Net",
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    },
    ...sumMonthTotals.map((m, idx) => ({
      content: sumMonthCounts[idx] > 0 ? fmt(m, true) : "—",
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    })),
    {
      content: fmt(sumNet, true),
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    },
  ]);
  tableBody.push([
    {
      content: "Tx",
      styles: { textColor: [100, 116, 139], fillColor: [239, 246, 255] },
    },
    ...sumMonthCounts.map((cnt) => ({
      content: cnt > 0 ? String(cnt) : "—",
      styles: { fillColor: [239, 246, 255] },
    })),
    {
      content: String(sumTxCount),
      styles: { fontStyle: "bold", fillColor: [239, 246, 255] },
    },
  ]);

  autoTable(doc, {
    startY: getFilterBoxBottomY(filterLines),
    head: tableHead,
    body: tableBody,
    theme: "grid",
    headStyles: DARK_HEAD_STYLE,
    bodyStyles: {
      fontSize: 6.8,
    },
    columnStyles: buildAccountColumnStyles(slotCount),
    margin: PDF_MARGIN,
  });

  addPdfHeaderAndFooter(
    doc,
    `Account Cashflow (${label})`,
    "Monthly account credits, debits, net activity, and transaction counts",
    filterLines,
  );

  doc.save(`clear-cashflow-account-${slugifyPeriodLabel(label)}.pdf`);
}

function formatPdfSignedPercent(pct: number | null): string {
  if (pct === null) return "—";
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function getYoyStatValue(
  stat: { total: number; monthlyAvg: number } | undefined,
  isAnnual: boolean,
): number {
  return isAnnual ? (stat?.total ?? 0) : (stat?.monthlyAvg ?? 0);
}

function getYoySectionPriorYearTotal(
  summary: YoYComparisonPdfData["summary"],
  title: "Expenses" | "Income",
  year: number,
  isAnnual: boolean,
): number {
  if (title === "Expenses") {
    const map = isAnnual
      ? summary.totalExpensesByYear
      : summary.monthlyAvgExpensesByYear;
    return map.get(year) ?? 0;
  }
  const map = isAnnual
    ? summary.totalIncomeByYear
    : summary.monthlyAvgIncomeByYear;
  return map.get(year) ?? 0;
}

function buildYoyCategoryRowCells(
  row: CategoryComparisonRow,
  focusYear: number,
  validPriors: number[],
  hasPriorAvgCol: boolean,
  hasImmediatePrior: boolean,
  isAnnual: boolean,
  fmt: ReturnType<typeof createPdfFormatter>,
): TableCell[] {
  const indent = row.isChild ? "    " : "";
  const focusVal = getYoyStatValue(row.byYear.get(focusYear), isAnnual);
  const rowCols: TableCell[] = [
    {
      content: `${indent}${normalizeCategorySortKey(row.name)}`,
      styles: { fontStyle: row.isChild ? "normal" : "bold" },
    },
    fmt(focusVal),
  ];

  for (const y of validPriors) {
    const pStat = row.byYear.get(y);
    const pVal = getYoyStatValue(pStat, isAnnual);
    rowCols.push(pStat && pVal > 0 ? fmt(pVal) : "—");
  }

  if (hasPriorAvgCol) {
    rowCols.push(row.priorYearsAvg !== null ? fmt(row.priorYearsAvg) : "—");
  }

  if (hasImmediatePrior) {
    rowCols.push(
      row.diffVsPrevYear !== null ? fmt(row.diffVsPrevYear, true) : "—",
    );
    rowCols.push(formatPdfSignedPercent(row.percentChangeVsPrevYear));
  }
  return rowCols;
}

function buildYoySectionTotalRowCells(
  data: YoYComparisonPdfData,
  title: "Expenses" | "Income",
  totalAvg: number,
  validPriors: number[],
  hasPriorAvgCol: boolean,
  hasImmediatePrior: boolean,
  isAnnual: boolean,
  fmt: ReturnType<typeof createPdfFormatter>,
): TableCell[] {
  const fillColor: [number, number, number] = [248, 250, 252];
  const totalCols: TableCell[] = [
    {
      content: `Total ${isAnnual ? "Annual" : "Monthly"} ${title}`,
      styles: { fontStyle: "bold", fillColor },
    },
    {
      content: fmt(totalAvg),
      styles: { fontStyle: "bold", fillColor },
    },
  ];
  for (const y of validPriors) {
    const statAvg = getYoySectionPriorYearTotal(
      data.summary,
      title,
      y,
      isAnnual,
    );
    totalCols.push({
      content: fmt(statAvg),
      styles: { fontStyle: "bold", fillColor },
    });
  }
  if (hasPriorAvgCol) {
    totalCols.push({ content: "—", styles: { fillColor } });
  }
  if (hasImmediatePrior) {
    const diff =
      title === "Expenses"
        ? data.summary.expenseMonthlyDiff
        : data.summary.incomeMonthlyDiff;
    const pct =
      title === "Expenses"
        ? data.summary.expenseMonthlyPercent
        : data.summary.incomeMonthlyPercent;
    totalCols.push({
      content: diff !== null ? fmt(diff, true) : "—",
      styles: { fontStyle: "bold", fillColor },
    });
    totalCols.push({
      content: formatPdfSignedPercent(pct),
      styles: { fontStyle: "bold", fillColor },
    });
  }
  return totalCols;
}

function appendYoyFlowSection(
  tableBody: TableCell[][],
  colCount: number,
  data: YoYComparisonPdfData,
  title: "Expenses" | "Income",
  rows: CategoryComparisonRow[],
  totalAvg: number,
  validPriors: number[],
  fmt: ReturnType<typeof createPdfFormatter>,
): void {
  const isAnnual = data.amountMode === "annual";
  const hasPriorAvgCol = data.activeComparedYears.length > 2;
  const hasImmediatePrior = data.immediatePrior !== null;

  tableBody.push([
    {
      content: `${title} (${rows.length} categories)`,
      colSpan: colCount,
      styles: {
        fontStyle: "bold",
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
      },
    },
  ]);

  for (const r of rows) {
    tableBody.push(
      buildYoyCategoryRowCells(
        r,
        data.focusYear,
        validPriors,
        hasPriorAvgCol,
        hasImmediatePrior,
        isAnnual,
        fmt,
      ),
    );
  }

  tableBody.push(
    buildYoySectionTotalRowCells(
      data,
      title,
      totalAvg,
      validPriors,
      hasPriorAvgCol,
      hasImmediatePrior,
      isAnnual,
      fmt,
    ),
  );
}

function buildYoyNetRowCells(
  data: YoYComparisonPdfData,
  validPriors: number[],
  isAnnual: boolean,
  fmt: ReturnType<typeof createPdfFormatter>,
): TableCell[] {
  const fillColor: [number, number, number] = [239, 246, 255];
  const netCols: TableCell[] = [
    {
      content: isAnnual ? "Net Annual Cashflow" : "Net Monthly Cashflow",
      styles: { fontStyle: "bold", fillColor },
    },
    {
      content: fmt(data.summary.focusNetMonthlyAvg, true),
      styles: { fontStyle: "bold", fillColor },
    },
  ];
  const netMap = isAnnual
    ? data.summary.totalNetByYear
    : data.summary.monthlyAvgNetByYear;
  for (const y of validPriors) {
    netCols.push({
      content: fmt(netMap.get(y) ?? 0, true),
      styles: { fontStyle: "bold", fillColor },
    });
  }
  if (data.activeComparedYears.length > 2) {
    netCols.push({ content: "—", styles: { fillColor } });
  }
  if (data.immediatePrior !== null) {
    netCols.push({
      content:
        data.summary.netMonthlyDiff !== null
          ? fmt(data.summary.netMonthlyDiff, true)
          : "—",
      styles: { fontStyle: "bold", fillColor },
    });
    netCols.push({ content: "—", styles: { fillColor } });
  }
  return netCols;
}

function buildYoyColumnStyles(totalColsCount: number) {
  const catColWidth = 58;
  const numericColWidth = Math.min(
    34,
    Math.floor((269 - catColWidth) / Math.max(1, totalColsCount - 1)),
  );
  const dynamicColumnStyles: Record<
    number,
    { cellWidth: number; halign: "left" | "right" }
  > = {
    0: { cellWidth: catColWidth, halign: "left" },
  };
  for (let c = 1; c < totalColsCount; c += 1) {
    dynamicColumnStyles[c] = { cellWidth: numericColWidth, halign: "right" };
  }
  return dynamicColumnStyles;
}

function buildYoyFilterLines(
  data: YoYComparisonPdfData,
  validPriors: number[],
  isAnnual: boolean,
): string[] {
  const viewLabel = isAnnual
    ? "Total Annual"
    : `Monthly Avg (${data.calcBasis === "active" ? "Active Months" : "12 Calendar Months"})`;
  const searchSuffix = data.searchQuery.trim()
    ? ` · Search: "${data.searchQuery.trim()}"`
    : "";
  const priorLabel = validPriors.length > 0 ? validPriors.join(", ") : "None";
  return [
    `Focus Year: ${data.focusYear} · Compared with: ${priorLabel}`,
    `Flow: ${data.flowFilter.toUpperCase()} · View: ${viewLabel} · Inactive: ${data.showInactive ? "Shown" : "Hidden"}`,
    `Categories: ${data.selectedCategoryCount} of ${data.totalCategoryCount} selected${searchSuffix}`,
  ];
}

function buildYoyTableHead(
  data: YoYComparisonPdfData,
  validPriors: number[],
  isAnnual: boolean,
  metricSuffix: string,
): string[][] {
  const priorCols = validPriors.map((y) => `${y} ${metricSuffix}`);
  const priorAvgCol =
    data.activeComparedYears.length > 2 ? ["Prior Yrs Avg"] : [];
  const diffCols =
    data.immediatePrior !== null
      ? [isAnnual ? "Annual Diff" : "Monthly Diff", "% Change"]
      : [];
  return [
    [
      "Category",
      `${data.focusYear} ${metricSuffix}`,
      ...priorCols,
      ...priorAvgCol,
      ...diffCols,
    ],
  ];
}

export function exportYoYComparisonPdf(data: YoYComparisonPdfData) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const fmt = createPdfFormatter(data.currency);
  const isAnnual = data.amountMode === "annual";
  const metricSuffix = isAnnual ? "Total" : "Avg/mo";

  const validPriors = data.activeComparedYears.filter(
    (y) => y !== data.focusYear,
  );
  const filterLines = buildYoyFilterLines(data, validPriors, isAnnual);
  const tableHead = buildYoyTableHead(
    data,
    validPriors,
    isAnnual,
    metricSuffix,
  );

  const tableBody: TableCell[][] = [];
  const colCount = tableHead[0].length;

  if (data.flowFilter === "expense" || data.flowFilter === "all") {
    appendYoyFlowSection(
      tableBody,
      colCount,
      data,
      "Expenses",
      data.displayedExpenseRows,
      data.summary.focusExpenseMonthlyAvg,
      validPriors,
      fmt,
    );
  }
  if (data.flowFilter === "income" || data.flowFilter === "all") {
    appendYoyFlowSection(
      tableBody,
      colCount,
      data,
      "Income",
      data.displayedIncomeRows,
      data.summary.focusIncomeMonthlyAvg,
      validPriors,
      fmt,
    );
  }

  tableBody.push(buildYoyNetRowCells(data, validPriors, isAnnual, fmt));

  const dynamicColumnStyles = buildYoyColumnStyles(colCount);

  autoTable(doc, {
    startY: getFilterBoxBottomY(filterLines),
    head: tableHead,
    body: tableBody,
    theme: "grid",
    headStyles: DARK_HEAD_STYLE,
    bodyStyles: {
      fontSize: 7,
    },
    columnStyles: dynamicColumnStyles,
    margin: PDF_MARGIN,
  });

  addPdfHeaderAndFooter(
    doc,
    `YoY Comparison (${data.focusYear})`,
    isAnnual
      ? "Year-over-year category annual totals, trends, and net differences"
      : "Year-over-year category monthly averages, trends, and net differences",
    filterLines,
  );

  doc.save(`clear-cashflow-yoy-comparison-${data.focusYear}.pdf`);
}
