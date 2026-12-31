import {
  ArrowDown,
  ArrowUp,
  Copy,
  FileSpreadsheet,
  FileText,
  GripVertical,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  AccountType,
  Category,
  ExportColumnConfig,
  ExportColumnKey,
  ExportDateFormat,
  TabularExportFormatSettings,
  Tag,
  Transaction,
  TransactionExportSettings,
} from "../types/finance";
import {
  buildTransactionExportRows,
  createDefaultFormatSettings,
  DEFAULT_XLSX_SHEET_NAME,
  EXPORT_COLUMNS_META,
  EXPORT_DATE_FORMAT_OPTIONS,
  getEffectiveFormatSettings,
  normalizeExportSettings,
} from "../utils/transactionExport";

export interface ExportSettingsPanelProps {
  exportSettings?: TransactionExportSettings;
  transactions: Transaction[];
  categories: Category[];
  tags?: Tag[];
  accountTypes?: Record<string, AccountType>;
  currency: string;
  onChangeSettings: (next: TransactionExportSettings) => void;
}

const SAMPLE_TRANSACTIONS: Transaction[] = [
  {
    id: "sample-tx-1",
    date: "2026-03-14",
    description: "Metro Grocery Market",
    originalDescription: "POS METRO #402 TORONTO",
    amount: -124.85,
    account: "Everyday Chequing",
    categoryId: null,
    source: "csv",
    importHash: "sample-1",
    notes: "Weekly groceries",
  },
  {
    id: "sample-tx-2",
    date: "2026-03-15",
    description: "Payroll Direct Deposit",
    originalDescription: "DIRECT DEPOSIT PAYROLL",
    amount: 2450.0,
    account: "Everyday Chequing",
    categoryId: null,
    source: "ofx",
    importHash: "sample-2",
    notes: "",
  },
  {
    id: "sample-tx-3",
    date: "2026-03-18",
    description: "City Transit Pass",
    originalDescription: "TRANSIT PASS RENEWAL",
    amount: -95.0,
    account: "Rewards Visa",
    categoryId: null,
    source: "qfx",
    importHash: "sample-3",
    notes: "Monthly commute",
  },
];

const COLUMN_META_MAP = new Map(EXPORT_COLUMNS_META.map((m) => [m.key, m]));

