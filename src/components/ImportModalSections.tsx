import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
} from "lucide-react";
import type React from "react";
import type { Category, ParsedImportRow } from "../types/finance";
import { formatCurrency } from "../utils/defaults";
import type { HomeBankParsedFile } from "../utils/homebank";
import type { CsvColumnMapping, CsvParseResult } from "../utils/importers";
import { CategorySelect } from "./CategorySelect";
import { CoinSpinner } from "./CoinSpinner";
import {
  MODAL_FOOTER,
  MODAL_PRIMARY_BTN,
  MODAL_SECONDARY_BTN,
} from "./modalStyles";

export interface ImportStatsSummary {
  selectedCount: number;
  autoMatched: number;
  fromSource: number;
  ruleMatched: number;
  duplicates: number;
}

interface ImportDropZoneProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  fileNames: string[];
  isBusy: boolean;
  isCommitting: boolean;
  isDragging: boolean;
  isCompact: boolean;
  label: string;
  onDragChange: (dragging: boolean) => void;
  onFilesDropped: (files: File[]) => void;
  onFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function ImportDropZone({
  fileInputRef,
  fileNames,
  isBusy,
  isCommitting,
  isDragging,
  isCompact,
  label,
  onDragChange,
  onFilesDropped,
  onFileInputChange,
}: ImportDropZoneProps) {
  return (
    <section
      aria-label="Import file drop zone"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isBusy) onDragChange(true);
      }}
      onDragLeave={() => onDragChange(false)}
      onDrop={(e) => {
        e.preventDefault();
        onDragChange(false);
        if (isBusy) return;
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length > 0) onFilesDropped(files);
      }}
      className={`border-2 border-dashed rounded-xl ${
        isCompact
          ? "p-3 flex flex-wrap items-center justify-between gap-2 text-left"
          : "p-5 text-center"
      } transition-colors ${
        isDragging
          ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/30"
          : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/30"
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".csv,.xlsx,.xls,.ofx,.qfx,.xhb,.txt"
        onChange={onFileInputChange}
        className="hidden"
      />
      <div
        className={isCompact ? "flex items-center gap-2.5 min-w-0 flex-1" : ""}
      >
        <div
          className={`w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0 ${
            isCompact ? "" : "mx-auto"
          }`}
        >
          {fileNames.length > 0 ? (
            <FileSpreadsheet className="w-4 h-4" />
          ) : (
            <FileUp className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0">
          <p
            title={fileNames.join(", ")}
            className={`${
              isCompact ? "text-xs" : "mt-2 text-sm"
            } font-medium text-slate-900 dark:text-slate-100 truncate`}
          >
            {label}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Drag and drop here, or browse — select multiple CSV, Excel, or
            OFX/QFX files of the same format for one account
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={isCommitting}
        onClick={() => fileInputRef.current?.click()}
        className={`${
          isCompact
            ? "min-h-[34px] px-3 py-1.5 text-xs"
            : "mt-3 min-h-[38px] px-4 py-1.5 text-xs"
        } rounded-xl font-medium bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap`}
      >
        {fileNames.length > 0 ? "Choose Different File(s)" : "Browse Files"}
      </button>
    </section>
  );
}

interface XhbImportControlsProps {
  xhbAccountFilterId: string;
  xhbParsed: HomeBankParsedFile;
  selectedXhbAccount: string;
  isCommitting: boolean;
  isParsing: boolean;
  preserveExisting: boolean;
  importCategoriesAndRules: boolean;
  onAccountFilterChange: (accKey: string) => void;
  onFlipSigns: () => void;
  onTogglePreserve: (checked: boolean) => void;
  onToggleImportConfig: (checked: boolean) => void;
}

export function XhbImportControls({
  xhbAccountFilterId,
  xhbParsed,
  selectedXhbAccount,
  isCommitting,
  isParsing,
  preserveExisting,
  importCategoriesAndRules,
  onAccountFilterChange,
  onFlipSigns,
  onTogglePreserve,
  onToggleImportConfig,
}: XhbImportControlsProps) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor={xhbAccountFilterId}
            className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            Filter by Account:
          </label>
          <select
            id={xhbAccountFilterId}
            value={selectedXhbAccount}
            disabled={isCommitting}
            onChange={(e) => onAccountFilterChange(e.target.value)}
            className="min-h-[36px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">
              All Accounts ({xhbParsed.rows.length.toLocaleString()}{" "}
              transactions)
            </option>
            {xhbParsed.accounts
              .filter((a) => a.count > 0)
              .map((acc) => (
                <option key={acc.key} value={acc.key}>
                  {acc.name} ({acc.count.toLocaleString()})
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isCommitting}
            onClick={onFlipSigns}
            className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            Invert Signs (±)
          </button>
        </div>
      </div>

      <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            disabled={isCommitting || isParsing}
            checked={preserveExisting}
            onChange={(e) => onTogglePreserve(e.target.checked)}
            className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
          />
          <span>
            Keep categories already set in this .xhb file (only auto-categorize
            uncategorized transactions)
          </span>
        </label>

        {xhbParsed.categories.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              disabled={isCommitting || isParsing}
              checked={importCategoriesAndRules}
              onChange={(e) => onToggleImportConfig(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
            />
            <span>
              Also import categories ({xhbParsed.categories.length}) and
              auto-assign automation rules ({xhbParsed.rules.length}) from this
              HomeBank file
            </span>
          </label>
        )}
      </div>
    </div>
  );
}

interface ImportColumnMapperProps {
  dateColId: string;
  descColId: string;
  amountColId: string;
  typeColId: string;
  headers: string[];
  mapping: CsvColumnMapping;
  onMappingChange: (patch: Partial<CsvColumnMapping>) => void;
}

function buildHeaderOptions(headers: string[]) {
  const seenHeaders = new Map<string, number>();
  return headers.map((h, i) => {
    const raw = h || `Column ${i + 1}`;
    const count = (seenHeaders.get(raw) ?? 0) + 1;
    seenHeaders.set(raw, count);
    return {
      colIndex: i,
      label: h,
      fallbackLabel: raw,
      key: count === 1 ? raw : `${raw}#${count}`,
    };
  });
}