function ExportColumnListItem({
  col,
  index,
  totalCount,
  activeFormat,
  enabledCount,
  isXlsxSynced,
  dragKey,
  dragOverKey,
  onSetDragKey,
  onSetDragOverKey,
  onDropColumn,
  onToggleColumn,
  onRenameColumn,
  onCommitColumnLabel,
  onMoveColumn,
}: {
  col: ExportColumnConfig;
  index: number;
  totalCount: number;
  activeFormat: "csv" | "xlsx";
  enabledCount: number;
  isXlsxSynced: boolean;
  dragKey: ExportColumnKey | null;
  dragOverKey: ExportColumnKey | null;
  onSetDragKey: (key: ExportColumnKey | null) => void;
  onSetDragOverKey: (key: ExportColumnKey | null) => void;
  onDropColumn: (
    sourceKey: ExportColumnKey,
    targetKey: ExportColumnKey,
  ) => void;
  onToggleColumn: (key: ExportColumnKey) => void;
  onRenameColumn: (key: ExportColumnKey, label: string) => void;
  onCommitColumnLabel: (key: ExportColumnKey, rawLabel: string) => void;
  onMoveColumn: (key: ExportColumnKey, direction: "up" | "down") => void;
}) {
  const meta = COLUMN_META_MAP.get(col.key);
  const labelText = meta?.defaultLabel ?? col.key;
  const isLastEnabled = col.enabled && enabledCount <= 1;
  const isDragged = dragKey === col.key;
  const isDragOver = dragOverKey === col.key && dragKey !== col.key;

  let rowBgClass = "bg-slate-50/60 dark:bg-slate-900/30 opacity-75";
  if (isDragged) {
    rowBgClass = "opacity-40 bg-slate-50 dark:bg-slate-900/50";
  } else if (isDragOver) {
    rowBgClass =
      "bg-blue-50/70 dark:bg-blue-950/30 border-t-2 border-t-blue-500";
  } else if (col.enabled) {
    rowBgClass = "bg-white dark:bg-[#161D22]";
  }

  return (
    <li
      draggable={!isXlsxSynced}
      onDragStart={() => {
        if (!isXlsxSynced) onSetDragKey(col.key);
      }}
      onDragOver={(e) => {
        if (isXlsxSynced || !dragKey) return;
        e.preventDefault();
        onSetDragOverKey(col.key);
      }}
      onDragLeave={() => {
        if (dragOverKey === col.key) onSetDragOverKey(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (!isXlsxSynced && dragKey) {
          onDropColumn(dragKey, col.key);
        }
        onSetDragKey(null);
        onSetDragOverKey(null);
      }}
      onDragEnd={() => {
        onSetDragKey(null);
        onSetDragOverKey(null);
      }}
      className={`px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 transition-colors ${rowBgClass}`}
    >
      <div className="flex items-center gap-2.5 min-w-0 sm:w-64 shrink-0">
        <GripVertical
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 hidden sm:block ${
            isXlsxSynced
              ? "text-slate-200 dark:text-slate-700"
              : "text-slate-300 dark:text-slate-600 cursor-grab"
          }`}
        />
        <input
          type="checkbox"
          aria-label={`Export ${labelText}`}
          disabled={isXlsxSynced || isLastEnabled}
          checked={col.enabled}
          onChange={() => onToggleColumn(col.key)}
          className="w-4 h-4 rounded accent-blue-600 disabled:opacity-40 cursor-pointer shrink-0"
        />
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
            {labelText}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {meta?.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-1 min-w-0 pl-6 sm:pl-0">
        <div className="flex-1 min-w-0">
          <label
            className="sr-only"
            htmlFor={`col-label-${activeFormat}-${col.key}`}
          >
            Exported header label for {labelText}
          </label>
          <input
            id={`col-label-${activeFormat}-${col.key}`}
            type="text"
            disabled={isXlsxSynced}
            value={col.label}
            onChange={(e) => onRenameColumn(col.key, e.target.value)}
            onBlur={(e) => onCommitColumnLabel(col.key, e.target.value)}
            placeholder={meta?.defaultLabel}
            className="w-full min-h-[40px] sm:min-h-[34px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isXlsxSynced || index === 0}
            onClick={() => onMoveColumn(col.key, "up")}
            aria-label={`Move ${labelText} up`}
            title="Move up"
            className="min-w-[40px] min-h-[40px] sm:min-w-[30px] sm:min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={isXlsxSynced || index === totalCount - 1}
            onClick={() => onMoveColumn(col.key, "down")}
            aria-label={`Move ${labelText} down`}
            title="Move down"
            className="min-w-[40px] min-h-[40px] sm:min-w-[30px] sm:min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </li>
  );
}

function buildKeyedStrings(
  values: (string | number)[],
  formatter: (v: string | number) => string,
) {
  const seen = new Map<string, number>();
  return values.map((val) => {
    const label = formatter(val);
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return {
      key: count === 1 ? label : `${label}#${count}`,
      label,
    };
  });
}