function ImportColumnMapper({
  dateColId,
  descColId,
  amountColId,
  typeColId,
  headers,
  mapping,
  onMappingChange,
}: ImportColumnMapperProps) {
  const headerOptions = buildHeaderOptions(headers);
  const selectClass =
    "w-full bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs";

  return (
    <div className="sm:col-span-12 pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div>
        <label
          htmlFor={dateColId}
          className="block text-[11px] font-medium text-slate-500 mb-1"
        >
          Date Column
        </label>
        <select
          id={dateColId}
          value={mapping.dateCol}
          onChange={(e) => onMappingChange({ dateCol: Number(e.target.value) })}
          className={selectClass}
        >
          {headerOptions.map((opt) => (
            <option key={opt.key} value={opt.colIndex}>
              {opt.fallbackLabel}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={descColId}
          className="block text-[11px] font-medium text-slate-500 mb-1"
        >
          Description Column
        </label>
        <select
          id={descColId}
          value={mapping.descriptionCol}
          onChange={(e) =>
            onMappingChange({ descriptionCol: Number(e.target.value) })
          }
          className={selectClass}
        >
          {headerOptions.map((opt) => (
            <option key={opt.key} value={opt.colIndex}>
              {opt.fallbackLabel}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={amountColId}
          className="block text-[11px] font-medium text-slate-500 mb-1"
        >
          Amount Column
        </label>
        <select
          id={amountColId}
          value={mapping.amountCol}
          onChange={(e) =>
            onMappingChange({ amountCol: Number(e.target.value) })
          }
          className={selectClass}
        >
          <option value={-1}>Split Debit / Credit</option>
          {headerOptions.map((opt) => (
            <option key={opt.key} value={opt.colIndex}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={typeColId}
          className="block text-[11px] font-medium text-slate-500 mb-1"
        >
          Type / Meta (Optional)
        </label>
        <select
          id={typeColId}
          value={mapping.typeCol}
          onChange={(e) => onMappingChange({ typeCol: Number(e.target.value) })}
          className={selectClass}
        >
          <option value={-1}>None</option>
          {headerOptions.map((opt) => (
            <option key={opt.key} value={opt.colIndex}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

interface AccountImportControlsProps {
  dateColId: string;
  descColId: string;
  amountColId: string;
  typeColId: string;
  isCommitting: boolean;
  isCreatingNewAccount: boolean;
  missingRequiredAccount: boolean;
  selectedAccountOption: string;
  newAccountName: string;
  suggestedAccountHint: string;
  existingAccounts: string[];
  canMapColumns: boolean;
  showColumnMapper: boolean;
  csvResults: CsvParseResult[];
  csvMapping: CsvColumnMapping | null;
  onAccountSelectChange: (option: string) => void;
  onNewAccountNameChange: (value: string) => void;
  onFlipSigns: () => void;
  onToggleColumnMapper: () => void;
  onMappingChange: (patch: Partial<CsvColumnMapping>) => void;
}

export function AccountImportControls({
  dateColId,
  descColId,
  amountColId,
  typeColId,
  isCommitting,
  isCreatingNewAccount,
  missingRequiredAccount,
  selectedAccountOption,
  newAccountName,
  suggestedAccountHint,
  existingAccounts,
  canMapColumns,
  showColumnMapper,
  csvResults,
  csvMapping,
  onAccountSelectChange,
  onNewAccountNameChange,
  onFlipSigns,
  onToggleColumnMapper,
  onMappingChange,
}: AccountImportControlsProps) {
  const selectBorder =
    missingRequiredAccount && !isCreatingNewAccount
      ? "border-amber-400 dark:border-amber-600"
      : "border-slate-200 dark:border-slate-700";
  const newInputBorder = missingRequiredAccount
    ? "border-amber-400 dark:border-amber-600"
    : "border-slate-200 dark:border-slate-700";
  const colSpanClass = isCreatingNewAccount ? "sm:col-span-4" : "sm:col-span-6";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
      <div className={colSpanClass}>
        <label
          htmlFor="import-account-select"
          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
        >
          Account
        </label>
        <select
          id="import-account-select"
          disabled={isCommitting}
          value={selectedAccountOption}
          onChange={(e) => onAccountSelectChange(e.target.value)}
          className={`w-full min-h-[42px] bg-white dark:bg-[#1B2329] border rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${selectBorder}`}
        >
          <option value="">Select an account...</option>
          {existingAccounts.map((acc) => (
            <option key={acc} value={acc}>
              {acc}
            </option>
          ))}
          <option value="__new__">+ Create new account...</option>
        </select>
      </div>

      {isCreatingNewAccount && (
        <div className="sm:col-span-4">
          <label
            htmlFor="import-new-account-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            New Account Name
          </label>
          <input
            id="import-new-account-input"
            type="text"
            autoFocus
            disabled={isCommitting}
            value={newAccountName}
            onChange={(e) => onNewAccountNameChange(e.target.value)}
            placeholder={
              suggestedAccountHint
                ? `e.g., ${suggestedAccountHint}`
                : "e.g., Wealthsimple Cash, Visa"
            }
            className={`w-full min-h-[42px] bg-white dark:bg-[#1B2329] border rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 ${newInputBorder}`}
          />
        </div>
      )}

      <div
        className={`${colSpanClass} flex flex-wrap items-center justify-start sm:justify-end gap-2`}
      >
        <button
          type="button"
          disabled={isCommitting}
          onClick={onFlipSigns}
          className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          Invert Signs (±)
        </button>

        {canMapColumns && (
          <button
            type="button"
            disabled={isCommitting}
            onClick={onToggleColumnMapper}
            className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {showColumnMapper ? "Hide Column Map" : "Map Columns"}
          </button>
        )}
      </div>

      {showColumnMapper && canMapColumns && csvMapping && (
        <ImportColumnMapper
          dateColId={dateColId}
          descColId={descColId}
          amountColId={amountColId}
          typeColId={typeColId}
          headers={csvResults[0].headers}
          mapping={csvMapping}
          onMappingChange={onMappingChange}
        />
      )}
    </div>
  );
}

interface ImportSummaryStripProps {
  summaryHeadline: string;
  filteredCount: number;
  isXhb: boolean;
  stats: ImportStatsSummary;
  isCommitting: boolean;
  onSelectAll: () => void;
  onSkipDuplicates: () => void;
}

export function ImportSummaryStrip({
  summaryHeadline,
  filteredCount,
  isXhb,
  stats,
  isCommitting,
  onSelectAll,
  onSkipDuplicates,
}: ImportSummaryStripProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {summaryHeadline}
        </span>
        <span>·</span>
        <span className="font-mono">
          {filteredCount.toLocaleString()} transactions
        </span>
        <span>·</span>
        <span className="text-blue-600 dark:text-blue-400 font-medium">
          {isXhb
            ? `${stats.fromSource.toLocaleString()} from .xhb · ${stats.ruleMatched.toLocaleString()} rule-matched`
            : `${stats.autoMatched.toLocaleString()} auto-categorized`}
        </span>
        {stats.duplicates > 0 && (
          <>
            <span>·</span>
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              {stats.duplicates.toLocaleString()} duplicate(s) skipped by
              default
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={isCommitting}
          onClick={onSelectAll}
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium disabled:opacity-40"
        >
          Select all
        </button>
        <button
          type="button"
          disabled={isCommitting}
          onClick={onSkipDuplicates}
          className="text-slate-600 dark:text-slate-400 hover:underline disabled:opacity-40"
        >
          Skip duplicates
        </button>
      </div>
    </div>
  );
}

interface ImportPreviewListProps {
  rows: ParsedImportRow[];
  totalFilteredCount: number;
  selectedCount: number;
  categories: Category[];
  currency: string;
  isCommitting: boolean;
  onToggleRow: (tempId: string, selected: boolean) => void;
  onChangeRowCategory: (tempId: string, catId: string | null) => void;
  onShowMore: () => void;
}

export function ImportPreviewList({
  rows,
  totalFilteredCount,
  selectedCount,
  categories,
  currency,
  isCommitting,
  onToggleRow,
  onChangeRowCategory,
  onShowMore,
}: ImportPreviewListProps) {
  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scrollbar">
        {rows.map((row) => (
          <div
            key={row.tempId}
            className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 transition-colors ${
              row.selected
                ? "bg-white dark:bg-[#161D22]"
                : "bg-slate-50/70 dark:bg-slate-900/40 opacity-60"
            }`}
          >
            <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-0">
              <input
                type="checkbox"
                disabled={isCommitting}
                checked={row.selected}
                onChange={(e) => onToggleRow(row.tempId, e.target.checked)}
                className="mt-1 sm:mt-0 w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{row.date}</span>
                  <span>·</span>
                  <span
                    className={`truncate max-w-[140px] font-medium ${
                      row.account
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {row.account || "No account selected"}
                  </span>
                  {row.isDuplicate && (
                    <>
                      <span>·</span>
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        Already in ledger
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {row.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-6 sm:pl-0">
              <CategorySelect
                categories={categories}
                value={row.suggestedCategoryId}
                onChange={(catId) => onChangeRowCategory(row.tempId, catId)}
                className="text-xs py-1 max-w-[180px]"
                ariaLabel={`Category for ${row.description}`}
              />
              <span
                className={`font-mono tabular-nums text-xs font-semibold text-right min-w-[78px] ${
                  row.amount > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {formatCurrency(row.amount, currency, {
                  showPlus: true,
                })}
              </span>
            </div>
          </div>
        ))}
      </div>

      {totalFilteredCount > rows.length && (
        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>
            Displaying {rows.length.toLocaleString()} of{" "}
            {totalFilteredCount.toLocaleString()} transactions (all{" "}
            {selectedCount.toLocaleString()} selected will be imported)
          </span>
          <button
            type="button"
            onClick={onShowMore}
            className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
          >
            Show more
          </button>
        </div>
      )}
    </div>
  );
}

interface ImportModalFooterProps {
  isBusy: boolean;
  isCommitting: boolean;
  selectedCount: number;
  missingRequiredAccount: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ImportModalFooter({
  isBusy,
  isCommitting,
  selectedCount,
  missingRequiredAccount,
  onClose,
  onConfirm,
}: ImportModalFooterProps) {
  return (
    <div className={MODAL_FOOTER}>
      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
        {!isBusy &&
          selectedCount > 0 &&
          (missingRequiredAccount ? (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                Select an existing account or create a new account above
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>
                Ready to import {selectedCount.toLocaleString()} transaction(s)
              </span>
            </>
          ))}
      </div>
      <div className="flex items-center justify-end gap-2 ml-auto">
        <button
          type="button"
          disabled={isCommitting}
          onClick={onClose}
          className={`${MODAL_SECONDARY_BTN} disabled:opacity-40`}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isBusy || selectedCount === 0 || missingRequiredAccount}
          onClick={onConfirm}
          className={`${MODAL_PRIMARY_BTN} whitespace-nowrap inline-flex items-center gap-1.5`}
        >
          {isCommitting ? (
            <>
              <CoinSpinner size="sm" />
              Importing…
            </>
          ) : (
            `Import ${selectedCount > 0 ? `${selectedCount.toLocaleString()} Transactions` : ""}`
          )}
        </button>
      </div>
    </div>
  );
}