function ExportPreviewTable({
  previewHeader,
  previewBodyRows,
}: {
  previewHeader: (string | number)[] | null;
  previewBodyRows: (string | number)[][];
}) {
  const headerCols = previewHeader
    ? buildKeyedStrings(previewHeader, (h) => String(h))
    : null;
  const seenRows = new Map<string, number>();

  return (
    <table className="w-full text-left border-collapse text-xs">
      {headerCols && (
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
            {headerCols.map((col) => (
              <th
                key={col.key}
                className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {previewBodyRows.map((row) => {
          const rowSig = row.map((c) => String(c)).join("|");
          const rowCount = (seenRows.get(rowSig) ?? 0) + 1;
          seenRows.set(rowSig, rowCount);
          const rowKey = rowCount === 1 ? rowSig : `${rowSig}#${rowCount}`;
          const cells = buildKeyedStrings(row, (cell) =>
            typeof cell === "number" ? cell.toFixed(2) : cell || "—",
          );
          return (
            <tr
              key={rowKey}
              className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
            >
              {cells.map((cell) => (
                <td
                  key={`${rowKey}-c-${cell.key}`}
                  className="px-3 py-2 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap max-w-[220px] truncate"
                >
                  {cell.label}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ExportSettingsPanel({
  exportSettings,
  transactions,
  categories,
  tags = [],
  accountTypes,
  currency,
  onChangeSettings,
}: ExportSettingsPanelProps) {
  const [activeFormat, setActiveFormat] = useState<"csv" | "xlsx">("csv");
  const [dragKey, setDragKey] = useState<ExportColumnKey | null>(null);
  const [dragOverKey, setDragOverKey] = useState<ExportColumnKey | null>(null);

  const settings = useMemo(
    () => normalizeExportSettings(exportSettings),
    [exportSettings],
  );
  const isXlsxSynced = activeFormat === "xlsx" && settings.syncXlsxWithCsv;
  const activeConfig = getEffectiveFormatSettings(settings, activeFormat);
  const enabledCount = activeConfig.columns.filter((c) => c.enabled).length;

  const updateFormatConfig = (
    format: "csv" | "xlsx",
    updater: (prev: TabularExportFormatSettings) => TabularExportFormatSettings,
  ) => {
    if (format === "csv") {
      const nextCsv = updater(settings.csv);
      onChangeSettings({
        ...settings,
        csv: nextCsv,
      });
    } else {
      const nextXlsx = updater(settings.xlsx);
      onChangeSettings({
        ...settings,
        xlsx: nextXlsx,
      });
    }
  };

  const handleToggleSyncXlsx = (checked: boolean) => {
    if (!checked && settings.syncXlsxWithCsv) {
      // Seed independent XLSX layout from current CSV settings so user doesn't lose customizations
      onChangeSettings({
        ...settings,
        syncXlsxWithCsv: false,
        xlsx: {
          ...settings.csv,
          columns: settings.csv.columns.map((c) => ({ ...c })),
          sheetName: settings.xlsx.sheetName || DEFAULT_XLSX_SHEET_NAME,
        },
      });
      return;
    }
    onChangeSettings({
      ...settings,
      syncXlsxWithCsv: checked,
    });
  };

  const handleCopyCsvToXlsx = () => {
    onChangeSettings({
      ...settings,
      xlsx: {
        ...settings.csv,
        columns: settings.csv.columns.map((c) => ({ ...c })),
        sheetName: settings.xlsx.sheetName || DEFAULT_XLSX_SHEET_NAME,
      },
    });
  };

  const handleToggleColumn = (key: ExportColumnKey) => {
    updateFormatConfig(activeFormat, (prev) => {
      const target = prev.columns.find((c) => c.key === key);
      if (!target) return prev;
      if (target.enabled && prev.columns.filter((c) => c.enabled).length <= 1) {
        return prev;
      }
      return {
        ...prev,
        columns: prev.columns.map((c) =>
          c.key === key ? { ...c, enabled: !c.enabled } : c,
        ),
      };
    });
  };

  const handleRenameColumn = (key: ExportColumnKey, label: string) => {
    updateFormatConfig(activeFormat, (prev) => ({
      ...prev,
      columns: prev.columns.map((c) => (c.key === key ? { ...c, label } : c)),
    }));
  };

  const handleCommitColumnLabel = (key: ExportColumnKey, rawLabel: string) => {
    const trimmed = rawLabel.trim();
    const fallback = COLUMN_META_MAP.get(key)?.defaultLabel ?? key;
    const finalLabel = (trimmed || fallback).slice(0, 60);
    updateFormatConfig(activeFormat, (prev) => ({
      ...prev,
      columns: prev.columns.map((c) =>
        c.key === key ? { ...c, label: finalLabel } : c,
      ),
    }));
  };

  const handleMoveColumn = (key: ExportColumnKey, direction: "up" | "down") => {
    updateFormatConfig(activeFormat, (prev) => {
      const idx = prev.columns.findIndex((c) => c.key === key);
      if (idx === -1) return prev;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.columns.length) return prev;
      const nextCols = [...prev.columns];
      const [moved] = nextCols.splice(idx, 1);
      nextCols.splice(targetIdx, 0, moved);
      return { ...prev, columns: nextCols };
    });
  };

  const handleDropColumn = (
    sourceKey: ExportColumnKey,
    targetKey: ExportColumnKey,
  ) => {
    if (sourceKey === targetKey) return;
    updateFormatConfig(activeFormat, (prev) => {
      const sourceIdx = prev.columns.findIndex((c) => c.key === sourceKey);
      const targetIdx = prev.columns.findIndex((c) => c.key === targetKey);
      if (sourceIdx === -1 || targetIdx === -1) return prev;
      const nextCols = [...prev.columns];
      const [moved] = nextCols.splice(sourceIdx, 1);
      nextCols.splice(targetIdx, 0, moved);
      return { ...prev, columns: nextCols };
    });
  };

  const handleDateFormatChange = (dateFormat: ExportDateFormat) => {
    updateFormatConfig(activeFormat, (prev) => ({ ...prev, dateFormat }));
  };

  const handleToggleIncludeHeader = (checked: boolean) => {
    updateFormatConfig(activeFormat, (prev) => ({
      ...prev,
      includeHeaderRow: checked,
    }));
  };

  const handleSheetNameChange = (rawName: string) => {
    const cleaned = rawName.replace(/[\\/*?:[\]]/g, "").slice(0, 31);
    onChangeSettings({
      ...settings,
      xlsx: {
        ...settings.xlsx,
        sheetName: cleaned,
      },
    });
  };

  const handleResetActiveFormat = () => {
    updateFormatConfig(activeFormat, () =>
      createDefaultFormatSettings(activeFormat === "xlsx"),
    );
  };

  const previewSource =
    transactions.length > 0 ? transactions.slice(0, 3) : SAMPLE_TRANSACTIONS;
  const preview = useMemo(
    () =>
      buildTransactionExportRows(
        previewSource,
        {
          categories,
          tags,
          currency,
          accountTypes,
          exportSettings: settings,
        },
        activeFormat,
      ),
    [
      previewSource,
      categories,
      tags,
      currency,
      accountTypes,
      settings,
      activeFormat,
    ],
  );

  const previewHeader = activeConfig.includeHeaderRow ? preview.rows[0] : null;
  const previewBodyRows = activeConfig.includeHeaderRow
    ? preview.rows.slice(1)
    : preview.rows;

  return (
    <div className="space-y-4">
      {/* Format Selector & Sync Toggle */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div
            role="tablist"
            aria-label="Export format settings"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-lg self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFormat === "csv"}
              onClick={() => setActiveFormat("csv")}
              className={`min-h-[36px] sm:min-h-[30px] px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeFormat === "csv"
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>CSV (.csv)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFormat === "xlsx"}
              onClick={() => setActiveFormat("xlsx")}
              className={`min-h-[36px] sm:min-h-[30px] px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeFormat === "xlsx"
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Excel (.xlsx)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFormat === "xlsx" && !settings.syncXlsxWithCsv && (
              <button
                type="button"
                onClick={handleCopyCsvToXlsx}
                className="min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy from CSV</span>
              </button>
            )}
            <button
              type="button"
              disabled={isXlsxSynced}
              onClick={handleResetActiveFormat}
              className="min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Defaults</span>
            </button>
          </div>
        </div>

        <label className="flex items-start sm:items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="checkbox"
            checked={settings.syncXlsxWithCsv}
            onChange={(e) => handleToggleSyncXlsx(e.target.checked)}
            className="mt-0.5 sm:mt-0 w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
          />
          <span>
            Use the same columns, labels, order, and date format for Excel
            (.xlsx) exports as CSV
          </span>
        </label>

        {/* Format Options Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label
              htmlFor="export-date-format"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Date format
            </label>
            <select
              id="export-date-format"
              disabled={isXlsxSynced}
              value={activeConfig.dateFormat}
              onChange={(e) =>
                handleDateFormatChange(e.target.value as ExportDateFormat)
              }
              className="w-full min-h-[40px] sm:min-h-[36px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              {EXPORT_DATE_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.example}
                </option>
              ))}
            </select>
          </div>

          {activeFormat === "xlsx" && (
            <div>
              <label
                htmlFor="export-sheet-name"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                Worksheet tab name
              </label>
              <input
                id="export-sheet-name"
                type="text"
                value={settings.xlsx.sheetName ?? DEFAULT_XLSX_SHEET_NAME}
                onChange={(e) => handleSheetNameChange(e.target.value)}
                onBlur={(e) => {
                  if (!e.target.value.trim()) {
                    handleSheetNameChange(DEFAULT_XLSX_SHEET_NAME);
                  }
                }}
                placeholder={DEFAULT_XLSX_SHEET_NAME}
                className="w-full min-h-[40px] sm:min-h-[36px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          )}

          <div className="flex items-end">
            <label className="flex items-center gap-2.5 min-h-[40px] sm:min-h-[36px] text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={isXlsxSynced}
                checked={activeConfig.includeHeaderRow}
                onChange={(e) => handleToggleIncludeHeader(e.target.checked)}
                className="w-4 h-4 rounded accent-blue-600 disabled:opacity-50 cursor-pointer shrink-0"
              />
              <span>Include header row</span>
            </label>
          </div>
        </div>

        {isXlsxSynced && (
          <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 rounded-lg px-3 py-2">
            Excel (.xlsx) columns and date formatting are synced with your CSV
            settings. Switch to the{" "}
            <button
              type="button"
              onClick={() => setActiveFormat("csv")}
              className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
            >
              CSV tab
            </button>{" "}
            to edit the shared layout, or uncheck the sync option above to
            customize Excel separately.
          </p>
        )}
      </div>

      {/* Column Mapping & Order */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Columns &amp; Order
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose which fields to include, rename exported column headers,
              and reorder by dragging or using the arrows. Saved automatically
              inside your ledger JSON.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {enabledCount} of {activeConfig.columns.length} enabled
          </span>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {activeConfig.columns.map(
            (col: ExportColumnConfig, index: number) => (
              <ExportColumnListItem
                key={col.key}
                col={col}
                index={index}
                totalCount={activeConfig.columns.length}
                activeFormat={activeFormat}
                enabledCount={enabledCount}
                isXlsxSynced={isXlsxSynced}
                dragKey={dragKey}
                dragOverKey={dragOverKey}
                onSetDragKey={setDragKey}
                onSetDragOverKey={setDragOverKey}
                onDropColumn={handleDropColumn}
                onToggleColumn={handleToggleColumn}
                onRenameColumn={handleRenameColumn}
                onCommitColumnLabel={handleCommitColumnLabel}
                onMoveColumn={handleMoveColumn}
              />
            ),
          )}
        </ul>
      </div>

      {/* Live Preview */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Preview (
            {activeFormat === "csv"
              ? "CSV"
              : `Excel · Sheet "${preview.sheetName}"`}
            )
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {transactions.length > 0
              ? `Showing first ${previewSource.length} transaction${previewSource.length === 1 ? "" : "s"}`
              : "Sample preview rows"}
          </span>
        </div>
        <div className="overflow-x-auto thin-scrollbar">
          <ExportPreviewTable
            previewHeader={previewHeader}
            previewBodyRows={previewBodyRows}
          />
        </div>
      </div>

      {/* OFX / QFX note */}
      <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
        OFX (.ofx) and QFX (.qfx) exports follow standard bank statement schemas
        automatically, so they do not require custom column mapping.
      </p>
    </div>
  );
}
